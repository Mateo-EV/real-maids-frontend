import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { QuickbooksErrorCode } from "../../domain/errors/quickbooks.error"

/**
 * T8/S1 — copy of the three QuickBooks panels that the connection screen renders while the
 * connection is active: customer synchronization, order invoicing/payment consultation and the
 * paged synchronization/event history.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one, which is namespaced
 * by owner and would otherwise grow with every feature. The runtime is the existing one: `/admin`
 * installs `LocaleScope` through `AdminShell`, so these panels inherit that scope, read
 * `language()` and re-render when the confirmed session language changes. Nothing here installs a
 * scope, mutates the session or depends on a new i18n library.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key cannot ship half-translated, and an unsupported locale resolves to
 * Spanish instead of failing or printing a key. Only app-owned copy lives here: customer names,
 * document numbers, emails, order codes, dates, amounts, status and result codes, entity types,
 * instants, counts, external references and stored error summaries are printed literally in both
 * locales and never travel through this file.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.previous": "Anterior",
  "common.next": "Siguiente",
  "common.attempt": "Intento {count}",
  "common.reference": "Referencia {reference}",
  "common.lastSynchronized": "Última sincronización (UTC) {instant}",
  "common.unauthorized": "Tu sesión no está disponible. Iniciá sesión de nuevo.",
  "common.network": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "customers.title": "Clientes",
  "customers.description":
    "Clientes de la empresa y el estado de su sincronización con QuickBooks.",
  "customers.emptyTitle": "Sin clientes para sincronizar",
  "customers.emptyDescription": "Todavía no hay clientes disponibles en la empresa.",
  "customers.noEmail": "Sin correo registrado",
  "customers.document": "Documento {document}",
  "customers.documentMissing": "no registrado",
  "customers.stateSynchronized": "Sincronizado",
  "customers.stateError": "Con error",
  "customers.stateNotSynchronized": "Sin sincronizar",
  "customers.pending": "Sincronizando cliente…",
  "customers.success": "Cliente sincronizado con QuickBooks.",
  "customers.sync": "Sincronizar",
  "customers.syncTarget": "{name} con QuickBooks",
  "customers.error.UNAUTHENTICATED":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para sincronizar.",
  "customers.error.FORBIDDEN": "No tenés permiso para sincronizar clientes con QuickBooks.",
  "customers.error.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "customers.error.UNCONFIGURED":
    "La sincronización no está disponible en este momento. Volvé a intentar.",
  "customers.error.NOT_FOUND": "El cliente ya no está disponible para sincronizar.",
  "customers.error.VALIDATION": "La solicitud de sincronización no es válida.",
  "customers.error.INTEGRATION_REJECTED": "QuickBooks rechazó la sincronización de este cliente.",
  "customers.error.INVALID_RESPONSE":
    "El servicio devolvió una respuesta inesperada para la sincronización.",
  "customers.error.UNEXPECTED": "Ocurrió un error inesperado al sincronizar el cliente.",
  "orders.title": "Órdenes",
  "orders.description": "Órdenes de la empresa y su factura en QuickBooks.",
  "orders.emptyTitle": "Sin órdenes para facturar",
  "orders.emptyDescription": "Todavía no hay órdenes disponibles en la empresa.",
  "orders.service": "Servicio",
  "orders.total": "Total",
  "orders.stateInvoiced": "Facturada",
  "orders.stateNotInvoiced": "Sin facturar",
  "orders.pending": "Facturando orden…",
  "orders.success": "Factura emitida en QuickBooks.",
  "orders.readInvoice": "Ver factura",
  "orders.readInvoiceTarget": "de la orden {code}",
  "orders.invoice": "Facturar",
  "orders.invoiceTarget": "la orden {code} en QuickBooks",
  "orders.invoiceTitle": "Factura {number}",
  "orders.invoiceOrder": "Orden {code} · {customer}",
  "orders.subtotal": "Subtotal",
  "orders.tax": "Impuesto",
  "orders.outstanding": "Saldo pendiente",
  "orders.issued": "Emitida (UTC)",
  "orders.due": "Vence",
  "orders.dueMissing": "Sin vencimiento registrado",
  "orders.detail": "Detalle",
  "orders.payments": "Pagos",
  "orders.paymentRefresh": "Actualizar estado de pago",
  "orders.paymentPending": "Actualizando el estado de pago…",
  "orders.paymentSuccess": "Estado de pago actualizado.",
  "orders.paymentEmpty": "Sin pagos registrados.",
  "orders.paymentReferenceMissing": "Sin referencia registrada",
  "orders.error.UNAUTHENTICATED": "Tu sesión no está disponible. Iniciá sesión de nuevo.",
  "orders.error.FORBIDDEN_INVOICE": "No tenés permiso para facturar órdenes en QuickBooks.",
  "orders.error.FORBIDDEN_PAYMENT": "No tenés permiso para consultar los pagos de la factura.",
  "orders.error.FORBIDDEN_READ": "No tenés permiso para ver la factura de esta orden.",
  "orders.error.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "orders.error.PAYMENT_NO_INVOICE": "La orden ya no tiene una factura en QuickBooks.",
  "orders.error.PAYMENT_FAILED": "No se pudo actualizar el estado de pago. Volvé a intentar.",
  "orders.error.READ_FAILED": "No se pudo leer la factura de la orden. Volvé a intentar.",
  "orders.error.INVOICE_REJECTED":
    "QuickBooks rechazó la facturación de esta orden. Volvé a intentar.",
  "orders.error.INVOICE_INVALID": "La solicitud de facturación no es válida.",
  "orders.error.INVOICE_ORDER_UNAVAILABLE": "La orden ya no está disponible para facturar.",
  "orders.error.INVOICE_UNAVAILABLE":
    "La facturación no está disponible en este momento. Volvé a intentar.",
  "orders.error.INVOICE_UNEXPECTED": "Ocurrió un error inesperado al facturar la orden.",
  "history.synchronizationsTitle": "Sincronizaciones",
  "history.synchronizationsDescription":
    "Registro de las sincronizaciones de la empresa con QuickBooks.",
  "history.stale": "El historial mostrado puede estar desactualizado.",
  "history.loadingSynchronizations": "Cargando el historial de sincronizaciones…",
  "history.emptySynchronizationsTitle": "Sin sincronizaciones registradas",
  "history.emptySynchronizationsDescription":
    "Todavía no hay sincronizaciones de la empresa con QuickBooks.",
  "history.synchronizationTitle": "Sincronización {id}",
  "history.stateSynchronized": "Sincronizado",
  "history.stateError": "Con error",
  "history.noSynchronization": "Sin sincronización registrada",
  "history.pending": "Reintentando la sincronización…",
  "history.confirmed": "Sincronización resuelta en QuickBooks.",
  "history.retryTarget": "la sincronización {id} en QuickBooks",
  "history.range": "Mostrando {start}–{end} de {total}",
  "history.eventsTitle": "Eventos",
  "history.eventsDescription": "Eventos de integración registrados con QuickBooks.",
  "history.loadingEvents": "Cargando el historial de eventos…",
  "history.emptyEventsTitle": "Sin eventos registrados",
  "history.emptyEventsDescription": "Todavía no hay eventos de integración con QuickBooks.",
  "history.eventTitle": "Evento {id}",
  "history.eventNoEntity": "Sin entidad",
  "history.eventNoEndpoint": "Sin endpoint registrado",
  "history.error.UNAUTHENTICATED":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para ver el historial.",
  "history.error.FORBIDDEN": "No tenés permiso para ver el historial de QuickBooks.",
  "history.error.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "history.error.UNCONFIGURED":
    "El historial no está disponible en este momento. Volvé a intentar.",
  "history.error.NOT_FOUND": "El servicio no encontró el historial de la integración.",
  "history.error.VALIDATION": "La consulta del historial no es válida.",
  "history.error.INTEGRATION_REJECTED": "QuickBooks rechazó la consulta del historial.",
  "history.error.INVALID_RESPONSE":
    "El servicio devolvió una respuesta inesperada para el historial.",
  "history.error.UNEXPECTED": "Ocurrió un error inesperado al consultar el historial.",
  "history.retryError.UNAUTHENTICATED":
    "Tu sesión no está disponible. Iniciá sesión de nuevo para reintentar.",
  "history.retryError.FORBIDDEN": "No tenés permiso para reintentar esta sincronización.",
  "history.retryError.NETWORK": "No se pudo contactar al servicio de QuickBooks. Volvé a intentar.",
  "history.retryError.UNCONFIGURED":
    "El reintento no está disponible en este momento. Volvé a intentar.",
  "history.retryError.NOT_FOUND": "La sincronización ya no está disponible.",
  "history.retryError.VALIDATION": "La solicitud de reintento no es válida.",
  "history.retryError.INTEGRATION_REJECTED": "La sincronización ya está resuelta en QuickBooks.",
  "history.retryError.INVALID_RESPONSE":
    "El servicio devolvió una respuesta inesperada para el reintento.",
  "history.retryError.UNEXPECTED": "Ocurrió un error inesperado al reintentar la sincronización."
} as const

/** Every key the three panels can render, derived from the Spanish source. */
export type QuickbooksPanelsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<QuickbooksPanelsMessageKey, string>> = {
  "common.retry": "Retry",
  "common.previous": "Previous",
  "common.next": "Next",
  "common.attempt": "Attempt {count}",
  "common.reference": "Reference {reference}",
  "common.lastSynchronized": "Last synchronization (UTC) {instant}",
  "common.unauthorized": "Your session is not available. Sign in again.",
  "common.network": "The QuickBooks service could not be reached. Try again.",
  "customers.title": "Customers",
  "customers.description": "Company customers and their QuickBooks synchronization state.",
  "customers.emptyTitle": "No customers to synchronize",
  "customers.emptyDescription": "There are no customers available in the company yet.",
  "customers.noEmail": "No registered email",
  "customers.document": "Document {document}",
  "customers.documentMissing": "not registered",
  "customers.stateSynchronized": "Synchronized",
  "customers.stateError": "With error",
  "customers.stateNotSynchronized": "Not synchronized",
  "customers.pending": "Synchronizing customer…",
  "customers.success": "Customer synchronized with QuickBooks.",
  "customers.sync": "Synchronize",
  "customers.syncTarget": "{name} with QuickBooks",
  "customers.error.UNAUTHENTICATED": "Your session is not available. Sign in again to synchronize.",
  "customers.error.FORBIDDEN":
    "You do not have permission to synchronize customers with QuickBooks.",
  "customers.error.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "customers.error.UNCONFIGURED": "Synchronization is not available right now. Try again.",
  "customers.error.NOT_FOUND": "The customer is no longer available to synchronize.",
  "customers.error.VALIDATION": "The synchronization request is not valid.",
  "customers.error.INTEGRATION_REJECTED":
    "QuickBooks rejected the synchronization of this customer.",
  "customers.error.INVALID_RESPONSE":
    "The service returned an unexpected response for the synchronization.",
  "customers.error.UNEXPECTED": "An unexpected error occurred while synchronizing the customer.",
  "orders.title": "Orders",
  "orders.description": "Company orders and their QuickBooks invoice.",
  "orders.emptyTitle": "No orders to invoice",
  "orders.emptyDescription": "There are no orders available in the company yet.",
  "orders.service": "Service",
  "orders.total": "Total",
  "orders.stateInvoiced": "Invoiced",
  "orders.stateNotInvoiced": "Not invoiced",
  "orders.pending": "Invoicing order…",
  "orders.success": "Invoice issued in QuickBooks.",
  "orders.readInvoice": "View invoice",
  "orders.readInvoiceTarget": "of order {code}",
  "orders.invoice": "Invoice",
  "orders.invoiceTarget": "order {code} in QuickBooks",
  "orders.invoiceTitle": "Invoice {number}",
  "orders.invoiceOrder": "Order {code} · {customer}",
  "orders.subtotal": "Subtotal",
  "orders.tax": "Tax",
  "orders.outstanding": "Outstanding balance",
  "orders.issued": "Issued (UTC)",
  "orders.due": "Due",
  "orders.dueMissing": "No due date registered",
  "orders.detail": "Detail",
  "orders.payments": "Payments",
  "orders.paymentRefresh": "Refresh payment status",
  "orders.paymentPending": "Refreshing the payment status…",
  "orders.paymentSuccess": "Payment status updated.",
  "orders.paymentEmpty": "No registered payments.",
  "orders.paymentReferenceMissing": "No registered reference",
  "orders.error.UNAUTHENTICATED": "Your session is not available. Sign in again.",
  "orders.error.FORBIDDEN_INVOICE": "You do not have permission to invoice orders in QuickBooks.",
  "orders.error.FORBIDDEN_PAYMENT": "You do not have permission to consult the invoice payments.",
  "orders.error.FORBIDDEN_READ": "You do not have permission to view this order's invoice.",
  "orders.error.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "orders.error.PAYMENT_NO_INVOICE": "The order no longer has an invoice in QuickBooks.",
  "orders.error.PAYMENT_FAILED": "The payment status could not be updated. Try again.",
  "orders.error.READ_FAILED": "The order's invoice could not be read. Try again.",
  "orders.error.INVOICE_REJECTED": "QuickBooks rejected the invoicing of this order. Try again.",
  "orders.error.INVOICE_INVALID": "The invoicing request is not valid.",
  "orders.error.INVOICE_ORDER_UNAVAILABLE": "The order is no longer available to invoice.",
  "orders.error.INVOICE_UNAVAILABLE": "Invoicing is not available right now. Try again.",
  "orders.error.INVOICE_UNEXPECTED": "An unexpected error occurred while invoicing the order.",
  "history.synchronizationsTitle": "Synchronizations",
  "history.synchronizationsDescription": "Record of the company synchronizations with QuickBooks.",
  "history.stale": "The history shown may be out of date.",
  "history.loadingSynchronizations": "Loading the synchronization history…",
  "history.emptySynchronizationsTitle": "No registered synchronizations",
  "history.emptySynchronizationsDescription":
    "There are no company synchronizations with QuickBooks yet.",
  "history.synchronizationTitle": "Synchronization {id}",
  "history.stateSynchronized": "Synchronized",
  "history.stateError": "With error",
  "history.noSynchronization": "No synchronization recorded",
  "history.pending": "Retrying the synchronization…",
  "history.confirmed": "Synchronization resolved in QuickBooks.",
  "history.retryTarget": "the synchronization {id} in QuickBooks",
  "history.range": "Showing {start}–{end} of {total}",
  "history.eventsTitle": "Events",
  "history.eventsDescription": "Integration events recorded with QuickBooks.",
  "history.loadingEvents": "Loading the event history…",
  "history.emptyEventsTitle": "No registered events",
  "history.emptyEventsDescription": "There are no integration events with QuickBooks yet.",
  "history.eventTitle": "Event {id}",
  "history.eventNoEntity": "No entity",
  "history.eventNoEndpoint": "No registered endpoint",
  "history.error.UNAUTHENTICATED":
    "Your session is not available. Sign in again to view the history.",
  "history.error.FORBIDDEN": "You do not have permission to view the QuickBooks history.",
  "history.error.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "history.error.UNCONFIGURED": "The history is not available right now. Try again.",
  "history.error.NOT_FOUND": "The service did not find the integration history.",
  "history.error.VALIDATION": "The history query is not valid.",
  "history.error.INTEGRATION_REJECTED": "QuickBooks rejected the history query.",
  "history.error.INVALID_RESPONSE": "The service returned an unexpected response for the history.",
  "history.error.UNEXPECTED": "An unexpected error occurred while reading the history.",
  "history.retryError.UNAUTHENTICATED": "Your session is not available. Sign in again to retry.",
  "history.retryError.FORBIDDEN": "You do not have permission to retry this synchronization.",
  "history.retryError.NETWORK": "The QuickBooks service could not be reached. Try again.",
  "history.retryError.UNCONFIGURED": "The retry is not available right now. Try again.",
  "history.retryError.NOT_FOUND": "The synchronization is no longer available.",
  "history.retryError.VALIDATION": "The retry request is not valid.",
  "history.retryError.INTEGRATION_REJECTED":
    "The synchronization is already resolved in QuickBooks.",
  "history.retryError.INVALID_RESPONSE":
    "The service returned an unexpected response for the retry.",
  "history.retryError.UNEXPECTED":
    "An unexpected error occurred while retrying the synchronization."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<QuickbooksPanelsMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/**
 * Copy of the QuickBooks panels in `locale`. An unsupported locale resolves to the Spanish source,
 * the same fallback the private scopes use when the loaded session carries no verified language.
 */
export function quickbooksPanelsMessage(
  locale: AppLocale,
  key: QuickbooksPanelsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** Customer synchronization failure as a copy key, so the rendered copy follows the active locale. */
export function quickbooksCustomerSyncErrorKey(
  code: QuickbooksErrorCode
): QuickbooksPanelsMessageKey {
  switch (code) {
    case "UNAUTHENTICATED":
      return "customers.error.UNAUTHENTICATED"
    case "FORBIDDEN":
      return "customers.error.FORBIDDEN"
    case "NETWORK":
      return "customers.error.NETWORK"
    case "UNCONFIGURED":
      return "customers.error.UNCONFIGURED"
    case "NOT_FOUND":
      return "customers.error.NOT_FOUND"
    case "VALIDATION":
      return "customers.error.VALIDATION"
    case "INTEGRATION_REJECTED":
      return "customers.error.INTEGRATION_REJECTED"
    case "INVALID_RESPONSE":
      return "customers.error.INVALID_RESPONSE"
    default:
      return "customers.error.UNEXPECTED"
  }
}

/** Order intent the closed code answers, so a permission refusal names the action it refused. */
export type QuickbooksOrderIntent = "invoice" | "read" | "payment"

/** Order failure as a copy key; the three order actions each keep their own mapped copy. */
export function quickbooksOrderErrorKey(
  action: QuickbooksOrderIntent,
  code: QuickbooksErrorCode
): QuickbooksPanelsMessageKey {
  if (code === "UNAUTHENTICATED") return "orders.error.UNAUTHENTICATED"
  if (code === "FORBIDDEN") {
    if (action === "invoice") return "orders.error.FORBIDDEN_INVOICE"
    if (action === "payment") return "orders.error.FORBIDDEN_PAYMENT"
    return "orders.error.FORBIDDEN_READ"
  }
  if (code === "NETWORK") return "orders.error.NETWORK"
  if (action === "payment")
    return code === "NOT_FOUND" ? "orders.error.PAYMENT_NO_INVOICE" : "orders.error.PAYMENT_FAILED"
  if (action === "read") return "orders.error.READ_FAILED"
  switch (code) {
    case "INTEGRATION_REJECTED":
      return "orders.error.INVOICE_REJECTED"
    case "VALIDATION":
      return "orders.error.INVOICE_INVALID"
    case "NOT_FOUND":
      return "orders.error.INVOICE_ORDER_UNAVAILABLE"
    case "UNCONFIGURED":
      return "orders.error.INVOICE_UNAVAILABLE"
    default:
      return "orders.error.INVOICE_UNEXPECTED"
  }
}

/** History page read failure as a copy key. */
export function quickbooksHistoryReadErrorKey(
  code: QuickbooksErrorCode
): QuickbooksPanelsMessageKey {
  switch (code) {
    case "UNAUTHENTICATED":
      return "history.error.UNAUTHENTICATED"
    case "FORBIDDEN":
      return "history.error.FORBIDDEN"
    case "NETWORK":
      return "history.error.NETWORK"
    case "UNCONFIGURED":
      return "history.error.UNCONFIGURED"
    case "NOT_FOUND":
      return "history.error.NOT_FOUND"
    case "VALIDATION":
      return "history.error.VALIDATION"
    case "INTEGRATION_REJECTED":
      return "history.error.INTEGRATION_REJECTED"
    case "INVALID_RESPONSE":
      return "history.error.INVALID_RESPONSE"
    default:
      return "history.error.UNEXPECTED"
  }
}

/** Synchronization retry failure as a copy key; it is a different contract from a page read. */
export function quickbooksHistoryRetryErrorKey(
  code: QuickbooksErrorCode
): QuickbooksPanelsMessageKey {
  switch (code) {
    case "UNAUTHENTICATED":
      return "history.retryError.UNAUTHENTICATED"
    case "FORBIDDEN":
      return "history.retryError.FORBIDDEN"
    case "NETWORK":
      return "history.retryError.NETWORK"
    case "UNCONFIGURED":
      return "history.retryError.UNCONFIGURED"
    case "NOT_FOUND":
      return "history.retryError.NOT_FOUND"
    case "VALIDATION":
      return "history.retryError.VALIDATION"
    case "INTEGRATION_REJECTED":
      return "history.retryError.INTEGRATION_REJECTED"
    case "INVALID_RESPONSE":
      return "history.retryError.INVALID_RESPONSE"
    default:
      return "history.retryError.UNEXPECTED"
  }
}
