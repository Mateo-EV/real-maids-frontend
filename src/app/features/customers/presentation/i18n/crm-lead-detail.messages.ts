import { AppLocale, DEFAULT_LOCALE, toAppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerErrorCode } from "../../domain/errors/customer.error"

/**
 * T5/S1 — copy of the CRM prospect flow: the detail page, the conversion dialog, the follow-ups panel
 * and the follow-up editor.
 *
 * It is a flow-owned catalog, next to the CRM frame/customer one, the acquisition catalogs one, the
 * inbox one and the prospect dialogs one, and not merged into any of them: this copy is only ever
 * resolved by these four surfaces, and the shared `core/i18n` catalog is namespaced by owner and
 * would otherwise grow with every feature. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, so the page and the panel it mounts inherit that scope, read
 * `language()` from it and re-render when the confirmed session language changes. The two dialogs
 * are attached by the CDK overlay from the root injector and cannot see the shell scope, so the
 * opener hands its reactive reader over through the dialog context; `crmLeadDetailLocale` keeps the
 * previous behaviour (Spanish) for a caller that passes nothing. Nothing here installs a scope.
 *
 * Spanish is the source catalog (the application is authored in Spanish, so every string here is the
 * text these screens already rendered); the English catalog is typed as complete, so a key added
 * here cannot ship half-translated, and an unsupported locale resolves to Spanish instead of failing
 * or printing a key. Content the backend supplies — the prospect and customer names, email, phone,
 * reference address, observation, web-quote capture, stage/origin/actor ids, supplied dates and the
 * funnel stage names — is printed literally in every locale and never travels through this file;
 * server error strings never do either, a failure is mapped to a key by its documented code. Backend
 * stage decisions stay authoritative: the catalog only labels the relation the catalog data exposes.
 */
const SOURCE_MESSAGES = {
  "detail.back": "Volver a prospectos",
  "detail.titleFallback": "Detalle del prospecto",
  "detail.description": "Información registrada del prospecto",
  "detail.actionRequest": "Crear solicitud",
  "detail.actionEdit": "Editar prospecto",
  "detail.actionConvert": "Convertir a cliente",
  "detail.convertedConfirmed": "Conversión confirmada.",
  "detail.convertedLink": "Ver cliente · ID {id}",
  "detail.refresh": "Actualizar prospecto",
  "detail.invalidIdTitle": "Identificador de prospecto inválido",
  "detail.invalidIdDescription": "Vuelve a la bandeja y selecciona un prospecto.",
  "detail.loading": "Cargando prospecto…",
  "detail.refreshing": "Actualizando prospecto…",
  "detail.notFound": "No se encontró el prospecto.",
  "detail.forbidden": "No tienes permiso para consultar este prospecto.",
  "detail.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "detail.unconfigured": "El servicio de prospectos no está disponible en este entorno.",
  "detail.loadError": "No se pudo cargar el prospecto. Inténtalo de nuevo.",
  "detail.notFoundDetail":
    "El prospecto no está disponible para esta sesión o ya no existe. Volver a consultarlo no cambiará el resultado.",
  "detail.stale": "Los datos pueden estar desactualizados.",
  "detail.retry": "Reintentar",
  "detail.converted": "Convertido",
  "detail.notConverted": "No convertido",
  "detail.notRegistered": "No registrado",
  "detail.field.id": "ID",
  "detail.field.email": "Correo",
  "detail.field.phone": "Teléfono",
  "detail.field.origin": "Origen (ID)",
  "detail.field.stage": "Etapa (ID)",
  "detail.field.referenceAddress": "Dirección de referencia",
  "detail.field.registeredAt": "Registro (UTC)",
  "detail.field.registeredBy": "Registrado por (ID)",
  "detail.webQuote": "Cotización web",
  "detail.webQuote.serviceType": "Tipo de servicio",
  "detail.webQuote.postalCode": "Código postal",
  "detail.webQuote.homeSize": "Tamaño del hogar",
  "detail.webQuote.preferredDay": "Día preferido",
  "detail.homeSize.under1000": "Menos de 1.000 pies cuadrados",
  "detail.homeSize.between1000and2000": "Entre 1.000 y 2.000 pies cuadrados",
  "detail.homeSize.between2000and3000": "Entre 2.000 y 3.000 pies cuadrados",
  "detail.homeSize.over3000": "Más de 3.000 pies cuadrados",
  "detail.observation": "Observación",
  "detail.convertedWithoutLink":
    "El prospecto figura como convertido, pero el servidor no informa un cliente vinculado (no existe o es inconsistente). No se deduce del correo ni se crea otro cliente: actualiza el prospecto para volver a consultar el vínculo.",
  "detail.followUpsSummary": "Seguimientos · Abrir consulta",
  "detail.toastUpdated": "Prospecto actualizado correctamente.",
  "detail.toastConvertedAccount":
    "Conversión confirmada. La cuenta del portal se creó para el cliente.",
  "detail.toastConverted": "Conversión confirmada.",
  "detail.toastPropertyCreated": "Propiedad creada correctamente.",
  "detail.toastRequestCreated": "Solicitud creada correctamente.",
  "conversion.title": "Confirmar conversión",
  "conversion.help":
    "El servidor usa los datos actuales guardados del prospecto. Si ya fue convertido, devuelve el cliente vinculado; elegir otro tipo no cambia el tipo de ese cliente. No se fusionan correos. Cancelar no revierte una solicitud ya enviada.",
  "conversion.errorTitle": "No se pudo confirmar la conversión",
  "conversion.typeLegend": "Tipo de cliente",
  "conversion.typeLabel": "Tipo de cliente (obligatorio)",
  "conversion.typePlaceholder": "Selecciona tipo",
  "conversion.typeResidential": "Residencial",
  "conversion.typeCommercial": "Comercial",
  "conversion.accountLegend": "Cuenta del portal",
  "conversion.accountToggle": "Crear cuenta del portal para este cliente (opcional)",
  "conversion.accountHelp":
    "Sin marcar, la conversión no crea ni modifica ninguna cuenta. Marcada, la cuenta se crea con la contraseña inicial indicada y con el correo del prospecto. La persona deberá cambiar su contraseña en el primer ingreso.",
  "conversion.passwordLabel": "Contraseña inicial (obligatoria)",
  "conversion.passwordHelp":
    "El correo de la cuenta se toma del prospecto; no se escribe acá. No se muestran ni se registran los valores de la contraseña.",
  "conversion.requiredType": "Selecciona el tipo de cliente.",
  "conversion.passwordRequired": "La cuenta del portal necesita una contraseña inicial.",
  "conversion.emailRequired":
    "La cuenta del portal necesita el correo del prospecto. Agrégalo al prospecto antes de convertir.",
  "conversion.emailReserved":
    "El correo del prospecto ya está reservado por otro cliente o por una cuenta del portal, incluso inactiva.",
  "conversion.forbidden":
    "No tienes permisos para convertir prospectos: se necesitan permisos para crear y actualizar clientes.",
  "conversion.leadMissing": "El prospecto ya no está disponible. Cierra y vuelve a consultarlo.",
  "conversion.network":
    "No se pudo confirmar la conversión. Consulta el prospecto antes de reintentar; la solicitud pudo haberse procesado.",
  "conversion.cancel": "Cancelar",
  "conversion.confirm": "Confirmar conversión",
  "conversion.confirming": "Confirmando…",
  "conversion.confirmingA11y": "Confirmando",
  "followUps.title": "Seguimientos",
  "followUps.description": "Consulta y registro de seguimientos del prospecto",
  "followUps.register": "Registrar seguimiento",
  "followUps.loading": "Cargando seguimientos…",
  "followUps.refreshing": "Actualizando seguimientos…",
  "followUps.errorTitle": "No se pudieron consultar los seguimientos.",
  "followUps.errorStale": "Los datos pueden estar desactualizados.",
  "followUps.errorUnverified": "Verifica tu sesión y permisos o vuelve a intentarlo.",
  "followUps.retry": "Reintentar seguimientos",
  "followUps.emptyTitle": "No se devolvieron seguimientos",
  "followUps.emptyDescription": "El servidor devolvió una lista vacía para este prospecto.",
  "followUps.caption": "Seguimientos del prospecto",
  "followUps.listLabel": "Seguimientos del prospecto",
  "followUps.columnId": "ID",
  "followUps.columnDate": "Fecha (UTC)",
  "followUps.columnStage": "Etapa (ID)",
  "followUps.columnUser": "Usuario (ID)",
  "followUps.columnComment": "Comentario",
  "followUps.followUpId": "Seguimiento ID {id}",
  "followUps.footer": "CRM · Orden recibido del servidor, sin cambios de etapa implícitos",
  "followUps.toastRegistered": "Seguimiento registrado correctamente.",
  "followUp.title": "Registrar seguimiento",
  "followUp.description":
    "{name} · ID {id}. La etapa siguiente avanza el prospecto; volver a una anterior lo retrocede y exige el motivo. Elegir la etapa actual sólo registra la entrada.",
  "followUp.errorTitle": "No se completó el registro",
  "followUp.legend": "Datos del seguimiento",
  "followUp.stageLabel": "Etapa (obligatorio)",
  "followUp.stagePlaceholder": "Selecciona etapa",
  "followUp.stageMissing": "Etapa no disponible en el catálogo actual",
  "followUp.stageLoading": "Cargando etapas…",
  "followUp.stageRefreshing": "Actualizando etapas…",
  "followUp.stageUnknownTitle": "La etapa actual del prospecto no está en el catálogo recibido.",
  "followUp.stageUnknownDescription":
    "Sin ella no se puede determinar el orden del embudo. Actualiza las etapas para registrar el seguimiento.",
  "followUp.stageErrorTitle": "No se pudieron cargar las etapas.",
  "followUp.stageErrorDescription":
    "Reintenta para verificar las opciones. Tu borrador se conserva.",
  "followUp.stageEmpty": "No hay etapas en el catálogo recibido.",
  "followUp.stagesRetry": "Reintentar etapas",
  "followUp.stagesRefresh": "Actualizar etapas",
  "followUp.choiceRequired": "Selecciona una etapa verificada del catálogo disponible.",
  "followUp.order": "Avanza una etapa por vez: elige la etapa inmediatamente siguiente.",
  "followUp.motivo": "Indica el motivo del retroceso: qué error o excepción lo motiva.",
  "followUp.commentLabelRequired": "Comentario (obligatorio)",
  "followUp.commentLabelOptional": "Comentario (opcional)",
  "followUp.commentHelpRequired":
    "Motivo obligatorio del retroceso: qué error o excepción motiva devolver el prospecto de etapa.",
  "followUp.commentHelpOptional":
    "Texto libre. Se omiten espacios al inicio y al final; vacío se guarda sin registrar.",
  "followUp.stage.current": " · Etapa actual (sólo registra)",
  "followUp.stage.parallel": " · Misma etapa del embudo",
  "followUp.stage.next": " · Siguiente",
  "followUp.stage.rollback": " · Retroceso (motivo obligatorio)",
  "followUp.stage.jump": " · Requiere avanzar una etapa por vez",
  "followUp.stage.final": " · Final",
  "followUp.cancel": "Cancelar",
  "followUp.save": "Guardar seguimiento",
  "followUp.saving": "Guardando…",
  "followUp.savingA11y": "Guardando",
  "followUp.error.invalidInput": "Revisa la etapa y el comentario.",
  "followUp.error.leadMissing":
    "El prospecto ya no está disponible. Cierra y vuelve a consultarlo.",
  "followUp.error.conflict":
    "No se pudo registrar por un conflicto. Revisa el prospecto antes de reintentar.",
  "followUp.error.unconfirmed":
    "No se pudo confirmar el registro. Consulta los seguimientos antes de reintentar.",
  "write.invalidInput": "Revisa los datos del prospecto.",
  "write.forbidden": "No tienes permiso para realizar esta operación.",
  "write.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "write.conflict": "Los datos entran en conflicto. Revisa el prospecto antes de reintentar.",
  "write.notFound": "El prospecto ya no está disponible. Cierra y vuelve a consultarlo.",
  "write.customerMissing": "El cliente ya no está disponible. Cierra y vuelve al catálogo.",
  "write.unconfigured": "El servicio de prospectos no está disponible en este entorno.",
  "write.network": "No se pudo conectar. Puedes reintentar.",
  "write.accountPasswordWithoutAccount":
    "Solo se envía una contraseña cuando se solicita la cuenta del portal.",
  "write.generic": "No se pudo confirmar la operación. Revisa el catálogo antes de reintentar."
} as const

/** Every key this flow can render, derived from the Spanish source. */
export type CrmLeadDetailMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmLeadDetailMessageKey, string>> = {
  "detail.back": "Back to prospects",
  "detail.titleFallback": "Prospect detail",
  "detail.description": "Registered prospect information",
  "detail.actionRequest": "Create request",
  "detail.actionEdit": "Edit prospect",
  "detail.actionConvert": "Convert to customer",
  "detail.convertedConfirmed": "Conversion confirmed.",
  "detail.convertedLink": "View customer · ID {id}",
  "detail.refresh": "Refresh prospect",
  "detail.invalidIdTitle": "Invalid prospect identifier",
  "detail.invalidIdDescription": "Go back to the inbox and select a prospect.",
  "detail.loading": "Loading prospect…",
  "detail.refreshing": "Refreshing prospect…",
  "detail.notFound": "The prospect was not found.",
  "detail.forbidden": "You do not have permission to view this prospect.",
  "detail.session": "Your session is not available. Sign in again.",
  "detail.unconfigured": "The prospect service is not available in this environment.",
  "detail.loadError": "The prospect could not be loaded. Try again.",
  "detail.notFoundDetail":
    "The prospect is not available for this session or no longer exists. Reading it again will not change the result.",
  "detail.stale": "The data may be out of date.",
  "detail.retry": "Retry",
  "detail.converted": "Converted",
  "detail.notConverted": "Not converted",
  "detail.notRegistered": "Not registered",
  "detail.field.id": "ID",
  "detail.field.email": "Email",
  "detail.field.phone": "Phone",
  "detail.field.origin": "Origin (ID)",
  "detail.field.stage": "Stage (ID)",
  "detail.field.referenceAddress": "Reference address",
  "detail.field.registeredAt": "Registered (UTC)",
  "detail.field.registeredBy": "Registered by (ID)",
  "detail.webQuote": "Web quote",
  "detail.webQuote.serviceType": "Service type",
  "detail.webQuote.postalCode": "Postal code",
  "detail.webQuote.homeSize": "Home size",
  "detail.webQuote.preferredDay": "Preferred day",
  "detail.homeSize.under1000": "Under 1,000 sq ft",
  "detail.homeSize.between1000and2000": "Between 1,000 and 2,000 sq ft",
  "detail.homeSize.between2000and3000": "Between 2,000 and 3,000 sq ft",
  "detail.homeSize.over3000": "Over 3,000 sq ft",
  "detail.observation": "Observation",
  "detail.convertedWithoutLink":
    "The prospect is marked as converted, but the server reports no linked customer (it does not exist or is inconsistent). Nothing is inferred from the email and no other customer is created: refresh the prospect to read the link again.",
  "detail.followUpsSummary": "Follow-ups · Open review",
  "detail.toastUpdated": "Prospect updated successfully.",
  "detail.toastConvertedAccount":
    "Conversion confirmed. The portal account was created for the customer.",
  "detail.toastConverted": "Conversion confirmed.",
  "detail.toastPropertyCreated": "Property created successfully.",
  "detail.toastRequestCreated": "Request created successfully.",
  "conversion.title": "Confirm conversion",
  "conversion.help":
    "The server uses the prospect data it has stored. If it was already converted, it returns the linked customer; choosing another type does not change that customer's type. Emails are not merged. Cancelling does not reverse a request that was already sent.",
  "conversion.errorTitle": "The conversion could not be confirmed",
  "conversion.typeLegend": "Customer type",
  "conversion.typeLabel": "Customer type (required)",
  "conversion.typePlaceholder": "Select a type",
  "conversion.typeResidential": "Residential",
  "conversion.typeCommercial": "Commercial",
  "conversion.accountLegend": "Portal account",
  "conversion.accountToggle": "Create a portal account for this customer (optional)",
  "conversion.accountHelp":
    "Unticked, the conversion creates or changes no account. Ticked, the account is created with the initial password entered and with the prospect's email. The person must change the password on first sign-in.",
  "conversion.passwordLabel": "Initial password (required)",
  "conversion.passwordHelp":
    "The account email comes from the prospect; it is not typed here. Password values are never shown or logged.",
  "conversion.requiredType": "Select the customer type.",
  "conversion.passwordRequired": "The portal account needs an initial password.",
  "conversion.emailRequired":
    "The portal account needs the prospect's email. Add it to the prospect before converting.",
  "conversion.emailReserved":
    "The prospect's email is already reserved by another customer or by a portal account, even an inactive one.",
  "conversion.forbidden":
    "You do not have permission to convert prospects: creating and updating customers are both required.",
  "conversion.leadMissing": "The prospect is no longer available. Close this and read it again.",
  "conversion.network":
    "The conversion could not be confirmed. Check the prospect before retrying; the request may have been processed.",
  "conversion.cancel": "Cancel",
  "conversion.confirm": "Confirm conversion",
  "conversion.confirming": "Confirming…",
  "conversion.confirmingA11y": "Confirming",
  "followUps.title": "Follow-ups",
  "followUps.description": "Review and register prospect follow-ups",
  "followUps.register": "Register follow-up",
  "followUps.loading": "Loading follow-ups…",
  "followUps.refreshing": "Refreshing follow-ups…",
  "followUps.errorTitle": "The follow-ups could not be read.",
  "followUps.errorStale": "The data may be out of date.",
  "followUps.errorUnverified": "Check your session and permissions, or try again.",
  "followUps.retry": "Retry follow-ups",
  "followUps.emptyTitle": "No follow-ups were returned",
  "followUps.emptyDescription": "The server returned an empty list for this prospect.",
  "followUps.caption": "Prospect follow-ups",
  "followUps.listLabel": "Prospect follow-ups",
  "followUps.columnId": "ID",
  "followUps.columnDate": "Date (UTC)",
  "followUps.columnStage": "Stage (ID)",
  "followUps.columnUser": "User (ID)",
  "followUps.columnComment": "Comment",
  "followUps.followUpId": "Follow-up ID {id}",
  "followUps.footer": "CRM · Order received from the server, with no implicit stage changes",
  "followUps.toastRegistered": "Follow-up registered successfully.",
  "followUp.title": "Register follow-up",
  "followUp.description":
    "{name} · ID {id}. The next stage advances the prospect; going back to an earlier one steps it back and requires a reason. Choosing the current stage only records the entry.",
  "followUp.errorTitle": "The registration was not completed",
  "followUp.legend": "Follow-up details",
  "followUp.stageLabel": "Stage (required)",
  "followUp.stagePlaceholder": "Select a stage",
  "followUp.stageMissing": "Stage unavailable in the current catalog",
  "followUp.stageLoading": "Loading stages…",
  "followUp.stageRefreshing": "Refreshing stages…",
  "followUp.stageUnknownTitle": "The prospect's current stage is not in the received catalog.",
  "followUp.stageUnknownDescription":
    "Without it the funnel order cannot be determined. Refresh the stages to register the follow-up.",
  "followUp.stageErrorTitle": "The stages could not be loaded.",
  "followUp.stageErrorDescription": "Retry to verify the options. Your draft is kept.",
  "followUp.stageEmpty": "There are no stages in the received catalog.",
  "followUp.stagesRetry": "Retry stages",
  "followUp.stagesRefresh": "Refresh stages",
  "followUp.choiceRequired": "Choose a verified stage from the available catalog.",
  "followUp.order": "Advance one stage at a time: choose the immediately next stage.",
  "followUp.motivo": "Enter the reason for stepping back: which error or exception motivates it.",
  "followUp.commentLabelRequired": "Comment (required)",
  "followUp.commentLabelOptional": "Comment (optional)",
  "followUp.commentHelpRequired":
    "Mandatory reason for stepping back: which error or exception motivates returning the prospect to an earlier stage.",
  "followUp.commentHelpOptional":
    "Free text. Leading and trailing spaces are trimmed; empty is stored as not recorded.",
  "followUp.stage.current": " · Current stage (records only)",
  "followUp.stage.parallel": " · Same funnel level",
  "followUp.stage.next": " · Next",
  "followUp.stage.rollback": " · Step back (reason required)",
  "followUp.stage.jump": " · Advance one stage at a time",
  "followUp.stage.final": " · Final",
  "followUp.cancel": "Cancel",
  "followUp.save": "Save follow-up",
  "followUp.saving": "Saving…",
  "followUp.savingA11y": "Saving",
  "followUp.error.invalidInput": "Review the stage and the comment.",
  "followUp.error.leadMissing":
    "The prospect is no longer available. Close this and read it again.",
  "followUp.error.conflict":
    "The registration failed on a conflict. Check the prospect before retrying.",
  "followUp.error.unconfirmed":
    "The registration could not be confirmed. Check the follow-ups before retrying.",
  "write.invalidInput": "Review the prospect details.",
  "write.forbidden": "You do not have permission to perform this operation.",
  "write.session": "Your session is not available. Sign in again.",
  "write.conflict": "The data conflicts. Review the prospect before retrying.",
  "write.notFound": "The prospect is no longer available. Close this and read it again.",
  "write.customerMissing":
    "The customer is no longer available. Close this and return to the catalog.",
  "write.unconfigured": "The prospect service is not available in this environment.",
  "write.network": "The connection failed. You can retry.",
  "write.accountPasswordWithoutAccount":
    "A password is only sent when the portal account is requested.",
  "write.generic": "The operation could not be confirmed. Review the catalog before retrying."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmLeadDetailMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the prospect detail flow in `locale`, with the documented placeholders of the authored
 * text resolved. An unsupported locale resolves to the Spanish source, which is the same fallback
 * the private scopes use when the loaded session carries no verified language.
 */
export function crmLeadDetailMessage(
  locale: AppLocale,
  key: CrmLeadDetailMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Locale of a dialog that lives outside the shell's injector tree.
 *
 * The overlay attaches the dialog from the root injector, so the dialog cannot read the scope the
 * opening surface inherits; the opener hands its reactive reader over through the dialog context. A
 * caller that passes no reader keeps the previous behaviour — the authored Spanish — instead of
 * failing or reaching for a browser preference.
 */
export function crmLeadDetailLocale(read?: () => AppLocale | undefined): AppLocale {
  return read ? toAppLocale(read()) : DEFAULT_LOCALE
}

/** The input a prospect write failure can only be fixed in, mirroring the shared field contract. */
export interface CrmLeadDetailFieldFailure {
  readonly field: "email" | "password"
  readonly key: CrmLeadDetailMessageKey
}

/**
 * Field-specific conversion failures. The account markers keep their documented meaning, but their
 * copy is conversion-specific: the email is not typed here, the server copies it from the prospect.
 * The shared `customerFieldError` keeps its Spanish message for the surfaces that own it; this
 * dialog maps the same codes to its own catalog so nothing is frozen at write time.
 */
export function crmLeadDetailFieldFailure(
  code: CustomerErrorCode
): CrmLeadDetailFieldFailure | null {
  switch (code) {
    case "ACCOUNT_EMAIL_REQUIRED":
      return { field: "email", key: "conversion.emailRequired" }
    case "EMAIL_RESERVED":
      return { field: "email", key: "conversion.emailReserved" }
    case "ACCOUNT_PASSWORD_REQUIRED":
      return { field: "password", key: "conversion.passwordRequired" }
    case "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT":
      return { field: "password", key: "write.accountPasswordWithoutAccount" }
    default:
      return null
  }
}

/**
 * Copy key of a write failure, mirroring the shared `customerWriteError` arms. Only the documented
 * code selects the copy: the server's own message is never printed. The dialogs layer their own
 * surface-specific arms on top of this mapping.
 */
export function crmLeadDetailWriteErrorKey(code: CustomerErrorCode): CrmLeadDetailMessageKey {
  switch (code) {
    case "INVALID_INPUT":
      return "write.invalidInput"
    case "FORBIDDEN":
      return "write.forbidden"
    case "EMAIL_RESERVED":
      return "conversion.emailReserved"
    case "ACCOUNT_EMAIL_REQUIRED":
      return "conversion.emailRequired"
    case "ACCOUNT_PASSWORD_REQUIRED":
      return "conversion.passwordRequired"
    case "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT":
      return "write.accountPasswordWithoutAccount"
    case "CONFLICT":
      return "write.conflict"
    case "UNAUTHENTICATED":
      return "write.session"
    case "LEAD_NOT_FOUND":
      return "write.notFound"
    case "CUSTOMER_NOT_FOUND":
      return "write.customerMissing"
    case "UNCONFIGURED":
      return "write.unconfigured"
    case "NETWORK":
      return "write.network"
    default:
      return "write.generic"
  }
}
