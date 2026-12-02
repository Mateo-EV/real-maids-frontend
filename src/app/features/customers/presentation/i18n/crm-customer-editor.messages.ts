import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { CustomerErrorCode } from "../../domain/errors/customer.error"

/**
 * T5f/S1 — copy of the customer create/edit dialog (`app-customer-editor`), including its own
 * portal-account block: the account state, the tri-state switch, the access-removal confirmation and
 * the initial password input.
 *
 * It is a flow-owned catalog instead of an entry in `crm-catalog.messages.ts` or in the shared
 * `core/i18n` catalog: the listing catalog belongs to that flow, the shared catalog is namespaced by
 * owner, and this copy is only ever resolved by this one dialog. The runtime is the existing one —
 * `/admin` installs `LocaleScope` through `AdminShell`, the customer list inherits it and hands its
 * own `language()` signal to the dialog it opens. The dialog is created by the root
 * `HlmDialogService`, whose component injector is the root one, so it never reaches the shell's
 * element injector; the context signal keeps one source of truth and stays reactive while a locale
 * change happens with the dialog open. Without that signal the dialog keeps its previous behaviour:
 * the root scope reports no verified session, which is the Spanish source.
 *
 * Spanish is the source catalog (the application is authored in Spanish, so every string here is the
 * text the dialog already rendered); the English catalog is typed as complete, so a key added here
 * cannot ship half-translated, and an unsupported locale resolves to Spanish instead of failing or
 * printing a key. Content the backend supplies (customer name, stored email and phone, the type
 * code) never travels through this file: it is printed literally in every locale. Server error
 * strings never do either — a failure is mapped to a key by its documented code.
 */
const SOURCE_MESSAGES = {
  "editor.createTitle": "Crear cliente",
  "editor.editTitle": "Editar cliente",
  "editor.createDescription": "Registra el perfil del cliente.",
  "editor.errorTitle": "No se completó el guardado",
  "editor.profileLegend": "Datos del cliente",
  "editor.nameLabel": "Nombre (obligatorio)",
  "editor.nameHelp": "Hasta 150 caracteres. Se omiten los espacios al inicio y al final.",
  "editor.typeLabel": "Tipo (obligatorio)",
  "editor.typeResidential": "Residencial",
  "editor.typeCommercial": "Comercial",
  "editor.emailLabel": "Correo electrónico",
  "editor.emailRequiredMark": "(obligatorio para la cuenta)",
  "editor.emailOptionalMark": "(opcional)",
  "editor.emailHelp":
    "Hasta 120 caracteres. Vacío guarda el dato sin registrar, también al editar; con cuenta del portal el correo es obligatorio.",
  "editor.phoneLabel": "Teléfono (opcional)",
  "editor.phoneHelp":
    "De 7 a 30 caracteres: números, espacios, paréntesis y guiones; + solo al inicio. Vacío guarda el dato sin registrar.",
  "editor.cancel": "Cancelar",
  "editor.save": "Guardar cliente",
  "editor.savePending": "Guardando…",
  "editor.saveBusy": "Guardando",
  "account.legend": "Cuenta del portal",
  "account.currentState": "Estado actual de la cuenta: {state}.",
  "account.stateActive": "activa",
  "account.stateInactive": "desactivada",
  "account.stateUnknown": "desconocida (respuesta sin el campo de estado)",
  "account.stateNone": "sin cuenta",
  "account.unknownHelp":
    "El servidor no informó el estado de esta cuenta, así que no se modifica desde acá. Guardá el resto de los datos sin tocar la cuenta.",
  "account.toggleKeep": "Mantener la cuenta del portal activa",
  "account.toggleRecreate": "Recrear la cuenta del portal",
  "account.toggleCreate": "Crear cuenta del portal",
  "account.help":
    "Sin marcar, la cuenta no se modifica y el correo queda opcional. Marcada, se crea o se reactiva con la contraseña inicial indicada, y el correo del cliente es obligatorio. La persona deberá cambiar su contraseña en el primer ingreso.",
  "account.retireTitle": "Baja de la cuenta del portal",
  "account.retireDescription":
    "Al guardar se retirará el acceso al portal de este cliente de inmediato: la cuenta dejará de poder iniciar sesión.",
  "account.retireConfirmed": "Baja confirmada; se aplicará al guardar.",
  "account.retireConfirmAction": "Confirmar baja de la cuenta",
  "account.keepAction": "Mantener la cuenta",
  "account.passwordLabel": "Contraseña inicial (obligatoria)",
  "account.passwordHelp":
    "La define quien crea la cuenta. No se muestran ni se registran sus valores.",
  "validation.nameRequired": "Ingresa el nombre.",
  "validation.nameMax": "Usa como máximo 150 caracteres.",
  "validation.typeRequired": "Selecciona el tipo de cliente.",
  "validation.emailMax": "Usa como máximo 120 caracteres.",
  "validation.accountEmail": "La cuenta del portal necesita el correo del cliente.",
  "validation.emailInvalid": "Ingresa un correo válido.",
  "validation.phoneMax": "Usa como máximo 30 caracteres.",
  "validation.phoneInvalid": "Ingresa un teléfono válido de 7 a 30 caracteres.",
  "validation.passwordRequired": "La cuenta del portal necesita una contraseña inicial.",
  "validation.invalid": "Revisa este campo.",
  "error.invalidInput": "Revisa los datos del cliente.",
  "error.forbidden": "No tienes permiso para realizar esta operación.",
  "error.emailReserved":
    "El correo ya pertenece a una cuenta del portal, incluso si está inactiva. Usa otro correo; no se creó ni fusionó otro cliente.",
  "error.accountPasswordWithoutAccount":
    "Solo se envía una contraseña cuando se solicita la cuenta del portal.",
  "error.conflict": "Los datos entran en conflicto. Revisa el cliente antes de reintentar.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "error.customerMissing": "El cliente ya no está disponible. Cierra y vuelve al catálogo.",
  "error.unconfigured": "El servicio de clientes no está disponible en este entorno.",
  "error.network": "No se pudo conectar. Puedes reintentar.",
  "error.generic": "No se pudo confirmar la operación. Revisa el catálogo antes de reintentar."
} as const

/** Every key this dialog can render, derived from the Spanish source. */
export type CustomerEditorMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<CustomerEditorMessageKey, string>> = {
  "editor.createTitle": "Create customer",
  "editor.editTitle": "Edit customer",
  "editor.createDescription": "Register the customer profile.",
  "editor.errorTitle": "The customer was not saved",
  "editor.profileLegend": "Customer details",
  "editor.nameLabel": "Name (required)",
  "editor.nameHelp": "Up to 150 characters. Leading and trailing spaces are trimmed.",
  "editor.typeLabel": "Type (required)",
  "editor.typeResidential": "Residential",
  "editor.typeCommercial": "Commercial",
  "editor.emailLabel": "Email",
  "editor.emailRequiredMark": "(required for the account)",
  "editor.emailOptionalMark": "(optional)",
  "editor.emailHelp":
    "Up to 120 characters. Leaving it empty stores the customer without an email, also when editing; with a portal account the email is required.",
  "editor.phoneLabel": "Phone (optional)",
  "editor.phoneHelp":
    "7 to 30 characters: digits, spaces, parentheses and hyphens; + only at the start. Leaving it empty stores the customer without a phone.",
  "editor.cancel": "Cancel",
  "editor.save": "Save customer",
  "editor.savePending": "Saving…",
  "editor.saveBusy": "Saving",
  "account.legend": "Portal account",
  "account.currentState": "Current account state: {state}.",
  "account.stateActive": "active",
  "account.stateInactive": "deactivated",
  "account.stateUnknown": "unknown (response without the state field)",
  "account.stateNone": "no account",
  "account.unknownHelp":
    "The server did not report this account's state, so it is not changed here. Save the rest of the data without touching the account.",
  "account.toggleKeep": "Keep the portal account active",
  "account.toggleRecreate": "Recreate the portal account",
  "account.toggleCreate": "Create the portal account",
  "account.help":
    "Unchecked, the account is left untouched and the email stays optional. Checked, the account is created or reactivated with the initial password provided, and the customer email becomes required. The person must change the password on the first sign-in.",
  "account.retireTitle": "Removing the portal account",
  "account.retireDescription":
    "Saving removes this customer's portal access immediately: the account will no longer be able to sign in.",
  "account.retireConfirmed": "Removal confirmed; it applies when you save.",
  "account.retireConfirmAction": "Confirm account removal",
  "account.keepAction": "Keep the account",
  "account.passwordLabel": "Initial password (required)",
  "account.passwordHelp":
    "Set by whoever creates the account. Its value is never displayed or logged.",
  "validation.nameRequired": "Enter the name.",
  "validation.nameMax": "Use 150 characters at most.",
  "validation.typeRequired": "Select the customer type.",
  "validation.emailMax": "Use 120 characters at most.",
  "validation.accountEmail": "The portal account needs the customer's email.",
  "validation.emailInvalid": "Enter a valid email.",
  "validation.phoneMax": "Use 30 characters at most.",
  "validation.phoneInvalid": "Enter a valid phone number of 7 to 30 characters.",
  "validation.passwordRequired": "The portal account needs an initial password.",
  "validation.invalid": "Check this field.",
  "error.invalidInput": "Check the customer details.",
  "error.forbidden": "You do not have permission to perform this operation.",
  "error.emailReserved":
    "That email already belongs to a portal account, even an inactive one. Use another email; no other customer was created or merged.",
  "error.accountPasswordWithoutAccount":
    "A password is only sent when the portal account is requested.",
  "error.conflict": "The data conflicts with a stored record. Review the customer before retrying.",
  "error.session": "Your session is not available. Sign in again.",
  "error.customerMissing":
    "The customer is no longer available. Close this dialog and return to the catalog.",
  "error.unconfigured": "The customer service is not available in this environment.",
  "error.network": "Could not connect. You can retry.",
  "error.generic": "The operation could not be confirmed. Review the catalog before retrying."
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<CustomerEditorMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the customer dialog in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, the same fallback the private
 * scopes use when the loaded session carries no verified language.
 */
export function crmCustomerEditorMessage(
  locale: AppLocale,
  key: CustomerEditorMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** The input a customer failure can only be fixed in, mirroring the shared field-error contract. */
export interface CustomerEditorFieldFailure {
  readonly field: "email" | "password"
  readonly key: CustomerEditorMessageKey
}

/**
 * Field-specific failures already carry a documented marker, so the dialog renders them next to the
 * input they belong to. The shared `customerFieldError` keeps its Spanish message for the surfaces
 * that still own their own copy; this dialog maps the same codes to its own catalogs so nothing is
 * frozen at write time. `password` markers only make sense while the password input is visible; the
 * caller decides that, this mapping stays declarative.
 */
export function customerEditorFieldFailure(
  code: CustomerErrorCode
): CustomerEditorFieldFailure | null {
  switch (code) {
    case "EMAIL_RESERVED":
      return { field: "email", key: "error.emailReserved" }
    case "ACCOUNT_EMAIL_REQUIRED":
      return { field: "email", key: "validation.accountEmail" }
    case "ACCOUNT_PASSWORD_REQUIRED":
      return { field: "password", key: "validation.passwordRequired" }
    case "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT":
      return { field: "password", key: "error.accountPasswordWithoutAccount" }
    default:
      return null
  }
}

/**
 * Copy key of a write failure, mirroring the shared `customerWriteError` arms. Only the documented
 * code selects the copy: the server's own message is never printed.
 */
export function customerEditorWriteErrorKey(code: CustomerErrorCode): CustomerEditorMessageKey {
  switch (code) {
    case "INVALID_INPUT":
      return "error.invalidInput"
    case "FORBIDDEN":
      return "error.forbidden"
    case "EMAIL_RESERVED":
      return "error.emailReserved"
    case "ACCOUNT_EMAIL_REQUIRED":
      return "validation.accountEmail"
    case "ACCOUNT_PASSWORD_REQUIRED":
      return "validation.passwordRequired"
    case "ACCOUNT_PASSWORD_WITHOUT_ACCOUNT":
      return "error.accountPasswordWithoutAccount"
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
