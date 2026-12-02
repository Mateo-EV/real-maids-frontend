import { AppLocale, DEFAULT_LOCALE, toAppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5e/S1 — copy of the CRM prospect dialogs: the create/edit editor and the delete confirmation.
 *
 * It is its own catalog, next to the CRM frame/customer one, the acquisition catalogs one and the
 * inbox one, and not merged into any of them: this copy is only ever resolved by these two dialogs,
 * and the shared `core/i18n` catalog is namespaced by owner and would otherwise grow with every
 * feature. The runtime is the existing one — `/admin` installs `LocaleScope` through `AdminShell`
 * and the opening page reads `language()` from it — with one detail of this surface: both dialogs
 * are attached by the CDK overlay from the root injector, so the dialog's own injector cannot see
 * the shell scope. The opener therefore passes the reactive reader through the dialog context and
 * `crmLeadDialogsLocale` keeps the previous behaviour (Spanish) for a caller that passes nothing.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Content the backend supplies (prospect
 * name, email, phone, id, origin/stage names) is printed literally in every locale and never
 * travels through this file; server error strings never do either — a write failure is mapped to a
 * key by its code. Documented validation rules (120/30/200 characters, required name, valid email)
 * are unchanged, only their wording comes from here.
 */
const SOURCE_MESSAGES = {
  "leadDialog.title.create": "Crear prospecto",
  "leadDialog.title.edit": "Editar prospecto",
  "leadDialog.description.create": "Registra los datos del prospecto.",
  "leadDialog.description.edit":
    "Actualiza los datos del prospecto. La etapa siguiente lo avanza; volver a una anterior lo retrocede y exige el motivo.",
  "leadDialog.description.catalogHint": "Selecciona origen y etapa del catálogo.",
  "leadDialog.error.title": "No se completó el guardado",
  "leadDialog.legend": "Datos del prospecto",
  "leadDialog.requiredSuffix": "obligatorio",
  "leadDialog.select.placeholder": "Selecciona {label}",
  "leadDialog.select.unavailable": "{label} no disponible en el catálogo actual",
  "leadDialog.catalog.origins": "orígenes",
  "leadDialog.catalog.stages": "etapas",
  "leadDialog.catalog.origin": "Origen",
  "leadDialog.catalog.stage": "Etapa",
  "leadDialog.catalog.loading": "Cargando {name}…",
  "leadDialog.catalog.refreshing": "Actualizando {name}…",
  "leadDialog.catalog.loadError": "No se pudieron cargar los {name}.",
  "leadDialog.catalog.loadErrorHint":
    "Reintenta para verificar las opciones. Tu borrador se conserva.",
  "leadDialog.catalog.empty": "No hay {name} en el catálogo recibido.",
  "leadDialog.catalog.refresh": "Actualizar {name}",
  "leadDialog.catalog.retry": "Reintentar {name}",
  "leadDialog.originActive": "Activo",
  "leadDialog.originInactive": "Inactivo",
  "leadDialog.stageFinal": "Final",
  "leadDialog.stageUnknown.title": "La etapa actual del prospecto no está en el catálogo recibido.",
  "leadDialog.stageUnknown.description":
    "No se puede determinar el orden del embudo para el cambio de etapa. Actualiza las etapas para guardar el cambio; los demás datos se guardan conservando la etapa actual.",
  "leadDialog.motivo.label": "Motivo del cambio de etapa ({state})",
  "leadDialog.motivo.required": "obligatorio",
  "leadDialog.motivo.optional": "opcional",
  "leadDialog.motivo.helpRequired":
    "Retroceder de etapa exige el motivo: qué error o excepción lo justifica. Queda registrado como seguimiento del prospecto.",
  "leadDialog.motivo.helpOptional":
    "Si la etapa cambia, este comentario queda registrado como seguimiento del prospecto.",
  "leadDialog.field.name.label": "Nombre (obligatorio)",
  "leadDialog.field.name.help": "Hasta 120 caracteres.",
  "leadDialog.field.email.label": "Correo electrónico (opcional)",
  "leadDialog.field.email.help": "Correo válido de hasta 120 caracteres.",
  "leadDialog.field.phone.label": "Teléfono (opcional)",
  "leadDialog.field.phone.help": "Hasta 30 caracteres.",
  "leadDialog.field.referenceAddress.label": "Dirección de referencia (opcional)",
  "leadDialog.field.referenceAddress.help": "Hasta 200 caracteres.",
  "leadDialog.field.observation.label": "Observación (opcional)",
  "leadDialog.field.observation.help":
    "Texto libre. Los opcionales vacíos se guardan sin registrar.",
  "leadDialog.field.trimHint": "Se omiten espacios al inicio y al final.",
  "leadDialog.email.checking": "Comprobando coincidencias de correo…",
  "leadDialog.email.checkError":
    "No se pudieron comprobar las coincidencias. Puedes guardar; el servidor validará el correo.",
  "leadDialog.email.retry": "Reintentar comprobación de correo",
  "leadDialog.email.conflictBoth":
    "Este correo ya está registrado en un cliente y en otro prospecto.",
  "leadDialog.email.conflictCustomer": "Este correo ya está registrado en un cliente.",
  "leadDialog.email.conflictLead": "Otro prospecto ya usa este correo.",
  "leadDialog.error.choice": "Selecciona una opción verificada del catálogo disponible.",
  "leadDialog.error.order": "Avanza una etapa por vez: elige la etapa inmediatamente siguiente.",
  "leadDialog.error.motivo": "Indica el motivo del retroceso: qué error o excepción lo motiva.",
  "leadDialog.error.required": "Ingresa el nombre.",
  "leadDialog.error.maxLength": "Usa como máximo {max} caracteres.",
  "leadDialog.error.email": "Ingresa un correo válido.",
  "leadDialog.cancel": "Cancelar",
  "leadDialog.save": "Guardar prospecto",
  "leadDialog.saving": "Guardando…",
  "leadDialog.savingLabel": "Guardando",
  "leadDialog.unconfirmed":
    "No se pudo confirmar el guardado. Consulta los prospectos antes de reintentar.",
  "leadDelete.title": "Eliminar prospecto",
  "leadDelete.description": "Confirma la eliminación del prospecto seleccionado.",
  "leadDelete.emailMissing": "Correo no registrado",
  "leadDelete.irreversible":
    "Esta acción es irreversible: el prospecto se elimina del catálogo. Sólo los prospectos no convertidos pueden eliminarse; el servidor rechaza cualquier otro caso.",
  "leadDelete.error.title": "No se confirmó la eliminación",
  "leadDelete.cancel": "Cancelar",
  "leadDelete.confirm": "Confirmar eliminación",
  "leadDelete.deleting": "Eliminando…",
  "leadDelete.deletingLabel": "Eliminando",
  "leadDelete.conflict":
    "El servidor rechazó la eliminación: el prospecto está convertido o tiene registros asociados. Se conserva sin cambios.",
  "leadDelete.network":
    "No se pudo confirmar la eliminación. Consulta el prospecto antes de reintentar; la solicitud pudo haberse procesado.",
  "leadDelete.invalidId": "El prospecto seleccionado ya no es válido.",
  "leadWrite.invalidInput": "Revisa los datos del prospecto.",
  "leadWrite.forbidden": "No tienes permiso para realizar esta operación.",
  "leadWrite.unauthenticated": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "leadWrite.unconfigured": "El servicio de prospectos no está disponible en este entorno.",
  "leadWrite.conflict": "Los datos entran en conflicto. Revisa el prospecto antes de reintentar.",
  "leadWrite.notFound": "El prospecto ya no está disponible. Cierra y vuelve a la bandeja.",
  "leadWrite.network": "No se pudo conectar. Puedes reintentar.",
  "leadWrite.generic": "No se pudo confirmar la operación. Revisa el catálogo antes de reintentar."
} as const

/** Every key the prospect dialogs can render, derived from the Spanish source. */
export type CrmLeadDialogsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmLeadDialogsMessageKey, string>> = {
  "leadDialog.title.create": "Create prospect",
  "leadDialog.title.edit": "Edit prospect",
  "leadDialog.description.create": "Register the prospect's details.",
  "leadDialog.description.edit":
    "Update the prospect's details. The next stage advances it; going back to an earlier one steps it back and requires a reason.",
  "leadDialog.description.catalogHint": "Choose the origin and stage from the catalog.",
  "leadDialog.error.title": "The save was not completed",
  "leadDialog.legend": "Prospect details",
  "leadDialog.requiredSuffix": "required",
  "leadDialog.select.placeholder": "Select {label}",
  "leadDialog.select.unavailable": "{label} unavailable in the current catalog",
  "leadDialog.catalog.origins": "origins",
  "leadDialog.catalog.stages": "stages",
  "leadDialog.catalog.origin": "Origin",
  "leadDialog.catalog.stage": "Stage",
  "leadDialog.catalog.loading": "Loading {name}…",
  "leadDialog.catalog.refreshing": "Refreshing {name}…",
  "leadDialog.catalog.loadError": "The {name} could not be loaded.",
  "leadDialog.catalog.loadErrorHint": "Retry to verify the options. Your draft is kept.",
  "leadDialog.catalog.empty": "There are no {name} in the received catalog.",
  "leadDialog.catalog.refresh": "Refresh {name}",
  "leadDialog.catalog.retry": "Retry {name}",
  "leadDialog.originActive": "Active",
  "leadDialog.originInactive": "Inactive",
  "leadDialog.stageFinal": "Final",
  "leadDialog.stageUnknown.title": "The prospect's current stage is not in the received catalog.",
  "leadDialog.stageUnknown.description":
    "The funnel order cannot be determined for the stage change. Refresh the stages to save the change; the rest of the data is saved keeping the current stage.",
  "leadDialog.motivo.label": "Reason for the stage change ({state})",
  "leadDialog.motivo.required": "required",
  "leadDialog.motivo.optional": "optional",
  "leadDialog.motivo.helpRequired":
    "Stepping back a stage requires the reason: which error or exception justifies it. It is recorded as a prospect follow-up.",
  "leadDialog.motivo.helpOptional":
    "If the stage changes, this comment is recorded as a prospect follow-up.",
  "leadDialog.field.name.label": "Name (required)",
  "leadDialog.field.name.help": "Up to 120 characters.",
  "leadDialog.field.email.label": "Email (optional)",
  "leadDialog.field.email.help": "A valid email of up to 120 characters.",
  "leadDialog.field.phone.label": "Phone (optional)",
  "leadDialog.field.phone.help": "Up to 30 characters.",
  "leadDialog.field.referenceAddress.label": "Reference address (optional)",
  "leadDialog.field.referenceAddress.help": "Up to 200 characters.",
  "leadDialog.field.observation.label": "Observation (optional)",
  "leadDialog.field.observation.help":
    "Free text. Empty optional fields are stored as not recorded.",
  "leadDialog.field.trimHint": "Leading and trailing spaces are trimmed.",
  "leadDialog.email.checking": "Checking for email matches…",
  "leadDialog.email.checkError":
    "Matches could not be checked. You can still save; the server validates the email.",
  "leadDialog.email.retry": "Retry the email check",
  "leadDialog.email.conflictBoth":
    "This email is already registered to a customer and to another prospect.",
  "leadDialog.email.conflictCustomer": "This email is already registered to a customer.",
  "leadDialog.email.conflictLead": "Another prospect already uses this email.",
  "leadDialog.error.choice": "Choose a verified option from the available catalog.",
  "leadDialog.error.order": "Advance one stage at a time: choose the immediately next stage.",
  "leadDialog.error.motivo":
    "Enter the reason for stepping back: which error or exception motivates it.",
  "leadDialog.error.required": "Enter the name.",
  "leadDialog.error.maxLength": "Use at most {max} characters.",
  "leadDialog.error.email": "Enter a valid email.",
  "leadDialog.cancel": "Cancel",
  "leadDialog.save": "Save prospect",
  "leadDialog.saving": "Saving…",
  "leadDialog.savingLabel": "Saving",
  "leadDialog.unconfirmed": "The save could not be confirmed. Check the prospects before retrying.",
  "leadDelete.title": "Delete prospect",
  "leadDelete.description": "Confirm the deletion of the selected prospect.",
  "leadDelete.emailMissing": "Email not registered",
  "leadDelete.irreversible":
    "This action is irreversible: the prospect is removed from the catalog. Only unconverted prospects can be deleted; the server refuses any other case.",
  "leadDelete.error.title": "The deletion was not confirmed",
  "leadDelete.cancel": "Cancel",
  "leadDelete.confirm": "Confirm deletion",
  "leadDelete.deleting": "Deleting…",
  "leadDelete.deletingLabel": "Deleting",
  "leadDelete.conflict":
    "The server refused the deletion: the prospect is converted or has related records. It is kept unchanged.",
  "leadDelete.network":
    "The deletion could not be confirmed. Check the prospect before retrying; the request may have been processed.",
  "leadDelete.invalidId": "The selected prospect is no longer valid.",
  "leadWrite.invalidInput": "Review the prospect details.",
  "leadWrite.forbidden": "You do not have permission to perform this operation.",
  "leadWrite.unauthenticated": "Your session is not available. Sign in again.",
  "leadWrite.unconfigured": "The prospect service is not available in this environment.",
  "leadWrite.conflict": "The data conflicts. Review the prospect before retrying.",
  "leadWrite.notFound": "The prospect is no longer available. Close this and go back to the inbox.",
  "leadWrite.network": "The connection failed. You can retry.",
  "leadWrite.generic": "The operation could not be confirmed. Review the catalog before retrying."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmLeadDialogsMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the prospect dialogs in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes use when the loaded session carries no verified language.
 */
export function crmLeadDialogsMessage(
  locale: AppLocale,
  key: CrmLeadDialogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/**
 * Locale of a dialog that lives outside the shell's injector tree.
 *
 * The overlay attaches the dialog from the root injector, so the dialog cannot read the scope the
 * opening page inherits; the page hands its reactive reader over through the dialog context. A
 * caller that passes no reader keeps the previous behaviour — the authored Spanish — instead of
 * failing or reaching for a browser preference.
 */
export function crmLeadDialogsLocale(read?: () => AppLocale | undefined): AppLocale {
  return read ? toAppLocale(read()) : DEFAULT_LOCALE
}
