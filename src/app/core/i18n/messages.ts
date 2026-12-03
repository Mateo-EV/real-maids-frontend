import { AppLocale, DEFAULT_LOCALE } from "./locale"

/**
 * Spanish is the **source** catalog: the application is authored in Spanish, so a key is created
 * here first. Keys are namespaced by owner (`shell.*`, `admin.*`, `portal.*`) so a later task adds
 * its entries next to the screen that renders them instead of in a global word list.
 */
const SOURCE_MESSAGES = {
  "shell.signOut": "Salir",
  "shell.toggleNavigation": "Alternar navegación",
  "admin.status": "Sistema seguro y activo",
  "admin.environment": "Entorno",
  "admin.tagline": "Seguridad, Control de Acceso y Auditoría",
  "admin.language": "Idioma",
  "admin.languageEs": "Español",
  "admin.languageEn": "Inglés",
  "admin.languageUpdating": "Actualizando el idioma…",
  "admin.languageError":
    "No se pudo actualizar el idioma. Tu sesión mantiene el idioma anterior. Inténtalo de nuevo.",
  "admin.languageErrorSession":
    "La sesión cambió y el idioma no se actualizó. Vuelve a iniciar sesión para aplicar tu preferencia.",
  "admin.navigation": "Navegación administrativa",
  "admin.sheetDescription": "Selecciona un módulo.",
  "admin.groupGeneral": "General",
  "admin.groupAdministration": "Administración",
  "admin.brandSubtitle": "Administración",
  "admin.navHome": "Inicio",
  "admin.navLanding": "Landing",
  "admin.navCrm": "CRM",
  "admin.navStaff": "RRHH",
  "admin.navOperations": "Operaciones",
  "admin.navSupport": "Soporte",
  "admin.navReports": "Reportes",
  "admin.navQuickbooks": "QuickBooks",
  "admin.navIam": "IAM",
  "portal.badge": "PORTAL DEL CLIENTE",
  "portal.tagline": "Tus servicios, en un solo lugar",
  "portal.navigation": "Navegación del portal",
  "portal.navRequests": "Mis solicitudes",
  "portal.navServices": "Mis servicios",
  "portal.navSupport": "Soporte",
  "portal.navProfile": "Mi perfil",
  "portal.profileDescription": "Tus datos de contacto para los servicios",
  "portal.profileEdit": "Editar",
  "portal.profileMissingTitle": "Sin perfil vinculado",
  "portal.profileMissingDescription":
    "Tu cuenta todavía no está vinculada a un perfil de cliente, así que por ahora no hay datos que mostrar ni editar aquí.",
  "portal.profileLoading": "Cargando tu perfil…",
  "portal.profileRefreshing": "Actualizando tu perfil…",
  "portal.profileStale": "Los datos que ves pueden estar desactualizados.",
  "portal.profileRetry": "Reintentar",
  "portal.profileSavedTitle": "Datos actualizados",
  "portal.profileSavedDescription": "Se guardaron los cambios de tu perfil.",
  "portal.profileName": "Nombre",
  "portal.profilePhone": "Teléfono",
  "portal.profileType": "Tipo de cliente",
  "portal.profileNotRegistered": "No registrado",
  "portal.profileEmail": "Correo",
  "portal.profileEmailHelp":
    "Solo la oficina puede cambiar este correo: es la dirección con la que inicias sesión.",
  "portal.profileFormLegend": "Datos que puedes editar",
  "portal.profileActions": "Acciones del perfil",
  "portal.profileCancel": "Cancelar",
  "portal.profileSave": "Guardar cambios",
  "portal.profileSaving": "Guardando…",
  "portal.profileSavingA11y": "Guardando los cambios",
  "portal.profileWriteErrorTitle": "No se actualizó tu perfil",
  "portal.profileNameRequired": "Ingresa tu nombre.",
  "portal.profileMaxLength": "Usa como máximo {max} caracteres.",
  "portal.profilePhoneInvalid": "Ingresa un teléfono válido de 7 a 30 caracteres.",
  "portal.profileNameHelp":
    "Hasta {max} caracteres. Se omiten los espacios del inicio y del final.",
  "portal.profilePhoneOptional": "Teléfono (opcional)",
  "portal.profilePhoneHelp":
    "De 7 a {max} caracteres: números, espacios, paréntesis, guiones y un «+» inicial opcional. Déjalo vacío si no tienes teléfono.",
  "portal.profileInvalidInput": "Revisa los datos de tu perfil.",
  "portal.profileForbiddenWrite": "No tienes permiso para actualizar tu perfil desde esta cuenta.",
  "portal.profileUnlinked": "Tu cuenta no está vinculada a un perfil de cliente.",
  "portal.profileConflict": "Hay otra operación en curso. Espera un momento y vuelve a intentar.",
  "portal.profileUnavailable": "El servicio de clientes no está disponible en este momento.",
  "portal.profileUnconfirmed":
    "No pudimos confirmar la actualización. Revisa tu perfil antes de volver a intentarlo; no repetimos el envío por ti.",
  "portal.profileSession": "La sesión no está disponible. Vuelve a iniciar sesión.",
  "portal.profileReadForbidden": "No puedes consultar tu perfil desde esta cuenta.",
  "portal.profileReadInvalid": "La respuesta del servicio no es válida. Reintenta la consulta.",
  "portal.profileReadUnconfigured": "El servicio de clientes no está disponible en este entorno.",
  "portal.profileReadError": "No se pudo cargar tu perfil. Inténtalo de nuevo.",
  "portal.profileNameRejected":
    "El servicio rechazó el nombre. Revisa que no esté vacío y no supere 150 caracteres.",
  "portal.profilePhoneRejected":
    "El servicio rechazó el teléfono. Usa de 7 a 30 caracteres: números, espacios, paréntesis, guiones y un «+» inicial opcional."
} as const

/** Every message the SPA can render, derived from the source catalog. */
export type MessageKey = keyof typeof SOURCE_MESSAGES

export type MessageCatalog = Readonly<Record<MessageKey, string>>

/**
 * Runtime English, typed as a complete catalog on purpose: a key added to the Spanish source brings
 * its English text in the same change, so a half-translated label can never ship. Content supplied
 * by the backend (names, statuses, addresses, ids) never travels through here.
 */
const ENGLISH_MESSAGES: MessageCatalog = {
  "shell.signOut": "Sign out",
  "shell.toggleNavigation": "Toggle navigation",
  "admin.status": "System secure and active",
  "admin.environment": "Environment",
  "admin.tagline": "Security, Access Control and Audit",
  "admin.language": "Language",
  "admin.languageEs": "Spanish",
  "admin.languageEn": "English",
  "admin.languageUpdating": "Updating the language…",
  "admin.languageError":
    "The language could not be updated. Your session keeps the previous language. Please try again.",
  "admin.languageErrorSession":
    "The session changed and the language was not updated. Sign in again to apply your preference.",
  "admin.navigation": "Admin navigation",
  "admin.sheetDescription": "Select a module.",
  "admin.groupGeneral": "General",
  "admin.groupAdministration": "Administration",
  "admin.brandSubtitle": "Administration",
  "admin.navHome": "Home",
  "admin.navLanding": "Landing",
  "admin.navCrm": "CRM",
  "admin.navStaff": "HR",
  "admin.navOperations": "Operations",
  "admin.navSupport": "Support",
  "admin.navReports": "Reports",
  "admin.navQuickbooks": "QuickBooks",
  "admin.navIam": "IAM",
  "portal.badge": "CUSTOMER PORTAL",
  "portal.tagline": "Your services, all in one place",
  "portal.navigation": "Portal navigation",
  "portal.navRequests": "My requests",
  "portal.navServices": "My services",
  "portal.navSupport": "Support",
  "portal.navProfile": "My profile",
  "portal.profileDescription": "Your contact details for your services",
  "portal.profileEdit": "Edit",
  "portal.profileMissingTitle": "No linked profile",
  "portal.profileMissingDescription":
    "Your account is not linked to a customer profile yet, so there is nothing to show or edit here for now.",
  "portal.profileLoading": "Loading your profile…",
  "portal.profileRefreshing": "Refreshing your profile…",
  "portal.profileStale": "The data shown may be out of date.",
  "portal.profileRetry": "Retry",
  "portal.profileSavedTitle": "Details updated",
  "portal.profileSavedDescription": "Your profile changes were saved.",
  "portal.profileName": "Name",
  "portal.profilePhone": "Phone",
  "portal.profileType": "Customer type",
  "portal.profileNotRegistered": "Not registered",
  "portal.profileEmail": "Email",
  "portal.profileEmailHelp":
    "Only the office can change this email: it is the address you sign in with.",
  "portal.profileFormLegend": "Details you can edit",
  "portal.profileActions": "Profile actions",
  "portal.profileCancel": "Cancel",
  "portal.profileSave": "Save changes",
  "portal.profileSaving": "Saving…",
  "portal.profileSavingA11y": "Saving changes",
  "portal.profileWriteErrorTitle": "Your profile was not updated",
  "portal.profileNameRequired": "Enter your name.",
  "portal.profileMaxLength": "Use {max} characters at most.",
  "portal.profilePhoneInvalid": "Enter a valid phone of 7 to 30 characters.",
  "portal.profileNameHelp": "Up to {max} characters. Leading and trailing spaces are trimmed.",
  "portal.profilePhoneOptional": "Phone (optional)",
  "portal.profilePhoneHelp":
    "7 to {max} characters: digits, spaces, parentheses, hyphens and an optional leading “+”. Leave it empty if you have no phone.",
  "portal.profileInvalidInput": "Check your profile details.",
  "portal.profileForbiddenWrite":
    "You do not have permission to update your profile from this account.",
  "portal.profileUnlinked": "Your account is not linked to a customer profile.",
  "portal.profileConflict": "Another operation is in progress. Wait a moment and try again.",
  "portal.profileUnavailable": "The customer service is not available right now.",
  "portal.profileUnconfirmed":
    "We could not confirm the update. Check your profile before trying again; we do not resend it for you.",
  "portal.profileSession": "Your session is not available. Sign in again.",
  "portal.profileReadForbidden": "You cannot view your profile from this account.",
  "portal.profileReadInvalid": "The service response is invalid. Please retry.",
  "portal.profileReadUnconfigured": "The customer service is not available in this environment.",
  "portal.profileReadError": "Your profile could not be loaded. Please try again.",
  "portal.profileNameRejected":
    "The service rejected the name. Check that it is not empty and does not exceed 150 characters.",
  "portal.profilePhoneRejected":
    "The service rejected the phone. Use 7 to 30 characters: digits, spaces, parentheses, hyphens and an optional leading “+”."
}

const CATALOGS: Readonly<Record<AppLocale, MessageCatalog>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Values a message may interpolate, keyed by the placeholder name: `"Hasta {max} caracteres."` with
 * `{ max: 150 }`. A placeholder is a literal `{name}` token of the authored (Spanish) copy, so a
 * translator keeps it; an unsupplied one is left untouched instead of rendering `undefined`.
 */
export type MessageParams = Readonly<Record<string, string | number>>

/** Resolves the placeholders of one catalog entry. No locale, storage or formatting decision here. */
export function formatMessage(template: string, params?: MessageParams): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (token, name: string) => {
    const value = params[name]
    return value === undefined ? token : String(value)
  })
}

/**
 * Resolved catalog for one locale. An unsupported locale resolves to the Spanish source instead of
 * failing or rendering a raw key, which is the fallback the private scopes rely on when the loaded
 * session carries no verified language.
 */
export function messageCatalog(locale: AppLocale): MessageCatalog {
  return CATALOGS[locale] ?? CATALOGS[DEFAULT_LOCALE]
}
