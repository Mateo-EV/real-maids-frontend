import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { QuickbooksErrorCode } from "../../domain/errors/quickbooks.error"

/**
 * T8/S1 — copy of the QuickBooks connection screen: the connection card, its read/action feedback
 * and the closed error codes it can render.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one, which is namespaced
 * by owner and would otherwise grow with every feature. The runtime is the existing one: `/admin`
 * installs `LocaleScope` through `AdminShell`, so the page inherits that scope, reads `language()`
 * and re-renders when the confirmed session language changes. Nothing here installs a scope,
 * mutates the session or depends on a new i18n library.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key cannot ship half-translated, and an unsupported locale resolves to
 * Spanish instead of failing or printing a key. Only app-owned copy lives here: the brand name, the
 * company name, environment, realm, authorizer, UTC instants, counts and every other backend value
 * are printed literally in both locales and never travel through this file.
 */
const SOURCE_MESSAGES = {
  "page.description": "Estado de la conexión de la empresa con QuickBooks.",
  "page.loading": "Cargando el estado de la conexión…",
  "page.refreshing": "Actualizando el estado de la conexión…",
  "page.stale": "La conexión mostrada puede estar desactualizada.",
  "page.retry": "Reintentar",
  "page.pendingConnect": "Conectando con QuickBooks…",
  "page.pendingDisconnect": "Desconectando de QuickBooks…",
  "page.actionNotice":
    "La conexión sigue en el estado mostrado; podés volver a intentarlo cuando quieras.",
  "card.title": "Conexión de QuickBooks",
  "card.connectedDescription": "Cuenta de QuickBooks vinculada a la operación.",
  "card.disconnectedDescription": "No hay una conexión activa con QuickBooks.",
  "card.disconnectedHint": "Conectá la cuenta de la empresa para volver a usar la integración.",
  "state.connected": "Conectado",
  "state.disconnected": "Desconectado",
  "field.company": "Empresa",
  "field.environment": "Entorno",
  "field.realm": "Identificador de la empresa",
  "field.authorizedBy": "Autorizado por",
  "field.lastConnected": "Última conexión (UTC)",
  "field.lastSynchronized": "Última sincronización (UTC)",
  "field.accessExpires": "Vigencia del acceso (UTC)",
  "field.notRecorded": "Sin registro",
  "action.refresh": "Actualizar estado",
  "action.connect": "Conectar QuickBooks",
  "action.disconnect": "Desconectar QuickBooks",
  "error.UNAUTHENTICATED":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para ver la conexión.",
  "error.FORBIDDEN": "No tenés permiso para ver la conexión con QuickBooks.",
  "error.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "error.UNCONFIGURED":
    "La conexión con QuickBooks no está disponible en este momento. Volvé a intentar.",
  "error.NOT_FOUND": "El servicio no encontró la conexión de la empresa.",
  "error.VALIDATION": "La consulta del estado de la conexión no es válida.",
  "error.INTEGRATION_REJECTED": "QuickBooks rechazó la consulta del estado de la conexión.",
  "error.INVALID_RESPONSE": "El servicio devolvió una respuesta inesperada para la conexión.",
  "error.UNEXPECTED": "Ocurrió un error inesperado al consultar la conexión.",
  "actionError.UNAUTHENTICATED": "Tu sesión no está disponible. Iniciá sesión de nuevo.",
  "actionError.FORBIDDEN_CONNECT": "No tenés permiso para conectar QuickBooks.",
  "actionError.FORBIDDEN_DISCONNECT": "No tenés permiso para desconectar QuickBooks.",
  "actionError.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "actionError.CONNECT_FAILED": "No se pudo conectar con QuickBooks. Volvé a intentar.",
  "actionError.DISCONNECT_FAILED": "No se pudo desconectar QuickBooks. Volvé a intentar."
} as const

/** Every key the connection screen can render, derived from the Spanish source. */
export type QuickbooksConnectionMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<QuickbooksConnectionMessageKey, string>> = {
  "page.description": "The company's QuickBooks connection status.",
  "page.loading": "Loading the connection status…",
  "page.refreshing": "Refreshing the connection status…",
  "page.stale": "The connection shown may be out of date.",
  "page.retry": "Retry",
  "page.pendingConnect": "Connecting to QuickBooks…",
  "page.pendingDisconnect": "Disconnecting from QuickBooks…",
  "page.actionNotice": "The connection keeps the state shown; you can try again whenever you want.",
  "card.title": "QuickBooks connection",
  "card.connectedDescription": "QuickBooks account linked to the operation.",
  "card.disconnectedDescription": "There is no active QuickBooks connection.",
  "card.disconnectedHint": "Connect the company account to use the integration again.",
  "state.connected": "Connected",
  "state.disconnected": "Disconnected",
  "field.company": "Company",
  "field.environment": "Environment",
  "field.realm": "Company identifier",
  "field.authorizedBy": "Authorized by",
  "field.lastConnected": "Last connection (UTC)",
  "field.lastSynchronized": "Last synchronization (UTC)",
  "field.accessExpires": "Access validity (UTC)",
  "field.notRecorded": "Not recorded",
  "action.refresh": "Refresh status",
  "action.connect": "Connect QuickBooks",
  "action.disconnect": "Disconnect QuickBooks",
  "error.UNAUTHENTICATED": "Your session is not available. Sign in again to view the connection.",
  "error.FORBIDDEN": "You do not have permission to view the QuickBooks connection.",
  "error.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "error.UNCONFIGURED": "The QuickBooks connection is not available right now. Try again.",
  "error.NOT_FOUND": "The service did not find the company connection.",
  "error.VALIDATION": "The connection status query is not valid.",
  "error.INTEGRATION_REJECTED": "QuickBooks rejected the connection status query.",
  "error.INVALID_RESPONSE": "The service returned an unexpected response for the connection.",
  "error.UNEXPECTED": "An unexpected error occurred while reading the connection.",
  "actionError.UNAUTHENTICATED": "Your session is not available. Sign in again.",
  "actionError.FORBIDDEN_CONNECT": "You do not have permission to connect QuickBooks.",
  "actionError.FORBIDDEN_DISCONNECT": "You do not have permission to disconnect QuickBooks.",
  "actionError.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "actionError.CONNECT_FAILED": "QuickBooks could not be connected. Try again.",
  "actionError.DISCONNECT_FAILED": "QuickBooks could not be disconnected. Try again."
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<QuickbooksConnectionMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the connection screen in `locale`. An unsupported locale resolves to the Spanish source,
 * the same fallback the private scopes use when the loaded session carries no verified language.
 */
export function quickbooksConnectionMessage(
  locale: AppLocale,
  key: QuickbooksConnectionMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Read failure as a copy key. The closed code is the only input, so the rendered copy is resolved
 * from the active locale instead of being frozen as a Spanish string when the read settles, and the
 * server text is never printed.
 */
export function quickbooksReadErrorKey(code: QuickbooksErrorCode): QuickbooksConnectionMessageKey {
  switch (code) {
    case "UNAUTHENTICATED":
      return "error.UNAUTHENTICATED"
    case "FORBIDDEN":
      return "error.FORBIDDEN"
    case "NETWORK":
      return "error.NETWORK"
    case "UNCONFIGURED":
      return "error.UNCONFIGURED"
    case "NOT_FOUND":
      return "error.NOT_FOUND"
    case "VALIDATION":
      return "error.VALIDATION"
    case "INTEGRATION_REJECTED":
      return "error.INTEGRATION_REJECTED"
    case "INVALID_RESPONSE":
      return "error.INVALID_RESPONSE"
    default:
      return "error.UNEXPECTED"
  }
}

/** Connect/disconnect failure as a copy key; a permission refusal names the action it refused. */
export function quickbooksActionErrorKey(
  action: "connect" | "disconnect",
  code: QuickbooksErrorCode
): QuickbooksConnectionMessageKey {
  if (code === "UNAUTHENTICATED") return "actionError.UNAUTHENTICATED"
  if (code === "FORBIDDEN")
    return action === "connect"
      ? "actionError.FORBIDDEN_CONNECT"
      : "actionError.FORBIDDEN_DISCONNECT"
  if (code === "NETWORK") return "actionError.NETWORK"
  return action === "connect" ? "actionError.CONNECT_FAILED" : "actionError.DISCONNECT_FAILED"
}
