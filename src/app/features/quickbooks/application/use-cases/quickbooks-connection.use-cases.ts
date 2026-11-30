import { inject, Injectable } from "@angular/core"
import { QUICKBOOKS_REPOSITORY } from "../../domain/repositories/quickbooks.repository"
import { QUICKBOOKS_CONNECTION } from "../ports/quickbooks-connection.port"

/** Stateless named action: the confirmed status read of the domain repository. */
@Injectable()
export class GetQuickbooksStatusUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute() {
    return this.repository.getStatus()
  }
}

/** Stateless named action: disconnection is a confirmed domain operation. */
@Injectable()
export class DisconnectQuickbooksUseCase {
  private readonly repository = inject(QUICKBOOKS_REPOSITORY)

  execute() {
    return this.repository.disconnect()
  }
}

/** Stateless named action: connecting settles in memory instead of starting an authorization. */
@Injectable()
export class ConnectQuickbooksUseCase {
  private readonly connection = inject(QUICKBOOKS_CONNECTION)

  execute() {
    return this.connection.connect()
  }
}
