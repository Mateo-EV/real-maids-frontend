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
  "portal.navigation": "Navegación del portal"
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
  "portal.navigation": "Portal navigation"
}

const CATALOGS: Readonly<Record<AppLocale, MessageCatalog>> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Resolved catalog for one locale. An unsupported locale resolves to the Spanish source instead of
 * failing or rendering a raw key, which is the fallback the private scopes rely on when the loaded
 * session carries no verified language.
 */
export function messageCatalog(locale: AppLocale): MessageCatalog {
  return CATALOGS[locale] ?? CATALOGS[DEFAULT_LOCALE]
}
