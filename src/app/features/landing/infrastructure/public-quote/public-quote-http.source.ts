import { isPlatformBrowser } from "@angular/common"
import { HttpBackend, HttpErrorResponse, HttpRequest, HttpResponse } from "@angular/common/http"
import { inject, Injectable, PLATFORM_ID } from "@angular/core"
import { catchError, defer, filter, map, Observable, of } from "rxjs"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { apiOrigin } from "@/app/features/auth/infrastructure/http/auth-http-policy"
import { Result } from "@/app/shared/utils/result"
import { PublicQuoteFailure } from "./public-quote-error"
import { PublicQuoteInput } from "./public-quote-request"
import { capturePublicQuote } from "./public-quote.validation"

export const PUBLIC_QUOTE_PATH = "/api/public/quote-requests"

/**
 * Transport of the public quote request.
 *
 * The visitor may be signed in, but this endpoint is anonymous and must not receive a bearer token,
 * so the request leaves through `HttpBackend`: the interceptor chain (including the origin-scoped
 * auth interceptor) never runs, nothing is read from or written to the auth session, and no HTTP
 * transfer cache entry is produced. The origin is validated with the same policy the rest of the
 * application uses, and neither the server platform nor an unconfigured origin dispatches anything.
 *
 * The accepted answer is an empty `202`: it means the request was received. It is never read as
 * "a lead exists", and the response body is deliberately ignored.
 */
@Injectable({ providedIn: "root" })
export class PublicQuoteHttpSource {
  private readonly backend = inject(HttpBackend)
  private readonly origin = apiOrigin(inject(API_URL, { optional: true }))
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))

  submit(input: PublicQuoteInput): Observable<Result<void, PublicQuoteFailure>> {
    return defer(() => {
      const capture = capturePublicQuote(input)
      if (!capture.ok) return of(Result.failure<PublicQuoteFailure>("VALIDATION"))
      if (!this.browser || !this.origin)
        return of(Result.failure<PublicQuoteFailure>("UNAVAILABLE"))

      const request = new HttpRequest("POST", `${this.origin}${PUBLIC_QUOTE_PATH}`, capture.body, {
        transferCache: false,
        // `withCredentials: false` is the legacy XHR flag: it does not override the Fetch default of
        // `same-origin` credentials, so the mode is stated explicitly. `redirect: "error"` refuses
        // to resend the submitted personal data and the short-lived Turnstile token to whatever a
        // redirect points at; a redirect is therefore an unexpected answer, never a success.
        withCredentials: false,
        credentials: "omit",
        redirect: "error"
      })

      return this.backend.handle(request).pipe(
        filter((event): event is HttpResponse<unknown> => event instanceof HttpResponse),
        map(response => {
          if (response.status !== 202) throw new Error("UNEXPECTED")
          return Result.success<void>(undefined)
        }),
        catchError((error: unknown) => of(Result.failure<PublicQuoteFailure>(failureOf(error))))
      )
    })
  }
}

function failureOf(error: unknown): PublicQuoteFailure {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "NETWORK"
    if (error.status === 400) return "INVALID"
    if (error.status === 503) return "UNAVAILABLE"
  }
  return "UNEXPECTED"
}
