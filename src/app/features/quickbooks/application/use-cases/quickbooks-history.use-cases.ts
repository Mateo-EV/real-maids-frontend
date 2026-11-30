import { inject, Injectable } from "@angular/core"
import { QUICKBOOKS_REPOSITORY } from "../../domain/repositories/quickbooks.repository"
import {
  IntegrationEventQuery,
  RetrySynchronizationParams,
  SynchronizationQuery
} from "../../domain/params/quickbooks.params"

/**
 * Stateless named action: the paged synchronization history of the confirmed repository. It is a
 * read, so it never performs a retry, an invoicing or a payment consultation.
 */
@Injectable()
export class ListQuickbooksSynchronizationsUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(query: SynchronizationQuery) {
    return this.repository.getSynchronizations(query)
  }
}

/**
 * Stateless named action: the paged integration event history. Events are a separate contract
 * from synchronizations, so the two projections are never merged into one list.
 */
@Injectable()
export class ListQuickbooksEventsUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(query: IntegrationEventQuery) {
    return this.repository.getEvents(query)
  }
}

/**
 * Stateless named action: the explicit retry of one failed synchronization. It forwards the
 * confirmed `retrySynchronization` operation, so the repository remains the only path to the
 * document and nothing retries by itself.
 */
@Injectable()
export class RetryQuickbooksSynchronizationUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute(params: RetrySynchronizationParams) {
    return this.repository.retrySynchronization(params)
  }
}
