import { describe, expect, it } from "vitest"
import {
  CrmLeadDetailMessageKey,
  crmLeadDetailFieldFailure,
  crmLeadDetailLocale,
  crmLeadDetailMessage,
  crmLeadDetailWriteErrorKey
} from "./crm-lead-detail.messages"

// T5/S1: the prospect detail, its conversion dialog, the follow-ups panel and the follow-up editor
// keep their copy in this owned catalog, not in the shared one and not in the inbox, acquisition,
// dialogs or customer-editor ones. The page and the panel inherit the `/admin` locale scope; both
// dialogs are attached from the root injector, so the opener hands its reactive reader over.
describe("CRM prospect detail copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(crmLeadDetailMessage("es", "detail.titleFallback")).toBe("Detalle del prospecto")
    expect(crmLeadDetailMessage("en", "detail.titleFallback")).toBe("Prospect detail")
    expect(crmLeadDetailMessage("es", "detail.actionConvert")).toBe("Convertir a cliente")
    expect(crmLeadDetailMessage("en", "detail.actionConvert")).toBe("Convert to customer")
    expect(crmLeadDetailMessage("es", "conversion.confirm")).toBe("Confirmar conversión")
    expect(crmLeadDetailMessage("en", "conversion.confirm")).toBe("Confirm conversion")
    expect(crmLeadDetailMessage("es", "followUps.register")).toBe("Registrar seguimiento")
    expect(crmLeadDetailMessage("en", "followUps.register")).toBe("Register follow-up")
    expect(crmLeadDetailMessage("es", "followUp.title")).toBe("Registrar seguimiento")
    expect(crmLeadDetailMessage("en", "followUp.title")).toBe("Register follow-up")
  })

  it("keeps the authored Spanish the screens already rendered", () => {
    // These strings are asserted by the existing behaviour specs; the catalog is a move, not a rewrite.
    expect(crmLeadDetailMessage("es", "detail.notFound")).toBe("No se encontró el prospecto.")
    expect(crmLeadDetailMessage("es", "detail.refresh")).toBe("Actualizar prospecto")
    expect(crmLeadDetailMessage("es", "detail.homeSize.between1000and2000")).toBe(
      "Entre 1.000 y 2.000 pies cuadrados"
    )
    expect(crmLeadDetailMessage("es", "followUp.stage.current")).toBe(
      " · Etapa actual (sólo registra)"
    )
    expect(crmLeadDetailMessage("es", "followUp.stagesRefresh")).toBe("Actualizar etapas")
    expect(crmLeadDetailMessage("es", "followUp.stagesRetry")).toBe("Reintentar etapas")
    expect(crmLeadDetailMessage("es", "followUp.error.invalidInput")).toBe(
      "Revisa la etapa y el comentario."
    )
  })

  it("resolves the documented placeholders and leaves an unsupplied one literal", () => {
    expect(crmLeadDetailMessage("es", "detail.convertedLink", { id: 91 })).toBe(
      "Ver cliente · ID 91"
    )
    expect(crmLeadDetailMessage("en", "detail.convertedLink", { id: 91 })).toBe(
      "View customer · ID 91"
    )
    expect(crmLeadDetailMessage("en", "followUp.description", { name: "Ana", id: 7 })).toContain(
      "Ana · ID 7"
    )
    expect(crmLeadDetailMessage("en", "followUps.followUpId", { id: 3 })).toBe("Follow-up ID 3")
    // An unsupplied placeholder is printed literally instead of becoming `undefined`.
    expect(crmLeadDetailMessage("en", "detail.convertedLink")).toContain("{id}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(crmLeadDetailMessage("fr" as never, "followUps.title")).toBe("Seguimientos")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: CrmLeadDetailMessageKey[] = [
      "detail.convertedWithoutLink",
      "detail.webQuote",
      "detail.observation",
      "detail.followUpsSummary",
      "detail.field.registeredBy",
      "detail.toastConvertedAccount",
      "conversion.help",
      "conversion.accountHelp",
      "conversion.passwordHelp",
      "conversion.emailReserved",
      "followUps.emptyDescription",
      "followUps.footer",
      "followUp.description",
      "followUp.stage.jump",
      "followUp.commentHelpRequired",
      "write.generic"
    ]
    for (const key of keys) {
      expect(crmLeadDetailMessage("en", key)).not.toBe(crmLeadDetailMessage("es", key))
    }
  })

  it("maps write failures and conversion field markers to its own keys", () => {
    // The shared `customerWriteError` keeps its Spanish strings for the surfaces that own them.
    expect(crmLeadDetailWriteErrorKey("LEAD_NOT_FOUND")).toBe("write.notFound")
    expect(crmLeadDetailWriteErrorKey("FORBIDDEN")).toBe("write.forbidden")
    expect(crmLeadDetailWriteErrorKey("UNAUTHENTICATED")).toBe("write.session")
    expect(crmLeadDetailWriteErrorKey("NETWORK")).toBe("write.network")
    expect(crmLeadDetailWriteErrorKey("UNCONFIGURED")).toBe("write.unconfigured")
    expect(crmLeadDetailWriteErrorKey("INVALID_INPUT")).toBe("write.invalidInput")
    expect(crmLeadDetailWriteErrorKey("CONFLICT")).toBe("write.conflict")
    expect(crmLeadDetailWriteErrorKey("UNEXPECTED")).toBe("write.generic")
    // A field marker owns one input; an unmapped code keeps the general alert.
    expect(crmLeadDetailFieldFailure("ACCOUNT_EMAIL_REQUIRED")).toEqual({
      field: "email",
      key: "conversion.emailRequired"
    })
    expect(crmLeadDetailFieldFailure("EMAIL_RESERVED")).toEqual({
      field: "email",
      key: "conversion.emailReserved"
    })
    expect(crmLeadDetailFieldFailure("ACCOUNT_PASSWORD_REQUIRED")).toEqual({
      field: "password",
      key: "conversion.passwordRequired"
    })
    expect(crmLeadDetailFieldFailure("ACCOUNT_PASSWORD_WITHOUT_ACCOUNT")).toEqual({
      field: "password",
      key: "write.accountPasswordWithoutAccount"
    })
    expect(crmLeadDetailFieldFailure("FORBIDDEN")).toBeNull()
  })

  it("keeps Spanish for a dialog that receives no locale reader", () => {
    expect(crmLeadDetailLocale()).toBe("es")
    expect(crmLeadDetailLocale(() => "en")).toBe("en")
    expect(crmLeadDetailLocale(() => "es")).toBe("es")
    // An unsupported value is Spanish, never a third locale.
    expect(crmLeadDetailLocale(() => "fr" as never)).toBe("es")
    expect(crmLeadDetailLocale(() => undefined)).toBe("es")
  })
})
