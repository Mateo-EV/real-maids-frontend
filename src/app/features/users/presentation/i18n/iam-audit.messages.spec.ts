import { describe, expect, it } from "vitest"
import type { AuditLogErrorCode } from "../../domain/errors/audit-log.error"
import { IamAuditMessageKey, iamAuditErrorKey, iamAuditMessage } from "./iam-audit.messages"

// T6b/S1: the audit viewer and its detail dialog keep their copy in this flow-owned catalog, not in
// the shared `core/i18n` one. Spanish is the source; English must be complete for every key.
describe("IAM audit copy catalog", () => {
  it("resolves the same key in both authored locales", () => {
    expect(iamAuditMessage("es", "viewer.title")).toBe("Visor de Auditoría y Trazabilidad")
    expect(iamAuditMessage("en", "viewer.title")).toBe("Audit and traceability viewer")
    expect(iamAuditMessage("es", "viewer.moreFilters")).toBe("Más filtros")
    expect(iamAuditMessage("en", "viewer.moreFilters")).toBe("More filters")
    expect(iamAuditMessage("es", "detail.title", { id: 9 })).toBe("Detalle de auditoría · LOG-9")
    expect(iamAuditMessage("en", "detail.title", { id: 9 })).toBe("Audit detail · LOG-9")
  })

  it("resolves the placeholders the components interpolate", () => {
    expect(iamAuditMessage("en", "viewer.actorPage", { page: 2, pages: 3 })).toBe("Page 2 of 3")
    expect(iamAuditMessage("es", "viewer.actorPage", { page: 2, pages: 3 })).toBe("Página 2 de 3")
    expect(iamAuditMessage("en", "viewer.range", { start: 1, end: 5, total: 17 })).toBe(
      "Showing 1–5 of 17 records"
    )
    expect(iamAuditMessage("es", "viewer.chipFrom", { value: "2026-09-01" })).toBe(
      "Desde (UTC): 2026-09-01"
    )
    expect(iamAuditMessage("en", "viewer.removeFilter", { label: "Agent: 2" })).toBe(
      "Remove Agent: 2"
    )
  })

  it("leaves an unsupplied placeholder literal instead of printing undefined", () => {
    expect(iamAuditMessage("en", "viewer.actorPage")).toBe("Page {page} of {pages}")
    expect(iamAuditMessage("en", "viewer.actorPage", { page: 2 })).toBe("Page 2 of {pages}")
  })

  it("falls back to the Spanish source instead of failing or printing a key", () => {
    expect(iamAuditMessage("fr" as never, "common.retry")).toBe("Reintentar")
  })

  it("keeps the English catalog complete for every Spanish key", () => {
    const keys: IamAuditMessageKey[] = [
      "viewer.title",
      "viewer.description",
      "viewer.actorLabel",
      "viewer.actorAll",
      "viewer.actorSearchLabel",
      "viewer.actorSearchPlaceholder",
      "viewer.actorPages",
      "viewer.actorPrevious",
      "viewer.actorPreviousLabel",
      "viewer.actorNext",
      "viewer.actorNextLabel",
      "viewer.actorPage",
      "viewer.actorUnavailable",
      "viewer.moreFilters",
      "viewer.secondaryCount",
      "viewer.from",
      "viewer.to",
      "viewer.invalidDay",
      "viewer.allEntities",
      "viewer.allActions",
      "viewer.appliedFilters",
      "viewer.chipActor",
      "viewer.chipFrom",
      "viewer.chipTo",
      "viewer.chipEntity",
      "viewer.chipAction",
      "viewer.removeFilter",
      "viewer.clearAll",
      "viewer.rangeHelp",
      "viewer.actorHelp",
      "viewer.actorsLoading",
      "viewer.actorsErrorTitle",
      "viewer.actorsErrorDescription",
      "viewer.actorsRetry",
      "viewer.actorsEmpty",
      "viewer.loading",
      "viewer.refreshing",
      "viewer.errorTitle",
      "viewer.stale",
      "viewer.emptyTitle",
      "viewer.emptyDescription",
      "viewer.showAll",
      "viewer.caption",
      "viewer.columnEntity",
      "viewer.columnRecordId",
      "viewer.columnDetail",
      "viewer.viewDetailLabel",
      "viewer.viewChanges",
      "viewer.viewDetail",
      "viewer.range",
      "viewer.paginationLabel",
      "viewer.exportCsv",
      "viewer.exporting",
      "viewer.exportingLabel",
      "viewer.exportErrorTitle",
      "viewer.exportRetryHint",
      "viewer.exportFailed",
      "viewer.exportStarted",
      "detail.title",
      "detail.description",
      "detail.loading",
      "detail.errorTitle",
      "detail.actor",
      "detail.actorEmail",
      "detail.detailsTitle",
      "detail.changesTitle",
      "detail.before",
      "detail.after",
      "detail.noChanges",
      "detail.close",
      "detail.loadFailed",
      "common.retry",
      "common.unavailable",
      "common.noValue",
      "common.date",
      "common.entity",
      "common.record",
      "common.ip",
      "common.action",
      "error.invalidPagination",
      "error.invalidFilter",
      "error.invalidResponse",
      "error.notFound",
      "error.unexpected",
      "error.network",
      "error.unconfigured",
      "error.unauthenticated",
      "error.forbidden",
      "error.exportLimit",
      "error.exportEmpty",
      "error.downloadUnavailable",
      "error.downloadFailed",
      "error.unsupported"
    ]
    for (const key of keys) {
      expect(iamAuditMessage("en", key as IamAuditMessageKey).length).toBeGreaterThan(0)
    }
    // Every key is authored in both locales: no English entry may be a missing/blank copy.
    expect(iamAuditMessage("en", "viewer.emptyTitle")).toBe("No results")
    expect(iamAuditMessage("en", "viewer.stale")).toBe("The retained results may be out of date.")
  })

  it("binds every typed audit failure code to authored copy in both locales", () => {
    const codes: AuditLogErrorCode[] = [
      "INVALID_PAGINATION",
      "INVALID_FILTER",
      "INVALID_RESPONSE",
      "AUDIT_LOG_NOT_FOUND",
      "UNEXPECTED",
      "NETWORK",
      "UNCONFIGURED",
      "UNAUTHENTICATED",
      "FORBIDDEN",
      "EXPORT_LIMIT",
      "EXPORT_EMPTY",
      "DOWNLOAD_UNAVAILABLE",
      "DOWNLOAD_FAILED",
      "UNSUPPORTED"
    ]
    for (const code of codes) {
      const key = iamAuditErrorKey(code)
      expect(iamAuditMessage("es", key).length).toBeGreaterThan(0)
      expect(iamAuditMessage("en", key).length).toBeGreaterThan(0)
    }
    expect(iamAuditMessage("en", iamAuditErrorKey("FORBIDDEN"))).toBe(
      "You do not have permission to read the audit."
    )
    expect(iamAuditMessage("en", iamAuditErrorKey("AUDIT_LOG_NOT_FOUND"))).toBe("Record not found")
    // The documented export cap stays visible in the failure copy.
    expect(iamAuditMessage("es", iamAuditErrorKey("EXPORT_LIMIT"))).toContain("10000")
    expect(iamAuditMessage("en", iamAuditErrorKey("EXPORT_LIMIT"))).toContain("10000")
  })
})
