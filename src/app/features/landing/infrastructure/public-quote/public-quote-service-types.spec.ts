import { describe, expect, it } from "vitest"
import { decodePublicQuoteServiceTypes } from "./public-quote-service-types"

/**
 * The public catalogue is the only source of the visitor's choices, so the decoder is
 * all-or-nothing: a malformed entry or a duplicated id invalidates the whole answer instead of
 * silently narrowing what can be chosen. Order and the supplied names travel verbatim.
 */
describe("decodePublicQuoteServiceTypes", () => {
  it("keeps the supplied order, names and canonical ids", () => {
    expect(
      decodePublicQuoteServiceTypes([
        { id: 9, name: "Limpieza profunda" },
        { id: 4, name: "VIP Program" },
        { id: 1, name: "Move In / Out" }
      ])
    ).toEqual([
      { id: 9, name: "Limpieza profunda" },
      { id: 4, name: "VIP Program" },
      { id: 1, name: "Move In / Out" }
    ])
  })

  it("keeps the supplied name verbatim and never appends the id", () => {
    const [type] = decodePublicQuoteServiceTypes([{ id: 7, name: "  Casa completa  " }]) ?? []
    expect(type).toEqual({ id: 7, name: "  Casa completa  " })
  })

  it("accepts a verified empty catalogue", () => {
    expect(decodePublicQuoteServiceTypes([])).toEqual([])
  })

  it("refuses a payload that is not an array", () => {
    for (const payload of [null, undefined, {}, "[]", 1, [{ id: 1, name: "ok" }], true])
      if (!Array.isArray(payload)) expect(decodePublicQuoteServiceTypes(payload)).toBeNull()
  })

  it("refuses a malformed entry instead of dropping it", () => {
    const malformed: unknown[] = [
      null,
      "1",
      7,
      [{ id: 1, name: "ok" }, null],
      [{ id: 1, name: "ok" }, "1"],
      [{ name: "sin id" }],
      [{ id: "1", name: "id de texto" }],
      [{ id: 1.5, name: "id decimal" }],
      [{ id: 0, name: "id cero" }],
      [{ id: -3, name: "id negativo" }],
      [{ id: 2147483648, name: "id fuera de int32" }],
      [{ id: 1 }],
      [{ id: 1, name: "" }],
      [{ id: 1, name: "   " }],
      [{ id: 1, name: 2 }],
      [{ id: 1, name: null }]
    ]

    for (const payload of malformed) expect(decodePublicQuoteServiceTypes(payload)).toBeNull()
  })

  it("refuses duplicated ids, in any position", () => {
    expect(
      decodePublicQuoteServiceTypes([
        { id: 3, name: "Primero" },
        { id: 3, name: "Repetido" }
      ])
    ).toBeNull()
    expect(
      decodePublicQuoteServiceTypes([
        { id: 3, name: "Primero" },
        { id: 4, name: "Otro" },
        { id: 3, name: "Repetido al final" }
      ])
    ).toBeNull()
  })
})
