import { describe, expect, it } from "vitest"
import { confirmedServiceTypeLabel, serviceTypeLabel } from "./service-type-label"

/**
 * The seven web-visible service types, with the exact labels the public catalogue returned and the
 * English label the landing site shows. The catalog has no CRUD yet, so this shared presentation
 * contract is the only place that knows both languages; the ids are deliberately absent because the
 * mapping is by supplied label (some private summaries carry no type id at all).
 */
const suppliedTypes: readonly (readonly [string, string])[] = [
  ["Limpieza de alfombras y tapicería", "Carpet and Upholstery Cleaning"],
  ["Limpieza de local comercial", "Commercial Premises Cleaning"],
  ["Limpieza de mudanza", "Move-In / Move-Out Cleaning"],
  ["Limpieza de oficina", "Office Cleaning"],
  ["Limpieza estándar", "Standard Cleaning"],
  ["Limpieza post construcción", "Post-Construction Cleaning"],
  ["Limpieza profunda", "Deep Cleaning"]
]

describe("serviceTypeLabel", () => {
  it.each(suppliedTypes)("prints %s in English as %s", (spanish, english) => {
    expect(serviceTypeLabel(spanish, "en")).toBe(english)
  })

  it.each(suppliedTypes)("keeps the supplied %s in Spanish", spanish => {
    expect(serviceTypeLabel(spanish, "es")).toBe(spanish)
  })

  it("accepts either language as input, so a stored English label resolves in both locales", () => {
    for (const [spanish, english] of suppliedTypes) {
      expect(serviceTypeLabel(english, "es")).toBe(spanish)
      expect(serviceTypeLabel(english, "en")).toBe(english)
    }
  })

  it("matches a supplied label regardless of case, padding, accents and separators", () => {
    expect(serviceTypeLabel("  LIMPIEZA PROFUNDA ", "en")).toBe("Deep Cleaning")
    expect(serviceTypeLabel("Limpieza estandar", "en")).toBe("Standard Cleaning")
    expect(serviceTypeLabel("Limpieza de alfombras y tapiceria", "en")).toBe(
      "Carpet and Upholstery Cleaning"
    )
    expect(serviceTypeLabel("move-in/move-out cleaning", "es")).toBe("Limpieza de mudanza")
    expect(serviceTypeLabel("Post Construction Cleaning", "es")).toBe("Limpieza post construcción")
  })

  it("prints an unknown supplied label literally in both locales", () => {
    expect(serviceTypeLabel("VIP Program", "en")).toBe("VIP Program")
    expect(serviceTypeLabel("VIP Program", "es")).toBe("VIP Program")
    expect(serviceTypeLabel("Limpieza de bodega", "en")).toBe("Limpieza de bodega")
  })

  it("prints unknown text exactly as supplied, without trimming a nonblank label", () => {
    expect(serviceTypeLabel("  VIP Program  ", "en")).toBe("  VIP Program  ")
    expect(serviceTypeLabel(" Limpieza de bodega ", "es")).toBe(" Limpieza de bodega ")
    // Only whitespace is absent; the exact text of a nonblank unknown label travels unchanged.
    expect(serviceTypeLabel(" \t ", "en")).toBeNull()
  })

  it("treats an absent or blank label as absent instead of inventing text", () => {
    expect(serviceTypeLabel(null, "en")).toBeNull()
    expect(serviceTypeLabel(undefined, "es")).toBeNull()
    expect(serviceTypeLabel("", "en")).toBeNull()
    expect(serviceTypeLabel("   ", "en")).toBeNull()
  })
})

describe("confirmedServiceTypeLabel", () => {
  it.each(suppliedTypes)("confirms %s in both languages", (spanish, english) => {
    expect(confirmedServiceTypeLabel(spanish, "en")).toBe(english)
    expect(confirmedServiceTypeLabel(spanish, "es")).toBe(spanish)
    expect(confirmedServiceTypeLabel(english, "en")).toBe(english)
  })

  it("refuses a name the shared contract does not know", () => {
    expect(confirmedServiceTypeLabel("VIP Program", "en")).toBeNull()
    expect(confirmedServiceTypeLabel("Limpieza de bodega", "es")).toBeNull()
  })

  it("refuses an absent or blank name", () => {
    expect(confirmedServiceTypeLabel(null, "en")).toBeNull()
    expect(confirmedServiceTypeLabel(undefined, "es")).toBeNull()
    expect(confirmedServiceTypeLabel(" ", "en")).toBeNull()
  })
})
