import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { UserSessionErrorCode } from "../../domain/errors/user-session.error"

/**
 * T6d/S1 — copy of the IAM sessions flow: the sessions list/filters/details consumer
 * (`/admin/users` → IAM → Sesiones) and the revoke-session confirmation dialog it opens.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` catalog: the shared one
 * is namespaced by owner and would otherwise grow with every feature, while this copy is only ever
 * resolved by these two consumers. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, so the consumer inherits that scope, reads `language()` from
 * it and re-renders when the confirmed session language changes. Nothing here installs or replaces
 * a scope.
 *
 * The revoke dialog is a root overlay: `HlmDialogService` creates it from the root injector, where
 * that scope is not reachable, so the consumer hands its reactive language over through the
 * existing `RevokeSessionContext`. A consumer that hands nothing keeps the authored Spanish,
 * because the root scope reports no verified session.
 *
 * Content the backend supplies never travels through this file: the owner name and email, the user
 * id prefix (`#USR-`), the device, the IP address, the session count, the UTC instants printed with
 * the existing date pipe, and the domain error codes stay literal in every locale. Only this
 * flow's own copy — labels, states, help and fallbacks — is authored here.
 */
const SOURCE_MESSAGES = {
  "sessions.title": "Sesiones por usuario",
  "sessions.description": "Abre un usuario para consultar sus conexiones del servidor.",
  "sessions.searchLabel": "Buscar nombre o correo",
  "sessions.searchPlaceholder": "Buscar nombre o email…",
  "sessions.presenceLabel": "Sesiones",
  "sessions.presenceAll": "Todos",
  "sessions.presenceWith": "Con sesiones",
  "sessions.noSessions": "Sin sesiones",
  "sessions.loading": "Cargando sesiones… Los recuentos están sin verificar.",
  "sessions.errorTitle": "No pudimos cargar los usuarios con sesiones",
  "sessions.errorDescription": "Reintenta la lectura; no se repetirán cierres confirmados.",
  "sessions.errorStale": "Las sesiones conservadas pueden estar desactualizadas.",
  "sessions.errorRetry": "Reintentar sesiones",
  "sessions.unverified": "Sesiones sin verificar.",
  "sessions.verifyAction": "Consultar sesiones",
  "sessions.refreshing": "Actualizando sesiones…",
  "sessions.count": "{count} sesiones",
  "sessions.detailLoading": "Cargando conexiones…",
  "sessions.detailRefreshing": "Actualizando conexiones…",
  "sessions.detailErrorTitle": "No pudimos cargar las conexiones",
  "sessions.detailStale": "Las conexiones conservadas pueden estar desactualizadas.",
  "sessions.detailRetry": "Reintentar conexiones de {name}",
  "sessions.detailRefresh": "Actualizar conexiones de {name}",
  "sessions.currentBadge": "Tu sesión actual",
  "sessions.currentHelp": "Para cerrarla usa Salir.",
  "sessions.revokeAction": "Cerrar sesión",
  "sessions.revokeLabel": "Cerrar sesión de {name} en {device}",
  "sessions.ip": "Dirección IP",
  "sessions.start": "Inicio · UTC",
  "sessions.expiry": "Expira · UTC",
  "sessions.emptyDetail": "Sin conexiones vigentes en esta consulta.",
  "sessions.detailUnverified": "Conexiones sin verificar. Abre el usuario para consultarlas.",
  "sessions.emptyTitle": "Sin usuarios para estos filtros",
  "sessions.emptyDescription": "Prueba otra búsqueda o restablece los filtros.",
  "sessions.range": "Mostrando {start}–{end} de {total} usuarios filtrados",
  "sessions.paginationLabel": "Paginación de usuarios con sesiones",
  "sessions.toastRevoked": "Sesión de {name} cerrada",
  "dialog.title": "Cerrar sesión",
  "dialog.description": "Confirma la conexión que deseas cerrar.",
  "dialog.question": "¿Quieres cerrar esta sesión?",
  "dialog.errorTitle": "No se cerró la sesión",
  "dialog.cancel": "Cancelar",
  "dialog.pending": "Cerrando sesión…",
  "dialog.confirm": "Confirmar cierre",
  "dialog.busy": "Cerrando sesión",
  "dialog.errorCurrentSession": "Para cerrar tu sesión actual usa Salir en el menú de la cuenta.",
  "dialog.errorSessionNotFound": "La sesión ya no está activa. Cierra y vuelve al listado.",
  "dialog.errorValidation":
    "El servidor rechazó el cierre. La sesión actual solo se cierra desde Salir.",
  "dialog.errorForbidden": "No tienes autorización para cerrar esta sesión.",
  "dialog.errorUnauthenticated": "Inicia sesión nuevamente para continuar.",
  "dialog.errorUnexpected": "No pudimos cerrar la sesión. Inténtalo de nuevo."
}

const ENGLISH_MESSAGES: Readonly<Record<keyof typeof SOURCE_MESSAGES, string>> = {
  "sessions.title": "Sessions by user",
  "sessions.description": "Open a user to see their server connections.",
  "sessions.searchLabel": "Search name or email",
  "sessions.searchPlaceholder": "Search name or email…",
  "sessions.presenceLabel": "Sessions",
  "sessions.presenceAll": "All",
  "sessions.presenceWith": "With sessions",
  "sessions.noSessions": "No sessions",
  "sessions.loading": "Loading sessions… Counts are unverified.",
  "sessions.errorTitle": "We could not load the users with sessions",
  "sessions.errorDescription": "Retry the read; confirmed closures are not repeated.",
  "sessions.errorStale": "The retained sessions may be out of date.",
  "sessions.errorRetry": "Retry sessions",
  "sessions.unverified": "Sessions are unverified.",
  "sessions.verifyAction": "Load sessions",
  "sessions.refreshing": "Refreshing sessions…",
  "sessions.count": "{count} sessions",
  "sessions.detailLoading": "Loading connections…",
  "sessions.detailRefreshing": "Refreshing connections…",
  "sessions.detailErrorTitle": "We could not load the connections",
  "sessions.detailStale": "The retained connections may be out of date.",
  "sessions.detailRetry": "Retry {name}'s connections",
  "sessions.detailRefresh": "Refresh {name}'s connections",
  "sessions.currentBadge": "Your current session",
  "sessions.currentHelp": "Use Sign out to close it.",
  "sessions.revokeAction": "Close session",
  "sessions.revokeLabel": "Close {name}'s session on {device}",
  "sessions.ip": "IP address",
  "sessions.start": "Start · UTC",
  "sessions.expiry": "Expires · UTC",
  "sessions.emptyDetail": "No active connections in this query.",
  "sessions.detailUnverified": "Connections are unverified. Open the user to see them.",
  "sessions.emptyTitle": "No users for these filters",
  "sessions.emptyDescription": "Try another search or reset the filters.",
  "sessions.range": "Showing {start}–{end} of {total} filtered users",
  "sessions.paginationLabel": "Sessions by user pagination",
  "sessions.toastRevoked": "{name}'s session closed",
  "dialog.title": "Close session",
  "dialog.description": "Confirm the connection you want to close.",
  "dialog.question": "Do you want to close this session?",
  "dialog.errorTitle": "The session was not closed",
  "dialog.cancel": "Cancel",
  "dialog.pending": "Closing session…",
  "dialog.confirm": "Confirm closure",
  "dialog.busy": "Closing session",
  "dialog.errorCurrentSession": "To close your current session, use Sign out in the account menu.",
  "dialog.errorSessionNotFound":
    "The session is no longer active. Close this and back to the list.",
  "dialog.errorValidation":
    "The server rejected the closure. The current session is only closed from Sign out.",
  "dialog.errorForbidden": "You are not allowed to close this session.",
  "dialog.errorUnauthenticated": "Sign in again to continue.",
  "dialog.errorUnexpected": "We could not close the session. Please try again."
}

export type IamSessionsMessageKey = keyof typeof SOURCE_MESSAGES

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<IamSessionsMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the sessions flow in `locale`, with the authored placeholders resolved. An unsupported
 * locale resolves to the Spanish source, the same fallback the private scopes use when the loaded
 * session carries no verified language.
 */
export function iamSessionsMessage(
  locale: AppLocale,
  key: IamSessionsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Copy key of a revocation failure, mirroring the arms the dialog already distinguished. Only the
 * documented code selects the copy: the server's own message is never printed.
 */
export function iamSessionRevokeErrorKey(code: UserSessionErrorCode): IamSessionsMessageKey {
  switch (code) {
    case "CURRENT_SESSION":
      return "dialog.errorCurrentSession"
    case "SESSION_NOT_FOUND":
      return "dialog.errorSessionNotFound"
    case "VALIDATION":
      return "dialog.errorValidation"
    case "FORBIDDEN":
      return "dialog.errorForbidden"
    case "UNAUTHENTICATED":
      return "dialog.errorUnauthenticated"
    default:
      return "dialog.errorUnexpected"
  }
}
