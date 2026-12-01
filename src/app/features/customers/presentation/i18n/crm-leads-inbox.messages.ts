import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5d/S1 — copy of the CRM prospect inbox (`/admin/customers/leads`).
 *
 * It is its own catalog, next to the CRM frame/customer one and not merged into it: this copy is
 * only ever resolved by the inbox page, and the shared `core/i18n` catalog is namespaced by owner
 * and would otherwise grow with every feature. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, so the page inherits that scope, reads `language()` from it
 * and re-renders when the confirmed session language changes. Nothing here installs a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Content the backend supplies (prospect
 * name, email, phone, origin/stage names, conversion flag, page totals) is printed literally in
 * every locale and never travels through this file. The `Activo`/`Inactivo` and ` · Final` suffixes
 * are application copy around those supplied names, so they do come from here. Server error strings
 * never do either — a read failure is mapped to a key by its code.
 */
const SOURCE_MESSAGES = {
  "leads.title": "Bandeja de Prospectos",
  "leads.description": "Consulta de prospectos registrados",
  "leads.searchLabel": "Buscar nombre, correo o teléfono",
  "leads.searchPlaceholder": "Buscar nombre, correo o teléfono…",
  "leads.create": "Crear prospecto",
  "leads.filterOrigin": "Origen",
  "leads.filterOriginAll": "Todos los orígenes",
  "leads.originActive": "Activo",
  "leads.originInactive": "Inactivo",
  "leads.filterStage": "Etapa",
  "leads.filterStageAll": "Todas las etapas",
  "leads.stageFinal": "Final",
  "leads.filterConverted": "Conversión",
  "leads.filterConvertedAll": "Todos",
  "leads.convertedYes": "Convertido",
  "leads.convertedNo": "No convertido",
  "leads.originUnavailable": "Origen no disponible",
  "leads.stageUnavailable": "Etapa no disponible",
  "leads.loading": "Cargando prospectos…",
  "leads.refreshing": "Actualizando prospectos…",
  "leads.originsLoading": "Cargando orígenes…",
  "leads.originsRefreshing": "Actualizando orígenes…",
  "leads.originsLoadError": "No se pudieron cargar los orígenes.",
  "leads.originsRefreshError": "No se pudieron actualizar los orígenes.",
  "leads.stagesLoading": "Cargando etapas…",
  "leads.stagesRefreshing": "Actualizando etapas…",
  "leads.stagesLoadError": "No se pudieron cargar las etapas.",
  "leads.stagesRefreshError": "No se pudieron actualizar las etapas.",
  "leads.keptLabels": "Se conservan las etiquetas verificadas disponibles.",
  "leads.retryOrigins": "Reintentar orígenes",
  "leads.retryStages": "Reintentar etapas",
  "leads.stale": "Los datos pueden estar desactualizados.",
  "leads.retry": "Reintentar",
  "leads.caption": "Prospectos registrados",
  "leads.columnName": "Nombre",
  "leads.columnEmail": "Correo",
  "leads.columnPhone": "Teléfono",
  "leads.columnOrigin": "Origen",
  "leads.columnStage": "Etapa",
  "leads.columnConverted": "Conversión",
  "leads.columnActions": "Acciones",
  "leads.notRegistered": "No registrado",
  "leads.viewDetail": "Ver detalle",
  "leads.viewDetailLabel": "Ver detalle de {name}",
  "leads.delete": "Eliminar",
  "leads.deleteLabel": "Eliminar prospecto {name}",
  "leads.emptyFilteredTitle": "Sin prospectos para esos filtros",
  "leads.emptyTitle": "No hay prospectos",
  "leads.pageEmptyTitle": "Esta página ya no tiene registros",
  "leads.emptyFilteredDescription": "Prueba otra búsqueda o restablece los filtros.",
  "leads.emptyDescription": "El servidor no devolvió prospectos.",
  "leads.pageEmptyDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "leads.resetFilters": "Restablecer filtros",
  "leads.range": "{start}–{end} de {total} prospectos",
  "leads.rangeUnverified": "Resultados sin verificar",
  "leads.paginationLabel": "Paginación de prospectos",
  "leads.created": "Prospecto creado correctamente.",
  "leads.deleted": "Prospecto eliminado correctamente.",
  "leads.readForbidden": "No tienes permiso para consultar prospectos.",
  "leads.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "leads.unconfigured": "El servicio de prospectos no está disponible en este entorno.",
  "leads.readError": "No se pudieron cargar los prospectos. Inténtalo de nuevo."
} as const

/** Every key the prospect inbox can render, derived from the Spanish source. */
export type CrmLeadsInboxMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmLeadsInboxMessageKey, string>> = {
  "leads.title": "Prospect inbox",
  "leads.description": "Reviewing registered prospects",
  "leads.searchLabel": "Search name, email or phone",
  "leads.searchPlaceholder": "Search name, email or phone…",
  "leads.create": "Create prospect",
  "leads.filterOrigin": "Origin",
  "leads.filterOriginAll": "All origins",
  "leads.originActive": "Active",
  "leads.originInactive": "Inactive",
  "leads.filterStage": "Stage",
  "leads.filterStageAll": "All stages",
  "leads.stageFinal": "Final",
  "leads.filterConverted": "Conversion",
  "leads.filterConvertedAll": "All",
  "leads.convertedYes": "Converted",
  "leads.convertedNo": "Not converted",
  "leads.originUnavailable": "Origin unavailable",
  "leads.stageUnavailable": "Stage unavailable",
  "leads.loading": "Loading prospects…",
  "leads.refreshing": "Refreshing prospects…",
  "leads.originsLoading": "Loading origins…",
  "leads.originsRefreshing": "Refreshing origins…",
  "leads.originsLoadError": "Origins could not be loaded.",
  "leads.originsRefreshError": "Origins could not be refreshed.",
  "leads.stagesLoading": "Loading stages…",
  "leads.stagesRefreshing": "Refreshing stages…",
  "leads.stagesLoadError": "Stages could not be loaded.",
  "leads.stagesRefreshError": "Stages could not be refreshed.",
  "leads.keptLabels": "The verified labels that are available are kept.",
  "leads.retryOrigins": "Retry origins",
  "leads.retryStages": "Retry stages",
  "leads.stale": "The data shown may be out of date.",
  "leads.retry": "Retry",
  "leads.caption": "Registered prospects",
  "leads.columnName": "Name",
  "leads.columnEmail": "Email",
  "leads.columnPhone": "Phone",
  "leads.columnOrigin": "Origin",
  "leads.columnStage": "Stage",
  "leads.columnConverted": "Conversion",
  "leads.columnActions": "Actions",
  "leads.notRegistered": "Not registered",
  "leads.viewDetail": "View detail",
  "leads.viewDetailLabel": "View {name} detail",
  "leads.delete": "Delete",
  "leads.deleteLabel": "Delete prospect {name}",
  "leads.emptyFilteredTitle": "No prospects match those filters",
  "leads.emptyTitle": "No prospects",
  "leads.pageEmptyTitle": "This page has no records left",
  "leads.emptyFilteredDescription": "Try another search or reset the filters.",
  "leads.emptyDescription": "The server returned no prospects.",
  "leads.pageEmptyDescription": "The catalog changed. Choose another page or retry.",
  "leads.resetFilters": "Reset filters",
  "leads.range": "{start}–{end} of {total} prospects",
  "leads.rangeUnverified": "Unverified results",
  "leads.paginationLabel": "Prospect pagination",
  "leads.created": "Prospect created.",
  "leads.deleted": "Prospect deleted.",
  "leads.readForbidden": "You do not have permission to view prospects.",
  "leads.session": "Your session is not available. Sign in again.",
  "leads.unconfigured": "The prospect service is not available in this environment.",
  "leads.readError": "Prospects could not be loaded. Please try again."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmLeadsInboxMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the prospect inbox in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function crmLeadsInboxMessage(
  locale: AppLocale,
  key: CrmLeadsInboxMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
