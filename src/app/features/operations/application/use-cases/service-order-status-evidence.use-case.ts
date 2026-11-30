import { inject, Injectable } from "@angular/core"
import { ChangeOrderStatusParams } from "../../domain/params/operations.params"
import { OPERATIONS_REPOSITORY } from "../../domain/repositories/operations.repository"

/**
 * T3/S2 — the documented transition that carries the mandatory evidence photo.
 *
 * It is the same server action as `ChangeOrderStatusUseCase`: the photo is a condition of
 * `EN_PROCESO` and `COMPLETADA`, not a separate upload step, so the image and the state change travel
 * in one request. The use case stays stateless and forwards the caller's file untouched; nothing here
 * reads, stores, logs or re-encodes it.
 */
@Injectable({ providedIn: "root" })
export class ChangeOrderStatusWithEvidenceUseCase {
  private readonly repository = inject(OPERATIONS_REPOSITORY)
  execute(id: number, params: ChangeOrderStatusParams, evidence: File | null) {
    return this.repository.changeOrderStatus(id, params, evidence)
  }
}
