import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerErrorCode } from "../../domain/errors/customer.error"

/**
 * T5/S1 — copy of the customer relations surfaces: the contacts list and its editor, the preferences
 * list and its editor, and the read-only customer history panel.
 *
 * It is a flow-owned catalog of its own instead of an entry in `crm-catalog.messages.ts` or in the
 * shared `core/i18n` one: the listing catalog belongs to that flow and the shared catalog is
 * namespaced by owner and would otherwise grow with every feature, while this copy is only ever
 * resolved by these five consumers. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, the detail page and its projected panels inherit that scope and
 * read `language()` from it. The two editors are created by the root `HlmDialogService`, whose
 * component injector is the root one, so they never reach the shell's element injector: the panel
 * that opens them hands its own `LocaleScope` language signal over through the dialog context, which
 * keeps one source of truth and stays reactive while a locale change happens with the dialog open.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Content the backend supplies — contact
 * names, positions, emails, phones and ids, preference type/detail, property aliases and addresses,
 * request/order/support ids, codes, statuses, service types, amounts, dates and descriptions — never
 * travels through this file: it is printed literally in every locale. Server error text never does
 * either: a write failure is mapped to a key by its code. Documented validation rules (required name,
 * 120/80/120/30 characters, valid email, required preference type/detail, 50-character type) are
 * unchanged; only their wording comes from here.
 */
const SOURCE_MESSAGES = {
  "common.name": "Nombre",
  "common.position": "Cargo",
  "common.email": "Correo",
  "common.phone": "Teléfono",
  "common.status": "Estado",
  "common.actions": "Acciones",
  "common.type": "Tipo",
  "common.scope": "Alcance",
  "common.detail": "Detalle",
  "common.notRegistered": "No registrado",
  "common.active": "Activo",
  "common.inactive": "Inactivo",
  "common.edit": "Editar",
  "common.cancel": "Cancelar",
  "common.saving": "Guardando…",
  "common.savingLabel": "Guardando",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.verifySession": "Verifica tu sesión y permisos o vuelve a intentarlo.",
  "common.required": "Completa este campo.",
  "write.forbidden": "No tienes permiso para realizar esta operación.",
  "write.unauthenticated": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "write.unavailable": "El servicio de clientes no está disponible en este entorno.",
  "write.network": "No se pudo conectar. Puedes reintentar.",
  "write.generic": "No se pudo confirmar la operación. Revisa el catálogo antes de reintentar.",
  "contacts.title": "Contactos",
  "contacts.description": "Contactos del cliente, incluidos los inactivos",
  "contacts.create": "Nuevo contacto",
  "contacts.loading": "Cargando contactos…",
  "contacts.refreshing": "Actualizando contactos…",
  "contacts.errorTitle": "No se pudieron consultar los contactos.",
  "contacts.retry": "Reintentar contactos",
  "contacts.emptyTitle": "No hay contactos registrados",
  "contacts.emptyDescription": "El servidor no devolvió contactos para este cliente.",
  "contacts.caption": "Contactos del cliente",
  "contacts.listLabel": "Contactos del cliente",
  "contacts.footer": "{count} contactos de este cliente",
  "contacts.footerUnverified": "Contactos sin verificar",
  "contacts.primary": "Principal",
  "contacts.editLabel": "Editar contacto {name}",
  "contacts.createdToast": "Contacto creado correctamente.",
  "contacts.updatedToast": "Contacto actualizado correctamente.",
  "contactDialog.createTitle": "Nuevo contacto",
  "contactDialog.editTitle": "Editar contacto",
  "contactDialog.customer": "Cliente: {name} · ID {id}",
  "contactDialog.contact": "Contacto: {name} · ID {id}",
  "contactDialog.errorTitle": "No se completó el guardado",
  "contactDialog.help":
    "Se omiten espacios al inicio y al final. Los opcionales vacíos se guardan como no registrados, también al editar.",
  "contactDialog.legend": "Datos del contacto",
  "contactDialog.nameLabel": "Nombre (obligatorio, máximo {max})",
  "contactDialog.positionLabel": "Cargo (opcional, máximo {max})",
  "contactDialog.emailLabel": "Correo (opcional, máximo {max})",
  "contactDialog.phoneLabel": "Teléfono (opcional, máximo {max})",
  "contactDialog.primaryLabel": "Contacto principal",
  "contactDialog.activeLabel": "Contacto activo",
  "contactDialog.save": "Guardar contacto",
  "contactDialog.error.required": "Ingresa el nombre.",
  "contactDialog.error.maxLength": "Usa como máximo {max} caracteres.",
  "contactDialog.error.email": "Ingresa un correo válido.",
  "contactDialog.write.notFound": "El contacto ya no está disponible. Cierra y vuelve a consultar.",
  "contactDialog.write.invalidInput": "Revisa los datos del contacto.",
  "contactDialog.write.conflict":
    "Los datos entran en conflicto. Revisa el contacto antes de reintentar.",
  "contactDialog.unconfirmed":
    "No se pudo confirmar el guardado. Consulta los contactos antes de reintentar.",
  "preferences.title": "Preferencias",
  "preferences.description": "Preferencias del cliente, incluidas las inactivas",
  "preferences.create": "Nueva preferencia",
  "preferences.loading": "Cargando preferencias…",
  "preferences.refreshing": "Actualizando preferencias…",
  "preferences.errorTitle": "No se pudieron consultar las preferencias.",
  "preferences.retry": "Reintentar preferencias",
  "preferences.emptyTitle": "No hay preferencias registradas",
  "preferences.emptyDescription": "El servidor no devolvió preferencias para este cliente.",
  "preferences.caption": "Preferencias del cliente",
  "preferences.listLabel": "Preferencias del cliente",
  "preferences.footer": "{count} preferencias de este cliente",
  "preferences.footerUnverified": "Preferencias sin verificar",
  "preferences.active": "Activa",
  "preferences.inactive": "Inactiva",
  "preferences.editLabel": "Editar preferencia {id}",
  "preferences.allCustomer": "Todo el cliente",
  "preferences.unverifiedProperty": "Propiedad ID {id} · Sin verificar en las opciones actuales",
  "preferences.inactiveSuffix": " · Inactiva",
  "preferences.createdToast": "Preferencia creada correctamente.",
  "preferences.updatedToast": "Preferencia actualizada correctamente.",
  "preferences.choicesLoading": "Cargando propiedades; puedes elegir Todo el cliente.",
  "preferences.choicesRefreshing":
    "Actualizando propiedades; las opciones pueden estar desactualizadas.",
  "preferences.choicesStale":
    "Las opciones de propiedades pueden estar desactualizadas. Reintenta desde Propiedades.",
  "preferences.choicesError":
    "No se pudieron consultar las propiedades; puedes elegir Todo el cliente.",
  "preferences.choicesUnverified": "Propiedades sin verificar; puedes elegir Todo el cliente.",
  "preferences.choicesEmpty": "No hay propiedades registradas para este cliente.",
  "preferences.choicesOptions": "Incluye propiedades inactivas del cliente.",
  "preferenceDialog.createTitle": "Nueva preferencia",
  "preferenceDialog.editTitle": "Editar preferencia",
  "preferenceDialog.customer": "Cliente: {name} · ID {id}",
  "preferenceDialog.preference": "Preferencia ID {id}",
  "preferenceDialog.errorTitle": "No se completó el guardado",
  "preferenceDialog.legend": "Datos de la preferencia",
  "preferenceDialog.scopeLabel": "Alcance",
  "preferenceDialog.typeLabel": "Tipo (obligatorio)",
  "preferenceDialog.detailLabel": "Detalle (obligatorio)",
  "preferenceDialog.allCustomer": "Todo el cliente",
  "preferenceDialog.unverifiedOption": "Propiedad sin verificar",
  "preferenceDialog.unknownHelp":
    "La asociación se conserva sin modificar. Para guardar, elige una propiedad verificada o cambia explícitamente a Todo el cliente.",
  "preferenceDialog.activeLabel": "Preferencia activa",
  "preferenceDialog.help":
    "Se omiten espacios al inicio y al final. Guardar reemplaza todos estos campos, también al editar.",
  "preferenceDialog.save": "Guardar preferencia",
  "preferenceDialog.error.required": "Completa este campo.",
  "preferenceDialog.error.maxLength": "Usa como máximo {max} caracteres.",
  "preferenceDialog.error.scope":
    "Elige una propiedad verificada del cliente o cambia explícitamente a Todo el cliente.",
  "preferenceDialog.write.notFound":
    "La preferencia ya no está disponible. Cierra y vuelve a consultar.",
  "preferenceDialog.write.invalidInput": "Revisa los datos y el alcance de la preferencia.",
  "preferenceDialog.write.conflict":
    "Los datos entran en conflicto. Revisa la preferencia antes de reintentar.",
  "preferenceDialog.unconfirmed":
    "No se pudo confirmar el guardado. Consulta las preferencias antes de reintentar.",
  "history.loading": "Cargando historial…",
  "history.refreshing": "Actualizando historial…",
  "history.notFoundTitle": "El historial ya no está disponible.",
  "history.notFoundDescription":
    "El cliente no existe o no está disponible para esta sesión. Volver a consultarlo no cambiará el resultado.",
  "history.errorTitle": "No se pudo consultar el historial.",
  "history.errorDescription": "Puede no estar disponible para tu sesión. Reintenta la consulta.",
  "history.stale": "Los datos pueden estar desactualizados.",
  "history.retry": "Reintentar historial",
  "history.intro":
    "Muestra reciente devuelta por el servidor, hasta {limit} registros por sección. Los totales son independientes; esta vista no permite recorrer el historial completo.",
  "history.requestsTitle": "Solicitudes de servicio",
  "history.ordersTitle": "Órdenes de servicio",
  "history.supportTitle": "Atención al cliente",
  "history.records": "Registros {start}–{end} de {total}",
  "history.requestHeading": "Solicitud #{id}",
  "history.desiredDate": "Fecha deseada:",
  "history.registeredAt": "Registro (UTC):",
  "history.estimatedAmount": "Importe estimado:",
  "history.createdAt": "Creación (UTC):",
  "history.order": "Orden:",
  "history.closedAt": "Cierre (UTC):",
  "history.requestsEmptyTitle": "No se devolvieron registros de solicitudes.",
  "history.ordersEmptyTitle": "No se devolvieron registros de órdenes.",
  "history.supportEmptyTitle": "No se devolvieron registros de atención.",
  "history.emptyDescription": "El resultado no establece permisos ni ausencia de todo el historial."
} as const

/** Every key these five surfaces can render, derived from the Spanish source. */
export type CrmCustomerRelationsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmCustomerRelationsMessageKey, string>> = {
  "common.name": "Name",
  "common.position": "Position",
  "common.email": "Email",
  "common.phone": "Phone",
  "common.status": "Status",
  "common.actions": "Actions",
  "common.type": "Type",
  "common.scope": "Scope",
  "common.detail": "Detail",
  "common.notRegistered": "Not registered",
  "common.active": "Active",
  "common.inactive": "Inactive",
  "common.edit": "Edit",
  "common.cancel": "Cancel",
  "common.saving": "Saving…",
  "common.savingLabel": "Saving",
  "common.stale": "The data may be out of date.",
  "common.verifySession": "Check your session and permissions or try again.",
  "common.required": "Complete this field.",
  "write.forbidden": "You do not have permission to perform this operation.",
  "write.unauthenticated": "Your session is not available. Sign in again.",
  "write.unavailable": "The customer service is not available in this environment.",
  "write.network": "The connection failed. You can retry.",
  "write.generic": "The operation could not be confirmed. Review the catalog before retrying.",
  "contacts.title": "Contacts",
  "contacts.description": "Customer contacts, including inactive ones",
  "contacts.create": "New contact",
  "contacts.loading": "Loading contacts…",
  "contacts.refreshing": "Refreshing contacts…",
  "contacts.errorTitle": "The contacts could not be loaded.",
  "contacts.retry": "Retry contacts",
  "contacts.emptyTitle": "No contacts registered",
  "contacts.emptyDescription": "The server returned no contacts for this customer.",
  "contacts.caption": "Customer contacts",
  "contacts.listLabel": "Customer contacts",
  "contacts.footer": "{count} contacts for this customer",
  "contacts.footerUnverified": "Contacts not verified",
  "contacts.primary": "Primary",
  "contacts.editLabel": "Edit contact {name}",
  "contacts.createdToast": "Contact created successfully.",
  "contacts.updatedToast": "Contact updated successfully.",
  "contactDialog.createTitle": "New contact",
  "contactDialog.editTitle": "Edit contact",
  "contactDialog.customer": "Customer: {name} · ID {id}",
  "contactDialog.contact": "Contact: {name} · ID {id}",
  "contactDialog.errorTitle": "The save was not completed",
  "contactDialog.help":
    "Leading and trailing spaces are trimmed. Empty optional fields are stored as not registered, also when editing.",
  "contactDialog.legend": "Contact details",
  "contactDialog.nameLabel": "Name (required, at most {max})",
  "contactDialog.positionLabel": "Position (optional, at most {max})",
  "contactDialog.emailLabel": "Email (optional, at most {max})",
  "contactDialog.phoneLabel": "Phone (optional, at most {max})",
  "contactDialog.primaryLabel": "Primary contact",
  "contactDialog.activeLabel": "Active contact",
  "contactDialog.save": "Save contact",
  "contactDialog.error.required": "Enter the name.",
  "contactDialog.error.maxLength": "Use at most {max} characters.",
  "contactDialog.error.email": "Enter a valid email.",
  "contactDialog.write.notFound": "The contact is no longer available. Close and reload the list.",
  "contactDialog.write.invalidInput": "Review the contact details.",
  "contactDialog.write.conflict": "The data conflicts. Review the contact before retrying.",
  "contactDialog.unconfirmed":
    "The save could not be confirmed. Check the contacts before retrying.",
  "preferences.title": "Preferences",
  "preferences.description": "Customer preferences, including inactive ones",
  "preferences.create": "New preference",
  "preferences.loading": "Loading preferences…",
  "preferences.refreshing": "Refreshing preferences…",
  "preferences.errorTitle": "The preferences could not be loaded.",
  "preferences.retry": "Retry preferences",
  "preferences.emptyTitle": "No preferences registered",
  "preferences.emptyDescription": "The server returned no preferences for this customer.",
  "preferences.caption": "Customer preferences",
  "preferences.listLabel": "Customer preferences",
  "preferences.footer": "{count} preferences for this customer",
  "preferences.footerUnverified": "Preferences not verified",
  "preferences.active": "Active",
  "preferences.inactive": "Inactive",
  "preferences.editLabel": "Edit preference {id}",
  "preferences.allCustomer": "Whole customer",
  "preferences.unverifiedProperty": "Property ID {id} · Not verified in the current options",
  "preferences.inactiveSuffix": " · Inactive",
  "preferences.createdToast": "Preference created successfully.",
  "preferences.updatedToast": "Preference updated successfully.",
  "preferences.choicesLoading": "Loading properties; you can choose Whole customer.",
  "preferences.choicesRefreshing": "Refreshing properties; the options may be out of date.",
  "preferences.choicesStale": "The property options may be out of date. Retry from Properties.",
  "preferences.choicesError": "The properties could not be loaded; you can choose Whole customer.",
  "preferences.choicesUnverified": "Properties not verified; you can choose Whole customer.",
  "preferences.choicesEmpty": "No properties are registered for this customer.",
  "preferences.choicesOptions": "It includes the customer's inactive properties.",
  "preferenceDialog.createTitle": "New preference",
  "preferenceDialog.editTitle": "Edit preference",
  "preferenceDialog.customer": "Customer: {name} · ID {id}",
  "preferenceDialog.preference": "Preference ID {id}",
  "preferenceDialog.errorTitle": "The save was not completed",
  "preferenceDialog.legend": "Preference details",
  "preferenceDialog.scopeLabel": "Scope",
  "preferenceDialog.typeLabel": "Type (required)",
  "preferenceDialog.detailLabel": "Detail (required)",
  "preferenceDialog.allCustomer": "Whole customer",
  "preferenceDialog.unverifiedOption": "Property not verified",
  "preferenceDialog.unknownHelp":
    "The association is kept unchanged. To save, choose a verified property or explicitly switch to Whole customer.",
  "preferenceDialog.activeLabel": "Active preference",
  "preferenceDialog.help":
    "Leading and trailing spaces are trimmed. Saving replaces all of these fields, also when editing.",
  "preferenceDialog.save": "Save preference",
  "preferenceDialog.error.required": "Complete this field.",
  "preferenceDialog.error.maxLength": "Use at most {max} characters.",
  "preferenceDialog.error.scope":
    "Choose a verified property of the customer or explicitly switch to Whole customer.",
  "preferenceDialog.write.notFound":
    "The preference is no longer available. Close and reload the list.",
  "preferenceDialog.write.invalidInput": "Review the preference data and scope.",
  "preferenceDialog.write.conflict": "The data conflicts. Review the preference before retrying.",
  "preferenceDialog.unconfirmed":
    "The save could not be confirmed. Check the preferences before retrying.",
  "history.loading": "Loading history…",
  "history.refreshing": "Refreshing history…",
  "history.notFoundTitle": "The history is no longer available.",
  "history.notFoundDescription":
    "The customer does not exist or is not available for this session. Loading it again will not change the result.",
  "history.errorTitle": "The history could not be loaded.",
  "history.errorDescription": "It may not be available for your session. Retry the request.",
  "history.stale": "The data may be out of date.",
  "history.retry": "Retry history",
  "history.intro":
    "Recent sample returned by the server, up to {limit} records per section. The totals are independent; this view does not walk the whole history.",
  "history.requestsTitle": "Service requests",
  "history.ordersTitle": "Service orders",
  "history.supportTitle": "Customer support",
  "history.records": "Records {start}–{end} of {total}",
  "history.requestHeading": "Request #{id}",
  "history.desiredDate": "Desired date:",
  "history.registeredAt": "Registered (UTC):",
  "history.estimatedAmount": "Estimated amount:",
  "history.createdAt": "Created (UTC):",
  "history.order": "Order:",
  "history.closedAt": "Closed (UTC):",
  "history.requestsEmptyTitle": "No request records were returned.",
  "history.ordersEmptyTitle": "No order records were returned.",
  "history.supportEmptyTitle": "No support records were returned.",
  "history.emptyDescription":
    "The result establishes neither permissions nor the absence of the whole history."
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<CrmCustomerRelationsMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the customer relations surfaces in `locale`, with the documented placeholders of the
 * authored text resolved. An unsupported locale resolves to the Spanish source, which is the same
 * fallback the private scopes use when the loaded session carries no verified language.
 */
export function crmCustomerRelationsMessage(
  locale: AppLocale,
  key: CrmCustomerRelationsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Contact write failure as a copy key. The documented codes are mapped here instead of storing a
 * frozen message, so the alert re-renders in the applied locale and no server text is ever printed.
 */
export function crmCustomerRelationsContactWriteKey(
  code: CustomerErrorCode
): CrmCustomerRelationsMessageKey {
  switch (code) {
    case "NOT_FOUND":
    case "PROPERTY_NOT_FOUND":
      return "contactDialog.write.notFound"
    case "INVALID_INPUT":
      return "contactDialog.write.invalidInput"
    case "CONFLICT":
      return "contactDialog.write.conflict"
    case "FORBIDDEN":
      return "write.forbidden"
    case "UNAUTHENTICATED":
      return "write.unauthenticated"
    case "UNCONFIGURED":
      return "write.unavailable"
    case "NETWORK":
      return "write.network"
    default:
      return "write.generic"
  }
}

/** Preference write failure as a copy key; the two dialog-specific cases differ from contacts. */
export function crmCustomerRelationsPreferenceWriteKey(
  code: CustomerErrorCode
): CrmCustomerRelationsMessageKey {
  switch (code) {
    case "NOT_FOUND":
    case "PROPERTY_NOT_FOUND":
      return "preferenceDialog.write.notFound"
    case "INVALID_INPUT":
      return "preferenceDialog.write.invalidInput"
    case "CONFLICT":
      return "preferenceDialog.write.conflict"
    case "FORBIDDEN":
      return "write.forbidden"
    case "UNAUTHENTICATED":
      return "write.unauthenticated"
    case "UNCONFIGURED":
      return "write.unavailable"
    case "NETWORK":
      return "write.network"
    default:
      return "write.generic"
  }
}
