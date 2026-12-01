import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5/S1 — copy of the CRM frame and of the customer list (`/admin/customers`).
 *
 * It lives with the presentation that renders it instead of in the shared `core/i18n` catalog: the
 * shared catalog is namespaced by owner and would otherwise grow with every feature, while this
 * copy is only ever resolved by the CRM shell, its navigation, its KPI block and the customers
 * list. The runtime is the existing one — `/admin` installs `LocaleScope` through `AdminShell`, so
 * these consumers inherit that scope, read `language()` from it and re-render when the confirmed
 * session language changes. Nothing here installs or replaces a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Content the backend supplies (customer
 * name, email, phone, type code, the statistics totals) and the stored user content never travel
 * through this file: they are printed literally in every locale. Server error strings never do
 * either — a read failure is mapped to a key by its code.
 */
const SOURCE_MESSAGES = {
  "navigation.label": "Catálogos CRM",
  "navigation.customers": "Clientes",
  "navigation.leads": "Prospectos",
  "navigation.origins": "Orígenes",
  "navigation.stages": "Etapas",
  "metrics.label": "Resumen del CRM",
  "metrics.customers": "Clientes",
  "metrics.leads": "Prospectos",
  "metrics.converted": "Convertidos",
  "metrics.pending": "Pendientes",
  "metrics.customersDetail": "{activos} activos · {inactivos} inactivos",
  "metrics.leadsDetail": "{convertidos} convertidos · {pendientes} pendientes",
  "metrics.serverTotal": "Del total del servidor",
  "metrics.loading": "Cargando estadísticas…",
  "metrics.unverified": "Estadísticas sin verificar",
  "metrics.refreshing": "Actualizando estadísticas…",
  "metrics.stale": "Las estadísticas pueden estar desactualizadas.",
  "metrics.customersError": "No se pudieron cargar las estadísticas de clientes.",
  "metrics.leadsError": "No se pudieron cargar las estadísticas de prospectos.",
  "metrics.retryCustomers": "Reintentar estadísticas de clientes",
  "metrics.retryLeads": "Reintentar estadísticas de prospectos",
  "customers.title": "Catálogo de Clientes",
  "customers.description": "Gestión de clientes activos",
  "customers.searchLabel": "Buscar nombre o correo",
  "customers.searchPlaceholder": "Buscar nombre o correo…",
  "customers.typeFilter": "Tipo de cliente",
  "customers.typeAll": "Todos los tipos",
  "customers.typeResidential": "Residencial",
  "customers.typeCommercial": "Comercial",
  "customers.create": "Crear cliente",
  "customers.loading": "Cargando clientes…",
  "customers.refreshing": "Actualizando clientes…",
  "customers.stale": "Los datos pueden estar desactualizados.",
  "customers.retry": "Reintentar",
  "customers.caption": "Clientes activos",
  "customers.columnName": "Nombre",
  "customers.columnType": "Tipo",
  "customers.columnEmail": "Correo",
  "customers.columnPhone": "Teléfono",
  "customers.columnActions": "Acciones",
  "customers.notRegistered": "No registrado",
  "customers.emptyFilteredTitle": "Sin clientes para esos filtros",
  "customers.emptyTitle": "No hay clientes activos",
  "customers.pageEmptyTitle": "Esta página ya no tiene registros",
  "customers.emptyFilteredDescription": "Prueba otra búsqueda o restablece los filtros.",
  "customers.emptyDescription": "El servidor no devolvió clientes activos.",
  "customers.pageEmptyDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "customers.resetFilters": "Restablecer filtros",
  "customers.range": "{start}–{end} de {total} clientes",
  "customers.rangeUnverified": "Resultados sin verificar",
  "customers.paginationLabel": "Paginación de clientes",
  "customers.viewDetail": "Ver detalle",
  "customers.viewDetailLabel": "Ver detalle de {name}",
  "customers.editLabel": "Editar {name}",
  "customers.editTitle": "Editar cliente",
  "customers.deactivateLabel": "Desactivar {name}",
  "customers.deactivateTitle": "Desactivar cliente",
  "customers.created": "Cliente creado correctamente.",
  "customers.updated": "Cliente actualizado correctamente.",
  "customers.deactivated": "Cliente desactivado correctamente.",
  "customers.readForbidden": "No tienes permiso para consultar clientes.",
  "customers.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "customers.unconfigured": "El servicio de clientes no está disponible en este entorno.",
  "customers.readError": "No se pudieron cargar los clientes. Inténtalo de nuevo."
} as const

/** Every key this frame and list can render, derived from the Spanish source. */
export type CrmCatalogMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmCatalogMessageKey, string>> = {
  "navigation.label": "CRM catalogs",
  "navigation.customers": "Clients",
  "navigation.leads": "Prospects",
  "navigation.origins": "Origins",
  "navigation.stages": "Stages",
  "metrics.label": "CRM summary",
  "metrics.customers": "Clients",
  "metrics.leads": "Prospects",
  "metrics.converted": "Converted",
  "metrics.pending": "Pending",
  "metrics.customersDetail": "{activos} active · {inactivos} inactive",
  "metrics.leadsDetail": "{convertidos} converted · {pendientes} pending",
  "metrics.serverTotal": "From the server total",
  "metrics.loading": "Loading statistics…",
  "metrics.unverified": "Statistics not verified",
  "metrics.refreshing": "Refreshing statistics…",
  "metrics.stale": "These statistics may be out of date.",
  "metrics.customersError": "Customer statistics could not be loaded.",
  "metrics.leadsError": "Prospect statistics could not be loaded.",
  "metrics.retryCustomers": "Retry customer statistics",
  "metrics.retryLeads": "Retry prospect statistics",
  "customers.title": "Customer catalog",
  "customers.description": "Managing active customers",
  "customers.searchLabel": "Search name or email",
  "customers.searchPlaceholder": "Search name or email…",
  "customers.typeFilter": "Customer type",
  "customers.typeAll": "All types",
  "customers.typeResidential": "Residential",
  "customers.typeCommercial": "Commercial",
  "customers.create": "Create customer",
  "customers.loading": "Loading customers…",
  "customers.refreshing": "Refreshing customers…",
  "customers.stale": "The data shown may be out of date.",
  "customers.retry": "Retry",
  "customers.caption": "Active customers",
  "customers.columnName": "Name",
  "customers.columnType": "Type",
  "customers.columnEmail": "Email",
  "customers.columnPhone": "Phone",
  "customers.columnActions": "Actions",
  "customers.notRegistered": "Not registered",
  "customers.emptyFilteredTitle": "No customers match those filters",
  "customers.emptyTitle": "No active customers",
  "customers.pageEmptyTitle": "This page has no records left",
  "customers.emptyFilteredDescription": "Try another search or reset the filters.",
  "customers.emptyDescription": "The server returned no active customers.",
  "customers.pageEmptyDescription": "The catalog changed. Choose another page or retry.",
  "customers.resetFilters": "Reset filters",
  "customers.range": "{start}–{end} of {total} customers",
  "customers.rangeUnverified": "Unverified results",
  "customers.paginationLabel": "Customer pagination",
  "customers.viewDetail": "View detail",
  "customers.viewDetailLabel": "View {name} detail",
  "customers.editLabel": "Edit {name}",
  "customers.editTitle": "Edit customer",
  "customers.deactivateLabel": "Deactivate {name}",
  "customers.deactivateTitle": "Deactivate customer",
  "customers.created": "Customer created.",
  "customers.updated": "Customer updated.",
  "customers.deactivated": "Customer deactivated.",
  "customers.readForbidden": "You do not have permission to view customers.",
  "customers.session": "Your session is not available. Sign in again.",
  "customers.unconfigured": "The customer service is not available in this environment.",
  "customers.readError": "Customers could not be loaded. Please try again."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmCatalogMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the CRM frame and customer list in `locale`, with the documented placeholders of the
 * authored text resolved. An unsupported locale resolves to the Spanish source, which is the same
 * fallback the private scopes use when the loaded session carries no verified language.
 */
export function crmCatalogMessage(
  locale: AppLocale,
  key: CrmCatalogMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
