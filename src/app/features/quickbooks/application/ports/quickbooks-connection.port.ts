import { InjectionToken } from "@angular/core"
import { Observable } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { QuickbooksError } from "../../domain/errors/quickbooks.error"
import { QuickbooksStatus } from "../../domain/models/quickbooks.models"

/**
 * Feature-local connection capability. The confirmed domain operation for starting an
 * authorization returns an external destination and a redirect, which this module never
 * performs, so connecting settles inside the feature instead of fabricating a URL.
 * Status and disconnection already exist on the domain repository and are not duplicated here.
 */
export interface QuickbooksConnection {
  connect(): Observable<Result<QuickbooksStatus, QuickbooksError>>
}

export const QUICKBOOKS_CONNECTION = new InjectionToken<QuickbooksConnection>(
  "quickbooks.connection"
)
