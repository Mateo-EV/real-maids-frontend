import { AppLocale } from "@/app/core/i18n/locale"
import { ReadResourceState } from "@/app/shared/state/read-resource"
import { Property } from "../../../domain/entities/property.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import {
  CrmCustomerRelationsMessageKey,
  crmCustomerRelationsMessage
} from "../../i18n/crm-customer-relations.messages"

export type OwnerPropertyRead = ReadResourceState<readonly Property[], CustomerError>
export interface PreferencePropertyChoices {
  readonly items: readonly { id: number; label: string; optionLabel: string }[]
  readonly message: string
}
/**
 * Only display-safe, verified owner options cross into the editor. No access fields and no invented
 * name for an association the current options cannot verify. The labels and the scope message are
 * app-owned copy, so they are resolved in `locale`; the supplied alias/address stays literal.
 */
export function preferencePropertyChoices(
  locale: AppLocale,
  owner: number,
  read?: OwnerPropertyRead
): PreferencePropertyChoices {
  const inactive = crmCustomerRelationsMessage(locale, "preferences.inactiveSuffix")
  const key: CrmCustomerRelationsMessageKey = read?.pendingReads
    ? read.loaded
      ? "preferences.choicesRefreshing"
      : "preferences.choicesLoading"
    : read?.error
      ? read.loaded
        ? "preferences.choicesStale"
        : "preferences.choicesError"
      : !read?.loaded
        ? "preferences.choicesUnverified"
        : !read.data.length
          ? "preferences.choicesEmpty"
          : "preferences.choicesOptions"
  return {
    items: read?.loaded
      ? read.data
          .filter(
            p => p.customerId === owner && Number.isInteger(p.id) && p.id > 0 && p.id <= 2147483647
          )
          .map(p => {
            const name = `${p.alias ?? p.address}`
            const state = p.isActive ? "" : inactive
            return {
              id: p.id,
              label: `${name} · ID ${p.id}${state}`,
              optionLabel: `${name}${state}`
            }
          })
      : [],
    message: crmCustomerRelationsMessage(locale, key)
  }
}
