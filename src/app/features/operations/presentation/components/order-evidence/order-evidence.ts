import { isPlatformBrowser } from "@angular/common"
import { Component, DestroyRef, inject, input, PLATFORM_ID, signal } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { firstValueFrom, Subject, takeUntil } from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import {
  GetOrderEvidenceImageUseCase,
  ListOrderEvidenceUseCase
} from "../../../application/use-cases/order-evidence.use-cases"
import {
  OrderEvidenceKind,
  OrderEvidenceSummary
} from "../../../domain/entities/order-evidence.entity"
import {
  operationsOrderEvidenceMessage,
  OperationsOrderEvidenceMessageKey,
  orderEvidenceImageErrorKey,
  orderEvidenceListErrorKey
} from "../../i18n/operations-order-evidence.messages"
import { createEvidencePreview, releaseEvidencePreview } from "./order-evidence-preview"

type ImageStatus = "idle" | "loading" | "ready" | "error"
interface ImageState {
  readonly status: ImageStatus
  readonly url: string | null
  /** Project copy key, resolved where it is rendered so a locale change re-renders it. */
  readonly errorKey: OperationsOrderEvidenceMessageKey | null
}
const idle = (): ImageState => ({ status: "idle", url: null, errorKey: null })
const KINDS: readonly OrderEvidenceKind[] = ["INICIO", "FIN"]

/**
 * T4/S1/S3 — private evidence viewer of the verified order detail.
 *
 * Audience is the operator one (`ORDEN_LEER`, `ADMINISTRADOR`/`ADMINISTRATIVO`); assigned field staff
 * and portal customers are refused by the server, so nothing here is an ACL or a permission inference.
 *
 * Reads: nothing until the operator opens the evidence disclosure; then one metadata list, and the bytes
 * of one stage only after a further explicit open action. There is no polling, no cache and no TTL:
 * a retry is a real read, and a `403` is authoritative — it drops everything the server refused instead
 * of presenting it as stale data. A `404` on the bytes is reported, never turned into an invented photo.
 *
 * Sensitivity: bytes reach the DOM only as a local object URL created from the authorized blob. No bare
 * `<img src>` to the protected endpoint, no public or signed link, no filename, storage path or
 * checksum, and no property access instruction or door code enters this view. A pending completion is
 * fenced on denial, on collapse and on destruction, and the URL is revoked on close, replacement and
 * destroy.
 *
 * Lifetime: the page remounts this panel per route owner and per session generation, so destroy is the
 * owner/session/route replacement fence; `DestroyRef` also closes the in-flight reads.
 *
 * Copy: authored text resolves through the flow-owned `operations-order-evidence` catalog and the
 * `LocaleScope` the admin shell installs (T7/S1). Supplied stage/uploader/UTC values stay literal, and
 * stored failures are kept as keys so a confirmed locale change re-renders them without a new read.
 */
@Component({
  selector: "app-order-evidence",
  imports: [HlmAlertImports, HlmBadgeImports, HlmButtonImports, HlmEmptyImports, HlmSpinnerImports],
  templateUrl: "./order-evidence.html"
})
export class OrderEvidence {
  private readonly destroyRef = inject(DestroyRef)
  private readonly i18n = inject(LocaleScope)
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly listUseCase = inject(ListOrderEvidenceUseCase)
  private readonly imageUseCase = inject(GetOrderEvidenceImageUseCase)
  /** The verified owner whose evidence is being read; supplied by the page's keyed view. */
  readonly orderId = input.required<number>()
  /** Mirrors the native disclosure: closed means no content, no previews and no read. */
  readonly opened = signal(false)
  readonly loading = signal(false)
  readonly verified = signal(false)
  readonly denied = signal(false)
  readonly errorKey = signal<OperationsOrderEvidenceMessageKey | null>(null)
  readonly items = signal<readonly OrderEvidenceSummary[]>([])
  readonly images = signal<Readonly<Record<OrderEvidenceKind, ImageState>>>({
    INICIO: idle(),
    FIN: idle()
  })
  private generation = 0
  private readonly cancelled = new Subject<void>()

  /** Authored copy of this panel in the locale of the scope this panel inherits. */
  t(key: OperationsOrderEvidenceMessageKey, params?: MessageParams): string {
    return operationsOrderEvidenceMessage(this.i18n.language(), key, params)
  }

  constructor() {
    this.destroyRef.onDestroy(() => {
      // Fence every completion first, then drop the previews: nothing may be acquired or kept after
      // the panel is gone.
      this.opened.set(false)
      this.stop()
    })
  }

  /** Native disclosure: opening reads, collapsing drops the refused/verified payload and previews. */
  toggle(details: HTMLDetailsElement): void {
    if (this.destroyRef.destroyed) return
    if (!details.open) {
      this.opened.set(false)
      this.stop()
      return
    }
    this.opened.set(true)
    this.load()
  }

  /** Explicit retry. Reads only, never a write, and never an automatic loop. */
  load(): void {
    if (!this.browser || !this.opened() || this.destroyRef.destroyed || this.loading()) return
    const generation = this.generation
    const id = this.orderId()
    this.loading.set(true)
    void firstValueFrom(
      this.listUseCase
        .execute(id)
        .pipe(takeUntil(this.cancelled), takeUntilDestroyed(this.destroyRef)),
      { defaultValue: undefined }
    )
      .then(result => {
        if (!this.current(generation, id) || !result) return
        this.loading.set(false)
        if (result.success) {
          this.items.set(result.data)
          this.verified.set(true)
          this.denied.set(false)
          this.errorKey.set(null)
          return
        }
        if (result.error.code === "FORBIDDEN") {
          this.deny()
          return
        }
        // A latched denial is the primary fact: a later transient failure cannot turn it into
        // staleness, and only a successful authorized read clears it.
        if (this.denied()) return
        this.errorKey.set(orderEvidenceListErrorKey(result.error.code))
      })
      .catch(() => {
        if (!this.current(generation, id)) return
        this.loading.set(false)
        if (!this.denied()) this.errorKey.set(orderEvidenceListErrorKey("UNKNOWN"))
      })
  }

  /** Explicit open/close of one stage. Repeated calls while loading are ignored, never queued. */
  toggleImage(kind: OrderEvidenceKind): void {
    if (!this.browser || !this.opened() || this.destroyRef.destroyed || this.denied()) return
    const state = this.images()[kind]
    if (state.status === "loading") return
    if (state.status === "ready") {
      this.release(kind)
      return
    }
    this.open(kind)
  }

  imageState(kind: OrderEvidenceKind): ImageState {
    return this.images()[kind]
  }

  kindLabel(kind: OrderEvidenceKind): string {
    return this.t(kind === "INICIO" ? "photo.start" : "photo.end")
  }

  /**
   * Supplied uploader name, or the documented absence.
   *
   * The backend may resolve a name that is null (unknown account) or blank/whitespace-only; both are
   * absences at presentation, never an empty field. A nonblank name is printed verbatim: this only
   * classifies absence, it never rewrites the supplied value.
   */
  uploaderName(value: string | null): string {
    return value === null || !value.trim() ? this.t("field.unregistered") : value
  }

  /** Stage name used inside the authored accessible photo labels, never the badge text. */
  kindName(kind: OrderEvidenceKind): string {
    return this.t(kind === "INICIO" ? "photo.startName" : "photo.endName")
  }

  /** Visible action text of the explicit photo open/close. */
  photoActionText(kind: OrderEvidenceKind): string {
    return this.t(this.imageState(kind).status === "ready" ? "photo.hide" : "photo.show")
  }

  /** Accessible name of that same action, naming the stage that was supplied. */
  photoActionLabel(kind: OrderEvidenceKind): string {
    const kindName = this.kindName(kind)
    return this.imageState(kind).status === "ready"
      ? this.t("photo.hideLabel", { kind: kindName })
      : this.t("photo.showLabel", { kind: kindName })
  }

  /** Resolved photo failure of one stage, or an empty string when it did not fail. */
  photoErrorText(kind: OrderEvidenceKind): string {
    const key = this.imageState(kind).errorKey
    return key ? this.t(key) : ""
  }

  private open(kind: OrderEvidenceKind): void {
    const generation = this.generation
    const id = this.orderId()
    this.release(kind)
    this.setImage(kind, { status: "loading", url: null, errorKey: null })
    void firstValueFrom(
      this.imageUseCase
        .execute(id, kind)
        .pipe(takeUntil(this.cancelled), takeUntilDestroyed(this.destroyRef)),
      { defaultValue: undefined }
    )
      .then(result => {
        if (!this.current(generation, id) || !result) return
        if (result.success) {
          const url = createEvidencePreview(result.data.bytes)
          if (!this.current(generation, id)) {
            releaseEvidencePreview(url)
            return
          }
          if (!url) {
            this.setImage(kind, {
              status: "error",
              url: null,
              errorKey: "error.photoPreview"
            })
            return
          }
          this.setImage(kind, { status: "ready", url, errorKey: null })
          return
        }
        if (result.error.code === "FORBIDDEN") {
          this.deny()
          return
        }
        this.setImage(kind, {
          status: "error",
          url: null,
          errorKey: orderEvidenceImageErrorKey(result.error.code)
        })
      })
      .catch(() => {
        if (!this.current(generation, id)) return
        this.setImage(kind, {
          status: "error",
          url: null,
          errorKey: "error.photoUnexpected"
        })
      })
  }

  private deny(): void {
    // A denial is authoritative: fence pending completions, drop the refused payload and every
    // preview, and keep the panel in the permission state until a read succeeds.
    this.generation++
    this.cancelled.next()
    this.loading.set(false)
    this.releaseAll()
    this.items.set([])
    this.verified.set(false)
    this.errorKey.set(null)
    this.denied.set(true)
  }

  /** Collapse/destroy: fence completions and drop every preview and every refused payload. */
  private stop(): void {
    this.generation++
    this.cancelled.next()
    this.loading.set(false)
    this.releaseAll()
    this.items.set([])
    this.verified.set(false)
    this.errorKey.set(null)
    this.denied.set(false)
  }

  private current(generation: number, id: number): boolean {
    return !this.destroyRef.destroyed && generation === this.generation && id === this.orderId()
  }

  private release(kind: OrderEvidenceKind): void {
    const state = this.images()[kind]
    if (state.url) releaseEvidencePreview(state.url)
    if (state.status !== "idle") this.setImage(kind, idle())
  }

  private releaseAll(): void {
    for (const kind of KINDS) this.release(kind)
  }

  private setImage(kind: OrderEvidenceKind, state: ImageState): void {
    this.images.update(current => ({ ...current, [kind]: state }))
  }
}
