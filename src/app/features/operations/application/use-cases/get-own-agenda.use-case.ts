import { inject, Injectable } from "@angular/core"
import { AgendaQuery } from "../../domain/params/operations.params"
import { OPERATIONS_REPOSITORY } from "../../domain/repositories/operations.repository"

/**
 * T3/S2 — read of the customer portal's own weekly agenda (`GET /api/agenda/propia`).
 *
 * Stateless delegate, like every other read action: the customer scope is the backend's decision
 * from the authenticated account, so this action only forwards the captured range and never adds a
 * customer, staff or permission claim.
 */
@Injectable({ providedIn: "root" })
export class GetOwnAgendaUseCase {
  private readonly repository = inject(OPERATIONS_REPOSITORY)

  execute(query: AgendaQuery) {
    return this.repository.getOwnAgenda(query)
  }
}
