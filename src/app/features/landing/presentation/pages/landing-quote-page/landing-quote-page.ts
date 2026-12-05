import { isPlatformBrowser } from "@angular/common"
import { LandingHeader } from "@/app/features/landing/presentation/components/landing-header/landing-header"
import {
  LANDING_CONTACT_HREF,
  LANDING_CONTACT_PHONE,
  LANDING_HOME_SIZES
} from "@/app/features/landing/presentation/landing.content"
import { PublicQuoteHttpSource } from "@/app/features/landing/infrastructure/public-quote/public-quote-http.source"
import { PublicQuoteServiceType } from "@/app/features/landing/infrastructure/public-quote/public-quote-service-types"
import { PublicQuoteServiceTypesHttpSource } from "@/app/features/landing/infrastructure/public-quote/public-quote-service-types.source"
import { TurnstileChallenge } from "@/app/features/landing/infrastructure/public-quote/turnstile-challenge"
import { PUBLIC_QUOTE_THANKS_PATH } from "@/app/features/landing/presentation/routing/public-site"
import { confirmedServiceTypeLabel } from "@/app/shared/i18n/service-type-label"
import {
  QUOTE_EMAIL_MAX,
  QUOTE_NAME_MAX,
  quoteCalendarDay,
  quotePhone,
  quoteServiceTypeId
} from "@/app/features/landing/infrastructure/public-quote/public-quote.validation"
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  PLATFORM_ID,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { Router } from "@angular/router"
import {
  disabled,
  email,
  form,
  FormField,
  pattern,
  required,
  submit as submitForm,
  validate
} from "@angular/forms/signals"
import { firstValueFrom } from "rxjs"
import {
  QUOTE_SERVICE_PICK_UNAVAILABLE,
  QUOTE_SERVICE_TYPES_ERROR,
  QUOTE_SERVICE_TYPES_EMPTY,
  QUOTE_SERVICE_TYPES_LOADING,
  QUOTE_SERVICE_TYPES_NOT_VERIFIED,
  QUOTE_SUCCESS_MESSAGE,
  QUOTE_VERIFICATION_EXPIRED,
  QUOTE_VERIFICATION_FAILED,
  QUOTE_VERIFICATION_REQUIRED,
  QUOTE_VERIFICATION_UNAVAILABLE,
  quoteFailureMessage
} from "./quote-messages"

interface QuoteModel {
  zip: string
  /** The selected catalogue row, held as the `<select>` value and resolved to an id at dispatch. */
  serviceTypeId: string
  homeSize: string
  preferredDay: string
  name: string
  phone: string
  email: string
}

type QuoteStatus = "idle" | "pending" | "success" | "error"

/**
 * State of the public service-type catalogue.
 *
 * `ready` means the visible list came from a verified server read. `error` keeps the last verified
 * options on screen so the draft keeps its context, but nothing is dispatchable until a read
 * verifies the list again — the visitor retries the read, never the capture.
 */
type QuoteCatalogStatus = "loading" | "ready" | "error"

@Component({
  imports: [FormField, LandingHeader],
  selector: "app-landing-quote-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TurnstileChallenge],
  styles: `
    :host {
      display: block;
    }
  `,
  templateUrl: "./landing-quote-page.html"
})
export class LandingQuotePage {
  readonly contactPhone = LANDING_CONTACT_PHONE
  readonly contactHref = LANDING_CONTACT_HREF
  readonly homeSizes = LANDING_HOME_SIZES
  readonly serviceTypesLoading = QUOTE_SERVICE_TYPES_LOADING
  readonly serviceTypesError = QUOTE_SERVICE_TYPES_ERROR
  readonly serviceTypesEmpty = QUOTE_SERVICE_TYPES_EMPTY
  readonly servicePickUnavailable = QUOTE_SERVICE_PICK_UNAVAILABLE

  private readonly quote = inject(PublicQuoteHttpSource)
  private readonly serviceTypeCatalog = inject(PublicQuoteServiceTypesHttpSource)
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  readonly challenge = inject(TurnstileChallenge)
  private readonly turnstileHost = viewChild.required<ElementRef<HTMLElement>>("turnstileHost")

  readonly quoteModel = signal<QuoteModel>({
    zip: "",
    serviceTypeId: "",
    homeSize: "",
    preferredDay: "",
    name: "",
    phone: "",
    email: ""
  })

  /** Only the verified server list is offered; there is no local fallback list. */
  readonly serviceTypes = signal<readonly PublicQuoteServiceType[]>([])
  readonly catalogStatus = signal<QuoteCatalogStatus>("loading")
  readonly catalogReady = computed(() => this.catalogStatus() === "ready")
  /**
   * The choices the English-only landing can actually offer: the supplied id with the shared
   * bilingual label of that same service type.
   *
   * The site is authored in English, so a supplied name this presentation contract does not know is
   * dropped instead of showing Spanish copy (or a literal backend label) to an English visitor. The
   * raw verified answer stays untouched in `serviceTypes`, so ids and the supplied order are
   * preserved and nothing is rewritten in the read.
   */
  readonly serviceTypeOptions = computed<readonly { id: number; label: string }[]>(() =>
    this.serviceTypes().flatMap(type => {
      const label = confirmedServiceTypeLabel(type.name, "en")
      return label ? [{ id: type.id, label }] : []
    })
  )
  readonly catalogEmpty = computed(
    () => this.catalogReady() && this.serviceTypeOptions().length === 0
  )

  /**
   * The chosen id is no longer part of the verified list (a reload can remove a service).
   *
   * The draft keeps the value on purpose; nothing is rewritten or silently cleared, and dispatch
   * refuses it until the visitor picks an available service.
   */
  readonly selectionMissing = computed(() => {
    if (!this.catalogReady()) return false
    const chosen = quoteServiceTypeId(this.quoteModel().serviceTypeId)
    return chosen !== null && !this.serviceTypeOptions().some(type => type.id === chosen)
  })

  readonly quoteForm = form(this.quoteModel, path => {
    required(path.zip, { message: "Enter your ZIP code." })
    pattern(path.zip, /^[0-9]{5}$/, { message: "ZIP codes have 5 digits." })
    required(path.serviceTypeId, { message: "Choose a service." })
    // A service can only be chosen from the verified list: while it is loading, failed or empty the
    // control is disabled and the capture is refused before any dispatch.
    disabled(path.serviceTypeId, () => !this.catalogReady() || this.catalogEmpty())
    required(path.homeSize, { message: "Choose your home size." })
    required(path.preferredDay, { message: "Choose a preferred day." })
    validate(path.preferredDay, ({ value }) =>
      quoteCalendarDay(value())
        ? undefined
        : { kind: "invalidDay", message: "Choose a real calendar date." }
    )
    validate(path.name, ({ value }) => {
      const name = value().trim()
      return !name
        ? { kind: "required", message: "Enter your name." }
        : name.length > QUOTE_NAME_MAX
          ? { kind: "maxLength", message: `Use at most ${QUOTE_NAME_MAX} characters.` }
          : undefined
    })
    validate(path.phone, ({ value }) =>
      quotePhone(value())
        ? undefined
        : { kind: "invalidPhone", message: "Enter a valid phone number." }
    )
    validate(path.email, ({ value }) => {
      const address = value().trim()
      return !address
        ? { kind: "required", message: "Enter your email." }
        : address.length > QUOTE_EMAIL_MAX
          ? { kind: "maxLength", message: `Use at most ${QUOTE_EMAIL_MAX} characters.` }
          : undefined
    })
    email(path.email, { message: "Enter a valid email." })
  })

  readonly status = signal<QuoteStatus>("idle")
  readonly message = signal("")
  /**
   * The server refused the capture (`400`) as invalid.
   *
   * The documented cause can be a service type that is no longer web-visible, so the page offers the
   * visitor the read that would actually fix the choice. Nothing refreshes on its own and the raw
   * backend reason never reaches the visitor.
   */
  readonly offerCatalogRefresh = signal(false)
  /**
   * The request was accepted by this page instance.
   *
   * It is set once and never cleared: an accepted submission is spent, so the form can only offer
   * the confirmation page from then on and no gesture on this page can post the request again.
   */
  readonly accepted = signal(false)
  readonly confirmationHref = `/${PUBLIC_QUOTE_THANKS_PATH}`
  readonly pending = computed(() => this.quoteForm().submitting() || this.status() === "pending")
  /** The button reflects the accepted contract: nothing is sent without a verified list. */
  readonly submitDisabled = computed(
    () => this.pending() || this.accepted() || !this.catalogReady() || this.catalogEmpty()
  )

  /** Fail-closed feedback when the challenge cannot run: nothing is sent without verification. */
  readonly verificationMessage = computed(() => {
    switch (this.challenge.status()) {
      case "unconfigured":
        return QUOTE_VERIFICATION_UNAVAILABLE
      case "error":
        return QUOTE_VERIFICATION_FAILED
      case "expired":
        return QUOTE_VERIFICATION_EXPIRED
      default:
        return ""
    }
  })

  constructor() {
    // Explicit rendering after hydration: nothing runs during SSR or the initial prerender.
    afterNextRender(() => this.challenge.mount(this.turnstileHost().nativeElement))
    this.destroyRef.onDestroy(() => this.challenge.destroy())
    // Browser only, and never a shared auth/store read: the server platform and the prerender
    // dispatch no request at all, so the prerendered markup is the loading state.
    if (this.browser) this.loadServiceTypes()
  }

  /** User-only retry: reloads the catalogue, never the capture and never automatically. */
  reloadServiceTypes(): void {
    this.loadServiceTypes()
  }

  submitQuote(): Promise<boolean> {
    if (
      this.destroyRef.destroyed ||
      this.accepted() ||
      this.quoteForm().submitting() ||
      this.status() === "pending"
    )
      return Promise.resolve(false)
    this.status.set("idle")
    this.message.set("")
    this.offerCatalogRefresh.set(false)

    return submitForm(this.quoteForm, async () => {
      // A selection is only dispatchable when a verified read produced the list it belongs to.
      if (!this.catalogReady()) return this.fail(QUOTE_SERVICE_TYPES_NOT_VERIFIED)
      const serviceTypeId = quoteServiceTypeId(this.quoteModel().serviceTypeId)
      if (!serviceTypeId || !this.serviceTypeOptions().some(type => type.id === serviceTypeId))
        return this.fail(QUOTE_SERVICE_PICK_UNAVAILABLE)

      if (this.challenge.status() === "unconfigured")
        return this.fail(QUOTE_VERIFICATION_UNAVAILABLE)

      const token = this.challenge.token()
      if (!token) {
        this.fail(QUOTE_VERIFICATION_REQUIRED)
        // The visitor can only continue with a fresh challenge; the request itself is not retried.
        this.challenge.reset()
        return
      }
      if (this.challenge.status() === "error") return this.fail(QUOTE_VERIFICATION_FAILED)

      this.status.set("pending")
      // The transport validates the body; the id travels as the exact number the catalogue gave.
      const result = await firstValueFrom(
        this.quote
          .submit({ ...this.quoteModel(), serviceTypeId, turnstileToken: token })
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined }
      )
      if (this.destroyRef.destroyed || !result) return

      // A token is single use, so every attempt reacquires one before a further submit is possible.
      this.challenge.reset()

      if (result.success) {
        this.accepted.set(true)
        this.status.set("success")
        this.message.set(QUOTE_SUCCESS_MESSAGE)
        this.goToConfirmation()
        return
      }
      if (result.error === "INVALID") this.offerCatalogRefresh.set(true)
      this.fail(quoteFailureMessage(result.error))
    })
  }

  /**
   * One catalogue read: replaced, never accumulated.
   *
   * The subscription is owned by the page, so destroying it cancels the pending read. There is no
   * polling and no automatic re-read: only the visitor's explicit retry asks again.
   */
  private loadServiceTypes(): void {
    if (this.destroyRef.destroyed || !this.browser) return
    this.catalogStatus.set("loading")
    this.serviceTypeCatalog
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (this.destroyRef.destroyed) return
        if (!result.success) {
          this.catalogStatus.set("error")
          return
        }
        this.serviceTypes.set(result.data)
        this.catalogStatus.set("ready")
        // A verified read is exactly what the refusal asked for; the offer disappears with it.
        this.offerCatalogRefresh.set(false)
      })
  }

  private fail(message: string): void {
    this.status.set("error")
    this.message.set(message)
  }

  /**
   * Leaves the submitted form behind exactly once.
   *
   * The navigation replaces the current history entry, so going back does not return to a form that
   * was already sent. It is attempted once per page instance: if the router rejects it, the accepted
   * block on this page offers the same confirmation page as a plain link, `accepted()` keeps the
   * form spent and the POST is never repeated.
   */
  private goToConfirmation(): void {
    if (this.confirmationRequested) return
    this.confirmationRequested = true

    void this.router
      .navigateByUrl(this.confirmationHref, { replaceUrl: true })
      .catch(() => undefined)
  }

  private confirmationRequested = false
}
