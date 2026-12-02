import { DestroyRef, Signal } from "@angular/core"
import { Observable } from "rxjs"
import { AppLocale } from "@/app/core/i18n/locale"
import { ServiceOrderSummary } from "../../domain/models/operations-read.models"

export interface ServiceOrderWriteDialogContext {
  order: ServiceOrderSummary
  owner: DestroyRef
  ownerChanged$: Observable<void>
  current: () => boolean
  onSaved: () => void
  /**
   * T7d/S1: the reactive locale of the page that opens this dialog. The dialog is created by the
   * root `HlmDialogService`, so its component injector is the root one and the `/admin` scope the
   * shell installs is not reachable from here; the consumer hands over the language it renders.
   * Optional on purpose: a consumer that passes no locale keeps the previous behaviour, because the
   * root scope reports no verified session and therefore resolves the Spanish source.
   */
  locale?: Signal<AppLocale>
}
export const orderPositiveId = (value: number) =>
  Number.isSafeInteger(value) && value > 0 && value <= 2147483647
export function orderCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split("-").map(Number)
  const days = [
    31,
    y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ]
  return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= days[m - 1]
}
export const orderClock = (value: string) =>
  /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?$/.test(value)
