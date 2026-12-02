import { Component, getDebugNode, Signal, signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { AppLocale } from "@/app/core/i18n/locale"
import { Result } from "@/app/shared/utils/result"
import { AUDIT_LOG_REPOSITORY } from "../../../domain/repositories/audit-log.repository"
import { GetAuditLogByIdUseCase } from "../../../application/use-cases/get-audit-log-by-id.use-case"
import { AuditLog } from "../../../domain/entities/audit-log.entity"
import { AuditLogError } from "../../../domain/errors/audit-log.error"
import { AuditDetail, AuditDetailContext } from "./audit-detail"

/**
 * T6b/S1: the audit detail is a root dialog, so the `/admin` locale scope is not reachable from its
 * injector. The viewer hands the reactive language over through the existing context; a consumer
 * that hands nothing keeps the authored Spanish. Stored metadata and the domain error text stay
 * literal in both locales.
 */
@Component({ template: "" })
class TestHost {}

describe("T6b audit detail copy", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    TestBed.configureTestingModule({
      imports: [TestHost],
      providers: [
        {
          provide: AUDIT_LOG_REPOSITORY,
          useValue: {
            getAuditLogById: (id: number) =>
              of(
                id === 999
                  ? Result.failure(new AuditLogError("AUDIT_LOG_NOT_FOUND"))
                  : Result.success(
                      AuditLog.create(
                        id,
                        2,
                        "usuario",
                        "ACTUALIZAR",
                        "Descripción sintética",
                        "192.0.2.1",
                        new Date("2026-09-01T23:59:59Z"),
                        "Actor de prueba",
                        String(id),
                        [],
                        "actor@example.test"
                      )
                    )
              )
          }
        }
      ]
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  })

  async function setup(logId: number, locale?: Signal<AppLocale>) {
    const fixture = TestBed.createComponent(TestHost)
    fixture.detectChanges()
    TestBed.inject(HlmDialogService).open<void, AuditDetailContext>(AuditDetail, {
      context: { logId, ...(locale ? { locale } : {}) },
      disableClose: true,
      showCloseButton: false
    })
    await vi.runAllTimersAsync()
    await fixture.whenStable()
    const element = document.querySelector<HTMLElement>("app-audit-detail")!
    const dialog = getDebugNode(element)!.injector.get(AuditDetail)
    return { fixture, element, dialog }
  }

  it("renders the handed-over locale and keeps the stored metadata raw", async () => {
    const { element } = await setup(1, signal<AppLocale>("en"))
    const text = element.textContent ?? ""
    expect(text).toContain("Audit detail · LOG-1")
    expect(text).toContain("Metadata and changes available for the selected record.")
    expect(text).toContain("Date (UTC)")
    expect(text).toContain("Responsible")
    expect(text).toContain("Actor email")
    expect(text).toContain("Action")
    expect(text).toContain("Entity")
    expect(text).toContain("Record")
    expect(text).toContain("IP / Source")
    expect(text).toContain("Details")
    expect(text).toContain("This record has no before/after values.")
    expect(text).toContain("Close")
    expect(text).not.toContain("Detalle de auditoría")
    expect(text).not.toContain("no incluye valores")
    // Supplied record values and codes are never translated.
    expect(text).toContain("Actor de prueba")
    expect(text).toContain("actor@example.test")
    expect(text).toContain("ACTUALIZAR")
  })

  it("keeps the authored Spanish when no locale is handed over", async () => {
    const { element } = await setup(1)
    const text = element.textContent ?? ""
    expect(text).toContain("Detalle de auditoría · LOG-1")
    expect(text).toContain("Cerrar")
    expect(text).not.toContain("Audit detail")
  })

  it("renders an unsupplied read failure in the applied locale and keeps the domain text literal", async () => {
    vi.spyOn(TestBed.inject(GetAuditLogByIdUseCase), "execute").mockImplementation(() => {
      throw new Error("boom")
    })
    const { element } = await setup(1, signal<AppLocale>("en"))
    const text = element.textContent ?? ""
    expect(text).toContain("We could not load the detail")
    expect(text).toContain("The record could not be read. Please try again.")
    expect(text).toContain("Retry")
    expect(element.querySelector('[role="alert"]')).not.toBeNull()
  })

  it("renders the typed read failure in project copy instead of the domain sentence", async () => {
    const { element } = await setup(999, signal<AppLocale>("en"))
    const text = element.textContent ?? ""
    expect(text).toContain("We could not load the detail")
    // The code is typed; the sentence is project copy resolved in the applied locale.
    expect(text).toContain("Record not found")
    expect(text).not.toContain("Registro no encontrado")
  })

  it("re-renders a later locale value without reopening the dialog", async () => {
    const locale = signal<AppLocale>("en")
    const { fixture, element } = await setup(1, locale)
    expect(element.textContent).toContain("Audit detail · LOG-1")
    locale.set("es")
    fixture.detectChanges()
    expect(element.textContent).toContain("Detalle de auditoría · LOG-1")
  })
})
