import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { form, FormField, FormRoot, submit, validate } from "@angular/forms/signals"
import { firstValueFrom, Observable, takeUntil } from "rxjs"
import { BrnDialogRef, injectBrnDialogContext } from "@spartan-ng/brain/dialog"
import { HlmAlert, HlmAlertDescription, HlmAlertTitle } from "@spartan-ng/helm/alert"
import { HlmButton } from "@spartan-ng/helm/button"
import {
  HlmDialogDescription,
  HlmDialogFooter,
  HlmDialogHeader,
  HlmDialogTitle
} from "@spartan-ng/helm/dialog"
import {
  HlmField,
  HlmFieldDescription,
  HlmFieldError,
  HlmFieldLabel,
  HlmFieldLegend,
  HlmFieldSet
} from "@spartan-ng/helm/field"
import { HlmInput } from "@spartan-ng/helm/input"
import { HlmSpinner } from "@spartan-ng/helm/spinner"
import { HlmTextarea } from "@spartan-ng/helm/textarea"
import { customerDialogLifecycle } from "@/app/features/customers/presentation/components/customer-editor/customer-dialog-lifecycle"
import { ServiceOrdersStore } from "@/app/features/operations/presentation/state/service-orders.store"
import { OperationsErrorCode } from "@/app/features/operations/domain/errors/operations.error"
import {
  releaseStaffEvidencePreview,
  staffEvidenceAccept,
  staffEvidenceCheck,
  staffEvidenceOversized,
  staffEvidencePreview
} from "../staff-service-evidence"

/**
 * The only two moves an assigned collaborator can make, offered by the state the server supplied.
 * They are not a client-side transition table or a permission claim: the server still validates
 * every attempt (including "not before the programmed date") and the frontend only shows the code
 * it was given.
 */
export type StaffServiceStatusTarget = "EN_PROCESO" | "COMPLETADA"

/** Captured, non-sensitive context of the verified record; nothing is re-read from the store here. */
export interface StaffServiceStatusOrder {
  readonly id: number
  /** The verified owner, used only to fence the response identity of the confirmed write. */
  readonly customerId: number
  readonly code: string
  readonly propertyName: string
  readonly status: string
  readonly statusName: string
}

export interface StaffServiceStatusDialogContext {
  order: StaffServiceStatusOrder
  target: StaffServiceStatusTarget
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  /** Confirmed success: the owner emits one confirmation and the store revalidates the record. */
  onChanged: () => void
  /**
   * The write answered 404. That is a refusal, not proof of absence: the owner keeps the verified
   * record, closes the dialog and forces exactly one read, because only the GET establishes
   * visibility for this caller.
   */
  onNotAvailable: () => void
}

const maxObservation = 250
const missingPhoto = "Adjunta la foto de evidencia para confirmar el cambio de estado."
const oversizedPhoto = "La foto no puede superar los 4096 píxeles por lado. Elige otra imagen."

/**
 * Project-owned copy per failure code. `detail` is the message the transport already validated for
 * this refusal (only `INVALID_DATA` carries one) and is rendered as plain text by the template;
 * when there is none, the code's own sentence stands.
 */
function statusWriteError(
  code: OperationsErrorCode,
  target: StaffServiceStatusTarget,
  detail?: string
): string {
  const move = target === "EN_PROCESO" ? "iniciar el servicio" : "completar el servicio"
  switch (code) {
    case "FORBIDDEN":
      return `No tienes permiso para ${move}.`
    case "INVALID_DATA":
      // A business rule refusal (for example a schedule date in the future) explains itself.
      return (
        detail ||
        "El servidor rechazó el cambio de estado. Revisa el estado actual del servicio antes de reintentar."
      )
    case "CONFLICT":
      return "El servicio cambió o está en conflicto. Consulta su estado antes de reintentar."
    case "UNAUTHENTICATED":
      return "La sesión no está disponible. Vuelve a iniciar sesión."
    case "UNCONFIGURED":
      return "El servicio de órdenes no está disponible en este entorno."
    default:
      return "No se pudo confirmar el cambio. Consulta el estado antes de reintentar; la operación pudo haberse procesado."
  }
}

/**
 * WP11 T4 / S1–S2 confirmation, extended by T3/S2 with the mandatory evidence photo.
 *
 * The dialog names the service (code and property) and the current → desired state, takes the
 * documented optional observation (250 characters, trimmed, blank becomes `null`) and requires one
 * JPEG/PNG photo of at most 5 MB and 4096 pixels per side: starting and completing a service are
 * conditions of the transition, so there is no way to submit without a file. The chosen image is
 * previewed locally, replaced or removed before sending, and travels as the multipart `foto` part of
 * the same request — through the root store's write coordination, never as a separate upload.
 *
 * Nothing is uploaded before the explicit confirmation, no write is retried automatically, nothing
 * is patched optimistically and no cancellation is presented as an undo. Pending state blocks a
 * duplicate submit and every user dismissal; a refusal (missing/invalid evidence, 400 business rule,
 * 403 not assigned, 409, network) keeps the same confirmation, the same draft and the same photo for
 * an explicit retry, with project-owned copy instead of raw backend text. A `404` remains a refusal:
 * the dialog closes and the owner refreshes the read, because the write does not establish whether
 * the service is still visible.
 *
 * The image itself is never rendered as text, logged or persisted: only an object URL preview exists,
 * revoked on replace, removal, cancel, confirmed success, owner replacement and destruction.
 */
@Component({
  selector: "app-staff-service-status-dialog",
  imports: [
    FormField,
    FormRoot,
    HlmAlert,
    HlmAlertDescription,
    HlmAlertTitle,
    HlmButton,
    HlmDialogDescription,
    HlmDialogFooter,
    HlmDialogHeader,
    HlmDialogTitle,
    HlmField,
    HlmFieldDescription,
    HlmFieldError,
    HlmFieldLabel,
    HlmFieldLegend,
    HlmFieldSet,
    HlmInput,
    HlmSpinner,
    HlmTextarea
  ],
  templateUrl: "./staff-service-status-dialog.html"
})
export class StaffServiceStatusDialog {
  readonly context = injectBrnDialogContext<StaffServiceStatusDialogContext>()
  private readonly dialog = inject(BrnDialogRef)
  private readonly destroyRef = inject(DestroyRef)
  private readonly orders = inject(ServiceOrdersStore)
  private readonly photoInput = viewChild<ElementRef<HTMLInputElement>>("photoInput")
  readonly accept = staffEvidenceAccept
  readonly error = signal("")
  readonly evidenceError = signal("")
  /** The chosen file lives only in memory; it is never persisted or re-read from anywhere. */
  readonly evidence = signal<File | null>(null)
  /** Revocable object URL of the local preview, or `null` when this engine cannot build one. */
  readonly preview = signal<string | null>(null)
  readonly checking = signal(false)
  private evidenceGeneration = 0
  readonly model = signal({ observation: "" })
  readonly profile = form(this.model, path => {
    validate(path.observation, ({ value }) =>
      value().trim().length <= maxObservation
        ? undefined
        : {
            kind: "observation",
            message: `La observación admite como máximo ${maxObservation} caracteres.`
          }
    )
  })
  readonly targetName = computed(() =>
    this.context.target === "EN_PROCESO" ? "En proceso" : "Completada"
  )
  readonly title = computed(() =>
    this.context.target === "EN_PROCESO" ? "Iniciar servicio" : "Completar servicio"
  )
  /** Local pending gate: a staged submission already blocks every other action of this dialog. */
  readonly pending = computed(() => this.profile().submitting())
  /** Reading the chosen file locally is not a write, but it must not overlap one either. */
  readonly busy = computed(() => this.pending() || this.checking())
  private readonly lifecycle = customerDialogLifecycle(
    () => this.cancel(),
    () => this.error.set("La sesión no está disponible. Vuelve a iniciar sesión.")
  )

  constructor() {
    // An owner/session/route replacement drops the personal image at once, before the overlay closes,
    // and invalidates any local check still in flight so it cannot acquire a new one afterwards.
    this.context.ownerChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.dropEvidence())
    this.destroyRef.onDestroy(() => {
      this.evidenceGeneration++
      this.evidence.set(null)
      this.releasePreview()
    })
  }

  private current(): boolean {
    return (
      !this.context.owner.destroyed &&
      this.context.current() &&
      this.lifecycle.current() &&
      this.dialog.open
    )
  }

  /** Local selection only: no request exists until the user confirms the transition. */
  async choosePhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null
    const file = input?.files?.[0] ?? null
    // Allows re-picking the same file and never keeps a stale FileList around.
    if (input) input.value = ""
    // A cancelled picker keeps the current draft instead of clearing it.
    if (!file) return
    // Any check still in flight belongs to a previous selection and can no longer decide anything.
    this.evidenceGeneration++
    this.checking.set(false)
    if (this.pending()) return
    const generation = this.evidenceGeneration
    this.evidenceError.set("")
    const checked = staffEvidenceCheck(file)
    if (!checked.ok) {
      this.dropEvidence()
      this.evidenceError.set(checked.message)
      return
    }
    this.checking.set(true)
    const oversized = await staffEvidenceOversized(file)
    // A superseded selection owns the state now; a dismissed overlay, a replaced owner or an expired
    // session must acquire nothing, even while the component is still alive during its close.
    if (generation !== this.evidenceGeneration) return
    this.checking.set(false)
    if (!this.current()) return
    if (oversized) {
      this.dropEvidence()
      this.evidenceError.set(oversizedPhoto)
      return
    }
    this.adoptEvidence(file)
  }

  /** Explicit removal before sending: the previous preview URL is revoked immediately. */
  removePhoto(): void {
    if (this.busy()) return
    this.evidenceError.set("")
    this.dropEvidence()
  }

  save(): Promise<boolean> {
    if (!this.current() || this.busy()) return Promise.resolve(false)
    this.error.set("")
    return submit(this.profile, async () => {
      const observation = this.model().observation.trim()
      // Never dispatch an out-of-bounds body; the form validation already blocks it.
      if (observation.length > maxObservation || !this.current()) return
      const photo = this.evidence()
      if (!photo) {
        // The photo is a condition of both moves, never an optional attachment.
        this.evidenceError.set(missingPhoto)
        this.photoInput()?.nativeElement.focus()
        return
      }
      try {
        const result = await firstValueFrom(
          this.orders
            .changeOrderStatus(
              this.context.order.id,
              {
                // The desired code travels untouched: the transition stays server-owned.
                status: this.context.target,
                observation: observation || null
              },
              photo,
              this.context.order.customerId
            )
            .pipe(
              takeUntil(this.context.ownerChanged$),
              takeUntil(this.lifecycle.cancelled$),
              takeUntilDestroyed(this.destroyRef),
              takeUntilDestroyed(this.context.owner)
            ),
          { defaultValue: undefined }
        )
        if (!this.current() || !result) return
        if (!result.success) {
          if (result.error.code === "NOT_FOUND") {
            // A write 404 means the change was refused — the assignment may have changed. It is not
            // proof of absence: the owner keeps the displayed record and refreshes the read.
            this.dropEvidence()
            this.context.onNotAvailable()
            if (this.current()) this.dialog.close()
            return
          }
          // The draft, the photo and its preview stay for an explicit retry.
          this.error.set(
            statusWriteError(result.error.code, this.context.target, result.error.message)
          )
          return
        }
        // Confirmed success alone: the image is no longer needed on screen.
        this.dropEvidence()
        this.context.onChanged()
        if (this.current()) this.dialog.close()
      } catch {
        if (this.current()) this.error.set(statusWriteError("UNKNOWN", this.context.target))
      }
    })
  }

  cancel(): void {
    if (this.destroyRef.destroyed || this.pending() || !this.dialog.open) return
    // Dismissal stays allowed while the local check runs, and it invalidates that check: the closing
    // overlay must not acquire a preview, a file or a request after the user walked away.
    this.dropEvidence()
    this.dialog.close()
  }

  private adoptEvidence(file: File): void {
    this.releasePreview()
    this.evidence.set(file)
    this.preview.set(staffEvidencePreview(file))
  }

  private dropEvidence(): void {
    this.evidenceGeneration++
    this.checking.set(false)
    this.evidence.set(null)
    this.releasePreview()
  }

  private releasePreview(): void {
    const url = this.preview()
    this.preview.set(null)
    releaseStaffEvidencePreview(url)
  }
}
