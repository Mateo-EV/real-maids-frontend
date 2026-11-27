import { PublicQuoteFailure } from "@/app/features/landing/infrastructure/public-quote/public-quote-error"

/**
 * Public-site copy for the quote submission.
 *
 * The accepted answer only means "request received": it never states that a lead, a customer or a
 * quote exists, and it never echoes backend text, identifiers or the submitted email, because the
 * endpoint deliberately hides whether that email is already known.
 */
export const QUOTE_SUCCESS_MESSAGE =
  "Thanks! Your request was received. Our team will review it and follow up with your estimate."

export const QUOTE_VERIFICATION_REQUIRED =
  "Please complete the verification challenge so we can send your request."

export const QUOTE_VERIFICATION_UNAVAILABLE =
  "Verification is not available right now, so we cannot send your request. Please call us instead."

export const QUOTE_VERIFICATION_FAILED =
  "The verification challenge could not be loaded. Reload the page to try again."

export const QUOTE_VERIFICATION_EXPIRED =
  "Your verification expired. Complete the challenge again to send your request."

export const QUOTE_REVIEW_MESSAGE = "Please review your details and try again."

export function quoteFailureMessage(failure: PublicQuoteFailure): string {
  switch (failure) {
    case "VALIDATION":
      return QUOTE_REVIEW_MESSAGE
    case "INVALID":
      return "We couldn't accept this request. Check your details and the verification, then try again."
    case "UNAVAILABLE":
      return "The quote form is temporarily unavailable. Please try again in a few minutes or call us."
    case "NETWORK":
      return "We couldn't reach our team. Check your connection and try again."
    default:
      return "Something went wrong and your request was not sent. Please try again."
  }
}
