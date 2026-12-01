import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T4/S1 — copy of the portal support screens (`/portal/support`, `/portal/support/:id` and
 * `/portal/support/new`).
 *
 * It lives with the pages that render it instead of in the shared `core/i18n` catalog: the shared
 * catalog is namespaced by owner and would otherwise grow with every feature, while this copy is
 * only ever resolved by these consumers. The runtime is the existing one — the portal shell installs
 * `LocaleScope`, each page reads `language()` from it and resolves its text here, so a locale change
 * re-renders without a remount and nothing outside the portal scope is affected.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend supplies
 * (subject, type, the supplied state text, dates, author, follow-ups, ids) never travels through
 * this file and is printed literally in every locale.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.notRegistered": "No registrado",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "create.eyebrow": "Soporte",
  "create.title": "Nueva atención",
  "create.description":
    "Registramos la atención a tu nombre. Podrás seguir su estado en «Soporte»; el estado lo actualiza el equipo de soporte.",
  "create.errorTitle": "No se registró la atención",
  "create.errorUnconfirmedTitle": "No pudimos confirmar el registro",
  "create.errorViewList": "Ver mis atenciones",
  "create.leaveBlocked": "Espera a que termine el registro para salir de esta página.",
  "create.legend": "Datos de la atención",
  "create.typeLabel": "Tipo de atención (obligatorio)",
  "create.typePlaceholder": "Selecciona tipo de atención",
  "create.typeUnavailable": "Tipo no disponible en el catálogo actual",
  "create.typeLoading": "Cargando tipos…",
  "create.typeError": "No se pudieron cargar los tipos de atención.",
  "create.typeEmpty": "No hay tipos de atención en el catálogo recibido.",
  "create.orderLabel": "Servicio relacionado (opcional)",
  "create.orderPlaceholder": "Sin servicio asociado",
  "create.orderEmpty": "No hay servicios en esta página.",
  "create.orderError": "No se pudieron cargar tus servicios.",
  "create.orderClear": "Quitar servicio asociado",
  "create.orderHelp":
    "Solo se listan tus servicios. Si no necesitas asociar ninguno, deja esta opción vacía.",
  "create.orderEmptyVerified": "No hay servicios registrados para asociar.",
  "create.orderUnavailable": "no disponible en esta página",
  "create.subjectLabel": "Asunto (obligatorio)",
  "create.subjectHelp": "Hasta {max} caracteres. Se omiten espacios al inicio y al final.",
  "create.descriptionLabel": "Descripción (obligatoria)",
  "create.descriptionHelp": "Hasta {max} caracteres. Se omiten espacios al inicio y al final.",
  "create.actions": "Acciones de la atención",
  "create.cancel": "Cancelar",
  "create.submit": "Registrar atención",
  "create.submitting": "Registrando…",
  "create.submittingA11y": "Registrando la atención",
  "create.typeRequired": "Selecciona un tipo de atención verificado.",
  "create.orderRequired": "Actualiza tus servicios y elige el servicio de nuevo.",
  "create.subjectRequired": "El asunto es obligatorio.",
  "create.descriptionRequired": "La descripción es obligatoria.",
  "create.maxLength": "Usa como máximo {max} caracteres.",
  "create.typeStale": "Actualiza el catálogo de tipos antes de guardar.",
  "create.orderStale": "Actualiza tus servicios y elige el servicio otra vez.",
  "create.forbidden": "No tienes permiso para registrar esta atención.",
  "create.validation": "Revisa el asunto, la descripción y las opciones seleccionadas.",
  "create.notFound": "El tipo de atención o el servicio elegido ya no están disponibles.",
  "create.conflict": "Hay otra operación en curso. Espera un momento y vuelve a enviar.",
  "create.unconfirmed":
    "No pudimos confirmar el registro. Revisa «Soporte» antes de volver a intentarlo; no repetimos el envío por ti.",
  "support.title": "Soporte",
  "support.description": "Atenciones de soporte que registramos a tu nombre",
  "support.create": "Nueva atención",
  "support.createdTitle": "Atención registrada",
  "support.createdDescription":
    "El servidor no devolvió un identificador de la atención. Búscala en esta lista para abrir su detalle.",
  "support.loading": "Cargando atenciones…",
  "support.refreshing": "Actualizando atenciones…",
  "support.readForbidden": "No tienes permiso para consultar tus atenciones.",
  "support.unavailable": "No se pudo iniciar la consulta de tus atenciones. Inténtalo de nuevo.",
  "support.readError": "No se pudieron cargar tus atenciones. Inténtalo de nuevo.",
  "support.caption": "Mis atenciones de soporte",
  "support.columnCase": "Atención",
  "support.columnSubject": "Asunto",
  "support.columnType": "Tipo",
  "support.columnStatus": "Estado",
  "support.columnRegistered": "Registrada (UTC)",
  "support.columnDetail": "Detalle",
  "support.viewDetail": "Ver detalle",
  "support.viewDetailLabel": "Ver detalle de la atención {id}",
  "support.mobileId": "Atención #{id}",
  "support.emptyTitle": "Aún no tienes atenciones",
  "support.emptyDescription":
    "Cuando registremos una atención de soporte a tu nombre aparecerá aquí.",
  "support.pageEmptyTitle": "Esta página ya no tiene registros",
  "support.pageEmptyDescription": "La lista cambió. Vuelve a la primera página o reintenta.",
  "support.range": "{start}–{end} de {total} registros",
  "support.rangeUnverified": "Resultados sin verificar",
  "support.paginationLabel": "Paginación de mis atenciones",
  "detail.title": "Detalle de atención",
  "detail.description": "Información registrada de tu atención de soporte",
  "detail.back": "Volver a soporte",
  "detail.unavailableTitle": "Atención no disponible",
  "detail.invalidDescription":
    "El enlace no corresponde a una atención válida. Vuelve a Soporte y abre una de tu lista.",
  "detail.notAvailableDescription":
    "Esta atención no está disponible en tu cuenta. Puede que ya no exista o que pertenezca a otra cuenta.",
  "detail.loading": "Cargando atención…",
  "detail.refreshing": "Actualizando atención…",
  "detail.readForbidden": "No puedes consultar esta atención. Vuelve a Soporte.",
  "detail.invalidResponse": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "detail.unavailableService": "El servicio de soporte no está disponible en este momento.",
  "detail.readError": "No se pudo cargar la atención. Inténtalo de nuevo.",
  "detail.descriptionTitle": "Descripción",
  "detail.fieldId": "Atención (ID)",
  "detail.fieldType": "Tipo de atención",
  "detail.fieldRegistered": "Registro (UTC)",
  "detail.fieldClosed": "Cierre (UTC)",
  "detail.followUpTitle": "Seguimiento",
  "detail.followUpListLabel": "Seguimiento de la atención",
  "detail.authorRedacted": "Autor no mostrado",
  "detail.originCustomer": "Del cliente",
  "detail.originStaff": "Del personal",
  "detail.followUpEmptyTitle": "Sin seguimientos registrados",
  "detail.followUpEmptyDescription":
    "El servidor no devolvió mensajes de seguimiento para esta atención."
} as const

/** Every key this workflow can render, derived from the Spanish source. */
export type PortalSupportMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<PortalSupportMessageKey, string>> = {
  "common.retry": "Retry",
  "common.stale": "The data shown may be out of date.",
  "common.notRegistered": "Not registered",
  "common.session": "Your session is not available. Sign in again.",
  "create.eyebrow": "Support",
  "create.title": "New case",
  "create.description":
    "We register the case in your name. You can follow its status in “Support”; the status is updated by the support team.",
  "create.errorTitle": "The case was not registered",
  "create.errorUnconfirmedTitle": "We could not confirm the registration",
  "create.errorViewList": "View my cases",
  "create.leaveBlocked": "Wait until the registration finishes to leave this page.",
  "create.legend": "Case details",
  "create.typeLabel": "Case type (required)",
  "create.typePlaceholder": "Select a case type",
  "create.typeUnavailable": "Type not available in the current catalog",
  "create.typeLoading": "Loading types…",
  "create.typeError": "The case types could not be loaded.",
  "create.typeEmpty": "There are no case types in the received catalog.",
  "create.orderLabel": "Related service (optional)",
  "create.orderPlaceholder": "No related service",
  "create.orderEmpty": "There are no services on this page.",
  "create.orderError": "Your services could not be loaded.",
  "create.orderClear": "Remove related service",
  "create.orderHelp":
    "Only your services are listed. If you do not need to link one, leave this option empty.",
  "create.orderEmptyVerified": "There are no registered services to link.",
  "create.orderUnavailable": "not available on this page",
  "create.subjectLabel": "Subject (required)",
  "create.subjectHelp": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "create.descriptionLabel": "Description (required)",
  "create.descriptionHelp": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "create.actions": "Case actions",
  "create.cancel": "Cancel",
  "create.submit": "Register case",
  "create.submitting": "Registering…",
  "create.submittingA11y": "Registering the case",
  "create.typeRequired": "Select a verified case type.",
  "create.orderRequired": "Refresh your services and choose the service again.",
  "create.subjectRequired": "The subject is required.",
  "create.descriptionRequired": "The description is required.",
  "create.maxLength": "Use {max} characters at most.",
  "create.typeStale": "Refresh the type catalog before saving.",
  "create.orderStale": "Refresh your services and choose the service again.",
  "create.forbidden": "You do not have permission to register this case.",
  "create.validation": "Check the subject, the description and the selected options.",
  "create.notFound": "The chosen case type or service is no longer available.",
  "create.conflict": "Another operation is in progress. Wait a moment and submit again.",
  "create.unconfirmed":
    "We could not confirm the registration. Check “Support” before trying again; we do not resend it for you.",
  "support.title": "Support",
  "support.description": "Support cases we registered in your name",
  "support.create": "New case",
  "support.createdTitle": "Case registered",
  "support.createdDescription":
    "The server did not return an identifier for the case. Look it up in this list to open its detail.",
  "support.loading": "Loading support cases…",
  "support.refreshing": "Refreshing support cases…",
  "support.readForbidden": "You do not have permission to view your support cases.",
  "support.unavailable": "We could not start loading your support cases. Please try again.",
  "support.readError": "Your support cases could not be loaded. Please try again.",
  "support.caption": "My support cases",
  "support.columnCase": "Case",
  "support.columnSubject": "Subject",
  "support.columnType": "Type",
  "support.columnStatus": "Status",
  "support.columnRegistered": "Registered (UTC)",
  "support.columnDetail": "Detail",
  "support.viewDetail": "View detail",
  "support.viewDetailLabel": "View case {id} detail",
  "support.mobileId": "Case #{id}",
  "support.emptyTitle": "You have no support cases yet",
  "support.emptyDescription": "When we register a support case in your name, it will appear here.",
  "support.pageEmptyTitle": "This page has no records left",
  "support.pageEmptyDescription": "The list changed. Go back to the first page or retry.",
  "support.range": "{start}–{end} of {total} records",
  "support.rangeUnverified": "Unverified results",
  "support.paginationLabel": "My support cases pagination",
  "detail.title": "Case detail",
  "detail.description": "Recorded information for your support case",
  "detail.back": "Back to support",
  "detail.unavailableTitle": "Case unavailable",
  "detail.invalidDescription":
    "The link is not a valid case. Go back to Support and open one from your list.",
  "detail.notAvailableDescription":
    "This case is not available in your account. It may no longer exist or belong to another account.",
  "detail.loading": "Loading case…",
  "detail.refreshing": "Refreshing case…",
  "detail.readForbidden": "You cannot view this case. Go back to Support.",
  "detail.invalidResponse": "The service response is invalid. Please retry.",
  "detail.unavailableService": "The support service is not available right now.",
  "detail.readError": "The case could not be loaded. Please try again.",
  "detail.descriptionTitle": "Description",
  "detail.fieldId": "Case (ID)",
  "detail.fieldType": "Case type",
  "detail.fieldRegistered": "Registered (UTC)",
  "detail.fieldClosed": "Closed (UTC)",
  "detail.followUpTitle": "Follow-up",
  "detail.followUpListLabel": "Case follow-ups",
  "detail.authorRedacted": "Author not shown",
  "detail.originCustomer": "From the customer",
  "detail.originStaff": "From staff",
  "detail.followUpEmptyTitle": "No follow-ups recorded",
  "detail.followUpEmptyDescription": "The server returned no follow-up messages for this case."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<PortalSupportMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of this workflow in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function portalSupportMessage(
  locale: AppLocale,
  key: PortalSupportMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
