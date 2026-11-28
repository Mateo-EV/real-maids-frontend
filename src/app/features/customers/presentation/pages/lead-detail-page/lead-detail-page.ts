import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Dialog } from "@angular/cdk/dialog"
import { LeadConversionDialog } from "../../components/lead-conversion-dialog/lead-conversion-dialog"
import { ActivatedRoute, RouterLink } from "@angular/router"
import { distinctUntilChanged, EMPTY, map, startWith, Subject, switchMap } from "rxjs"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { BadgeTone } from "@/app/shared/ui/badge-tone.directive"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { CustomerAcquisitionStore } from "../../state/customer-acquisition.store"
import { crmCatalogPageContext } from "../../navigation/crm-catalog-page-context"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { LeadEditor } from "../../components/lead-editor/lead-editor"
import { LeadFollowUps } from "../../components/lead-follow-ups/lead-follow-ups"
import { CrmNotes } from "@/app/features/communications/presentation/components/crm-notes/crm-notes"
import { CrmEmails } from "@/app/features/communications/presentation/components/crm-emails/crm-emails"

/**
 * Presentation labels of the closed home-size wire codes the public form captures. The label reads
 * the same square-foot range the code names: never bedrooms, never an invented measurement. An
 * unknown code is printed literally instead of being guessed.
 */
const HOME_SIZE_LABELS: Record<string, string> = {
  UNDER_1000_SQFT: "Menos de 1.000 pies cuadrados",
  BETWEEN_1000_AND_2000_SQFT: "Entre 1.000 y 2.000 pies cuadrados",
  BETWEEN_2000_AND_3000_SQFT: "Entre 2.000 y 3.000 pies cuadrados",
  OVER_3000_SQFT: "Más de 3.000 pies cuadrados"
}
function homeSizeLabel(code: string | null): string | null {
  return code === null ? null : (HOME_SIZE_LABELS[code] ?? code)
}

@Component({
  selector: "app-lead-detail-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    CatalogFrame,
    HlmButtonImports,
    HlmAlertImports,
    HlmSpinnerImports,
    HlmBadgeImports,
    BadgeTone,
    LeadFollowUps,
    CrmNotes,
    CrmEmails
  ],
  templateUrl: "./lead-detail-page.html"
})
export class LeadDetailPage {
  private readonly route = inject(ActivatedRoute)
  private readonly destroyRef = inject(DestroyRef)
  private readonly acquisition = inject(CustomerAcquisitionStore)
  private readonly dialogs = inject(HlmDialogService)
  private readonly overlays = inject(Dialog)
  readonly convertedCustomerId = signal<number | null>(null)
  private readonly toast = inject(HotToastService)
  private dialog: BrnDialogRef | undefined
  private readonly ownerChanged = new Subject<void>()
  readonly ownerChanged$ = this.ownerChanged.asObservable()
  private ownerRevision = 0
  readonly followUpsOpen = signal(false)
  private readonly followUpsPanel = viewChild(LeadFollowUps)
  private readonly followUpsDisclosure =
    viewChild<ElementRef<HTMLDetailsElement>>("followUpsDisclosure")
  private readonly scope = createSessionReadScope(() => {
    this.convertedCustomerId.set(null)
    this.followUpsOpen.set(false)
    this.followUpsPanel()?.stop()
    this.dialog?.close()
  })
  readonly followUpsCurrent = () =>
    !this.destroyRef.destroyed &&
    this.followUpsOpen() &&
    !this.dialog?.open &&
    !!this.followUpsDisclosure()?.nativeElement.open &&
    this.lead()?.id === this.id() &&
    this.scope.check()
  readonly writing = this.acquisition.writing
  readonly id = signal<number | null>(null)
  private readonly params = signal(this.route.snapshot.queryParamMap)
  readonly backContext = computed(() => crmCatalogPageContext(this.params()))
  private readonly selection = computed(() =>
    this.id() === null ? undefined : this.acquisition.selectLead(this.id()!)
  )
  readonly detail = computed(() => this.selection()?.())
  /**
   * The adapter's typed absence, distinct from a transient failure: repeating the same `GET` cannot
   * produce the record, so this state is definitive and offers no retry.
   */
  readonly notFound = computed(() => this.detail()?.error?.code === "LEAD_NOT_FOUND")
  readonly lead = computed(() => {
    const entry = this.detail()
    return entry?.loaded && entry.data?.id === this.id() ? entry.data : undefined
  })
  private readonly retries = new Subject<boolean>()
  readonly profile = computed(() => {
    const lead = this.lead()
    return lead
      ? [
          ["ID", lead.id],
          ["Correo", lead.email],
          ["Teléfono", lead.phone],
          ["Origen (ID)", lead.originId],
          ["Etapa (ID)", lead.stageId],
          ["Dirección de referencia", lead.referenceAddress],
          ["Registro (UTC)", lead.registeredAt.toISOString()],
          ["Registrado por (ID)", lead.registeredByUserId]
        ]
      : []
  })
  /**
   * Detail-only capture: the four documented values as their own labelled fields. Every value is
   * supplied by the server or null, and the preferred day stays the literal calendar string.
   */
  readonly webQuote = computed(() => {
    const capture = this.lead()?.webQuote
    return capture
      ? [
          ["Tipo de servicio", capture.serviceTypeName],
          ["Código postal", capture.postalCode],
          ["Tamaño del hogar", homeSizeLabel(capture.homeSize)],
          ["Día preferido", capture.preferredDay]
        ]
      : []
  })
  readonly errorMessage = computed(() => {
    switch (this.detail()?.error?.code) {
      case "LEAD_NOT_FOUND":
      case "NOT_FOUND":
        return "No se encontró el prospecto."
      case "FORBIDDEN":
        return "No tienes permiso para consultar este prospecto."
      case "UNAUTHENTICATED":
        return "La sesión no está disponible. Vuelve a iniciar sesión."
      case "UNCONFIGURED":
        return "El servicio de prospectos no está disponible en este entorno."
      default:
        return "No se pudo cargar el prospecto. Inténtalo de nuevo."
    }
  })

  constructor() {
    this.destroyRef.onDestroy(() => this.dialog?.close())
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.params.set(params))
    this.route.paramMap
      .pipe(
        map(params => {
          const text = params.get("id") ?? "",
            id = Number(text)
          return /^\d+$/.test(text) && Number.isSafeInteger(id) && id > 0 && id <= 2147483647
            ? id
            : null
        }),
        distinctUntilChanged(),
        switchMap(id => {
          // Cancel the captured editor before selecting any replacement owner's data.
          this.ownerRevision++
          this.convertedCustomerId.set(null)
          this.ownerChanged.next()
          this.followUpsOpen.set(false)
          this.dialog?.close()
          this.id.set(id)
          // Route replacement releases the old observer; root state owns TTL/session/SSR fencing.
          return id === null || !this.scope.check()
            ? EMPTY
            : this.retries.pipe(
                startWith(false),
                switchMap(force => this.acquisition.observeLead(id, force))
              )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  edit(): void {
    const lead = this.lead()
    if (
      !lead ||
      lead.id !== this.id() ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writing() ||
      this.dialog?.open
    )
      return
    const generation = this.scope.generation(),
      revision = this.ownerRevision
    const current = () =>
      !this.destroyRef.destroyed &&
      revision === this.ownerRevision &&
      this.id() === lead.id &&
      this.scope.check() &&
      generation === this.scope.generation() &&
      !!this.dialog?.open
    this.dialog = this.dialogs.open(LeadEditor, {
      context: {
        lead,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged.asObservable(),
        current,
        onSaved: () => {
          if (current()) this.toast.success("Prospecto actualizado correctamente.")
          // Existing root observers revalidate detail and active inboxes; do not reload twice.
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-2xl"
    })
  }

  convert(): void {
    const lead = this.lead()
    if (
      !lead ||
      lead.id !== this.id() ||
      !this.scope.check() ||
      this.destroyRef.destroyed ||
      this.writing() ||
      this.dialog?.open ||
      this.overlays.openDialogs.length
    )
      return
    const leadId = lead.id,
      generation = this.scope.generation(),
      revision = this.ownerRevision
    const current = () =>
      !this.destroyRef.destroyed &&
      revision === this.ownerRevision &&
      this.id() === leadId &&
      this.scope.check() &&
      generation === this.scope.generation() &&
      !!this.dialog?.open
    this.dialog = this.dialogs.open(LeadConversionDialog, {
      context: {
        leadId,
        name: lead.name,
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged$,
        current,
        onConfirmed: (customerId: number, accountCreated: boolean) => {
          if (!current()) return
          this.toast.success(
            accountCreated
              ? "Conversión confirmada. La cuenta del portal se creó para el cliente."
              : "Conversión confirmada."
          )
          if (current()) this.convertedCustomerId.set(customerId)
          // Root observers own invalidation/refetches. No copied profile or optimistic flag.
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg"
    })
  }

  toggleFollowUps(ownerId: number, event: Event): void {
    const target = event.target as HTMLDetailsElement
    if (
      this.destroyRef.destroyed ||
      ownerId !== this.id() ||
      this.lead()?.id !== ownerId ||
      target !== this.followUpsDisclosure()?.nativeElement ||
      !target.isConnected ||
      !this.scope.check()
    )
      return
    if (!target.open) this.followUpsPanel()?.stop()
    this.followUpsOpen.set(target.open)
  }

  retry(): void {
    if (
      !this.destroyRef.destroyed &&
      this.id() !== null &&
      !this.detail()?.loading &&
      !this.detail()?.refreshing
    )
      this.retries.next(true)
  }
}
