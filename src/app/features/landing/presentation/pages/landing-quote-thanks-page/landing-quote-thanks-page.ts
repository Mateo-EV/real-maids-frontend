import { LandingHeader } from "@/app/features/landing/presentation/components/landing-header/landing-header"
import {
  LANDING_CONTACT_HREF,
  LANDING_CONTACT_PHONE
} from "@/app/features/landing/presentation/landing.content"
import { ChangeDetectionStrategy, Component } from "@angular/core"

/**
 * Confirmation page of the public quote form (T5/S3, D8).
 *
 * The accepted submission navigates here instead of leaving a sent form on screen, replacing the
 * history entry so going back does not return to it. This is a plain static public document: it has
 * no form, no submitted values and no read of its own, it never retries the request, and it stays
 * truthful when someone opens it directly, so it can be prerendered without knowing anything about
 * a visit. It confirms receipt only — never a lead, a customer, a price, a quote or availability.
 */
@Component({
  imports: [LandingHeader],
  selector: "app-landing-quote-thanks-page",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  templateUrl: "./landing-quote-thanks-page.html"
})
export class LandingQuoteThanksPage {
  readonly homeHref = "/"
  readonly contactPhone = LANDING_CONTACT_PHONE
  readonly contactHref = LANDING_CONTACT_HREF
}
