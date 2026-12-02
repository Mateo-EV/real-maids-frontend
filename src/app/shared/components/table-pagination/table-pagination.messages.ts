import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T9/S1–S2 — authored chrome of the shared table pagination control.
 *
 * It is a component-owned catalog instead of an entry in the shared `core/i18n` one: that catalog
 * is namespaced by owner and would otherwise grow with every shared piece. The runtime is the
 * existing `LocaleScope`: both private shells install it, so every list inside `/admin` and
 * `/portal` inherits the verified session language and re-renders this chrome when it changes.
 * A consumer rendered outside a private scope (`/staff`, `/login`, the public landing or a bare
 * spec) resolves the root scope, which reports "no verified session", so it keeps the authored
 * Spanish copy exactly as before.
 *
 * Only the component's own labels live here. The `label` of the `nav` is caller copy: a page that
 * supplies it keeps it in every locale, translated by its own catalog.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key.
 */
const SOURCE_MESSAGES: Readonly<Record<TablePaginationMessageKey, string>> = {
  "nav.label": "Paginación de tabla",
  "nav.previous": "Anterior",
  "nav.previousLabel": "Página anterior",
  "nav.next": "Siguiente",
  "nav.nextLabel": "Página siguiente",
  "nav.page": "Página {page}",
  "nav.ellipsis": "Más páginas"
}

/** Every key the pagination chrome can render, shared by the source, English and test catalogs. */
export const TABLE_PAGINATION_MESSAGE_KEYS = Object.keys(
  SOURCE_MESSAGES
) as readonly TablePaginationMessageKey[]

/** Every key the pagination chrome can render, derived from the Spanish source. */
export type TablePaginationMessageKey =
  | "nav.label"
  | "nav.previous"
  | "nav.previousLabel"
  | "nav.next"
  | "nav.nextLabel"
  | "nav.page"
  | "nav.ellipsis"

const ENGLISH_MESSAGES: Readonly<Record<TablePaginationMessageKey, string>> = {
  "nav.label": "Table pagination",
  "nav.previous": "Previous",
  "nav.previousLabel": "Previous page",
  "nav.next": "Next",
  "nav.nextLabel": "Next page",
  "nav.page": "Page {page}",
  "nav.ellipsis": "More pages"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<TablePaginationMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Chrome of the pagination control in `locale`, with the `{page}` placeholder of the page control
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function tablePaginationMessage(
  locale: AppLocale,
  key: TablePaginationMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
