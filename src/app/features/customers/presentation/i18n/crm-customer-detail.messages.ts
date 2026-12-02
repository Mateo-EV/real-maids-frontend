import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerErrorCode } from "../../domain/errors/customer.error"

/**
 * T5/S1 — copy of one CRM flow: the customer detail surface (`/admin/customers/:id`), its property
 * summary and disclosures, the property create/edit dialog, the property desired-state dialog and
 * the customer deactivation dialog.
 *
 * It is a flow-owned catalog instead of an entry in `crm-catalog.messages.ts` or in the shared
 * `core/i18n` catalog: the listing catalog belongs to that flow, the shared catalog is namespaced by
 * owner, and this copy is only ever resolved by these consumers.
 *
 * The runtime is the existing one. `/admin` installs `LocaleScope` through `AdminShell`, so the
 * routed detail page injects that scope and inherits it. The three dialogs are created by the root
 * `HlmDialogService`, whose component injector is the root one, so they never reach the shell's
 * element injector: the consumer hands over the reactive `language()` signal it renders, and without
 * that signal a dialog falls back to its own injected scope, which reports no verified session and
 * therefore resolves the Spanish source.
 *
 * Spanish is the source catalog (the application is authored in Spanish, so every string here is the
 * text these surfaces already rendered); the English catalog is typed as complete, so a key added
 * here cannot ship half-translated, and an unsupported locale resolves to Spanish instead of failing
 * or printing a key. Content the backend supplies (customer name/email/phone/ids/instants, property
 * alias/address/city/region/postal code/area/counts, the access instructions and door code) and the
 * stored user content never travel through this file: they are printed literally in every locale.
 * Server error strings never do either — a failure is mapped to a key by its documented code.
 */
const SOURCE_MESSAGES = {
  "common.cancel": "Cancelar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.errorTitle": "No se confirmó el cambio",
  "detail.titleFallback": "Detalle del cliente",
  "detail.description": "Perfil del cliente · Solo lectura",
  "detail.back": "Volver a clientes",
  "detail.invalidId": "El identificador del cliente no es válido.",
  "detail.loading": "Cargando cliente…",
  "detail.refreshing": "Actualizando cliente…",
  "detail.notFoundTitle": "El cliente ya no está disponible.",
  "detail.notFoundDescription":
    "El registro no existe o no está disponible para tu sesión. Volver a consultarlo no cambiará el resultado.",
  "detail.errorTitle": "No se pudo consultar el cliente.",
  "detail.retry": "Reintentar cliente",
  "detail.active": "Activo",
  "detail.inactive": "Inactivo",
  "detail.notRegistered": "No registrado",
  "detail.footer": "CRM · Perfil",
  "detail.fieldId": "ID",
  "detail.fieldType": "Tipo",
  "detail.fieldEmail": "Correo",
  "detail.fieldPhone": "Teléfono",
  "detail.fieldTaxId": "Identificación fiscal",
  "detail.fieldSystemOrigin": "Origen del sistema",
  "detail.fieldExternalId": "ID externo",
  "detail.fieldAccountId": "ID de cuenta",
  "detail.fieldLeadId": "ID de lead",
  "detail.fieldRegisteredBy": "Registrado por (ID)",
  "detail.fieldCreatedAt": "Registro (UTC)",
  "detail.fieldUpdatedAt": "Actualización (UTC)",
  "detail.typeResidential": "Residencial",
  "detail.typeCommercial": "Comercial",
  "properties.title": "Propiedades",
  "properties.description": "Propiedades del cliente, incluidas las inactivas",
  "properties.create": "Nueva propiedad",
  "properties.loading": "Cargando propiedades…",
  "properties.refreshing": "Actualizando propiedades…",
  "properties.errorTitle": "No se pudieron consultar las propiedades.",
  "properties.retry": "Reintentar propiedades",
  "properties.emptyTitle": "No hay propiedades registradas",
  "properties.emptyDescription": "El servidor no devolvió propiedades para este cliente.",
  "properties.listLabel": "Propiedades del cliente",
  "properties.edit": "Editar",
  "properties.editLabel": "Editar propiedad {name}",
  "properties.activate": "Activar",
  "properties.deactivate": "Desactivar",
  "properties.activateLabel": "Activar propiedad {name}",
  "properties.deactivateLabel": "Desactivar propiedad {name}",
  "properties.active": "Activa",
  "properties.inactive": "Inactiva",
  "properties.viewDetail": "Ver detalle",
  "properties.noAlias": "Sin alias",
  "properties.accessInstructions": "Instrucciones de acceso",
  "properties.doorCode": "Código de acceso",
  "properties.footer": "Abre una propiedad para consultar los campos devueltos por el servidor.",
  "properties.fieldId": "ID",
  "properties.fieldCity": "Ciudad",
  "properties.fieldRegion": "Región",
  "properties.fieldPostalCode": "Código postal",
  "properties.fieldArea": "Superficie",
  "properties.fieldRooms": "Habitaciones",
  "properties.fieldBathrooms": "Baños",
  "properties.fieldPets": "Mascotas",
  "properties.fieldCreatedAt": "Registro (UTC)",
  "properties.petsYes": "Sí",
  "properties.petsNo": "No",
  "properties.created": "Propiedad creada correctamente.",
  "properties.updated": "Propiedad actualizada correctamente.",
  "properties.activated": "Propiedad activada correctamente.",
  "properties.deactivated": "Propiedad desactivada correctamente.",
  "history.title": "Historial oficial",
  "history.description": "Solicitudes, órdenes y atención al cliente · Solo lectura",
  "history.summary": "Historial · Abrir consulta reciente",
  "history.footer": "CRM · Consulta por sección, sin total combinado",
  "propertyEditor.createTitle": "Nueva propiedad",
  "propertyEditor.editTitle": "Editar propiedad",
  "propertyEditor.description": "Cliente: {name} · ID {id}",
  "propertyEditor.errorTitle": "No se completó el guardado",
  "propertyEditor.help":
    "Los campos opcionales vacíos se guardan sin registrar, también al editar. Se omiten espacios al inicio y al final.",
  "propertyEditor.legend": "Datos de la propiedad",
  "propertyEditor.addressLabel": "Dirección (obligatoria)",
  "propertyEditor.aliasLabel": "Alias (opcional)",
  "propertyEditor.cityLabel": "Ciudad (opcional)",
  "propertyEditor.regionLabel": "Región (opcional)",
  "propertyEditor.postalCodeLabel": "Código postal (opcional)",
  "propertyEditor.areaLabel": "Superficie en m² (opcional)",
  "propertyEditor.areaHelp": "1–999999.99 m², hasta dos decimales con punto.",
  "propertyEditor.roomCountLabel": "Habitaciones (opcional, 0–200)",
  "propertyEditor.bathroomCountLabel": "Baños (opcional, 0–100)",
  "propertyEditor.hasPetsLabel": "Tiene mascotas",
  "propertyEditor.accessInstructionsLabel": "Instrucciones de acceso (opcional)",
  "propertyEditor.doorCodeLabel": "Código de acceso (opcional)",
  "propertyEditor.save": "Guardar propiedad",
  "propertyEditor.savePending": "Guardando…",
  "propertyEditor.saveBusy": "Guardando",
  "propertyEditor.validationAddressRequired": "Ingresa la dirección.",
  "propertyEditor.validationMax": "Usa como máximo {max} caracteres.",
  "propertyEditor.validationPostal": "Usa de 3 a 15 letras, números, espacios o guiones.",
  "propertyEditor.validationArea": "Ingresa de 1 a 999999.99 m², con hasta dos decimales y punto.",
  "propertyEditor.validationCount": "Ingresa un entero de 0 a {max}, o deja vacío.",
  "propertyEditor.validationInvalid": "Revisa este campo.",
  "propertyEditor.notFound": "La propiedad ya no está disponible. Cierra y vuelve a consultar.",
  "propertyEditor.invalidInput": "Revisa los datos de la propiedad.",
  "propertyEditor.conflict":
    "Los datos entran en conflicto. Revisa la propiedad antes de reintentar.",
  "propertyEditor.unconfirmed":
    "No se pudo confirmar el guardado. Consulta las propiedades antes de reintentar.",
  "propertyStatus.activateTitle": "Activar propiedad",
  "propertyStatus.deactivateTitle": "Desactivar propiedad",
  "propertyStatus.description": "Confirma el estado deseado de la propiedad seleccionada.",
  "propertyStatus.effect":
    "Se solicitará el estado indicado. La propiedad seguirá en la lista del cliente, que incluye inactivas.",
  "propertyStatus.confirmPending": "Confirmando…",
  "propertyStatus.confirmActivate": "Confirmar activación",
  "propertyStatus.confirmDeactivate": "Confirmar desactivación",
  "propertyStatus.busy": "Cambiando estado",
  "propertyStatus.conflict":
    "El estado entra en conflicto. Consulta la propiedad antes de reintentar.",
  "propertyStatus.invalidInput":
    "No se pudo solicitar ese estado. Cierra y vuelve a consultar la propiedad.",
  "propertyStatus.invalidResponse":
    "No se pudo verificar la respuesta. Consulta las propiedades antes de reintentar.",
  "propertyStatus.unconfirmed":
    "No se pudo confirmar el cambio. Consulta las propiedades antes de reintentar.",
  "customerStatus.title": "Desactivar cliente",
  "customerStatus.description": "Confirma el cambio de estado del cliente seleccionado.",
  "customerStatus.emailMissing": "Correo no registrado",
  "customerStatus.transition": "Activo → Inactivo",
  "customerStatus.effect":
    "El cliente pasará de activo a inactivo y dejará de aparecer en este listado de activos.",
  "customerStatus.pending": "Desactivando…",
  "customerStatus.busy": "Desactivando",
  "customerStatus.confirm": "Confirmar desactivación",
  "error.invalidInput": "Revisa los datos del cliente.",
  "error.forbidden": "No tienes permiso para realizar esta operación.",
  "error.conflict": "Los datos entran en conflicto. Revisa el cliente antes de reintentar.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.customerMissing": "El cliente ya no está disponible. Cierra y vuelve al catálogo.",
  "error.unconfigured": "El servicio de clientes no está disponible en este entorno.",
  "error.network": "No se pudo conectar. Puedes reintentar.",
  "error.generic": "No se pudo confirmar la operación. Revisa el catálogo antes de reintentar."
} as const

/** Every key these surfaces can render, derived from the Spanish source. */
export type CrmCustomerDetailMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmCustomerDetailMessageKey, string>> = {
  "common.cancel": "Cancel",
  "common.stale": "The data shown may be out of date.",
  "common.errorTitle": "The change was not confirmed",
  "detail.titleFallback": "Customer detail",
  "detail.description": "Customer profile · Read only",
  "detail.back": "Back to customers",
  "detail.invalidId": "The customer identifier is not valid.",
  "detail.loading": "Loading customer…",
  "detail.refreshing": "Refreshing customer…",
  "detail.notFoundTitle": "The customer is no longer available.",
  "detail.notFoundDescription":
    "The record does not exist or is not available for your session. Requesting it again will not change the result.",
  "detail.errorTitle": "The customer could not be loaded.",
  "detail.retry": "Retry customer",
  "detail.active": "Active",
  "detail.inactive": "Inactive",
  "detail.notRegistered": "Not registered",
  "detail.footer": "CRM · Profile",
  "detail.fieldId": "ID",
  "detail.fieldType": "Type",
  "detail.fieldEmail": "Email",
  "detail.fieldPhone": "Phone",
  "detail.fieldTaxId": "Tax identification",
  "detail.fieldSystemOrigin": "System origin",
  "detail.fieldExternalId": "External ID",
  "detail.fieldAccountId": "Account ID",
  "detail.fieldLeadId": "Lead ID",
  "detail.fieldRegisteredBy": "Registered by (ID)",
  "detail.fieldCreatedAt": "Registered (UTC)",
  "detail.fieldUpdatedAt": "Updated (UTC)",
  "detail.typeResidential": "Residential",
  "detail.typeCommercial": "Commercial",
  "properties.title": "Properties",
  "properties.description": "Customer properties, including inactive ones",
  "properties.create": "New property",
  "properties.loading": "Loading properties…",
  "properties.refreshing": "Refreshing properties…",
  "properties.errorTitle": "The properties could not be loaded.",
  "properties.retry": "Retry properties",
  "properties.emptyTitle": "No properties registered",
  "properties.emptyDescription": "The server returned no properties for this customer.",
  "properties.listLabel": "Customer properties",
  "properties.edit": "Edit",
  "properties.editLabel": "Edit property {name}",
  "properties.activate": "Activate",
  "properties.deactivate": "Deactivate",
  "properties.activateLabel": "Activate property {name}",
  "properties.deactivateLabel": "Deactivate property {name}",
  "properties.active": "Active",
  "properties.inactive": "Inactive",
  "properties.viewDetail": "View detail",
  "properties.noAlias": "No alias",
  "properties.accessInstructions": "Access instructions",
  "properties.doorCode": "Door code",
  "properties.footer": "Open a property to see the fields the server returns.",
  "properties.fieldId": "ID",
  "properties.fieldCity": "City",
  "properties.fieldRegion": "Region",
  "properties.fieldPostalCode": "Postal code",
  "properties.fieldArea": "Area",
  "properties.fieldRooms": "Rooms",
  "properties.fieldBathrooms": "Bathrooms",
  "properties.fieldPets": "Pets",
  "properties.fieldCreatedAt": "Registered (UTC)",
  "properties.petsYes": "Yes",
  "properties.petsNo": "No",
  "properties.created": "Property created.",
  "properties.updated": "Property updated.",
  "properties.activated": "Property activated.",
  "properties.deactivated": "Property deactivated.",
  "history.title": "Official history",
  "history.description": "Requests, orders and customer support · Read only",
  "history.summary": "History · Open the recent query",
  "history.footer": "CRM · Per-section query, no combined total",
  "propertyEditor.createTitle": "New property",
  "propertyEditor.editTitle": "Edit property",
  "propertyEditor.description": "Customer: {name} · ID {id}",
  "propertyEditor.errorTitle": "The property was not saved",
  "propertyEditor.help":
    "Empty optional fields are stored as not registered, also when editing. Leading and trailing spaces are trimmed.",
  "propertyEditor.legend": "Property details",
  "propertyEditor.addressLabel": "Address (required)",
  "propertyEditor.aliasLabel": "Alias (optional)",
  "propertyEditor.cityLabel": "City (optional)",
  "propertyEditor.regionLabel": "Region (optional)",
  "propertyEditor.postalCodeLabel": "Postal code (optional)",
  "propertyEditor.areaLabel": "Area in m² (optional)",
  "propertyEditor.areaHelp": "1–999999.99 m², up to two decimals with a dot.",
  "propertyEditor.roomCountLabel": "Rooms (optional, 0–200)",
  "propertyEditor.bathroomCountLabel": "Bathrooms (optional, 0–100)",
  "propertyEditor.hasPetsLabel": "Has pets",
  "propertyEditor.accessInstructionsLabel": "Access instructions (optional)",
  "propertyEditor.doorCodeLabel": "Door code (optional)",
  "propertyEditor.save": "Save property",
  "propertyEditor.savePending": "Saving…",
  "propertyEditor.saveBusy": "Saving",
  "propertyEditor.validationAddressRequired": "Enter the address.",
  "propertyEditor.validationMax": "Use {max} characters at most.",
  "propertyEditor.validationPostal": "Use 3 to 15 letters, digits, spaces or hyphens.",
  "propertyEditor.validationArea": "Enter 1 to 999999.99 m², with up to two decimals and a dot.",
  "propertyEditor.validationCount": "Enter an integer from 0 to {max}, or leave it empty.",
  "propertyEditor.validationInvalid": "Check this field.",
  "propertyEditor.notFound":
    "The property is no longer available. Close this dialog and load it again.",
  "propertyEditor.invalidInput": "Check the property details.",
  "propertyEditor.conflict":
    "The data conflicts with a stored record. Review the property before retrying.",
  "propertyEditor.unconfirmed":
    "The save could not be confirmed. Load the properties again before retrying.",
  "propertyStatus.activateTitle": "Activate property",
  "propertyStatus.deactivateTitle": "Deactivate property",
  "propertyStatus.description": "Confirm the desired state of the selected property.",
  "propertyStatus.effect":
    "The requested state will be sent. The property stays in the customer list, which includes inactive ones.",
  "propertyStatus.confirmPending": "Confirming…",
  "propertyStatus.confirmActivate": "Confirm activation",
  "propertyStatus.confirmDeactivate": "Confirm deactivation",
  "propertyStatus.busy": "Changing state",
  "propertyStatus.conflict":
    "The state conflicts with the stored record. Load the property again before retrying.",
  "propertyStatus.invalidInput":
    "That state could not be requested. Close this dialog and load the property again.",
  "propertyStatus.invalidResponse":
    "The response could not be verified. Load the properties again before retrying.",
  "propertyStatus.unconfirmed":
    "The change could not be confirmed. Load the properties again before retrying.",
  "customerStatus.title": "Deactivate customer",
  "customerStatus.description": "Confirm the state change of the selected customer.",
  "customerStatus.emailMissing": "Email not registered",
  "customerStatus.transition": "Active → Inactive",
  "customerStatus.effect":
    "The customer moves from active to inactive and stops appearing in this active listing.",
  "customerStatus.pending": "Deactivating…",
  "customerStatus.busy": "Deactivating",
  "customerStatus.confirm": "Confirm deactivation",
  "error.invalidInput": "Check the customer details.",
  "error.forbidden": "You do not have permission to perform this operation.",
  "error.conflict": "The data conflicts with a stored record. Review the customer before retrying.",
  "error.session": "Your session is not available. Sign in again.",
  "error.customerMissing":
    "The customer is no longer available. Close this dialog and return to the catalog.",
  "error.unconfigured": "The customer service is not available in this environment.",
  "error.network": "Could not connect. You can retry.",
  "error.generic": "The operation could not be confirmed. Review the catalog before retrying."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmCustomerDetailMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/**
 * Copy of the customer detail flow in `locale`, with the documented placeholders of the authored
 * text resolved. An unsupported locale resolves to the Spanish source, the same fallback the private
 * scopes use when the loaded session carries no verified language.
 */
export function crmCustomerDetailMessage(
  locale: AppLocale,
  key: CrmCustomerDetailMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Copy key of a write failure shared by these dialogs, mirroring the arms of `customerWriteError`.
 * Only the documented code selects the copy: the server's own message is never printed.
 */
export function crmCustomerDetailWriteErrorKey(
  code: CustomerErrorCode
): CrmCustomerDetailMessageKey {
  switch (code) {
    case "INVALID_INPUT":
      return "error.invalidInput"
    case "FORBIDDEN":
      return "error.forbidden"
    case "CONFLICT":
      return "error.conflict"
    case "UNAUTHENTICATED":
      return "error.session"
    case "CUSTOMER_NOT_FOUND":
      return "error.customerMissing"
    case "UNCONFIGURED":
      return "error.unconfigured"
    case "NETWORK":
      return "error.network"
    default:
      return "error.generic"
  }
}
