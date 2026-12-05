import { isPlatformBrowser } from "@angular/common"
import { HttpClient } from "@angular/common/http"
import { inject, Injectable, PLATFORM_ID } from "@angular/core"
import { catchError, defer, map, Observable, of } from "rxjs"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { apiOrigin } from "@/app/features/auth/infrastructure/http/auth-http-policy"
import { Result } from "@/app/shared/utils/result"
import { OperationsError } from "../../domain/errors/operations.error"
import { AgendaEntry } from "../../domain/models/operations-read.models"
import { AgendaQuery } from "../../domain/params/operations.params"
import { requestError } from "./service-requests-http.validation"
import { agendaEntries, agendaParams, ownAgendaParams } from "./agenda-http.validation"

@Injectable({ providedIn: "root" })
export class AgendaHttpSource {
  private readonly http = inject(HttpClient)
  private readonly origin = apiOrigin(inject(API_URL, { optional: true }))
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))

  getAgenda(query: AgendaQuery): Observable<Result<AgendaEntry[], OperationsError>> {
    let snapshot: unknown = null
    try {
      if (query && typeof query === "object" && !Array.isArray(query))
        snapshot = { from: query.from, until: query.until, staffId: query.staffId }
    } catch {
      snapshot = null
    }
    return this.read(snapshot, agendaParams, "/api/agenda")
  }

  /**
   * T3/S2 — the customer portal's own weekly window, `GET /api/agenda/propia`. The backend resolves
   * the customer from the authenticated account, so the request carries the range only; `asignados`
   * comes back empty on purpose and this decoder keeps it that way instead of inventing staff.
   */
  getOwnAgenda(query: AgendaQuery): Observable<Result<AgendaEntry[], OperationsError>> {
    let snapshot: unknown = null
    try {
      if (query && typeof query === "object" && !Array.isArray(query))
        snapshot = { from: query.from, until: query.until }
    } catch {
      snapshot = null
    }
    return this.read(snapshot, ownAgendaParams, "/api/agenda/propia")
  }

  /** One cold GET per subscriber, with the shared validation/decoding and safe failure mapping. */
  private read(
    snapshot: unknown,
    params: (captured: unknown) => Record<string, string | number>,
    path: string
  ): Observable<Result<AgendaEntry[], OperationsError>> {
    return defer(() => {
      if (!this.browser || !this.origin)
        return of(
          Result.failure(
            new OperationsError("UNCONFIGURED", "El servicio de agenda no está disponible.")
          )
        )
      return defer(() => {
        const query = params(snapshot)
        return this.http
          .get<unknown>(`${this.origin}${path}`, { params: query, transferCache: false })
          .pipe(map(value => agendaEntries(value)))
      }).pipe(
        map(value => Result.success(value)),
        catchError((error: unknown) =>
          of(
            Result.failure(
              new OperationsError(requestError(error).code, "No se pudo consultar la agenda.")
            )
          )
        )
      )
    })
  }
}
