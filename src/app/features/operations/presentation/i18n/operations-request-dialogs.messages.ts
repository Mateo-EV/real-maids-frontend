import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { OperationsErrorCode } from "../../domain/errors/operations.error"

/**
 * T7/S1 — copy of the three dialogs the internal request workflow owns: the create/edit editor, the
 * cancellation confirmation and the order-creation confirmation.
 *
 * It lives with the feature instead of in the shared `core/i18n` catalog: that one is namespaced by
 * owner and only carries the shell/portal copy, while this text is resolved exclusively by these
 * three consumers. The runtime is the existing one — the pages read `language()` from the
 * `/admin` scope and hand the signal over through their dialog context, because the dialogs are
 * attached from the root `HlmDialogService` injector and cannot reach the shell's scope. A consumer
 * that hands nothing keeps the authored Spanish, which is the root scope default.
 *
 * Spanish is the source catalog; the English catalog is typed as complete, so a key added here
 * cannot ship half-translated. Backend content (customer, property, service type, ids, dates and
 * amounts) never travels through this file: it is printed literally in every locale. Validation and
 * write failures are stored as kinds/keys and resolved in the template, so a confirmed language
 * change re-renders an open dialog instead of freezing the previous locale.
 */
const SOURCE_MESSAGES = {
  "common.missing": "{label} no disponible en el catálogo actual",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "common.cancel": "Cancelar",
  "editor.titleCreate": "Crear solicitud",
  "editor.titleEdit": "Editar solicitud",
  "editor.descriptionEdit":
    "Solicitud ID {id} · Cliente: {customer} · ID {customerId}. El cliente no cambia. Puedes conservar las referencias originales; para cambiarlas selecciona opciones activas verificadas.",
  "editor.descriptionGuided":
    "Solicitud guiada desde el prospecto: el cliente verificado no cambia. Ajusta la propiedad activa, el tipo de servicio y la fecha si hace falta.",
  "editor.descriptionCreate":
    "Selecciona un cliente, su propiedad activa y un tipo de servicio del catálogo.",
  "editor.errorTitle": "No se completó el guardado",
  "editor.legend": "Datos de la solicitud",
  "editor.guidedLabel": "Cliente del prospecto",
  "editor.guidedHelp":
    "El cliente viene del prospecto y se verifica con su ficha antes de guardar. No se puede elegir otro cliente en esta solicitud.",
  "editor.guidedVerifying": "Verificando el cliente del prospecto…",
  "editor.guidedSelected": "Cliente del prospecto: {name} · ID {id}",
  "editor.guidedInvalidTitle": "El cliente del prospecto no es válido",
  "editor.guidedInvalidDescription":
    "Cierra esta solicitud y vuelve al prospecto para reintentar el enlace.",
  "editor.guidedInactiveTitle": "El cliente del prospecto no está activo",
  "editor.guidedInactiveDescription":
    "No se puede crear una solicitud para un cliente inactivo. Actívalo en CRM y vuelve a verificar el cliente.",
  "editor.guidedFailedTitle": "No se pudo verificar el cliente del prospecto",
  "editor.guidedFailedDescription":
    "Vuelve a verificar el cliente antes de guardar. Tu selección se conserva.",
  "editor.verifyCustomer": "Verificar cliente",
  "editor.required": "{label} (obligatorio)",
  "editor.catalogCustomer": "Cliente",
  "editor.catalogProperty": "Propiedad",
  "editor.catalogServiceType": "Tipo de servicio",
  "editor.placeholderCustomer": "Selecciona cliente",
  "editor.placeholderProperty": "Selecciona propiedad",
  "editor.placeholderServiceType": "Selecciona tipo de servicio",
  "editor.searchCustomer": "Buscar cliente…",
  "editor.searchProperty": "Buscar propiedad…",
  "editor.searchServiceType": "Buscar tipo de servicio…",
  "editor.emptyCustomer": "Sin clientes para esta búsqueda.",
  "editor.emptyProperty": "Sin propiedades activas del cliente.",
  "editor.emptyServiceType": "Sin tipos de servicio en el catálogo recibido.",
  "editor.errorCustomer": "No se pudieron cargar los clientes.",
  "editor.errorProperty": "No se pudieron cargar las propiedades.",
  "editor.errorServiceType": "No se pudieron cargar los tipos de servicio.",
  "editor.loadingCustomer": "Cargando clientes…",
  "editor.loadingProperty": "Cargando propiedades…",
  "editor.loadingServiceType": "Cargando tipos de servicio…",
  "editor.emptyStatusCustomer": "No hay clientes en el catálogo recibido.",
  "editor.emptyStatusProperty": "No hay propiedades activas en el catálogo recibido.",
  "editor.emptyStatusServiceType": "No hay tipos de servicio en el catálogo recibido.",
  "editor.loadFailedDescription":
    "Abre el selector y usa el botón de recarga para verificar las opciones. Tu borrador se conserva.",
  "editor.guidedPropertyInactive":
    "El cliente del prospecto está inactivo; no hay propiedades para elegir.",
  "editor.propertyNeedsGuidedCustomer":
    "Verifica el cliente del prospecto para cargar sus propiedades.",
  "editor.propertyNeedsCustomer": "Selecciona primero un cliente activo verificado.",
  "editor.selectedCustomer": "Cliente seleccionado: {name} · ID {id}",
  "editor.removePrefilledProperty": "Quitar propiedad preseleccionada",
  "editor.noAlias": "Sin alias",
  "editor.customerUnavailable": "no disponible en esta página",
  "editor.descriptionLabel": "Descripción (opcional)",
  "editor.descriptionHelp": "Hasta 2000 caracteres. Se omiten espacios al inicio y al final.",
  "editor.dateLabel": "Fecha deseada (opcional)",
  "editor.dateHelp": "Fecha de calendario. El servidor valida la política de fechas del servicio.",
  "editor.saveCreate": "Crear solicitud",
  "editor.saveEdit": "Guardar cambios",
  "editor.pending": "Guardando…",
  "editor.spinner": "Guardando",
  "editor.refreshChoices":
    "Actualiza los catálogos de las opciones seleccionadas antes de guardar.",
  "editor.verifyGuided": "Verifica el cliente del prospecto antes de guardar.",
  "editor.errorForbidden": "No tienes permiso para realizar esta operación.",
  "editor.errorInvalidData": "Revisa los datos y las opciones seleccionadas.",
  "editor.errorConflict": "Los datos entran en conflicto. Revisa la solicitud antes de reintentar.",
  "editor.errorNotFound": "Una opción ya no está disponible. Revisa los catálogos.",
  "editor.errorUnconfigured": "El servicio no está disponible en este entorno.",
  "editor.errorUnconfirmed":
    "No se pudo confirmar el guardado. Consulta las solicitudes antes de reintentar.",
  "validation.customerCreate": "Selecciona un cliente activo verificado.",
  "validation.customerGuided": "Vuelve a verificar el cliente del prospecto antes de guardar.",
  "validation.property": "Selecciona una propiedad activa verificada del cliente.",
  "validation.serviceType": "Selecciona un tipo de servicio verificado.",
  "validation.description": "Usa como máximo 2000 caracteres.",
  "validation.date": "Ingresa una fecha de calendario válida.",
  "cancel.title": "Cancelar solicitud",
  "cancel.description": "Solicitud {id} · {customer} · Cliente ID {customerId}",
  "cancel.irreversible": "Esta acción es irreversible. La solicitud pasará a cancelada.",
  "cancel.errorTitle": "No se confirmó la cancelación",
  "cancel.legend": "Confirmación de cancelación",
  "cancel.reasonLabel": "Motivo (obligatorio)",
  "cancel.reasonHelp":
    "Entre 1 y 250 caracteres. Se omiten espacios al inicio y al final. Si se pierde la respuesta, consulta el estado antes de volver a intentar.",
  "cancel.validation": "Escribe un motivo de entre 1 y 250 caracteres.",
  "cancel.confirm": "Confirmar cancelación",
  "cancel.pending": "Cancelando…",
  "cancel.spinner": "Cancelando solicitud",
  "cancel.errorForbidden": "No tienes permiso para cancelar esta solicitud.",
  "cancel.errorNotFound": "La solicitud ya no está disponible. Cierra y vuelve a consultarla.",
  "cancel.errorInvalidData":
    "Revisa el motivo y el estado actual de la solicitud antes de reintentar.",
  "cancel.errorConflict":
    "La solicitud cambió o está en conflicto. Consulta su estado antes de reintentar.",
  "cancel.errorUnconfirmed":
    "No se pudo confirmar la cancelación. Consulta el estado antes de reintentar; la solicitud pudo haberse procesado.",
  "orderCreate.title": "Crear orden",
  "orderCreate.description": "Solicitud {id} · {customer} · Cliente ID {customerId}",
  "orderCreate.warning":
    "Esta acción es irreversible: la solicitud pasará a atendida y se creará una orden pendiente. No es una operación idempotente. No vuelvas a enviarla sin comprobar su estado si se pierde la respuesta.",
  "orderCreate.errorTitle": "No se confirmó la creación",
  "orderCreate.legend": "Confirmación de creación de orden",
  "orderCreate.amountLabel": "Importe estimado (opcional)",
  "orderCreate.amountHelp":
    "De 0 a 99999999.99. Usa punto y hasta dos decimales; vacío significa sin importe registrado.",
  "orderCreate.observationLabel": "Observación (opcional)",
  "orderCreate.observationHelp":
    "Hasta 2000 caracteres. Un campo vacío o solo con espacios se envía sin observación.",
  "orderCreate.validationAmount":
    "Usa un importe de 0 a 99999999.99, con punto y hasta dos decimales.",
  "orderCreate.validationObservation": "La observación admite hasta 2000 caracteres.",
  "orderCreate.confirm": "Confirmar creación",
  "orderCreate.pending": "Creando…",
  "orderCreate.spinner": "Creando orden",
  "orderCreate.errorForbidden": "No tienes permiso para crear esta orden.",
  "orderCreate.errorNotFound": "La solicitud ya no está disponible. Cierra y vuelve a consultarla.",
  "orderCreate.errorInvalidData": "Revisa el importe, la observación y el estado de la solicitud.",
  "orderCreate.errorConflict":
    "La solicitud cambió o ya fue atendida. Consulta su estado antes de reintentar.",
  "orderCreate.errorUnconfirmed":
    "No se pudo confirmar la creación. Consulta el estado antes de reintentar; la solicitud pudo haberse procesado."
} as const

/** Every key the three request dialogs can render, derived from the Spanish source. */
export type OperationsRequestDialogsMessageKey = keyof typeof SOURCE_MESSAGES

/** Exposed for the catalog spec: the source must stay complete in both locales. */
export const OPERATIONS_REQUEST_DIALOGS_SOURCE_MESSAGES = SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsRequestDialogsMessageKey, string>> = {
  "common.missing": "{label} not available in the current catalog",
  "common.session": "Your session is not available. Sign in again.",
  "common.cancel": "Cancel",
  "editor.titleCreate": "Create request",
  "editor.titleEdit": "Edit request",
  "editor.descriptionEdit":
    "Request ID {id} · Customer: {customer} · ID {customerId}. The customer does not change. You can keep the original references; to change them, select verified active options.",
  "editor.descriptionGuided":
    "Request guided from the prospect: the verified customer does not change. Adjust the active property, the service type and the date if needed.",
  "editor.descriptionCreate":
    "Select a customer, its active property and a service type from the catalog.",
  "editor.errorTitle": "The save did not complete",
  "editor.legend": "Request details",
  "editor.guidedLabel": "Prospect customer",
  "editor.guidedHelp":
    "The customer comes from the prospect and is verified through its profile before saving. Another customer cannot be chosen in this request.",
  "editor.guidedVerifying": "Verifying the prospect customer…",
  "editor.guidedSelected": "Prospect customer: {name} · ID {id}",
  "editor.guidedInvalidTitle": "The prospect customer is not valid",
  "editor.guidedInvalidDescription":
    "Close this request and go back to the prospect to retry the link.",
  "editor.guidedInactiveTitle": "The prospect customer is not active",
  "editor.guidedInactiveDescription":
    "A request cannot be created for an inactive customer. Activate it in CRM and verify the customer again.",
  "editor.guidedFailedTitle": "The prospect customer could not be verified",
  "editor.guidedFailedDescription":
    "Verify the customer again before saving. Your selection is kept.",
  "editor.verifyCustomer": "Verify customer",
  "editor.required": "{label} (required)",
  "editor.catalogCustomer": "Customer",
  "editor.catalogProperty": "Property",
  "editor.catalogServiceType": "Service type",
  "editor.placeholderCustomer": "Select customer",
  "editor.placeholderProperty": "Select property",
  "editor.placeholderServiceType": "Select service type",
  "editor.searchCustomer": "Search customer…",
  "editor.searchProperty": "Search property…",
  "editor.searchServiceType": "Search service type…",
  "editor.emptyCustomer": "No customers match this search.",
  "editor.emptyProperty": "No active properties for the customer.",
  "editor.emptyServiceType": "No service types in the received catalog.",
  "editor.errorCustomer": "Customers could not be loaded.",
  "editor.errorProperty": "Properties could not be loaded.",
  "editor.errorServiceType": "Service types could not be loaded.",
  "editor.loadingCustomer": "Loading customers…",
  "editor.loadingProperty": "Loading properties…",
  "editor.loadingServiceType": "Loading service types…",
  "editor.emptyStatusCustomer": "There are no customers in the received catalog.",
  "editor.emptyStatusProperty": "There are no active properties in the received catalog.",
  "editor.emptyStatusServiceType": "There are no service types in the received catalog.",
  "editor.loadFailedDescription":
    "Open the picker and use the reload button to verify the options. Your draft is kept.",
  "editor.guidedPropertyInactive":
    "The prospect customer is inactive; there are no properties to choose.",
  "editor.propertyNeedsGuidedCustomer": "Verify the prospect customer to load its properties.",
  "editor.propertyNeedsCustomer": "Select a verified active customer first.",
  "editor.selectedCustomer": "Selected customer: {name} · ID {id}",
  "editor.removePrefilledProperty": "Remove preselected property",
  "editor.noAlias": "No alias",
  "editor.customerUnavailable": "not available on this page",
  "editor.descriptionLabel": "Description (optional)",
  "editor.descriptionHelp": "Up to 2000 characters. Leading and trailing spaces are trimmed.",
  "editor.dateLabel": "Requested date (optional)",
  "editor.dateHelp": "Calendar date. The server validates the service date policy.",
  "editor.saveCreate": "Create request",
  "editor.saveEdit": "Save changes",
  "editor.pending": "Saving…",
  "editor.spinner": "Saving",
  "editor.refreshChoices": "Refresh the catalogs of the selected options before saving.",
  "editor.verifyGuided": "Verify the prospect customer before saving.",
  "editor.errorForbidden": "You do not have permission to perform this operation.",
  "editor.errorInvalidData": "Review the data and the selected options.",
  "editor.errorConflict": "The data conflicts. Review the request before retrying.",
  "editor.errorNotFound": "An option is no longer available. Review the catalogs.",
  "editor.errorUnconfigured": "The service is not available in this environment.",
  "editor.errorUnconfirmed": "The save could not be confirmed. Check the requests before retrying.",
  "validation.customerCreate": "Select a verified active customer.",
  "validation.customerGuided": "Verify the prospect customer again before saving.",
  "validation.property": "Select a verified active property of the customer.",
  "validation.serviceType": "Select a verified service type.",
  "validation.description": "Use at most 2000 characters.",
  "validation.date": "Enter a valid calendar date.",
  "cancel.title": "Cancel request",
  "cancel.description": "Request {id} · {customer} · Customer ID {customerId}",
  "cancel.irreversible": "This action is irreversible. The request will be cancelled.",
  "cancel.errorTitle": "The cancellation was not confirmed",
  "cancel.legend": "Cancellation confirmation",
  "cancel.reasonLabel": "Reason (required)",
  "cancel.reasonHelp":
    "Between 1 and 250 characters. Leading and trailing spaces are trimmed. If the response is lost, check the status before trying again.",
  "cancel.validation": "Write a reason between 1 and 250 characters.",
  "cancel.confirm": "Confirm cancellation",
  "cancel.pending": "Cancelling…",
  "cancel.spinner": "Cancelling request",
  "cancel.errorForbidden": "You do not have permission to cancel this request.",
  "cancel.errorNotFound": "The request is no longer available. Close and check it again.",
  "cancel.errorInvalidData":
    "Review the reason and the current status of the request before retrying.",
  "cancel.errorConflict":
    "The request changed or is in conflict. Check its status before retrying.",
  "cancel.errorUnconfirmed":
    "The cancellation could not be confirmed. Check the status before retrying; the request may have been processed.",
  "orderCreate.title": "Create order",
  "orderCreate.description": "Request {id} · {customer} · Customer ID {customerId}",
  "orderCreate.warning":
    "This action is irreversible: the request will move to attended and a pending order will be created. It is not an idempotent operation. Do not submit it again without checking its status if the response is lost.",
  "orderCreate.errorTitle": "The creation was not confirmed",
  "orderCreate.legend": "Order creation confirmation",
  "orderCreate.amountLabel": "Estimated amount (optional)",
  "orderCreate.amountHelp":
    "From 0 to 99999999.99. Use a dot and up to two decimals; empty means no amount recorded.",
  "orderCreate.observationLabel": "Observation (optional)",
  "orderCreate.observationHelp":
    "Up to 2000 characters. An empty or blank field is sent without an observation.",
  "orderCreate.validationAmount":
    "Use an amount from 0 to 99999999.99, with a dot and up to two decimals.",
  "orderCreate.validationObservation": "The observation allows up to 2000 characters.",
  "orderCreate.confirm": "Confirm creation",
  "orderCreate.pending": "Creating…",
  "orderCreate.spinner": "Creating order",
  "orderCreate.errorForbidden": "You do not have permission to create this order.",
  "orderCreate.errorNotFound": "The request is no longer available. Close and check it again.",
  "orderCreate.errorInvalidData":
    "Review the amount, the observation and the status of the request.",
  "orderCreate.errorConflict":
    "The request changed or was already attended. Check its status before retrying.",
  "orderCreate.errorUnconfirmed":
    "The creation could not be confirmed. Check the status before retrying; the request may have been processed."
}

/** Exposed for the catalog spec: the English catalog must stay complete. */
export const OPERATIONS_REQUEST_DIALOGS_ENGLISH_MESSAGES = ENGLISH_MESSAGES

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<OperationsRequestDialogsMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of these dialogs in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function operationsRequestDialogsMessage(
  locale: AppLocale,
  key: OperationsRequestDialogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** Write failure of the create/edit editor, as a copy key: the server text is never printed. */
export function operationsRequestEditorErrorKey(
  code: OperationsErrorCode
): OperationsRequestDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "editor.errorForbidden"
    case "INVALID_DATA":
      return "editor.errorInvalidData"
    case "CONFLICT":
      return "editor.errorConflict"
    case "UNAUTHENTICATED":
      return "common.session"
    case "NOT_FOUND":
      return "editor.errorNotFound"
    case "UNCONFIGURED":
      return "editor.errorUnconfigured"
    default:
      return "editor.errorUnconfirmed"
  }
}

/** Write failure of the cancellation confirmation. */
export function operationsRequestCancelErrorKey(
  code: OperationsErrorCode
): OperationsRequestDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "cancel.errorForbidden"
    case "NOT_FOUND":
      return "cancel.errorNotFound"
    case "UNAUTHENTICATED":
      return "common.session"
    case "INVALID_DATA":
      return "cancel.errorInvalidData"
    case "CONFLICT":
      return "cancel.errorConflict"
    default:
      return "cancel.errorUnconfirmed"
  }
}

/** Write failure of the order-creation confirmation. */
export function operationsRequestOrderCreateErrorKey(
  code: OperationsErrorCode
): OperationsRequestDialogsMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "orderCreate.errorForbidden"
    case "NOT_FOUND":
      return "orderCreate.errorNotFound"
    case "UNAUTHENTICATED":
      return "common.session"
    case "INVALID_DATA":
      return "orderCreate.errorInvalidData"
    case "CONFLICT":
      return "orderCreate.errorConflict"
    default:
      return "orderCreate.errorUnconfirmed"
  }
}
