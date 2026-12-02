import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T6a/S1 — copy of the IAM users surface: the `/admin/users` frame (section tabs and KPI block),
 * the user catalog list it owns and the page-owned read errors and confirmed toasts.
 *
 * It lives with the presentation that renders it instead of in the shared `core/i18n` catalog: the
 * shared catalog is namespaced by owner and would otherwise grow with every feature, while this
 * copy is only resolved by the users page. The runtime is the existing one — `AdminShell` installs
 * `LocaleScope`, so this page inherits that scope, reads `language()` and re-renders when the
 * confirmed session language changes. Nothing here installs or replaces a scope, and the dialogs
 * this page opens (editor, status, delete) are their own units: their copy is not in this file.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Everything the backend supplies — user
 * names, emails, role names, ids, `lang`, last-access instants, counts and page metadata — is
 * printed literally in every locale, as are the `dd/MM/yyyy HH:mm` UTC dates. Store/domain error
 * messages are never printed: a read failure is mapped to one of the `error.*` keys by its code.
 */
const SOURCE_MESSAGES = {
  "shell.nav": "Secciones de administración",
  "shell.users": "Administración de Usuarios",
  "shell.sessions": "Sesiones activas",
  "shell.sessionCount": "{count} vigentes",
  "shell.rbac": "Roles y Matriz RBAC",
  "shell.audit": "Visor de Auditoría",
  "metrics.label": "Resumen del catálogo",
  "metrics.users": "Usuarios",
  "metrics.usersDetail": "{active} activos · {inactive} inactivos",
  "metrics.statisticsLoading": "Cargando estadísticas…",
  "metrics.statisticsUnverified": "Estadísticas sin verificar",
  "metrics.statisticsRefreshing": "Actualizando estadísticas…",
  "metrics.statisticsStale": "Las estadísticas pueden estar desactualizadas.",
  "metrics.statisticsRetry": "Reintentar estadísticas",
  "metrics.sessions": "Sesiones vigentes",
  "metrics.sessionsTotal": "Total global del servidor",
  "metrics.sessionsLoading": "Cargando sesiones…",
  "metrics.sessionsUnverified": "Sesiones sin verificar",
  "metrics.sessionsRefreshing": "Actualizando total de sesiones…",
  "metrics.sessionsStale": "El total puede estar desactualizado.",
  "metrics.sessionsRetry": "Reintentar total de sesiones",
  "metrics.roles": "Roles definidos",
  "metrics.audit": "Registros de auditoría",
  "metrics.auditTotal": "Total global del servidor, independiente de filtros",
  "metrics.auditLoading": "Cargando total de auditoría…",
  "metrics.auditRefreshing": "Actualizando total de auditoría…",
  "metrics.auditStale": "El total puede estar desactualizado.",
  "metrics.auditRetry": "Reintentar total de auditoría",
  "list.title": "Catálogo de Usuarios del Sistema",
  "list.description": "Gestiona estados, roles y perfiles de usuario.",
  "list.searchLabel": "Buscar nombre o correo",
  "list.searchPlaceholder": "Buscar nombre o email…",
  "list.roleFilter": "Rol",
  "list.roleAll": "Todos los roles",
  "list.roleInactiveSuffix": " (inactivo)",
  "list.roleUnavailable": "Rol no disponible",
  "list.statusFilter": "Estado",
  "list.statusAll": "Todos",
  "list.statusActive": "Activo",
  "list.statusInactive": "Inactivo",
  "list.create": "Nuevo usuario",
  "list.rolesLoading": "Cargando roles…",
  "list.rolesErrorTitle": "No pudimos cargar los roles",
  "list.rolesErrorDescription": "Los datos existentes se conservan. Reintenta para continuar.",
  "list.retry": "Reintentar",
  "list.loading": "Cargando usuarios…",
  "list.errorTitle": "No pudimos cargar los usuarios del filtro",
  "list.errorStale":
    "Se conservan los resultados anteriores de este filtro; pueden estar desactualizados.",
  "list.errorRetry": "Reintenta la consulta para continuar.",
  "list.errorRetryAction": "Reintentar listado",
  "list.refreshing": "Actualizando resultados…",
  "list.emptyFilteredTitle": "Sin resultados",
  "list.emptyTitle": "Aún no hay usuarios",
  "list.emptyFilteredDescription": "Prueba otra búsqueda o restablece los filtros.",
  "list.emptyDescription": "Selecciona un rol activo del catálogo y registra un usuario.",
  "list.resetFilters": "Restablecer filtros",
  "list.caption": "Catálogo de usuarios: perfiles, roles, vínculos, estado y último acceso en UTC.",
  "list.columnUser": "ID / Usuario",
  "list.columnEmail": "Correo electrónico",
  "list.columnRole": "Rol asignado",
  "list.columnLanguage": "Idioma",
  "list.columnLastAccess": "Último acceso · UTC",
  "list.columnStatus": "Estado",
  "list.columnActions": "Acciones",
  "list.languageEs": "ES · Español",
  "list.languageEn": "EN · English",
  "list.languageEsShort": "Español",
  "list.languageEnShort": "English",
  "list.never": "Nunca accedió",
  "list.mobileLabel": "Usuarios",
  "list.mobileEmail": "Correo",
  "list.mobileRole": "Rol",
  "list.mobileLanguage": "Idioma",
  "list.mobileLastAccess": "Acceso UTC",
  "list.range": "Mostrando {start} a {end} de {total} usuarios del filtro",
  "list.rangeUnverified": "Resultados sin verificar",
  "list.pagination": "Paginación de usuarios",
  "actions.edit": "Editar usuario {name}",
  "actions.deactivate": "Desactivar usuario {name}",
  "actions.activate": "Activar usuario {name}",
  "actions.deactivateTitle": "Desactivar usuario",
  "actions.activateTitle": "Activar usuario",
  "actions.delete": "Eliminar usuario {name}",
  "toast.deleted": "Usuario {name} eliminado",
  "toast.deactivated": "Usuario {name} desactivado",
  "toast.activated": "Usuario {name} activado",
  "error.forbidden": "No tienes permiso para consultar usuarios.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.unconfigured": "El servicio de usuarios no está disponible en este entorno.",
  "error.generic": "No se pudieron cargar los datos. Inténtalo de nuevo."
} as const

/** Every key this surface can render, derived from the Spanish source. */
export type IamUsersMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<IamUsersMessageKey, string>> = {
  "shell.nav": "Administration sections",
  "shell.users": "User administration",
  "shell.sessions": "Active sessions",
  "shell.sessionCount": "{count} current",
  "shell.rbac": "Roles and RBAC matrix",
  "shell.audit": "Audit viewer",
  "metrics.label": "Catalog summary",
  "metrics.users": "Users",
  "metrics.usersDetail": "{active} active · {inactive} inactive",
  "metrics.statisticsLoading": "Loading statistics…",
  "metrics.statisticsUnverified": "Statistics not verified",
  "metrics.statisticsRefreshing": "Refreshing statistics…",
  "metrics.statisticsStale": "These statistics may be out of date.",
  "metrics.statisticsRetry": "Retry statistics",
  "metrics.sessions": "Active sessions",
  "metrics.sessionsTotal": "Global server total",
  "metrics.sessionsLoading": "Loading sessions…",
  "metrics.sessionsUnverified": "Sessions not verified",
  "metrics.sessionsRefreshing": "Refreshing session total…",
  "metrics.sessionsStale": "This total may be out of date.",
  "metrics.sessionsRetry": "Retry session total",
  "metrics.roles": "Defined roles",
  "metrics.audit": "Audit records",
  "metrics.auditTotal": "Global server total, independent of filters",
  "metrics.auditLoading": "Loading audit total…",
  "metrics.auditRefreshing": "Refreshing audit total…",
  "metrics.auditStale": "This total may be out of date.",
  "metrics.auditRetry": "Retry audit total",
  "list.title": "System user catalog",
  "list.description": "Manage user statuses, roles and profiles.",
  "list.searchLabel": "Search name or email",
  "list.searchPlaceholder": "Search name or email…",
  "list.roleFilter": "Role",
  "list.roleAll": "All roles",
  "list.roleInactiveSuffix": " (inactive)",
  "list.roleUnavailable": "Role unavailable",
  "list.statusFilter": "Status",
  "list.statusAll": "All",
  "list.statusActive": "Active",
  "list.statusInactive": "Inactive",
  "list.create": "New user",
  "list.rolesLoading": "Loading roles…",
  "list.rolesErrorTitle": "We could not load the roles",
  "list.rolesErrorDescription": "Existing data is kept. Retry to continue.",
  "list.retry": "Retry",
  "list.loading": "Loading users…",
  "list.errorTitle": "We could not load the users for this filter",
  "list.errorStale": "The previous results for this filter are kept; they may be out of date.",
  "list.errorRetry": "Retry the query to continue.",
  "list.errorRetryAction": "Retry listing",
  "list.refreshing": "Refreshing results…",
  "list.emptyFilteredTitle": "No results",
  "list.emptyTitle": "No users yet",
  "list.emptyFilteredDescription": "Try another search or reset the filters.",
  "list.emptyDescription": "Pick an active role from the catalog and register a user.",
  "list.resetFilters": "Reset filters",
  "list.caption": "User catalog: profiles, roles, links, status and last access in UTC.",
  "list.columnUser": "ID / User",
  "list.columnEmail": "Email",
  "list.columnRole": "Assigned role",
  "list.columnLanguage": "Language",
  "list.columnLastAccess": "Last access · UTC",
  "list.columnStatus": "Status",
  "list.columnActions": "Actions",
  "list.languageEs": "ES · Spanish",
  "list.languageEn": "EN · English",
  "list.languageEsShort": "Spanish",
  "list.languageEnShort": "English",
  "list.never": "Never signed in",
  "list.mobileLabel": "Users",
  "list.mobileEmail": "Email",
  "list.mobileRole": "Role",
  "list.mobileLanguage": "Language",
  "list.mobileLastAccess": "Access UTC",
  "list.range": "Showing {start} to {end} of {total} filtered users",
  "list.rangeUnverified": "Unverified results",
  "list.pagination": "User pagination",
  "actions.edit": "Edit user {name}",
  "actions.deactivate": "Deactivate user {name}",
  "actions.activate": "Activate user {name}",
  "actions.deactivateTitle": "Deactivate user",
  "actions.activateTitle": "Activate user",
  "actions.delete": "Delete user {name}",
  "toast.deleted": "User {name} deleted",
  "toast.deactivated": "User {name} deactivated",
  "toast.activated": "User {name} activated",
  "error.forbidden": "You do not have permission to view users.",
  "error.session": "Your session is not available. Sign in again.",
  "error.unconfigured": "The user service is not available in this environment.",
  "error.generic": "The data could not be loaded. Please try again."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<IamUsersMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the IAM users surface in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes apply when the loaded session carries no verified language.
 */
export function iamUsersMessage(
  locale: AppLocale,
  key: IamUsersMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
