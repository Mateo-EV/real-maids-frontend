import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import { UserErrorCode } from "../../domain/errors/user.error"

/**
 * T6e/S1 — copy of the three IAM user dialogs the `/admin/users` page owns: the create/edit editor
 * with its validation and write feedback, the status confirmation and the delete confirmation.
 *
 * It is a flow-owned catalog next to the page catalog (`iam-users.messages.ts`) instead of an entry
 * in the shared `core/i18n` catalog: the shared one is namespaced by owner and would otherwise grow
 * with every feature, while this copy is only ever resolved by these three dialogs and the toast the
 * page emits after a confirmed save. The runtime is the existing one — `/admin` installs
 * `LocaleScope` through `AdminShell`, the page inherits that scope and hands its reactive language
 * over to the dialogs, which `HlmDialogService` creates from the root injector where the shell's
 * scope is not reachable. A dialog opened without that hand-over resolves the scope it is created
 * in, which reports no verified session and therefore renders the authored Spanish.
 *
 * Spanish is the source catalog (the application is authored in Spanish); the English catalog is
 * typed as complete, so a key added here cannot ship half-translated, and an unsupported locale
 * resolves to Spanish instead of failing or printing a key. Everything the backend supplies — user
 * names, emails, role names, the `#USR-` id prefix and ids — is printed literally in every locale.
 * Store/domain messages are never printed: a write failure is mapped to one of these keys by its
 * documented code, and only that key reaches the screen.
 */
const SOURCE_MESSAGES = {
  "editor.titleCreate": "Nuevo usuario",
  "editor.titleEdit": "Editar usuario",
  "editor.description": "Datos del usuario y rol asignado.",
  "editor.errorTitle": "No se completó el guardado",
  "editor.legend": "Datos del perfil",
  "editor.nameLabel": "Nombre (obligatorio)",
  "editor.emailLabel": "Correo electrónico (obligatorio)",
  "editor.emailHelp":
    "El correo es único entre cuentas y clientes: si ya pertenece a una cuenta del portal o a un cliente, el alta se rechaza.",
  "editor.passwordLabel": "Contraseña",
  "editor.passwordRequiredSuffix": "(obligatorio)",
  "editor.passwordHelpEdit":
    "Vacío conserva la contraseña. Restablecer aplica a otras cuentas, no a la contraseña propia.",
  "editor.passwordHelpCreate": "De 8 a 64 caracteres, con mayúscula, minúscula y número.",
  "editor.roleLabel": "Rol asignado (obligatorio)",
  "editor.rolePlaceholder": "Seleccionar rol",
  "editor.roleInactiveOption": " (inactivo; asignación actual)",
  "editor.roleHelp": "Un rol por usuario. Solo roles activos para nuevas asignaciones.",
  "editor.staffNoticeTitle": "Requiere vincular una ficha de personal",
  "editor.staffNoticeDescription":
    "Una cuenta con rol PERSONAL_CAMPO sólo verá sus servicios asignados cuando esté vinculada a una ficha de personal. La vinculación se administra en RRHH, no en este alta.",
  "editor.customerNoticeTitle": "Se creará un cliente nuevo",
  "editor.customerNoticeDescription":
    "El rol CLIENTE también crea su ficha de cliente con el mismo nombre, correo y teléfono. La ficha sólo se administra desde CRM y la cuenta deberá cambiar su contraseña en el primer ingreso. Este alta necesita además el permiso de creación de clientes (CLIENTE_CREAR).",
  "editor.customerTypeLabel": "Tipo de cliente (obligatorio)",
  "editor.customerTypePlaceholder": "Seleccionar tipo",
  "editor.customerTypeResidential": "Residencial",
  "editor.customerTypeCommercial": "Comercial",
  "editor.customerTypeHelp": "Se guarda en la ficha del cliente que se crea con la cuenta.",
  "editor.phoneLabel": "Teléfono (opcional)",
  "editor.phoneHelp": "De 7 a 30 caracteres: dígitos, espacios, paréntesis, guiones y el signo +.",
  "editor.langLabel": "Idioma",
  "editor.activeLabel": "Usuario activo",
  "editor.cancel": "Cancelar",
  "editor.save": "Guardar usuario",
  "editor.savePending": "Guardando…",
  "editor.saveBusy": "Guardando",
  "validation.nameRequired": "Ingresa el nombre.",
  "validation.emailRequired": "Ingresa el correo.",
  "validation.emailInvalid": "Ingresa un correo válido.",
  "validation.passwordRequired": "Ingresa la contraseña.",
  "validation.passwordMin": "La contraseña debe tener al menos 8 caracteres.",
  "validation.passwordMax": "La contraseña no puede superar 64 caracteres.",
  "validation.passwordPolicy": "Usa de 8 a 64 caracteres, con mayúscula, minúscula y número.",
  "validation.roleRequired": "Selecciona un rol disponible.",
  "validation.customerTypeRequired": "Selecciona el tipo de cliente.",
  "validation.phoneInvalid": "Ingresa un teléfono válido de 7 a 30 caracteres.",
  "validation.languageRequired": "Selecciona el idioma.",
  "error.emailInUse":
    "El correo ya pertenece a una cuenta del portal o a un cliente, incluso si está inactivo. Usa otro correo; no se creó ni modificó nada.",
  "error.customerPermission":
    "Crear una cuenta con rol CLIENTE también crea la ficha del cliente, así que necesita además el permiso de creación de clientes (CLIENTE_CREAR). Pide ese permiso a un administrador; no se creó nada.",
  "error.userNotFound": "El usuario ya no existe. Cierra y vuelve al catálogo.",
  "error.partialUpdate":
    "El perfil se actualizó, pero no se completó el estado o la contraseña. Revisa el catálogo antes de reintentar.",
  "error.forbidden": "No tienes permiso para guardar estos cambios.",
  "error.saveFailed": "No pudimos guardar el usuario. Inténtalo de nuevo.",
  "status.activateTitle": "Activar usuario",
  "status.deactivateTitle": "Desactivar usuario",
  "status.description": "Confirma el cambio de estado de este perfil.",
  "status.transitionToActive": "Inactivo → Activo",
  "status.transitionToInactive": "Activo → Inactivo",
  "status.questionActivate": "¿Confirmas activar este usuario?",
  "status.questionDeactivate": "¿Confirmas desactivar este usuario?",
  "status.errorTitle": "No se cambió el estado",
  "status.cancel": "Cancelar",
  "status.pending": "Cambiando estado…",
  "status.busy": "Cambiando estado",
  "status.retryActivate": "Reintentar activar",
  "status.retryDeactivate": "Reintentar desactivar",
  "status.confirmActivate": "Confirmar activar",
  "status.confirmDeactivate": "Confirmar desactivar",
  "status.errorFailed": "No pudimos cambiar el estado. Inténtalo de nuevo.",
  "delete.title": "Eliminar usuario",
  "delete.description": "Esta acción elimina el perfil del usuario.",
  "delete.question": "¿Confirmas la eliminación de este usuario?",
  "delete.errorTitle": "No se eliminó el usuario",
  "delete.cancel": "Cancelar",
  "delete.pending": "Eliminando…",
  "delete.busy": "Eliminando",
  "delete.confirm": "Confirmar eliminación",
  "delete.errorFailed": "No pudimos eliminar el usuario. Inténtalo de nuevo.",
  "toast.saved": "Usuario guardado",
  "toast.savedWithCustomer": "Usuario y cliente creados",
  "toast.savedWithCustomerId": "Usuario y cliente creados · Cliente #{id}"
} as const

/** Every key these dialogs can render, derived from the Spanish source. */
export type IamUserDialogsMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<IamUserDialogsMessageKey, string>> = {
  "editor.titleCreate": "New user",
  "editor.titleEdit": "Edit user",
  "editor.description": "User details and assigned role.",
  "editor.errorTitle": "The save was not completed",
  "editor.legend": "Profile details",
  "editor.nameLabel": "Name (required)",
  "editor.emailLabel": "Email (required)",
  "editor.emailHelp":
    "Email is unique across accounts and customers: if it already belongs to a portal account or a customer, the creation is rejected.",
  "editor.passwordLabel": "Password",
  "editor.passwordRequiredSuffix": "(required)",
  "editor.passwordHelpEdit":
    "Empty keeps the current password. Reset applies to other accounts, not to your own password.",
  "editor.passwordHelpCreate":
    "8 to 64 characters, with an uppercase letter, a lowercase letter and a number.",
  "editor.roleLabel": "Assigned role (required)",
  "editor.rolePlaceholder": "Select role",
  "editor.roleInactiveOption": " (inactive; current assignment)",
  "editor.roleHelp": "One role per user. Only active roles for new assignments.",
  "editor.staffNoticeTitle": "A staff record must be linked",
  "editor.staffNoticeDescription":
    "An account with the PERSONAL_CAMPO role only sees its assigned services once it is linked to a staff record. Linking is managed in HR, not in this creation.",
  "editor.customerNoticeTitle": "A new customer will be created",
  "editor.customerNoticeDescription":
    "The CLIENTE role also creates its customer record with the same name, email and phone. That record is only managed from CRM and the account must change its password on first sign-in. This creation also needs the customer creation permission (CLIENTE_CREAR).",
  "editor.customerTypeLabel": "Customer type (required)",
  "editor.customerTypePlaceholder": "Select type",
  "editor.customerTypeResidential": "Residential",
  "editor.customerTypeCommercial": "Commercial",
  "editor.customerTypeHelp": "It is stored in the customer record created with the account.",
  "editor.phoneLabel": "Phone (optional)",
  "editor.phoneHelp": "7 to 30 characters: digits, spaces, parentheses, hyphens and the + sign.",
  "editor.langLabel": "Language",
  "editor.activeLabel": "Active user",
  "editor.cancel": "Cancel",
  "editor.save": "Save user",
  "editor.savePending": "Saving…",
  "editor.saveBusy": "Saving",
  "validation.nameRequired": "Enter the name.",
  "validation.emailRequired": "Enter the email.",
  "validation.emailInvalid": "Enter a valid email.",
  "validation.passwordRequired": "Enter the password.",
  "validation.passwordMin": "The password must be at least 8 characters long.",
  "validation.passwordMax": "The password cannot exceed 64 characters.",
  "validation.passwordPolicy":
    "Use 8 to 64 characters, with an uppercase letter, a lowercase letter and a number.",
  "validation.roleRequired": "Select an available role.",
  "validation.customerTypeRequired": "Select the customer type.",
  "validation.phoneInvalid": "Enter a valid phone number of 7 to 30 characters.",
  "validation.languageRequired": "Select the language.",
  "error.emailInUse":
    "The email already belongs to a portal account or to a customer, even an inactive one. Use another email; nothing was created or changed.",
  "error.customerPermission":
    "Creating an account with the CLIENTE role also creates the customer record, so it needs the customer creation permission (CLIENTE_CREAR) as well. Ask an administrator for that permission; nothing was created.",
  "error.userNotFound": "The user no longer exists. Close and return to the catalog.",
  "error.partialUpdate":
    "The profile was updated, but the status or the password was not completed. Check the catalog before retrying.",
  "error.forbidden": "You do not have permission to save these changes.",
  "error.saveFailed": "We could not save the user. Please try again.",
  "status.activateTitle": "Activate user",
  "status.deactivateTitle": "Deactivate user",
  "status.description": "Confirm the status change of this profile.",
  "status.transitionToActive": "Inactive → Active",
  "status.transitionToInactive": "Active → Inactive",
  "status.questionActivate": "Do you confirm activating this user?",
  "status.questionDeactivate": "Do you confirm deactivating this user?",
  "status.errorTitle": "The status was not changed",
  "status.cancel": "Cancel",
  "status.pending": "Changing status…",
  "status.busy": "Changing status",
  "status.retryActivate": "Retry activation",
  "status.retryDeactivate": "Retry deactivation",
  "status.confirmActivate": "Confirm activation",
  "status.confirmDeactivate": "Confirm deactivation",
  "status.errorFailed": "We could not change the status. Please try again.",
  "delete.title": "Delete user",
  "delete.description": "This action removes the user profile.",
  "delete.question": "Do you confirm deleting this user?",
  "delete.errorTitle": "The user was not deleted",
  "delete.cancel": "Cancel",
  "delete.pending": "Deleting…",
  "delete.busy": "Deleting",
  "delete.confirm": "Confirm deletion",
  "delete.errorFailed": "We could not delete the user. Please try again.",
  "toast.saved": "User saved",
  "toast.savedWithCustomer": "User and customer created",
  "toast.savedWithCustomerId": "User and customer created · Customer #{id}"
}

const CATALOGS: Readonly<Record<AppLocale, Readonly<Record<IamUserDialogsMessageKey, string>>>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of these dialogs in `locale`, with the documented placeholders of the authored text
 * resolved. An unsupported locale resolves to the Spanish source, which is the same fallback the
 * private scopes apply when the loaded session carries no verified language.
 */
export function iamUserDialogsMessage(
  locale: AppLocale,
  key: IamUserDialogsMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}

/** Write failure of the editor as a copy key; only the documented code selects the text. */
export function iamUserWriteErrorKey(
  code: UserErrorCode,
  context: { readonly customerCreated: boolean }
): IamUserDialogsMessageKey {
  // A 403 on the CLIENTE alta is not the generic permission failure: that call needs
  // `USUARIO_CREAR` **and** `CLIENTE_CREAR`, and without the second one the backend writes nothing.
  if (code === "FORBIDDEN" && context.customerCreated) return "error.customerPermission"
  switch (code) {
    case "USER_NOT_FOUND":
      return "error.userNotFound"
    case "PARTIAL_UPDATE":
      return "error.partialUpdate"
    case "FORBIDDEN":
      return "error.forbidden"
    case "EMAIL_ALREADY_EXISTS":
      return "error.emailInUse"
    default:
      return "error.saveFailed"
  }
}

/**
 * Field-specific failure, or `null` when the failure belongs in the general alert. The email is
 * shared and unique across `usuario` and `cliente`; the backend 409 is the authority, this mapping
 * only explains it next to the input it belongs to.
 */
export function iamUserFieldErrorKey(code: UserErrorCode): IamUserDialogsMessageKey | null {
  return code === "EMAIL_ALREADY_EXISTS" ? "error.emailInUse" : null
}

/** Failure of the status confirmation: a missing user is not the generic write failure. */
export function iamUserStatusErrorKey(code: UserErrorCode): IamUserDialogsMessageKey {
  return code === "USER_NOT_FOUND" ? "error.userNotFound" : "status.errorFailed"
}

/** Failure of the delete confirmation: a missing user is not the generic write failure. */
export function iamUserDeleteErrorKey(code: UserErrorCode): IamUserDialogsMessageKey {
  return code === "USER_NOT_FOUND" ? "error.userNotFound" : "delete.errorFailed"
}

/**
 * Toast of a confirmed save; only a CLIENTE alta mentions the created customer, and only a returned
 * `idCliente` prints it.
 */
export function iamUserSavedToastKey(
  saved?: { readonly customerCreated: boolean; readonly customerId: number | null } | null
): IamUserDialogsMessageKey {
  if (!saved?.customerCreated) return "toast.saved"
  return saved.customerId === null ? "toast.savedWithCustomer" : "toast.savedWithCustomerId"
}
