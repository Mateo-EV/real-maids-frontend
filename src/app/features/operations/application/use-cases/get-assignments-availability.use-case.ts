import { inject, Injectable } from "@angular/core"
import { AssignmentsAvailabilityParams } from "../../domain/params/operations.params"
import { OPERATIONS_REPOSITORY } from "../../domain/repositories/operations.repository"

@Injectable({ providedIn: "root" })
export class GetAssignmentsAvailabilityUseCase {
  private readonly repository = inject(OPERATIONS_REPOSITORY)

  execute(id: number, params: AssignmentsAvailabilityParams) {
    return this.repository.getAssignmentsAvailability(id, params)
  }
}
