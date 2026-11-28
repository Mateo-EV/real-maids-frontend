import { isPlatformBrowser } from "@angular/common"
import { HttpBackend, HttpErrorResponse, HttpRequest, HttpResponse } from "@angular/common/http"
import { inject, Injectable, PLATFORM_ID } from "@angular/core"
import { catchError, defer, filter, map, Observable, of } from "rxjs"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { apiOrigin } from "@/app/features/auth/infrastructure/http/auth-http-policy"
import { Result } from "@/app/shared/utils/result"
import {
  decodePublicQuoteServiceTypes,
  PUBLIC_QUOTE_SERVICE_TYPES_PATH,
  PublicQuoteServiceType,
  PublicQuoteServiceTypesFailure
} from "./public-quote-service-types"

/** One safe failure value; the read never propagates backend text or a response body. */
const failure = (error: PublicQuoteServiceTypesFailure) =>
  Result.failure<PublicQuoteServiceTypesFailure>(error)

/**
 * Transport of the public, anonymous service-type catalogue.
 *
 * The visitor may be signed in, but this read is part of the public form and must not receive a
 * bearer token, so it leaves through `HttpBackend`: the interceptor chain (including the
 * origin-scoped auth interceptor) never runs, nothing is read from or written to the auth session,
 * and no HTTP transfer cache entry is produced. `AuthStore` is not involved in any way. The origin
 * is validated with the same policy the rest of the application uses, and neither the server
 * platform nor an unconfigured origin dispatches anything.
 */
@Injectable({ providedIn: "root" })
export class PublicQuoteServiceTypesHttpSource {
  private readonly backend = inject(HttpBackend)
  private readonly origin = apiOrigin(inject(API_URL, { optional: true }))
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))

  list(): Observable<Result<PublicQuoteServiceType[], PublicQuoteServiceTypesFailure>> {
    return defer(() => {
      if (!this.browser || !this.origin) return of(failure("UNAVAILABLE"))

      const request = new HttpRequest("GET", `${this.origin}${PUBLIC_QUOTE_SERVICE_TYPES_PATH}`, {
        // Same anonymous policy as the capture: no interceptor, no cached body, no cookies and no
        // redirect follow (a redirect is an unexpected answer for this read, never a success).
        transferCache: false,
        withCredentials: false,
        credentials: "omit",
        redirect: "error"
      })

      return this.backend.handle(request).pipe(
        filter((event): event is HttpResponse<unknown> => event instanceof HttpResponse),
        map(response => {
          if (response.status !== 200) return failure("UNEXPECTED")
          const types = decodePublicQuoteServiceTypes(response.body)
          return types ? Result.success(types) : failure("INVALID_RESPONSE")
        }),
        catchError((error: unknown) => of(failure(failureOf(error))))
      )
    })
  }
}

function failureOf(error: unknown): PublicQuoteServiceTypesFailure {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "NETWORK"
    if (error.status === 503) return "UNAVAILABLE"
  }
  return "UNEXPECTED"
}
