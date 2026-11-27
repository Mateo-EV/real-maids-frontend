import { LandingHeader } from "@/app/features/landing/presentation/components/landing-header/landing-header"
import {
  LANDING_CLEANING_TYPES,
  LANDING_CONTACT_HREF,
  LANDING_CONTACT_PHONE,
  LANDING_HOME_SIZES
} from "@/app/features/landing/presentation/landing.content"
import { PublicQuoteHttpSource } from "@/app/features/landing/infrastructure/public-quote/public-quote-http.source"
import { TurnstileChallenge } from "@/app/features/landing/infrastructure/public-quote/turnstile-challenge"
import {
  QUOTE_EMAIL_MAX,
  QUOTE_NAME_MAX,
  quoteCalendarDay,
  quotePhone
} from "@/app/features/landing/infrastructure/public-quote/public-quote.validation"
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import {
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
  QUOTE_SUCCESS_MESSAGE,
  QUOTE_VERIFICATION_EXPIRED,
  QUOTE_VERIFICATION_FAILED,
  QUOTE_VERIFICATION_REQUIRED,
  QUOTE_VERIFICATION_UNAVAILABLE,
  quoteFailureMessage
} from "./quote-messages"

interface QuoteModel {
  zip: string
  cleaningType: string
  homeSize: string
  preferredDay: string
  name: string
  phone: string
  email: string
}

type QuoteStatus = "idle" | "pending" | "success" | "error"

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
  readonly cleaningTypes = LANDING_CLEANING_TYPES
  readonly homeSizes = LANDING_HOME_SIZES

  private readonly quote = inject(PublicQuoteHttpSource)
  private readonly destroyRef = inject(DestroyRef)
  readonly challenge = inject(TurnstileChallenge)
  private readonly turnstileHost = viewChild.required<ElementRef<HTMLElement>>("turnstileHost")

  readonly quoteModel = signal<QuoteModel>({
    zip: "",
    cleaningType: "",
    homeSize: "",
    preferredDay: "",
    name: "",
    phone: "",
    email: ""
  })

  readonly quoteForm = form(this.quoteModel, path => {
    required(path.zip, { message: "Enter your ZIP code." })
    pattern(path.zip, /^[0-9]{5}$/, { message: "ZIP codes have 5 digits." })
    required(path.cleaningType, { message: "Choose a cleaning type." })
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
  readonly pending = computed(() => this.quoteForm().submitting() || this.status() === "pending")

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
  }

  submitQuote(): Promise<boolean> {
    if (this.destroyRef.destroyed || this.quoteForm().submitting() || this.status() === "pending")
      return Promise.resolve(false)
    this.status.set("idle")
    this.message.set("")

    return submitForm(this.quoteForm, async () => {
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
      // The transport maps the public labels to the documented codes and validates the body.
      const result = await firstValueFrom(
        this.quote
          .submit({ ...this.quoteModel(), turnstileToken: token })
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: undefined }
      )
      if (this.destroyRef.destroyed || !result) return

      // A token is single use, so every attempt reacquires one before a further submit is possible.
      this.challenge.reset()

      if (result.success) {
        this.status.set("success")
        this.message.set(QUOTE_SUCCESS_MESSAGE)
        return
      }
      this.fail(quoteFailureMessage(result.error))
    })
  }

  private fail(message: string): void {
    this.status.set("error")
    this.message.set(message)
  }
}
