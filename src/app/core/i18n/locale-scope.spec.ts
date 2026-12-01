import { createEnvironmentInjector, EnvironmentInjector, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { beforeEach, describe, expect, it } from "vitest"
import { AppLocale, DEFAULT_LOCALE, toAppLocale } from "./locale"
import { LocaleScope, provideLocaleScope, SessionLanguage } from "./locale-scope"
import { messageCatalog, MessageKey } from "./messages"

/**
 * T1/S1–S2 — the runtime translation contract of the two private experiences.
 *
 * These tests own the observable behaviour of the catalog and the scope, not the chrome of a
 * screen: a screen asserts its own copy in its own spec.
 */
describe("runtime locale normalization", () => {
  it("accepts only the two locales the loaded session can carry", () => {
    expect(toAppLocale("es")).toBe("es")
    expect(toAppLocale("en")).toBe("en")
    expect(DEFAULT_LOCALE).toBe("es")
  })

  it.each([["fr"], ["EN"], [""], [null], [undefined], [0], [{}], [["en"]]])(
    "falls back to the Spanish source for %s instead of inventing a locale",
    value => {
      expect(toAppLocale(value)).toBe(DEFAULT_LOCALE)
    }
  )
})

describe("Spanish source and runtime English catalogs", () => {
  it("keeps Spanish as the source text of every message", () => {
    const source = messageCatalog("es")
    expect(source["shell.signOut"]).toBe("Salir")
    expect(source["shell.toggleNavigation"]).toBe("Alternar navegación")
    expect(source["admin.status"]).toBe("Sistema seguro y activo")
    expect(source["admin.environment"]).toBe("Entorno")
    expect(source["portal.badge"]).toBe("PORTAL DEL CLIENTE")
    expect(source["portal.navigation"]).toBe("Navegación del portal")
  })

  it("resolves runtime English for the same keys", () => {
    const english = messageCatalog("en")
    expect(english["shell.signOut"]).toBe("Sign out")
    expect(english["shell.toggleNavigation"]).toBe("Toggle navigation")
    expect(english["admin.status"]).toBe("System secure and active")
    expect(english["admin.environment"]).toBe("Environment")
    expect(english["admin.tagline"]).toBe("Security, Access Control and Audit")
    expect(english["portal.badge"]).toBe("CUSTOMER PORTAL")
    expect(english["portal.tagline"]).toBe("Your services, all in one place")
    expect(english["portal.navigation"]).toBe("Portal navigation")
  })

  it("never renders an empty label, a raw key or a third locale", () => {
    for (const locale of ["es", "en", "pt"] as AppLocale[]) {
      const catalog = messageCatalog(locale)
      for (const key of Object.keys(messageCatalog("es")) as MessageKey[]) {
        expect(catalog[key], `${locale}:${key}`).toBeTypeOf("string")
        expect(catalog[key].trim().length, `${locale}:${key}`).toBeGreaterThan(0)
        expect(catalog[key], `${locale}:${key}`).not.toBe(key)
      }
    }
  })

  it("falls back to the Spanish source for an unsupported locale", () => {
    expect(messageCatalog("pt" as AppLocale)).toBe(messageCatalog(DEFAULT_LOCALE))
  })
})

describe("LocaleScope", () => {
  beforeEach(() => TestBed.configureTestingModule({}))

  function scope(read: () => SessionLanguage, parent = TestBed.inject(EnvironmentInjector)) {
    return createEnvironmentInjector(
      provideLocaleScope(() => read),
      parent
    ).get(LocaleScope)
  }

  it("reads the session language reactively, without a remount or a stored preference", () => {
    const language = signal<SessionLanguage>("en")
    const locale = scope(() => language())
    expect(locale.language()).toBe("en")
    expect(locale.t("shell.signOut")).toBe("Sign out")
    language.set("es")
    expect(locale.language()).toBe("es")
    expect(locale.t("shell.signOut")).toBe("Salir")
    language.set(null)
    expect(locale.language()).toBe("es")
  })

  it("stays on the Spanish source when there is no verified session or no supplied language", () => {
    const unverified = signal<SessionLanguage>(null)
    const missing = signal<SessionLanguage>(undefined)
    expect(scope(() => unverified()).language()).toBe("es")
    expect(scope(() => missing()).language()).toBe("es")
    expect(scope(() => unverified()).t("portal.badge")).toBe("PORTAL DEL CLIENTE")
  })

  it("keeps each experience in its own scope instead of mutating one global language", () => {
    const admin = signal<SessionLanguage>("en")
    const portal = signal<SessionLanguage>(null)
    const adminScope = scope(() => admin())
    const portalScope = scope(() => portal())
    expect(adminScope.language()).toBe("en")
    expect(portalScope.language()).toBe("es")
    // Changing one session never changes the other experience's copy.
    admin.set("es")
    expect(adminScope.language()).toBe("es")
    expect(portalScope.language()).toBe("es")
    expect(adminScope).not.toBe(portalScope)
  })

  it("exposes one message per key so a consumer never reads the catalog directly", () => {
    const language = signal<SessionLanguage>("en")
    const locale = scope(() => language())
    expect(locale.t("admin.status")).toBe(messageCatalog("en")["admin.status"])
    expect(locale.messages()["admin.status"]).toBe("System secure and active")
  })

  it("resolves the placeholders of authored copy instead of leaking the token", () => {
    const english = scope(() => "en")
    const spanish = scope(() => "es")
    expect(english.t("portal.profileMaxLength", { max: 150 })).toBe("Use 150 characters at most.")
    expect(spanish.t("portal.profileMaxLength", { max: 30 })).toBe("Usa como máximo 30 caracteres.")
    // The other entries travel untouched when they carry no placeholder.
    expect(english.t("portal.profileCancel")).toBe("Cancel")
    expect(spanish.t("portal.profileCancel")).toBe("Cancelar")
  })

  it("leaves an unsupplied placeholder untouched instead of rendering undefined", () => {
    const english = scope(() => "en")
    expect(english.t("portal.profileMaxLength")).toBe("Use {max} characters at most.")
    expect(english.t("portal.profileMaxLength", {})).toBe("Use {max} characters at most.")
    expect(english.t("portal.profileMaxLength", { other: 1 })).toBe("Use {max} characters at most.")
  })

  it("renders the Spanish source from the root default when no private scope is installed", () => {
    // A consumer created outside `/admin` and `/portal` (an app-level test, a future shared piece)
    // resolves the root instance and stays in the Spanish source instead of failing to inject.
    const root = TestBed.inject(LocaleScope)
    expect(root.language()).toBe("es")
    expect(root.t("admin.status")).toBe("Sistema seguro y activo")
    expect(root.t("shell.signOut")).toBe("Salir")
  })
})
