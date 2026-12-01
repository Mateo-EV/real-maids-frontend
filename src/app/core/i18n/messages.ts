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
