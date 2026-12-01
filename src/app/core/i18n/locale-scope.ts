import { computed, inject, Injectable, InjectionToken, Provider } from "@angular/core"
import { AppLocale, DEFAULT_LOCALE, toAppLocale } from "./locale"
import { messageCatalog, MessageKey, MessageParams, formatMessage } from "./messages"

/**
 * The session language as the loaded profile supplies it, plus the two ways it can be absent: an
 * unverified session (`null`) and a profile whose `idioma` the backend did not return (`undefined`).
 * Both mean Spanish; neither means "keep the previous locale".
 */
export type SessionLanguage = AppLocale | null | undefined

/** Reactive read of the session language; it is called inside a `computed`, never cached here. */
export type SessionLanguageReader = () => SessionLanguage

/**
 * Where the scope reads the session language from. The two private shells install the real reader;
 * the root default reports "no verified session", so a scope created without one is Spanish instead
 * of failing or inheriting another experience's language.
 */
export const SESSION_LANGUAGE_SOURCE = new InjectionToken<SessionLanguageReader>(
  "SESSION_LANGUAGE_SOURCE",
  { factory: () => () => null }
)

/**
 * Runtime translation scope of ONE private experience.
 *
 * The shell of each private experience installs one instance for its own subtree: the shell's copy,
 * the routed children below its outlet and nothing else. It is never installed at the application
 * root, so the language of a private session cannot leak into the public landing, `/login` or
 * `/staff`: those consumers never resolve this scope and keep their authored Spanish.
 *
 * `language` is a signal, so a later change of the loaded session language recomputes the catalog
 * and re-renders the consumers that read it: no remount, no reload, no persisted preference.
 *
 * The root instance exists only as the safe default: it reads the root source, which reports "no
 * verified session", and therefore renders the Spanish source. The private shells override it with
 * their own instance without ever changing it, so nothing outside a shell can be switched.
 */
@Injectable({ providedIn: "root" })
export class LocaleScope {
  private readonly readSessionLanguage = inject(SESSION_LANGUAGE_SOURCE)

  /** Active locale of this scope; Spanish unless the verified session names English. */
  readonly language = computed<AppLocale>(() => toAppLocale(this.readSessionLanguage()))

  /** Resolved catalog of the active locale. */
  readonly messages = computed(() => messageCatalog(this.language()))

  /**
   * Message for `key` in the active locale, with the placeholders of authored copy resolved.
   * It reads the catalog signal, so a template that calls it re-renders when the locale changes.
   */
  t(key: MessageKey, params?: MessageParams): string {
    return formatMessage(this.messages()[key], params)
  }
}

/**
 * Installs the locale scope of one private experience.
 *
 * `createReader` runs in the injector that builds the scope (the shell's node injector), so it can
 * close over the root session store without this module depending on an auth feature; the returned
 * reader stays reactive because it only reads the store signal.
 */
export function provideLocaleScope(createReader: () => SessionLanguageReader): Provider[] {
  return [{ provide: SESSION_LANGUAGE_SOURCE, useFactory: createReader }, LocaleScope]
}
