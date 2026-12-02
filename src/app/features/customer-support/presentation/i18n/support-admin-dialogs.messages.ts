import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerSupportErrorCode } from "../../domain/errors/customer-support.error"

/**
 * T8/S1 — copy of the three staff overlays of the support module: the create dialog the inbox
 * opens, and the reply and change-state dialogs the detail page opens.
 *
 * Owned by this workflow, like the page catalog next to it: the shared `core/i18n` catalog does not
 * grow per feature, the portal keeps its own file, and `support-admin.messages.ts` stays with the
 * pages. The runtime is the existing one, with the documented extra hop these overlays need: they
 * are created by the root `HlmDialogService`, whose injector is the root injector, so they cannot
 * reach the `LocaleScope` the `/admin` shell installs. Each consumer therefore hands its reactive
 * read over through the existing context (`locale?: Signal<AppLocale>`), the dialog resolves
 * `context.locale ?? LocaleScope.language`, and a consumer that hands nothing keeps the previous
 * behaviour (the root scope, which reports no verified session and is therefore Spanish).
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (request id, subject, current state code and name, customer and type names, which targets the
 * catalog offers) is printed literally in every locale and never travels through this file; the
 * transition table stays the server's authority.
 */
const SOURCE_MESSAGES = {
  "common.cancel": "Cancelar",
  "common.busy": "Guardando",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "common.retry": "Reintentar",
  "common.conflict": "Hay otra operación en curso. Espera un momento y reintenta.",
  "common.unavailable": "El servicio de soporte no está disponible en este momento.",
  "create.title": "Crear atención",
  "create.description":
    "Registra una atención de soporte para un cliente. El servidor valida el alta y los permisos.",
  "create.errorTitle": "No se creó la atención",
  "create.legend": "Datos de la atención",
  "create.customerLabel": "Cliente (obligatorio)",
  "create.customerPicker": "Cliente",
  "create.customerPlaceholder": "Selecciona cliente",
  "create.customerEmpty": "Sin clientes para esta búsqueda.",
  "create.customerSearch": "Buscar cliente…",
  "create.customerError": "No se pudieron cargar los clientes.",
  "create.customerUnavailable": "Cliente no disponible en esta página",
  "create.typeLabel": "Tipo de atención (obligatorio)",
  "create.typePlaceholder": "Selecciona tipo de atención",
  "create.typeLoading": "Cargando tipos…",
  "create.typeError": "No se pudieron cargar los tipos de atención.",
  "create.typeEmpty": "No hay tipos de atención en el catálogo recibido.",
  "create.typeUnavailable": "Tipo no disponible en el catálogo actual",
  "create.subjectLabel": "Asunto (obligatorio)",
  "create.subjectHelp": "Hasta {max} caracteres. Se omiten espacios al inicio y al final.",
  "create.descriptionLabel": "Descripción (obligatoria)",
  "create.descriptionHelp": "Hasta {max} caracteres. Se omiten espacios al inicio y al final.",
  "create.submit": "Crear atención",
  "create.submitting": "Creando…",
  "create.customerRequired": "Selecciona un cliente activo verificado.",
  "create.typeRequired": "Selecciona un tipo de atención verificado.",
  "create.subjectRequired": "El asunto es obligatorio.",
  "create.descriptionRequired": "La descripción es obligatoria.",
  "create.maxLength": "Usa como máximo {max} caracteres.",
  "create.catalogsStale": "Actualiza los catálogos de las opciones seleccionadas antes de guardar.",
  "create.forbidden": "No tienes permiso para crear esta atención.",
  "create.validation": "Revisa el asunto, la descripción y las opciones seleccionadas.",
  "create.notFound": "El cliente o el tipo ya no están disponibles. Revisa las opciones.",
  "create.unconfirmed": "No se pudo confirmar el alta. Consulta la bandeja antes de reintentar.",
  "message.title": "Agregar mensaje",
  "message.description":
    "Atención #{id} · {subject}. El servidor registra el autor y la fecha, y decide si el mensaje mueve el estado.",
  "message.errorTitle": "No se agregó el mensaje",
  "message.legend": "Mensaje de seguimiento",
  "message.label": "Mensaje (obligatorio)",
  "message.help": "Hasta {max} caracteres. Se omiten espacios al inicio y al final.",
  "message.required": "El mensaje es obligatorio.",
  "message.maxLength": "Usa como máximo {max} caracteres.",
  "message.submit": "Agregar mensaje",
  "message.submitting": "Agregando…",
  "message.forbidden": "No tienes permiso para responder esta atención.",
  "message.notFound": "La atención ya no está disponible. Cierra y vuelve a consultarla.",
  "message.validation": "Revisa el mensaje: el servidor no lo aceptó.",
  "message.unconfirmed":
    "No se pudo confirmar el mensaje. Consulta el seguimiento antes de reintentar.",
  "state.title": "Cambiar estado",
  "state.description":
    "Atención #{id} · {subject}. Estado actual: {state} · {stateName}. El servidor decide si el cambio es válido para este estado; su respuesta manda.",
  "state.errorTitle": "No se cambió el estado",
  "state.legend": "Cambio de estado",
  "state.targetLabel": "Estado destino (obligatorio)",
  "state.targetPlaceholder": "Selecciona estado destino",
  "state.messageLabel": "Mensaje (opcional)",
  "state.messageHelp":
    "Hasta {max} caracteres. Algunos cambios exigen responder al cliente; el servidor lo valida.",
  "state.targetRequired": "Selecciona un estado destino.",
  "state.maxLength": "Usa como máximo {max} caracteres.",
  "state.submit": "Cambiar estado",
  "state.submitting": "Cambiando…",
  "state.forbidden": "No tienes permiso para cambiar el estado de esta atención.",
  "state.validation":
    "El servidor rechazó el cambio de estado. Revisa el estado destino y el mensaje; puede requerir una respuesta o no estar permitido desde el estado actual.",
  "state.notFound": "La atención ya no está disponible. Cierra y vuelve a consultarla.",
  "state.unconfirmed":
    "No se pudo confirmar el cambio de estado. Consulta la atención antes de reintentar."
} as const

/** Every key the three staff overlays can render, derived from the Spanish source. */
export type SupportDialogsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<SupportDialogsMessageKey, string>> = {
  "common.cancel": "Cancel",
  "common.busy": "Saving",
  "common.session": "Your session is not available. Sign in again.",
  "common.retry": "Retry",
  "common.conflict": "Another operation is in progress. Wait a moment and retry.",
  "common.unavailable": "The support service is not available right now.",
  "create.title": "Create case",
  "create.description":
    "Register a support case for a customer. The server validates the creation and the permissions.",
  "create.errorTitle": "The case was not created",
  "create.legend": "Case details",
  "create.customerLabel": "Customer (required)",
  "create.customerPicker": "Customer",
  "create.customerPlaceholder": "Select a customer",
  "create.customerEmpty": "No customers for this search.",
  "create.customerSearch": "Search customer…",
  "create.customerError": "The customers could not be loaded.",
  "create.customerUnavailable": "Customer not available on this page",
  "create.typeLabel": "Case type (required)",
  "create.typePlaceholder": "Select a case type",
  "create.typeLoading": "Loading types…",
  "create.typeError": "The case types could not be loaded.",
  "create.typeEmpty": "There are no case types in the received catalog.",
  "create.typeUnavailable": "Type not available in the current catalog",
  "create.subjectLabel": "Subject (required)",
  "create.subjectHelp": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "create.descriptionLabel": "Description (required)",
  "create.descriptionHelp": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "create.submit": "Create case",
  "create.submitting": "Creating…",
  "create.customerRequired": "Select a verified active customer.",
  "create.typeRequired": "Select a verified case type.",
  "create.subjectRequired": "The subject is required.",
  "create.descriptionRequired": "The description is required.",
  "create.maxLength": "Use {max} characters at most.",
  "create.catalogsStale": "Refresh the catalogs of the selected options before saving.",
  "create.forbidden": "You do not have permission to create this case.",
  "create.validation": "Check the subject, the description and the selected options.",
  "create.notFound": "The customer or the type is no longer available. Check the options.",
  "create.unconfirmed": "We could not confirm the creation. Check the inbox before trying again.",
  "message.title": "Add message",
  "message.description":
    "Case #{id} · {subject}. The server records the author and the date, and decides whether the message moves the status.",
  "message.errorTitle": "The message was not added",
  "message.legend": "Follow-up message",
  "message.label": "Message (required)",
  "message.help": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "message.required": "The message is required.",
  "message.maxLength": "Use {max} characters at most.",
  "message.submit": "Add message",
  "message.submitting": "Adding…",
  "message.forbidden": "You do not have permission to reply to this case.",
  "message.notFound": "The case is no longer available. Close and open it again.",
  "message.validation": "Check the message: the server did not accept it.",
  "message.unconfirmed":
    "We could not confirm the message. Check the follow-up before trying again.",
  "state.title": "Change status",
  "state.description":
    "Case #{id} · {subject}. Current status: {state} · {stateName}. The server decides whether the change is valid for this status; its answer is authoritative.",
  "state.errorTitle": "The status was not changed",
  "state.legend": "Status change",
  "state.targetLabel": "Target status (required)",
  "state.targetPlaceholder": "Select a target status",
  "state.messageLabel": "Message (optional)",
  "state.messageHelp":
    "Up to {max} characters. Some changes require replying to the customer; the server validates it.",
  "state.targetRequired": "Select a target status.",
  "state.maxLength": "Use {max} characters at most.",
  "state.submit": "Change status",
  "state.submitting": "Changing…",
  "state.forbidden": "You do not have permission to change the status of this case.",
  "state.validation":
    "The server rejected the status change. Check the target status and the message; it may require a reply or may not be allowed from the current status.",
  "state.notFound": "The case is no longer available. Close and open it again.",
  "state.unconfirmed": "We could not confirm the status change. Check the case before trying again."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<SupportDialogsMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of these overlays in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, the same fallback the private
 * scopes use when the loaded session carries no verified language.
 */
export function supportDialogsMessage(
  locale: AppLocale,
  key: SupportDialogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** The create write failures, mapped by documented code; a code that is not listed is generic. */
export function supportCreateErrorKey(code: CustomerSupportErrorCode): SupportDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "create.forbidden"
    case "VALIDATION":
      return "create.validation"
    case "NOT_FOUND":
      return "create.notFound"
    case "CONFLICT":
      return "common.conflict"
    case "UNAUTHENTICATED":
      return "common.session"
    case "UNAVAILABLE":
      return "common.unavailable"
    default:
      return "create.unconfirmed"
  }
}

/** The reply write failures, mapped by documented code. */
export function supportMessageErrorKey(code: CustomerSupportErrorCode): SupportDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "message.forbidden"
    case "NOT_FOUND":
      return "message.notFound"
    case "VALIDATION":
      return "message.validation"
    case "CONFLICT":
      return "common.conflict"
    case "UNAUTHENTICATED":
      return "common.session"
    case "UNAVAILABLE":
      return "common.unavailable"
    default:
      return "message.unconfirmed"
  }
}

/** The change-state write failures, mapped by documented code. */
export function supportStateErrorKey(code: CustomerSupportErrorCode): SupportDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "state.forbidden"
    case "VALIDATION":
      return "state.validation"
    case "NOT_FOUND":
      return "state.notFound"
    case "CONFLICT":
      return "common.conflict"
    case "UNAUTHENTICATED":
      return "common.session"
    case "UNAVAILABLE":
      return "common.unavailable"
    default:
      return "state.unconfirmed"
  }
}
