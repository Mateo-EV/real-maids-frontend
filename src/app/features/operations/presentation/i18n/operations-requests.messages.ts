import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T7b/S1 — copy of the internal request workflow (`/admin/operations/requests` and
 * `/admin/operations/requests/:id`).
 *
 * It lives with the pages that render it instead of in the shared `core/i18n` catalog: that one is
 * namespaced by owner and would otherwise grow with every feature, while this copy is only ever
 * resolved by these consumers. The runtime is the existing one — `AdminShell` installs
 * `LocaleScope`, both pages read `language()` from it and resolve their text here, so a confirmed
 * locale change re-renders without a remount and nothing outside the `/admin` scope is affected.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (customer, property, service type, status code, calendar dates, instants, actor, description and
 * numeric ids) never travels through this file and is printed literally in every locale. The
 * dialogs these pages open keep their own authored copy and are a later slice.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.notRegistered": "No registrado",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "requests.title": "Solicitudes internas",
  "requests.description": "Consulta de solicitudes de servicio registradas",
  "requests.loading": "Cargando solicitudes…",
  "requests.refreshing": "Actualizando solicitudes…",
  "requests.readForbidden": "No tienes permiso para consultar solicitudes.",
  "requests.unconfigured": "El servicio de solicitudes no está disponible en este entorno.",
  "requests.unavailable": "No se pudo iniciar la consulta de solicitudes. Inténtalo de nuevo.",
  "requests.readError": "No se pudieron cargar las solicitudes. Inténtalo de nuevo.",
  "requests.customer": "Cliente",
  "requests.customerAll": "Todos los clientes",
  "requests.customerEmpty": "Sin clientes para esta búsqueda.",
  "requests.customerSearch": "Buscar cliente…",
  "requests.customerError": "No se pudieron cargar los clientes.",
  "requests.customerUnavailable": "no disponible en esta página",
  "requests.create": "Crear solicitud",
  "requests.caption": "Solicitudes internas registradas",
  "requests.columnRequest": "Solicitud / cliente",
  "requests.columnProperty": "Propiedad",
  "requests.columnService": "Servicio",
  "requests.columnStatus": "Estado",
  "requests.columnDesiredDate": "Fecha deseada",
  "requests.columnActions": "Acciones",
  "requests.mobileId": "Solicitud #{id}",
  "requests.filterStatus": "Estado",
  "requests.filterStatusAll": "Todos los estados",
  "requests.statusRegistered": "Registrada",
  "requests.statusAttended": "Atendida",
  "requests.statusCancelled": "Cancelada",
  "requests.filterFrom": "Desde",
  "requests.filterUntil": "Hasta",
  "requests.viewDetail": "Ver detalle",
  "requests.viewDetailLabel": "Ver detalle de la solicitud {id} de {customer}",
  "requests.emptyTitle": "No hay solicitudes",
  "requests.emptyDescription": "El servidor no devolvió solicitudes para esta consulta.",
  "requests.pageEmptyTitle": "Esta página ya no tiene registros",
  "requests.pageEmptyDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "requests.range": "{start}–{end} de {total} registros",
  "requests.rangeUnverified": "Resultados sin verificar",
  "requests.paginationLabel": "Paginación de solicitudes",
  "request.title": "Detalle de solicitud",
  "request.description": "Información registrada de la solicitud de servicio",
  "request.createOrder": "Crear orden",
  "request.edit": "Editar solicitud",
  "request.cancel": "Cancelar solicitud",
  "request.back": "Volver a solicitudes",
  "request.viewOrder": "Ver orden creada",
  "request.invalidId": "Identificador de solicitud inválido",
  "request.invalidIdDescription": "Vuelve a la bandeja y selecciona una solicitud.",
  "request.loading": "Cargando solicitud…",
  "request.refreshing": "Actualizando solicitud…",
  "request.notFound": "No se encontró la solicitud.",
  "request.readForbidden": "No tienes permiso para consultar esta solicitud.",
  "request.invalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "request.unavailableService": "El servicio de solicitudes no está disponible en este momento.",
  "request.readError": "No se pudo cargar la solicitud. Inténtalo de nuevo.",
  "request.descriptionTitle": "Descripción",
  "request.fieldRequestId": "Solicitud (ID)",
  "request.fieldCustomer": "Cliente",
  "request.fieldCustomerId": "Cliente (ID)",
  "request.fieldProperty": "Propiedad",
  "request.fieldPropertyId": "Propiedad (ID)",
  "request.fieldServiceType": "Tipo de servicio",
  "request.fieldServiceTypeId": "Tipo de servicio (ID)",
  "request.fieldDesiredDate": "Fecha deseada",
  "request.fieldRegisteredBy": "Registrado por",
  "request.fieldRegisteredAt": "Registro (UTC)",
  "request.fieldUpdatedAt": "Última actualización (UTC)",
  "toast.created": "Solicitud creada correctamente.",
  "toast.updated": "Solicitud actualizada correctamente.",
  "toast.cancelled": "Solicitud cancelada correctamente.",
  "toast.orderCreated": "Orden creada correctamente."
} as const

/** Every key this workflow can render, derived from the Spanish source. */
export type OperationsRequestMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsRequestMessageKey, string>> = {
  "common.retry": "Retry",
  "common.stale": "The data shown may be out of date.",
  "common.notRegistered": "Not registered",
  "common.session": "Your session is not available. Sign in again.",
  "requests.title": "Internal requests",
  "requests.description": "Registered service requests",
  "requests.loading": "Loading requests…",
  "requests.refreshing": "Refreshing requests…",
  "requests.readForbidden": "You do not have permission to view requests.",
  "requests.unconfigured": "The requests service is not available in this environment.",
  "requests.unavailable": "We could not start loading requests. Please try again.",
  "requests.readError": "Requests could not be loaded. Please try again.",
  "requests.customer": "Customer",
  "requests.customerAll": "All customers",
  "requests.customerEmpty": "No customers match this search.",
  "requests.customerSearch": "Search customer…",
  "requests.customerError": "Customers could not be loaded.",
  "requests.customerUnavailable": "not available on this page",
  "requests.create": "Create request",
  "requests.caption": "Registered internal requests",
  "requests.columnRequest": "Request / customer",
  "requests.columnProperty": "Property",
  "requests.columnService": "Service",
  "requests.columnStatus": "Status",
  "requests.columnDesiredDate": "Requested date",
  "requests.columnActions": "Actions",
  "requests.mobileId": "Request #{id}",
  "requests.filterStatus": "Status",
  "requests.filterStatusAll": "All statuses",
  "requests.statusRegistered": "Registered",
  "requests.statusAttended": "Attended",
  "requests.statusCancelled": "Cancelled",
  "requests.filterFrom": "From",
  "requests.filterUntil": "To",
  "requests.viewDetail": "View detail",
  "requests.viewDetailLabel": "View detail of request {id} from {customer}",
  "requests.emptyTitle": "No requests",
  "requests.emptyDescription": "The server returned no requests for this query.",
  "requests.pageEmptyTitle": "This page has no records left",
  "requests.pageEmptyDescription": "The catalog changed. Choose another page or retry.",
  "requests.range": "{start}–{end} of {total} records",
  "requests.rangeUnverified": "Unverified results",
  "requests.paginationLabel": "Request list pagination",
  "request.title": "Request detail",
  "request.description": "Recorded information for the service request",
  "request.createOrder": "Create order",
  "request.edit": "Edit request",
  "request.cancel": "Cancel request",
  "request.back": "Back to requests",
  "request.viewOrder": "View created order",
  "request.invalidId": "Invalid request identifier",
  "request.invalidIdDescription": "Go back to the inbox and choose a request.",
  "request.loading": "Loading request…",
  "request.refreshing": "Refreshing request…",
  "request.notFound": "The request was not found.",
  "request.readForbidden": "You do not have permission to view this request.",
  "request.invalidResponse": "The service response is invalid. Please retry.",
  "request.unavailableService": "The requests service is not available right now.",
  "request.readError": "The request could not be loaded. Please try again.",
  "request.descriptionTitle": "Description",
  "request.fieldRequestId": "Request (ID)",
  "request.fieldCustomer": "Customer",
  "request.fieldCustomerId": "Customer (ID)",
  "request.fieldProperty": "Property",
  "request.fieldPropertyId": "Property (ID)",
  "request.fieldServiceType": "Service type",
  "request.fieldServiceTypeId": "Service type (ID)",
  "request.fieldDesiredDate": "Requested date",
  "request.fieldRegisteredBy": "Registered by",
  "request.fieldRegisteredAt": "Registered (UTC)",
  "request.fieldUpdatedAt": "Last update (UTC)",
  "toast.created": "Request created",
  "toast.updated": "Request updated",
  "toast.cancelled": "Request cancelled",
  "toast.orderCreated": "Order created"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<OperationsRequestMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/**
 * Copy of this workflow in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function operationsRequestMessage(
  locale: AppLocale,
  key: OperationsRequestMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
