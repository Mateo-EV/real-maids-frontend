import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T9/S1-S2 — system-owned copy of the shared catalog picker (`CatalogCombobox`).
 *
 * Only the strings this component owns live here: the reload action, its loading/empty feedback, the
 * panel footer and the paging range, plus the defaults of the three inputs a consumer may override
 * (`placeholder`, `emptyLabel`, `searchPlaceholder`). Copy a consumer supplies stays exactly as
 * supplied, and content the backend returns (option labels, ids) never travels through this file.
 *
 * It is not part of the shared `core/i18n` catalog: that catalog is namespaced by experience owner
 * (`admin.*`, `portal.*`, `shell.*`), while this copy belongs to a presentational component that both
 * private experiences render. The runtime is the existing one: the component reads `LocaleScope`,
 * which resolves the verified session language inside `/admin` and `/portal` and keeps reporting
 * Spanish outside every private shell (`/staff`, `/login`, the public landing, root-provided
 * dialogs), so this catalog never switches anything by itself.
 *
 * Spanish is the source catalog and the English one is typed as complete, so a key added here cannot
 * ship half-translated, and an unsupported locale falls back to Spanish instead of printing a key.
 */
const SOURCE_MESSAGES = {
  placeholder: "Selecciona una opción",
  empty: "Sin opciones en esta página.",
  searchPlaceholder: "Buscar…",
  reload: "Recargar opciones",
  loading: "Cargando opciones…",
  pagination: "Páginas de opciones",
  previous: "Anterior",
  next: "Siguiente",
  pageStatus: "Página {page} de {total}"
} as const

export type CatalogComboboxMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CatalogComboboxMessageKey, string>> = {
  placeholder: "Select an option",
  empty: "No options on this page.",
  searchPlaceholder: "Search…",
  reload: "Reload options",
  loading: "Loading options…",
  pagination: "Option pages",
  previous: "Previous",
  next: "Next",
  pageStatus: "Page {page} of {total}"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CatalogComboboxMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * System copy of this picker in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, the same fallback the private
 * locale scopes use when the loaded session carries no verified language.
 */
export function catalogComboboxMessage(
  locale: AppLocale,
  key: CatalogComboboxMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
