import { inject, Injectable } from "@angular/core"
import { OrderEvidenceKind } from "../../domain/entities/order-evidence.entity"
import { OPERATIONS_REPOSITORY } from "../../domain/repositories/operations.repository"

/**
 * T4/S1 — read the evidence metadata of one order.
 *
 * Stateless `execute()` only: the caller owns the subscription, the loading/error state and the
 * cancellation. Nothing is cached here, so every call is a real read; a `403` is the server's
 * authoritative answer and is never turned into a stale-data event.
 */
@Injectable({ providedIn: "root" })
export class ListOrderEvidenceUseCase {
  private readonly repository = inject(OPERATIONS_REPOSITORY)
  execute(id: number) {
    return this.repository.getOrderEvidence(id)
  }
}

/**
 * T4/S4 — read the bytes of one stage.
 *
 * The image is never referenced by URL: the authenticated client fetches the blob and the consumer
 * turns it into a short-lived object URL. No separate upload, thumbnail service or public link is
 * involved.
 */
@Injectable({ providedIn: "root" })
export class GetOrderEvidenceImageUseCase {
  private readonly repository = inject(OPERATIONS_REPOSITORY)
  execute(id: number, kind: OrderEvidenceKind) {
    return this.repository.getOrderEvidenceImage(id, kind)
  }
}
