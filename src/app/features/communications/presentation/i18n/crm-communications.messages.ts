import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T5b/S1 — copy of the CRM communications panels and their dialogs (`app-crm-notes`,
 * `app-note-editor`, `app-crm-emails`, `app-email-composer`).
 *
 * It lives with the components that render it instead of in the shared `core/i18n` catalog: the
 * shared catalog is namespaced by owner and would otherwise grow with every feature, while this copy
 * is only ever resolved by these four consumers. The runtime is the existing one — `/admin` installs
 * `LocaleScope` in its shell, the panels inherit that scope and read `language()` from it. The
 * dialogs are created by the root `HlmDialogService`, whose component injector is the root one, so
 * they never reach the shell's element injector: each panel hands its own `LocaleScope` language
 * signal to the dialog it opens, which keeps one source of truth and stays reactive while a locale
 * change happens with the dialog open.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated. Content the backend or the
 * author supplies (author names, note content, recipients, subjects, bodies, template names,
 * recorded error details, ids, instants and the stored `INTENTO`/`ENVIADO`/`FALLIDO` codes) never
 * travels through this file and is printed literally in every locale.
 */
const SOURCE_MESSAGES = {
  "common.customer": "Cliente",
  "common.lead": "Prospecto",
  "common.notRegistered": "No registrado",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.tryAgain": "Vuelve a intentarlo.",
  "common.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "common.pending": "Espera a que termine la operación en curso.",
  "notes.title": "Notas",
  "notes.description": "Notas guardadas del registro · Solo su autor puede editarlas",
  "notes.create": "Nueva nota",
  "notes.loading": "Cargando notas…",
  "notes.refreshing": "Actualizando notas…",
  "notes.deniedTitle": "No tienes permiso para consultar las notas.",
  "notes.deniedDescription":
    "El servidor rechazó la consulta para esta sesión. No se muestran notas ni se asume que no existan; puedes reintentar la consulta.",
  "notes.retry": "Reintentar notas",
  "notes.errorTitle": "No se pudieron consultar las notas.",
  "notes.emptyTitle": "No hay notas registradas",
  "notes.emptyDescription": "El servidor devolvió una página vacía para este registro.",
  "notes.listLabel": "Notas del registro",
  "notes.byline": "Autor (ID) {authorId} · Registro (UTC) {date}",
  "notes.edit": "Editar nota",
  "notes.editLabel": "Editar nota {id}",
  "notes.edited": "Editada",
  "notes.notEdited": "Sin editar",
  "notes.editedAt": "Edición (UTC): {date}",
  "notes.range": "Notas {start}–{end} de {total}",
  "notes.paginationLabel": "Paginación de notas",
  "notes.footer": "CRM · Las notas no se eliminan y solo su autor puede editarlas",
  "notes.createdToast": "Nota registrada correctamente.",
  "notes.updatedToast": "Nota actualizada correctamente.",
  "noteEditor.createTitle": "Nueva nota",
  "noteEditor.editTitle": "Editar nota",
  "noteEditor.record": "{kind}: {name} · ID {id}",
  "noteEditor.noteContext": "Nota: ID {id} · {author}",
  "noteEditor.serverOwned": "El autor y la fecha los registra el servidor con tu sesión.",
  "noteEditor.errorTitle": "No se guardó la nota",
  "noteEditor.legend": "Contenido de la nota",
  "noteEditor.label": "Contenido (obligatorio, máximo {max})",
  "noteEditor.help":
    "Se omiten espacios al inicio y al final. Las notas no se eliminan; solo su autor puede editarlas.",
  "noteEditor.cancel": "Cancelar",
  "noteEditor.save": "Guardar nota",
  "noteEditor.saving": "Guardando…",
  "noteEditor.savingLabel": "Guardando",
  "noteEditor.required": "Escribe el contenido de la nota.",
  "noteEditor.maxLength": "Usa como máximo {max} caracteres.",
  "noteEditor.invalid": "Revisa el contenido de la nota antes de guardar.",
  "noteEditor.writeForbidden":
    "No tienes permiso para guardar esta nota. Solo su autor puede editarla.",
  "noteEditor.writeNotFound": "La nota ya no está disponible. Vuelve a consultar las notas.",
  "noteEditor.writeInvalidInput": "Revisa el contenido de la nota.",
  "noteEditor.writeConflict":
    "La nota entró en conflicto. Vuelve a consultar las notas antes de reintentar.",
  "noteEditor.writeNetwork": "No se pudo conectar. Puedes reintentar.",
  "noteEditor.writeUnconfigured":
    "El servicio de comunicaciones no está disponible en este entorno.",
  "noteEditor.writeUnexpected":
    "No se pudo confirmar el guardado. Consulta las notas antes de reintentar.",
  "emails.title": "Correos",
  "emails.description": "Envíos registrados del registro · Solo lectura del historial",
  "emails.compose": "Redactar correo",
  "emails.loading": "Cargando correos…",
  "emails.refreshing": "Actualizando correos…",
  "emails.deniedTitle": "No tienes permiso para consultar los correos.",
  "emails.deniedDescription":
    "El servidor rechazó la consulta para esta sesión. No se muestra historial ni se asume que no exista; puedes reintentar la consulta.",
  "emails.retry": "Reintentar correos",
  "emails.errorTitle": "No se pudo consultar el historial de correos.",
  "emails.emptyTitle": "No se ha registrado ningún correo",
  "emails.emptyDescription": "El servidor devolvió una página vacía para este registro.",
  "emails.listLabel": "Correos registrados del registro",
  "emails.unconfirmed": "Sin confirmar",
  "emails.recipient": "Destinatario: {recipient} · Envío (UTC) {date}",
  "emails.unknown":
    "No se pudo confirmar el resultado de este envío. Es posible que el destinatario ya lo haya recibido.",
  "emails.errorDetail": "Detalle registrado: {detail}",
  "emails.author": "Autor {author} (ID {id})",
  "emails.templateId": "Plantilla (ID) {id}",
  "emails.noTemplate": "Sin plantilla",
  "emails.range": "Correos {start}–{end} de {total}",
  "emails.paginationLabel": "Paginación de correos",
  "emails.footer": "CRM · Cada envío queda registrado con su estado; no se reenvía automáticamente",
  "emails.sentToast": "Correo registrado como enviado.",
  "emails.unknownToast": "Correo registrado; no se pudo confirmar la entrega.",
  "emails.failedToast": "El intento de envío quedó registrado como fallido.",
  "composer.title": "Redactar correo",
  "composer.record": "{kind}: {name} · ID {id}",
  "composer.recipient": "Destinatario registrado: {recipient}",
  "composer.noRecipient": "Sin correo válido registrado",
  "composer.errorTitle": "No se registró el correo",
  "composer.legend": "Correo para el registro",
  "composer.templateLabel": "Plantilla (opcional)",
  "composer.templateNone": "Sin plantilla: asunto y cuerpo propios",
  "composer.templateHelp":
    "Elegir una plantilla copia su asunto y su cuerpo; puedes ajustarlos antes de enviar.",
  "composer.templatesRefreshing": "Actualizando plantillas…",
  "composer.templatesDenied": "No tienes permiso para consultar las plantillas.",
  "composer.templatesError": "No se pudieron consultar las plantillas.",
  "composer.templatesRetry": "Reintentar plantillas",
  "composer.subjectLabel": "Asunto",
  "composer.subjectHelp": "En blanco se usa el asunto de la plantilla elegida.",
  "composer.bodyLabel": "Cuerpo",
  "composer.bodyHelp":
    "En blanco se usa el cuerpo de la plantilla elegida. El servidor registra el envío y decide si el intento queda como enviado o fallido.",
  "composer.cancel": "Cancelar",
  "composer.send": "Enviar correo",
  "composer.sending": "Enviando…",
  "composer.sendingLabel": "Enviando",
  "composer.subjectRequired": "Escribe el asunto o elige una plantilla.",
  "composer.bodyRequired": "Escribe el cuerpo o elige una plantilla.",
  "composer.invalid": "Revisa el asunto y el cuerpo, o elige una plantilla, antes de enviar.",
  "composer.sendForbidden": "No tienes permiso para enviar correos.",
  "composer.sendNoAddress":
    "El registro no tiene un correo válido o la solicitud fue rechazada. Revisa el correo del registro.",
  "composer.sendNetwork":
    "No se pudo conectar. Revisa el historial de correos antes de reintentar.",
  "composer.sendUnconfigured": "El envío de correos no está configurado en este entorno.",
  "composer.sendUnexpected":
    "No se pudo confirmar el envío. El intento pudo quedar registrado como fallido: revisa el historial de correos antes de reintentar."
} as const

/** Every key these panels and dialogs can render, derived from the Spanish source. */
export type CrmCommunicationMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CrmCommunicationMessageKey, string>> = {
  "common.customer": "Customer",
  "common.lead": "Lead",
  "common.notRegistered": "Not registered",
  "common.stale": "The data shown may be out of date.",
  "common.tryAgain": "Please try again.",
  "common.session": "Your session is not available. Sign in again.",
  "common.pending": "Wait for the current operation to finish.",
  "notes.title": "Notes",
  "notes.description": "Saved notes for the record · Only their author can edit them",
  "notes.create": "New note",
  "notes.loading": "Loading notes…",
  "notes.refreshing": "Refreshing notes…",
  "notes.deniedTitle": "You do not have permission to view the notes.",
  "notes.deniedDescription":
    "The server rejected this request for your session. No notes are shown and none are assumed to be missing; you can retry.",
  "notes.retry": "Retry notes",
  "notes.errorTitle": "The notes could not be loaded.",
  "notes.emptyTitle": "No notes recorded",
  "notes.emptyDescription": "The server returned an empty page for this record.",
  "notes.listLabel": "Notes for the record",
  "notes.byline": "Author (ID) {authorId} · Registered (UTC) {date}",
  "notes.edit": "Edit note",
  "notes.editLabel": "Edit note {id}",
  "notes.edited": "Edited",
  "notes.notEdited": "Not edited",
  "notes.editedAt": "Edited (UTC): {date}",
  "notes.range": "Notes {start}–{end} of {total}",
  "notes.paginationLabel": "Notes pagination",
  "notes.footer": "CRM · Notes are never deleted and only their author can edit them",
  "notes.createdToast": "Note recorded successfully.",
  "notes.updatedToast": "Note updated successfully.",
  "noteEditor.createTitle": "New note",
  "noteEditor.editTitle": "Edit note",
  "noteEditor.record": "{kind}: {name} · ID {id}",
  "noteEditor.noteContext": "Note: ID {id} · {author}",
  "noteEditor.serverOwned": "The author and date are recorded by the server with your session.",
  "noteEditor.errorTitle": "The note was not saved",
  "noteEditor.legend": "Note content",
  "noteEditor.label": "Content (required, max {max})",
  "noteEditor.help":
    "Leading and trailing spaces are trimmed. Notes are never deleted; only their author can edit them.",
  "noteEditor.cancel": "Cancel",
  "noteEditor.save": "Save note",
  "noteEditor.saving": "Saving…",
  "noteEditor.savingLabel": "Saving",
  "noteEditor.required": "Write the note content.",
  "noteEditor.maxLength": "Use at most {max} characters.",
  "noteEditor.invalid": "Check the note content before saving.",
  "noteEditor.writeForbidden":
    "You do not have permission to save this note. Only its author can edit it.",
  "noteEditor.writeNotFound": "The note is no longer available. Reload the notes.",
  "noteEditor.writeInvalidInput": "Check the note content.",
  "noteEditor.writeConflict": "The note conflicted. Reload the notes before retrying.",
  "noteEditor.writeNetwork": "Could not connect. You can retry.",
  "noteEditor.writeUnconfigured":
    "The communications service is not available in this environment.",
  "noteEditor.writeUnexpected": "The save could not be confirmed. Check the notes before retrying.",
  "emails.title": "Emails",
  "emails.description": "Recorded deliveries for the record · History is read-only",
  "emails.compose": "Compose email",
  "emails.loading": "Loading emails…",
  "emails.refreshing": "Refreshing emails…",
  "emails.deniedTitle": "You do not have permission to view the emails.",
  "emails.deniedDescription":
    "The server rejected this request for your session. No history is shown and none is assumed to be missing; you can retry.",
  "emails.retry": "Retry emails",
  "emails.errorTitle": "The email history could not be loaded.",
  "emails.emptyTitle": "No emails have been recorded",
  "emails.emptyDescription": "The server returned an empty page for this record.",
  "emails.listLabel": "Recorded emails for the record",
  "emails.unconfirmed": "Unconfirmed",
  "emails.recipient": "Recipient: {recipient} · Sent (UTC) {date}",
  "emails.unknown":
    "The outcome of this delivery could not be confirmed. The recipient may already have received it.",
  "emails.errorDetail": "Recorded detail: {detail}",
  "emails.author": "Author {author} (ID {id})",
  "emails.templateId": "Template (ID) {id}",
  "emails.noTemplate": "No template",
  "emails.range": "Emails {start}–{end} of {total}",
  "emails.paginationLabel": "Emails pagination",
  "emails.footer":
    "CRM · Every delivery is recorded with its state; nothing is resent automatically",
  "emails.sentToast": "Email recorded as sent.",
  "emails.unknownToast": "Email recorded; the delivery could not be confirmed.",
  "emails.failedToast": "The send attempt was recorded as failed.",
  "composer.title": "Compose email",
  "composer.record": "{kind}: {name} · ID {id}",
  "composer.recipient": "Registered recipient: {recipient}",
  "composer.noRecipient": "No valid email registered",
  "composer.errorTitle": "The email was not recorded",
  "composer.legend": "Email for the record",
  "composer.templateLabel": "Template (optional)",
  "composer.templateNone": "No template: custom subject and body",
  "composer.templateHelp":
    "Choosing a template copies its subject and body; you can adjust them before sending.",
  "composer.templatesRefreshing": "Refreshing templates…",
  "composer.templatesDenied": "You do not have permission to view the templates.",
  "composer.templatesError": "The templates could not be loaded.",
  "composer.templatesRetry": "Retry templates",
  "composer.subjectLabel": "Subject",
  "composer.subjectHelp": "When blank, the chosen template's subject is used.",
  "composer.bodyLabel": "Body",
  "composer.bodyHelp":
    "When blank, the chosen template's body is used. The server records the delivery and decides whether the attempt is sent or failed.",
  "composer.cancel": "Cancel",
  "composer.send": "Send email",
  "composer.sending": "Sending…",
  "composer.sendingLabel": "Sending",
  "composer.subjectRequired": "Write the subject or choose a template.",
  "composer.bodyRequired": "Write the body or choose a template.",
  "composer.invalid": "Check the subject and body, or choose a template, before sending.",
  "composer.sendForbidden": "You do not have permission to send emails.",
  "composer.sendNoAddress":
    "The record has no valid email or the request was rejected. Check the record's email.",
  "composer.sendNetwork": "Could not connect. Check the email history before retrying.",
  "composer.sendUnconfigured": "Email sending is not configured in this environment.",
  "composer.sendUnexpected":
    "The send could not be confirmed. The attempt may be recorded as failed: check the email history before retrying."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CrmCommunicationMessageKey, string>>>> =
  {
    es: SOURCE_MESSAGES,
    en: ENGLISH_MESSAGES
  }

/**
 * Copy of these panels and dialogs in `locale`, with the documented placeholders of the authored
 * text resolved. An unsupported locale resolves to the Spanish source, which is the same fallback
 * the private scopes use when the loaded session carries no verified language — and the one a
 * fixture that never installs the admin scope keeps.
 */
export function crmCommunicationMessage(
  locale: AppLocale,
  key: CrmCommunicationMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
