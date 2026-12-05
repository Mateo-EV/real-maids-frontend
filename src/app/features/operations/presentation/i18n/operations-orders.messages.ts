import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { OperationsErrorCode } from "../../domain/errors/operations.error"

/**
 * T7c/S1 — authored copy of the WP7 order screens: the order inbox
 * (`/admin/operations/orders`) and the order detail (`/admin/operations/orders/:id`).
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` catalog: that one is
 * namespaced by owner and would otherwise grow with every feature, while this copy is resolved only
 * by these two consumers. The runtime is the existing one — `/admin` installs `LocaleScope` through
 * `AdminShell`, so both pages inherit that scope, read `language()` from it and re-render when the
 * confirmed session language changes. Nothing here installs or replaces a scope, and a consumer
 * outside that scope keeps the authored Spanish, which is why an unverified session is Spanish.
 *
 * Content the backend supplies never travels through this file: the order code/status/amount,
 * customer/property/service type names, literal schedule date and clock text, the UTC instants, the
 * assigned staff names/phones/roles, the history entries and the property access instructions/door
 * code are printed literally in every locale. The order status filter choices are app copy (a fixed
 * documented `CodigoEstadoOrden` list), while each row keeps printing the supplied `estadoNombre`.
 *
 * Failure copy is project copy, not backend text. The domain maps its typed `OperationsErrorCode` to
 * a hardcoded Spanish sentence, so this catalog carries the same sentences per code and the two
 * mappings bind the union exhaustively: adding a code later cannot ship without copy in both locales
 * and no server message is printed.
 */
const SOURCE_MESSAGES = {
  "list.title": "Órdenes de servicio",
  "list.description": "Consulta de órdenes de servicio registradas",
  "list.customerLabel": "Cliente",
  "list.customerAll": "Todos los clientes",
  "list.customerEmpty": "Sin clientes para esta búsqueda.",
  "list.customerSearch": "Buscar cliente…",
  "list.customerError": "No se pudieron cargar los clientes.",
  "list.staffLabel": "Personal",
  "list.staffAll": "Todo el personal",
  "list.staffEmpty": "Sin personal para esta búsqueda.",
  "list.staffSearch": "Buscar personal…",
  "list.staffError": "No se pudo cargar el personal.",
  "list.optionUnavailable": "{label} · no disponible en esta página",
  "list.statusLabel": "Estado",
  "list.statusAll": "Todos los estados",
  "list.from": "Desde",
  "list.until": "Hasta",
  "list.loading": "Cargando órdenes…",
  "list.loadingLabel": "Cargando órdenes",
  "list.refreshing": "Actualizando órdenes…",
  "list.stale": "Los datos pueden estar desactualizados.",
  "list.caption": "Órdenes de servicio registradas",
  "list.columnOrder": "Orden / cliente",
  "list.columnProperty": "Propiedad",
  "list.columnService": "Servicio",
  "list.columnStatus": "Estado",
  "list.columnSchedule": "Programación",
  "list.columnAmount": "Monto estimado",
  "list.columnActions": "Acciones",
  "list.duration": "Duración estimada",
  "list.noSchedule": "Sin programación",
  "list.viewDetail": "Ver detalle",
  "list.viewDetailLabel": "Ver detalle de la orden {code} de {customer}",
  "list.emptyTitle": "No hay órdenes",
  "list.emptyDescription": "El servidor no devolvió órdenes para esta consulta.",
  "list.outOfRangeTitle": "Esta página ya no tiene registros",
  "list.outOfRangeDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "list.range": "{start}–{end} de {total} registros",
  "list.unverified": "Resultados sin verificar",
  "list.pagination": "Paginación de órdenes",
  "detail.title": "Detalle de orden",
  "detail.description": "Información registrada de la orden de servicio",
  "detail.back": "Volver a órdenes",
  "detail.schedule": "Programar orden",
  "detail.replaceTeam": "Cambiar equipo",
  "detail.assignTeam": "Asignar equipo",
  "detail.viewRequest": "Ver solicitud de origen",
  "detail.invalidId": "Identificador de orden inválido",
  "detail.invalidIdDescription": "Vuelve a la bandeja y selecciona una orden.",
  "detail.unavailable":
    "La consulta no está disponible. Vuelve a la bandeja o inicia sesión de nuevo.",
  "detail.loading": "Cargando orden…",
  "detail.loadingLabel": "Cargando orden",
  "detail.refreshing": "Actualizando orden…",
  "detail.stale": "Los datos pueden estar desactualizados.",
  "detail.observation": "Observación",
  "detail.propertySection": "Propiedad",
  "detail.accessSummary": "Instrucciones y código de acceso",
  "detail.accessInstructions": "Instrucciones de acceso",
  "detail.doorCode": "Código de puerta",
  "detail.currentSchedule": "Programación actual",
  "detail.currentScheduleEmptyTitle": "No se devolvió una programación actual.",
  "detail.currentScheduleEmptyDescription": "Consulta los datos suministrados de la orden.",
  "detail.staff": "Personal asignado",
  "detail.staffId": "Personal (ID)",
  "detail.staffPhone": "Teléfono",
  "detail.staffRole": "Rol suministrado",
  "detail.staffEmptyTitle": "No se devolvió personal asignado.",
  "detail.staffEmptyDescription": "Esta respuesta no incluye integrantes del equipo.",
  "detail.history": "Historial de estados",
  "detail.historyStatus": "Estado (código)",
  "detail.historyUser": "Usuario suministrado",
  "detail.historyDate": "Fecha (UTC)",
  "detail.historyObservation": "Observación registrada",
  "detail.historyEmptyTitle": "No se devolvieron estados.",
  "detail.historyEmptyDescription": "Esta respuesta no incluye entradas del historial.",
  "detail.schedules": "Programaciones",
  "detail.schedulesEmptyTitle": "No se devolvieron programaciones.",
  "detail.schedulesEmptyDescription": "Esta respuesta no incluye entradas de programación.",
  "detail.toastScheduled": "Programación confirmada.",
  "detail.toastTeam": "Reemplazo de equipo confirmado.",
  "order.id": "Orden (ID)",
  "order.code": "Código",
  "order.statusCode": "Estado (código)",
  "order.requestId": "Solicitud de origen (ID)",
  "order.customer": "Cliente",
  "order.customerId": "Cliente (ID)",
  "order.property": "Propiedad",
  "order.propertyId": "Propiedad (ID)",
  "order.serviceType": "Tipo de servicio",
  "order.serviceTypeId": "Tipo de servicio (ID)",
  "order.duration": "Duración estimada (minutos)",
  "order.amount": "Monto estimado",
  "order.createdAt": "Creación (UTC)",
  "order.updatedAt": "Última actualización (UTC)",
  "property.alias": "Alias",
  "property.address": "Dirección",
  "property.city": "Ciudad",
  "property.region": "Región",
  "property.postalCode": "Código postal",
  "property.area": "Área (m²)",
  "property.rooms": "Ambientes",
  "property.bathrooms": "Baños",
  "property.pets": "Mascotas",
  "property.active": "Propiedad activa",
  "property.activeValue": "Activa",
  "property.inactiveValue": "Inactiva",
  "property.createdAt": "Creación de propiedad (UTC)",
  "schedule.id": "ID de programación",
  "schedule.date": "Fecha",
  "schedule.start": "Hora de inicio",
  "schedule.end": "Hora de fin",
  "schedule.current": "Vigente",
  "schedule.reason": "Motivo",
  "schedule.registeredBy": "Registrado por",
  "schedule.registeredAt": "Registro (UTC)",
  "status.pending": "Pendiente",
  "status.scheduled": "Programada",
  "status.inProgress": "En proceso",
  "status.completed": "Completada",
  "status.paid": "Pagado",
  "status.cancelled": "Cancelada",
  "common.retry": "Reintentar",
  "common.notRegistered": "No registrado",
  "common.yes": "Sí",
  "common.no": "No",
  "error.listForbidden": "No tienes permiso para consultar órdenes.",
  "error.listUnauthenticated": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.listUnconfigured": "El servicio de órdenes no está disponible en este entorno.",
  "error.listUnavailable": "No se pudo iniciar la consulta de órdenes. Inténtalo de nuevo.",
  "error.listUnexpected": "No se pudieron cargar las órdenes. Inténtalo de nuevo.",
  "error.detailNotFound": "No se encontró la orden.",
  "error.detailForbidden": "No tienes permiso para consultar esta orden.",
  "error.detailInvalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "error.detailUnauthenticated": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.detailUnavailable": "El servicio de órdenes no está disponible en este momento.",
  "error.detailUnexpected": "No se pudo cargar la orden. Inténtalo de nuevo."
}

const ENGLISH_MESSAGES: Readonly<Record<keyof typeof SOURCE_MESSAGES, string>> = {
  "list.title": "Service orders",
  "list.description": "Registered service order inquiry",
  "list.customerLabel": "Customer",
  "list.customerAll": "All customers",
  "list.customerEmpty": "No customers for this search.",
  "list.customerSearch": "Search customer…",
  "list.customerError": "The customers could not be loaded.",
  "list.staffLabel": "Staff",
  "list.staffAll": "All staff",
  "list.staffEmpty": "No staff for this search.",
  "list.staffSearch": "Search staff…",
  "list.staffError": "The staff could not be loaded.",
  "list.optionUnavailable": "{label} · not available on this page",
  "list.statusLabel": "Status",
  "list.statusAll": "All states",
  "list.from": "From",
  "list.until": "To",
  "list.loading": "Loading orders…",
  "list.loadingLabel": "Loading orders",
  "list.refreshing": "Refreshing orders…",
  "list.stale": "The data may be out of date.",
  "list.caption": "Registered service orders",
  "list.columnOrder": "Order / customer",
  "list.columnProperty": "Property",
  "list.columnService": "Service",
  "list.columnStatus": "Status",
  "list.columnSchedule": "Schedule",
  "list.columnAmount": "Estimated amount",
  "list.columnActions": "Actions",
  "list.duration": "Estimated duration",
  "list.noSchedule": "No schedule",
  "list.viewDetail": "View detail",
  "list.viewDetailLabel": "View order {code} detail for {customer}",
  "list.emptyTitle": "No orders",
  "list.emptyDescription": "The server returned no orders for this query.",
  "list.outOfRangeTitle": "This page no longer has records",
  "list.outOfRangeDescription": "The catalog changed. Select another page or retry.",
  "list.range": "{start}–{end} of {total} records",
  "list.unverified": "Unverified results",
  "list.pagination": "Order pagination",
  "detail.title": "Order detail",
  "detail.description": "Registered information for the service order",
  "detail.back": "Back to orders",
  "detail.schedule": "Schedule order",
  "detail.replaceTeam": "Change team",
  "detail.assignTeam": "Assign team",
  "detail.viewRequest": "View source request",
  "detail.invalidId": "Invalid order identifier",
  "detail.invalidIdDescription": "Return to the inbox and select an order.",
  "detail.unavailable": "The query is not available. Return to the inbox or sign in again.",
  "detail.loading": "Loading order…",
  "detail.loadingLabel": "Loading order",
  "detail.refreshing": "Refreshing order…",
  "detail.stale": "The data may be out of date.",
  "detail.observation": "Observation",
  "detail.propertySection": "Property",
  "detail.accessSummary": "Access instructions and door code",
  "detail.accessInstructions": "Access instructions",
  "detail.doorCode": "Door code",
  "detail.currentSchedule": "Current schedule",
  "detail.currentScheduleEmptyTitle": "No current schedule was returned.",
  "detail.currentScheduleEmptyDescription": "Check the supplied order data.",
  "detail.staff": "Assigned staff",
  "detail.staffId": "Staff (ID)",
  "detail.staffPhone": "Phone",
  "detail.staffRole": "Supplied role",
  "detail.staffEmptyTitle": "No assigned staff was returned.",
  "detail.staffEmptyDescription": "This response does not include team members.",
  "detail.history": "Status history",
  "detail.historyStatus": "Status (code)",
  "detail.historyUser": "Supplied user",
  "detail.historyDate": "Date (UTC)",
  "detail.historyObservation": "Recorded observation",
  "detail.historyEmptyTitle": "No statuses were returned.",
  "detail.historyEmptyDescription": "This response does not include history entries.",
  "detail.schedules": "Schedules",
  "detail.schedulesEmptyTitle": "No schedules were returned.",
  "detail.schedulesEmptyDescription": "This response does not include schedule entries.",
  "detail.toastScheduled": "Schedule confirmed.",
  "detail.toastTeam": "Team replacement confirmed.",
  "order.id": "Order (ID)",
  "order.code": "Code",
  "order.statusCode": "Status (code)",
  "order.requestId": "Source request (ID)",
  "order.customer": "Customer",
  "order.customerId": "Customer (ID)",
  "order.property": "Property",
  "order.propertyId": "Property (ID)",
  "order.serviceType": "Service type",
  "order.serviceTypeId": "Service type (ID)",
  "order.duration": "Estimated duration (minutes)",
  "order.amount": "Estimated amount",
  "order.createdAt": "Created (UTC)",
  "order.updatedAt": "Last update (UTC)",
  "property.alias": "Alias",
  "property.address": "Address",
  "property.city": "City",
  "property.region": "Region",
  "property.postalCode": "Postal code",
  "property.area": "Area (m²)",
  "property.rooms": "Rooms",
  "property.bathrooms": "Bathrooms",
  "property.pets": "Pets",
  "property.active": "Property active",
  "property.activeValue": "Active",
  "property.inactiveValue": "Inactive",
  "property.createdAt": "Property created (UTC)",
  "schedule.id": "Schedule ID",
  "schedule.date": "Date",
  "schedule.start": "Start time",
  "schedule.end": "End time",
  "schedule.current": "Current",
  "schedule.reason": "Reason",
  "schedule.registeredBy": "Registered by",
  "schedule.registeredAt": "Registration (UTC)",
  "status.pending": "Pending",
  "status.scheduled": "Scheduled",
  "status.inProgress": "In progress",
  "status.completed": "Completed",
  "status.paid": "Paid",
  "status.cancelled": "Cancelled",
  "common.retry": "Retry",
  "common.notRegistered": "Not registered",
  "common.yes": "Yes",
  "common.no": "No",
  "error.listForbidden": "You do not have permission to consult orders.",
  "error.listUnauthenticated": "Your session is not available. Sign in again.",
  "error.listUnconfigured": "The order service is not available in this environment.",
  "error.listUnavailable": "The order query could not be started. Please try again.",
  "error.listUnexpected": "The orders could not be loaded. Please try again.",
  "error.detailNotFound": "The order was not found.",
  "error.detailForbidden": "You do not have permission to consult this order.",
  "error.detailInvalidResponse": "The service response is invalid. Retry the query.",
  "error.detailUnauthenticated": "Your session is not available. Sign in again.",
  "error.detailUnavailable": "The order service is not available right now.",
  "error.detailUnexpected": "The order could not be loaded. Please try again."
}

export type OperationsOrdersMessageKey = keyof typeof SOURCE_MESSAGES

/** Copy key of each documented order status filter choice, keyed by its wire code. */
export type OperationsOrderStatusKey =
  "PENDIENTE" | "PROGRAMADA" | "EN_PROCESO" | "COMPLETADA" | "PAGADO" | "CANCELADA"

const STATUS_KEYS: Readonly<Record<OperationsOrderStatusKey, OperationsOrdersMessageKey>> = {
  PENDIENTE: "status.pending",
  PROGRAMADA: "status.scheduled",
  EN_PROCESO: "status.inProgress",
  COMPLETADA: "status.completed",
  PAGADO: "status.paid",
  CANCELADA: "status.cancelled"
}

/** Copy key of one documented order status code. */
export function operationsOrderStatusKey(
  code: OperationsOrderStatusKey
): OperationsOrdersMessageKey {
  return STATUS_KEYS[code]
}

/**
 * Copy key of every typed failure on the inbox. Exhaustive over `OperationsErrorCode`, so a new
 * documented code cannot be rendered without authored copy in both locales.
 */
const LIST_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrdersMessageKey>> = {
  NOT_FOUND: "error.listUnexpected",
  FORBIDDEN: "error.listForbidden",
  CONFLICT: "error.listUnexpected",
  INVALID_DATA: "error.listUnexpected",
  UNAVAILABLE: "error.listUnavailable",
  UNKNOWN: "error.listUnexpected",
  UNCONFIGURED: "error.listUnconfigured",
  UNAUTHENTICATED: "error.listUnauthenticated",
  INVALID_RESPONSE: "error.listUnexpected",
  UNSUPPORTED: "error.listUnexpected"
}

/**
 * Copy key of every typed failure on the detail. Exhaustive over `OperationsErrorCode` as well.
 */
const DETAIL_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrdersMessageKey>> = {
  NOT_FOUND: "error.detailNotFound",
  FORBIDDEN: "error.detailForbidden",
  CONFLICT: "error.detailUnexpected",
  INVALID_DATA: "error.detailUnexpected",
  UNAVAILABLE: "error.detailUnavailable",
  UNKNOWN: "error.detailUnexpected",
  UNCONFIGURED: "error.detailUnavailable",
  UNAUTHENTICATED: "error.detailUnauthenticated",
  INVALID_RESPONSE: "error.detailInvalidResponse",
  UNSUPPORTED: "error.detailUnexpected"
}

/** Copy key for a typed inbox failure; the message is resolved where it is rendered. */
export function operationsOrderListErrorKey(code: OperationsErrorCode): OperationsOrdersMessageKey {
  return LIST_ERROR_KEYS[code] ?? "error.listUnexpected"
}

/** Copy key for a typed detail failure; the message is resolved where it is rendered. */
export function operationsOrderDetailErrorKey(
  code: OperationsErrorCode
): OperationsOrdersMessageKey {
  return DETAIL_ERROR_KEYS[code] ?? "error.detailUnexpected"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<OperationsOrdersMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/**
 * Copy of the order screens in `locale`, with the authored placeholders resolved. An unsupported
 * locale resolves to the Spanish source, the same fallback the private scopes use when the loaded
 * session carries no verified language.
 */
export function operationsOrdersMessage(
  locale: AppLocale,
  key: OperationsOrdersMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
