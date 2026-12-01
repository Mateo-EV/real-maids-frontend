import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5c/S1 — copy of the two read-only acquisition catalog pages (`/admin/customers/origins` and
 * `/admin/customers/stages`).
 *
 * It is a flow-owned catalog of its own instead of an entry in `crm-catalog.messages.ts`: the
 * customer listing catalog belongs to that flow, and these two pages are the only consumers of the
 * origin and funnel-stage projections. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, so both pages inherit that scope, read `language()` from it
 * and re-render when the confirmed session language changes. Nothing here installs or replaces a
 * scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Content the backend supplies — the
 * origin name/description, the stage name, its supplied order and its final flag — never travels
 * through this file: it is printed literally in every locale.
 */
const SOURCE_MESSAGES = {
  "origins.title": "Orígenes de prospecto",
  "origins.description": "Catálogo de orígenes en sólo lectura",
  "origins.loading": "Cargando orígenes…",
  "origins.refreshing": "Actualizando orígenes…",
  "origins.loadError": "No se pudieron cargar los orígenes.",
  "origins.refreshError": "No se pudieron actualizar los orígenes.",
  "origins.retained": "Se conservan los orígenes verificados disponibles.",
  "origins.retry": "Reintentar orígenes",
  "origins.caption": "Orígenes de prospecto",
  "origins.columnName": "Origen",
  "origins.columnDescription": "Descripción",
  "origins.columnStatus": "Estado",
  "origins.noDescription": "Sin descripción",
  "origins.active": "Activo",
  "origins.inactive": "Inactivo",
  "origins.emptyTitle": "No hay orígenes registrados",
  "origins.emptyDescription": "El servidor no devolvió orígenes de prospecto.",
  "stages.title": "Etapas del embudo",
  "stages.description": "Catálogo de etapas en sólo lectura",
  "stages.loading": "Cargando etapas…",
  "stages.refreshing": "Actualizando etapas…",
  "stages.loadError": "No se pudieron cargar las etapas.",
  "stages.refreshError": "No se pudieron actualizar las etapas.",
  "stages.retained": "Se conservan las etapas verificadas disponibles.",
  "stages.retry": "Reintentar etapas",
  "stages.caption": "Etapas del embudo de prospectos",
  "stages.listLabel": "Etapas del embudo",
  "stages.columnName": "Etapa",
  "stages.columnOrder": "Orden",
  "stages.columnFinal": "Final",
  "stages.finalYes": "Sí",
  "stages.finalNo": "No",
  "stages.finalBadge": "Final",
  "stages.otherBadge": "No final",
  "stages.emptyTitle": "No hay etapas registradas",
  "stages.emptyDescription": "El servidor no devolvió etapas del embudo.",
  "common.readOnly": "Catálogo de sólo lectura"
} as const

/** Every key these two catalog pages can render, derived from the Spanish source. */
export type CrmAcquisitionCatalogsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmAcquisitionCatalogsMessageKey, string>> = {
  "origins.title": "Prospect origins",
  "origins.description": "Read-only catalog of origins",
  "origins.loading": "Loading origins…",
  "origins.refreshing": "Refreshing origins…",
  "origins.loadError": "Prospect origins could not be loaded.",
  "origins.refreshError": "Prospect origins could not be refreshed.",
  "origins.retained": "The verified origins already available are kept.",
  "origins.retry": "Retry origins",
  "origins.caption": "Prospect origins",
  "origins.columnName": "Origin",
  "origins.columnDescription": "Description",
  "origins.columnStatus": "Status",
  "origins.noDescription": "No description",
  "origins.active": "Active",
  "origins.inactive": "Inactive",
  "origins.emptyTitle": "No origins registered",
  "origins.emptyDescription": "The server returned no prospect origins.",
  "stages.title": "Funnel stages",
  "stages.description": "Read-only catalog of stages",
  "stages.loading": "Loading stages…",
  "stages.refreshing": "Refreshing stages…",
  "stages.loadError": "Funnel stages could not be loaded.",
  "stages.refreshError": "Funnel stages could not be refreshed.",
  "stages.retained": "The verified stages already available are kept.",
  "stages.retry": "Retry stages",
  "stages.caption": "Prospect funnel stages",
  "stages.listLabel": "Funnel stages",
  "stages.columnName": "Stage",
  "stages.columnOrder": "Order",
  "stages.columnFinal": "Final",
  "stages.finalYes": "Yes",
  "stages.finalNo": "No",
  "stages.finalBadge": "Final",
  "stages.otherBadge": "Not final",
  "stages.emptyTitle": "No stages registered",
  "stages.emptyDescription": "The server returned no funnel stages.",
  "common.readOnly": "Read-only catalog"
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<CrmAcquisitionCatalogsMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the origin and stage catalog pages in `locale`, with the documented placeholders of the
 * authored text resolved. An unsupported locale resolves to the Spanish source, which is the same
 * fallback the private scopes use when the loaded session carries no verified language.
 */
export function crmAcquisitionCatalogsMessage(
  locale: AppLocale,
  key: CrmAcquisitionCatalogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
