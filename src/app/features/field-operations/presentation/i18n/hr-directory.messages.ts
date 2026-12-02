import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"

/**
 * T8/S1 — copy of the RRHH admin workflow this slice owns: the staff directory, the staff profile and
 * the employee editor that both open. The absence screens keep their own catalog
 * (`hr-absence-review.messages.ts`), which this file never touches.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` one: that catalog is
 * namespaced by owner and would otherwise grow with every feature. The runtime is the existing one
 * — `/admin` installs `LocaleScope` through `AdminShell`, so both routed pages inherit it, read
 * `language()` and re-render when the confirmed session language changes. The editor is created by
 * the root `HlmDialogService`, whose injector is the root one, so it does not reach that scope: the
 * page hands its reactive language over through the existing dialog context and falls back to the
 * injected scope, which is Spanish when no session was verified.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Supplied backend values — names,
 * documents, contacts, the record's own `idioma`, calendar days, instants, weekly times and page
 * metadata — are printed literally in every locale and never travel through this file.
 */
const SOURCE_MESSAGES = {
  "common.retry": "Reintentar",
  "common.notRegistered": "No registrado",
  "common.active": "Activo",
  "common.inactive": "Inactivo",
  "common.stale": "Los datos pueden estar desactualizados.",
  "common.viewDetail": "Ver detalle",
  "common.viewDetailLabel": "Ver detalle de {name}",

  "directory.title": "Personal de campo",
  "directory.description": "Consulta de personal registrado y sus fichas",
  "directory.searchLabel": "Buscar por nombre o documento",
  "directory.searchPlaceholder": "Buscar por nombre o documento…",
  "directory.create": "Crear empleado",
  "directory.statusLabel": "Estado",
  "directory.statusAll": "Todos",
  "directory.statusActive": "Activos",
  "directory.statusInactive": "Inactivos",
  "directory.loading": "Cargando personal…",
  "directory.refreshing": "Actualizando personal…",
  "directory.caption": "Personal registrado",
  "directory.name": "Nombre",
  "directory.document": "Documento",
  "directory.email": "Correo",
  "directory.phone": "Teléfono",
  "directory.language": "Idioma",
  "directory.actions": "Acciones",
  "directory.emptyTitle": "No hay personal",
  "directory.emptyDescription": "El servidor no devolvió personal para esta consulta.",
  "directory.outOfRangeTitle": "Esta página ya no tiene registros",
  "directory.outOfRangeDescription": "El catálogo cambió. Selecciona otra página o reintenta.",
  "directory.range": "{start}–{end} de {total} registros",
  "directory.unverifiedRange": "Resultados sin verificar",
  "directory.paginationLabel": "Paginación de personal",
  "directory.created": "Empleado creado correctamente.",

  "profile.back": "Volver a personal",
  "profile.fallbackTitle": "Perfil de personal",
  "profile.description":
    "Perfil registrado y restricciones semanales. La programación se confirma en el servidor.",
  "profile.edit": "Editar",
  "profile.refresh": "Actualizar perfil",
  "profile.invalidTitle": "Identificador de personal inválido",
  "profile.invalidDescription": "Vuelve al listado y selecciona un registro de personal.",
  "profile.loading": "Cargando perfil…",
  "profile.refreshing": "Actualizando perfil…",
  "profile.unavailable":
    "El perfil no está disponible para esta sesión o ya no existe. Volver a consultarlo no cambiará el resultado.",
  "profile.unverified": "No hay un perfil verificado para esta sesión.",
  "profile.updated": "Empleado actualizado correctamente.",
  "profile.fieldId": "ID de personal",
  "profile.fieldDocument": "Documento",
  "profile.fieldPhone": "Teléfono",
  "profile.fieldEmail": "Correo",
  "profile.fieldLanguage": "Idioma",
  "profile.fieldJoinedOn": "Fecha de ingreso",
  "profile.fieldCreatedAt": "Creación (UTC)",

  "account.title": "Cuenta de acceso",
  "account.description":
    "La cuenta PERSONAL_CAMPO es la que consulta «Mis servicios» con las órdenes asignadas a esta ficha. Se crea, se reactiva o se da de baja desde «Editar».",
  "account.active": "Cuenta de acceso activa",
  "account.none": "Sin cuenta de acceso",
  "account.noneDescription":
    "Esta ficha no tiene acceso activo: no puede consultar sus servicios. Una cuenta retirada no se muestra acá.",

  "weekly.title": "Disponibilidad semanal",
  "weekly.description":
    "Horarios semanales registrados; no confirman espacios libres para reservas.",
  "weekly.start": "Inicio",
  "weekly.end": "Fin",
  "weekly.emptyTitle": "Sin restricción semanal registrada",
  "weekly.emptyDescription": "La asignación y los conflictos de horario se validan en el servidor.",

  "editor.createTitle": "Crear empleado",
  "editor.editTitle": "Editar empleado",
  "editor.createDescription":
    "Registra la ficha del empleado y, si corresponde, su cuenta de acceso.",
  "editor.errorTitle": "No se completó el guardado",
  "editor.legend": "Datos del empleado",
  "editor.nameLabel": "Nombre (obligatorio)",
  "editor.nameHelp": "Hasta 150 caracteres. Se omiten los espacios al inicio y al final.",
  "editor.documentLabel": "Documento (obligatorio)",
  "editor.documentHelp":
    "De 4 a 30 caracteres: letras, dígitos y guiones. No se copia a la cuenta de acceso.",
  "editor.phoneLabel": "Teléfono (opcional)",
  "editor.phoneHelp":
    "De 7 a 30 caracteres: números, espacios, paréntesis y guiones; + solo al inicio. Vacío guarda el dato sin registrar.",
  "editor.emailLabel": "Correo electrónico",
  "editor.emailRequiredSuffix": "(obligatorio para la cuenta)",
  "editor.emailOptionalSuffix": "(opcional)",
  "editor.emailHelp":
    "Hasta 120 caracteres. Vacío guarda el dato sin registrar, también al editar; con cuenta de acceso el correo es obligatorio y es el usuario con el que la persona inicia sesión.",
  "editor.languageLabel": "Idioma (obligatorio)",
  "editor.languageHelp": "Es el idioma de la ficha; no configura la interfaz.",
  "editor.joinedOnLabel": "Fecha de ingreso (opcional)",
  "editor.joinedOnHelp":
    "Día del calendario, tal como se registra. Vacío guarda el dato sin registrar.",
  "editor.accountState": "Estado actual de la cuenta: {state}. {description}",
  "editor.accountStateActive": "activa",
  "editor.accountStateNone": "sin cuenta de acceso",
  "editor.accountActiveDescription": "La ficha tiene acceso activo con este correo.",
  "editor.accountNoneDescription":
    "Esta ficha no tiene cuenta de acceso activa: no puede consultar sus servicios.",
  "editor.accountToggleActive": "Mantener la cuenta de acceso activa",
  "editor.accountToggleRecreate": "Recrear la cuenta de acceso",
  "editor.accountToggleCreate": "Crear cuenta de acceso",
  "editor.accountHelp":
    "Sin marcar, la cuenta no se modifica y el correo queda opcional. Marcada, se crea o se reactiva la misma cuenta con la contraseña inicial indicada, y el correo de la ficha es obligatorio. Desmarcada sobre una cuenta activa, el acceso se da de baja.",
  "editor.retireTitle": "Baja del acceso",
  "editor.retireDescription":
    "Al guardar se retirará el acceso de este empleado de inmediato: su cuenta dejará de poder iniciar sesión y dejará de ver sus servicios. La ficha conserva las asignaciones.",
  "editor.retireConfirmed": "Baja confirmada; se aplicará al guardar.",
  "editor.retireConfirm": "Confirmar baja del acceso",
  "editor.keepAccount": "Mantener la cuenta",
  "editor.passwordLabel": "Contraseña inicial (obligatoria)",
  "editor.passwordHelp":
    "La define quien registra al empleado. No se muestran ni se registran sus valores, y la persona deberá cambiarla en su primer ingreso.",
  "editor.cancel": "Cancelar",
  "editor.save": "Guardar empleado",
  "editor.saving": "Guardando…",
  "editor.savingLabel": "Guardando",

  "validation.nameRequired": "Ingresa el nombre.",
  "validation.nameMax": "Usa como máximo 150 caracteres.",
  "validation.namePattern": "El nombre solo admite letras, espacios, punto, apóstrofo y guion.",
  "validation.documentRequired": "Ingresa el documento.",
  "validation.documentPattern": "El documento admite letras, dígitos y guiones (4 a 30).",
  "validation.emailMax": "Usa como máximo 120 caracteres.",
  "validation.emailInvalid": "Ingresa un correo válido.",
  "validation.phoneMax": "Usa como máximo 30 caracteres.",
  "validation.phonePattern": "Ingresa un teléfono válido de 7 a 30 caracteres.",
  "validation.languageRequired": "Selecciona el idioma.",
  "validation.accountEmailRequired": "La cuenta de acceso necesita el correo de la ficha.",
  "validation.accountPasswordRequired": "La cuenta de acceso necesita una contraseña inicial.",

  "error.directoryForbidden": "No tienes permiso para consultar personal.",
  "error.directoryUnavailable": "No se pudo iniciar la consulta de personal. Inténtalo de nuevo.",
  "error.directoryLoad": "No se pudo cargar el personal. Inténtalo de nuevo.",
  "error.profileNotFound": "No se encontró el perfil de personal.",
  "error.profileForbidden": "No tienes permiso para consultar este perfil.",
  "error.profileInvalid": "La respuesta del servicio no es válida. Inténtalo de nuevo.",
  "error.profileLoad": "No se pudo cargar el perfil. Inténtalo de nuevo.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.unconfigured": "El servicio de personal no está disponible en este entorno.",
  "error.writeInvalidData": "Revisa los datos del empleado.",
  "error.writeForbidden": "No tienes permiso para realizar esta operación.",
  "error.writeConflict":
    "Los datos entran en conflicto con otra ficha. Revisa el documento y el correo antes de reintentar.",
  "error.writeNotFound": "El empleado ya no está disponible. Cierra y vuelve al directorio.",
  "error.writeUnavailable": "No se pudo conectar. Puedes reintentar.",
  "error.writeUnknown":
    "No se pudo confirmar la operación. Revisa el directorio antes de reintentar.",
  "error.fieldEmailReserved":
    "El correo ya pertenece a otra ficha o cuenta, incluso si está inactiva. Usa otro correo; no se creó ni fusionó otro empleado.",
  "error.fieldPasswordWithoutAccount":
    "Solo se envía una contraseña cuando se solicita la cuenta de acceso."
} as const

/** Every key the RRHH admin workflow can render, derived from the Spanish source. */
export type HrDirectoryMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<HrDirectoryMessageKey, string>> = {
  "common.retry": "Retry",
  "common.notRegistered": "Not registered",
  "common.active": "Active",
  "common.inactive": "Inactive",
  "common.stale": "The data may be out of date.",
  "common.viewDetail": "View detail",
  "common.viewDetailLabel": "View detail for {name}",

  "directory.title": "Field staff",
  "directory.description": "Registered staff and their profiles",
  "directory.searchLabel": "Search by name or document",
  "directory.searchPlaceholder": "Search by name or document…",
  "directory.create": "Create employee",
  "directory.statusLabel": "Status",
  "directory.statusAll": "All",
  "directory.statusActive": "Active",
  "directory.statusInactive": "Inactive",
  "directory.loading": "Loading staff…",
  "directory.refreshing": "Refreshing staff…",
  "directory.caption": "Registered staff",
  "directory.name": "Name",
  "directory.document": "Document",
  "directory.email": "Email",
  "directory.phone": "Phone",
  "directory.language": "Language",
  "directory.actions": "Actions",
  "directory.emptyTitle": "No staff members",
  "directory.emptyDescription": "The server returned no staff for this query.",
  "directory.outOfRangeTitle": "This page has no records left",
  "directory.outOfRangeDescription": "The catalog changed. Choose another page or retry.",
  "directory.range": "{start}–{end} of {total} records",
  "directory.unverifiedRange": "Unverified results",
  "directory.paginationLabel": "Staff pagination",
  "directory.created": "Employee created",

  "profile.back": "Back to staff",
  "profile.fallbackTitle": "Staff profile",
  "profile.description":
    "Registered profile and weekly restrictions. Scheduling is confirmed on the server.",
  "profile.edit": "Edit",
  "profile.refresh": "Refresh profile",
  "profile.invalidTitle": "Invalid staff identifier",
  "profile.invalidDescription": "Return to the list and choose a staff record.",
  "profile.loading": "Loading profile…",
  "profile.refreshing": "Refreshing profile…",
  "profile.unavailable":
    "The profile is not available to this session or no longer exists. Reading it again will not change the outcome.",
  "profile.unverified": "There is no verified profile for this session.",
  "profile.updated": "Employee updated",
  "profile.fieldId": "Staff ID",
  "profile.fieldDocument": "Document",
  "profile.fieldPhone": "Phone",
  "profile.fieldEmail": "Email",
  "profile.fieldLanguage": "Language",
  "profile.fieldJoinedOn": "Hire date",
  "profile.fieldCreatedAt": "Created (UTC)",

  "account.title": "Access account",
  "account.description":
    "The PERSONAL_CAMPO account is the one that opens “My services” with the orders assigned to this record. It is created, reactivated or retired from “Edit”.",
  "account.active": "Active access account",
  "account.none": "No access account",
  "account.noneDescription":
    "This record has no active access: it cannot read its services. A retired account is not shown here.",

  "weekly.title": "Weekly availability",
  "weekly.description": "Registered weekly hours; they do not confirm free slots for bookings.",
  "weekly.start": "Start",
  "weekly.end": "End",
  "weekly.emptyTitle": "No weekly restriction registered",
  "weekly.emptyDescription": "Assignment and schedule conflicts are validated on the server.",

  "editor.createTitle": "Create employee",
  "editor.editTitle": "Edit employee",
  "editor.createDescription":
    "Register the employee record and, when applicable, their access account.",
  "editor.errorTitle": "The save did not complete",
  "editor.legend": "Employee data",
  "editor.nameLabel": "Name (required)",
  "editor.nameHelp": "Up to 150 characters. Leading and trailing spaces are ignored.",
  "editor.documentLabel": "Document (required)",
  "editor.documentHelp":
    "4 to 30 characters: letters, digits and hyphens. It is not copied to the access account.",
  "editor.phoneLabel": "Phone (optional)",
  "editor.phoneHelp":
    "7 to 30 characters: digits, spaces, parentheses and hyphens; + only at the start. Empty stores the value as unregistered.",
  "editor.emailLabel": "Email",
  "editor.emailRequiredSuffix": "(required for the account)",
  "editor.emailOptionalSuffix": "(optional)",
  "editor.emailHelp":
    "Up to 120 characters. Empty stores the value as unregistered, also when editing; with an access account the email is required and it is the user the person signs in with.",
  "editor.languageLabel": "Language (required)",
  "editor.languageHelp": "It is the record's language; it does not configure the interface.",
  "editor.joinedOnLabel": "Hire date (optional)",
  "editor.joinedOnHelp": "Calendar day as registered. Empty stores the value as unregistered.",
  "editor.accountState": "Current account state: {state}. {description}",
  "editor.accountStateActive": "active",
  "editor.accountStateNone": "no access account",
  "editor.accountActiveDescription": "The record has active access with this email.",
  "editor.accountNoneDescription":
    "This record has no active access account: it cannot read its services.",
  "editor.accountToggleActive": "Keep the access account active",
  "editor.accountToggleRecreate": "Recreate the access account",
  "editor.accountToggleCreate": "Create access account",
  "editor.accountHelp":
    "Unchecked, the account is not modified and the email stays optional. Checked, the same account is created or reactivated with the given initial password, and the record's email is required. Unchecked on an active account, the access is retired.",
  "editor.retireTitle": "Access retirement",
  "editor.retireDescription":
    "Saving retires this employee's access immediately: the account will no longer be able to sign in and will stop seeing its services. The record keeps its assignments.",
  "editor.retireConfirmed": "Retirement confirmed; it is applied on save.",
  "editor.retireConfirm": "Confirm access retirement",
  "editor.keepAccount": "Keep the account",
  "editor.passwordLabel": "Initial password (required)",
  "editor.passwordHelp":
    "It is set by whoever registers the employee. Its values are neither displayed nor logged, and the person must change it on first sign-in.",
  "editor.cancel": "Cancel",
  "editor.save": "Save employee",
  "editor.saving": "Saving…",
  "editor.savingLabel": "Saving",

  "validation.nameRequired": "Enter the name.",
  "validation.nameMax": "Use 150 characters at most.",
  "validation.namePattern": "The name only accepts letters, spaces, period, apostrophe and hyphen.",
  "validation.documentRequired": "Enter the document.",
  "validation.documentPattern": "The document accepts letters, digits and hyphens (4 to 30).",
  "validation.emailMax": "Use 120 characters at most.",
  "validation.emailInvalid": "Enter a valid email.",
  "validation.phoneMax": "Use 30 characters at most.",
  "validation.phonePattern": "Enter a valid phone of 7 to 30 characters.",
  "validation.languageRequired": "Select the language.",
  "validation.accountEmailRequired": "The access account needs the record's email.",
  "validation.accountPasswordRequired": "The access account needs an initial password.",

  "error.directoryForbidden": "You do not have permission to view staff.",
  "error.directoryUnavailable": "The staff query could not be started. Try again.",
  "error.directoryLoad": "Staff could not be loaded. Try again.",
  "error.profileNotFound": "The staff profile was not found.",
  "error.profileForbidden": "You do not have permission to view this profile.",
  "error.profileInvalid": "The service response is not valid. Try again.",
  "error.profileLoad": "The profile could not be loaded. Try again.",
  "error.session": "The session is not available. Sign in again.",
  "error.unconfigured": "The staff service is not available in this environment.",
  "error.writeInvalidData": "Check the employee data.",
  "error.writeForbidden": "You do not have permission to perform this operation.",
  "error.writeConflict":
    "The data conflicts with another record. Check the document and the email before retrying.",
  "error.writeNotFound": "The employee is no longer available. Close and return to the directory.",
  "error.writeUnavailable": "The connection failed. You can retry.",
  "error.writeUnknown":
    "The operation could not be confirmed. Check the directory before retrying.",
  "error.fieldEmailReserved":
    "The email already belongs to another record or account, even if inactive. Use another email; no other employee was created or merged.",
  "error.fieldPasswordWithoutAccount":
    "A password is only sent when the access account is requested."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<HrDirectoryMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the RRHH admin workflow in `locale`, with the placeholders of authored copy resolved. An
 * unsupported locale resolves to the Spanish source, which is the same fallback the private scopes
 * use when the loaded session carries no verified language.
 */
export function hrDirectoryMessage(
  locale: AppLocale,
  key: HrDirectoryMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** Directory read failures, mapped by documented code. Never a server message. */
export function hrDirectoryErrorKey(code: string): HrDirectoryMessageKey {
  switch (code) {
    case "FORBIDDEN":
      return "error.directoryForbidden"
    case "UNAUTHENTICATED":
      return "error.session"
    case "UNCONFIGURED":
      return "error.unconfigured"
    case "UNAVAILABLE":
      return "error.directoryUnavailable"
    default:
      return "error.directoryLoad"
  }
}

/** Profile read failures, mapped by documented code. Never a server message. */
export function hrProfileErrorKey(code: string): HrDirectoryMessageKey {
  switch (code) {
    case "NOT_FOUND":
      return "error.profileNotFound"
    case "FORBIDDEN":
      return "error.profileForbidden"
    case "UNAUTHENTICATED":
      return "error.session"
    case "INVALID_RESPONSE":
      return "error.profileInvalid"
    case "UNCONFIGURED":
      return "error.unconfigured"
    default:
      return "error.profileLoad"
  }
}

/** Employee write failures, mapped by documented code. Never a server message. */
export function hrStaffWriteErrorKey(code: string): HrDirectoryMessageKey {
  switch (code) {
    case "INVALID_DATA":
      return "error.writeInvalidData"
    case "FORBIDDEN":
      return "error.writeForbidden"
    case "CONFLICT":
      return "error.writeConflict"
    case "UNAUTHENTICATED":
      return "error.session"
    case "NOT_FOUND":
      return "error.writeNotFound"
    case "UNCONFIGURED":
      return "error.unconfigured"
    case "UNAVAILABLE":
      return "error.writeUnavailable"
    default:
      return "error.writeUnknown"
  }
}

/** A write failure the user can only fix in one specific input of the employee form. */
export interface HrStaffFieldError {
  readonly field: "email" | "password"
  readonly key: HrDirectoryMessageKey
}

/** The documented account markers, bound to the input that can fix them. */
export type HrStaffFieldErrorReason =
  | "ACCOUNT_EMAIL_REQUIRED"
  | "EMAIL_RESERVED"
  | "ACCOUNT_PASSWORD_REQUIRED"
  | "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT"

export function hrStaffFieldErrorKey(reason: HrStaffFieldErrorReason): HrStaffFieldError {
  switch (reason) {
    case "ACCOUNT_EMAIL_REQUIRED":
      return { field: "email", key: "validation.accountEmailRequired" }
    case "ACCOUNT_PASSWORD_REQUIRED":
      return { field: "password", key: "validation.accountPasswordRequired" }
    case "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT":
      return { field: "password", key: "error.fieldPasswordWithoutAccount" }
    case "EMAIL_RESERVED":
      return { field: "email", key: "error.fieldEmailReserved" }
  }
}
