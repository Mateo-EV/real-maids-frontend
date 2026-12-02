import { signal } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { provideRouter } from "@angular/router"
import { Observable, of, Subject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import { AppLocale } from "@/app/core/i18n/locale"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { PaginationResponse } from "@/app/shared/pagination/pagination.response"
import { AUDIT_LOG_REPOSITORY } from "../../../domain/repositories/audit-log.repository"
import { USER_REPOSITORY } from "../../../domain/repositories/user.repository"
import { UpdateUserStatusByIdUseCase } from "../../../application/use-cases/update-user-status-by-id.use-case"
import { AuditLog } from "../../../domain/entities/audit-log.entity"
import { AuditFilters, AuditQuery } from "../../../domain/models/audit-query"
import { AuditPage } from "../../../domain/models/audit-page"
import { AuditLogError } from "../../../domain/errors/audit-log.error"
import { UserError } from "../../../domain/errors/user.error"
import { UserListQuery } from "../../../domain/models/user-list-query"
import { Lang, User } from "../../../domain/entities/user.entity"
import { AuditCsvDownload } from "../../../infrastructure/export/audit-csv-download"
import { AuditViewer } from "./audit-viewer"

/**
 * T6b/S1: the audit viewer and its actor picker speak the locale `/admin` installs. The actor
 * name/email the server supplies, the entity/action codes, the UTC instants and the domain error
 * text stay literal in both locales.
 */
const log = AuditLog.create(
  9,
  2,
  "usuario",
  "ACTUALIZAR",
  "Sintético",
  "192.0.2.1",
  new Date("2026-09-01T23:59:59Z"),
  "Actor",
  "3",
  []
)
const page = (total = 17): AuditPage => ({
  items: total ? [log] : [],
  total,
  offset: 0,
  limit: 5,
  page: 0,
  size: 5,
  totalPages: Math.ceil(total / 5),
  globalTotal: 90
})
const actorsPage: PaginationResponse<User> = {
  items: [
    User.create(2, "Ana", "ana@example.test", Lang.ES, true, new Date(), new Date(), 1),
    User.create(7, "Ana", "otra@example.test", Lang.ES, true, new Date(), new Date(), 1)
  ],
  total: 2,
  offset: 0,
  limit: 10
}

describe("T6b audit viewer copy", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.querySelectorAll(".cdk-overlay-container").forEach(element => element.remove())
  })

  function setup(locale = signal<AppLocale>("en")) {
    const reads = new Subject<Result<AuditPage, AuditLogError>>()
    const getAuditLogs = vi.fn(
      (_query?: AuditQuery): Observable<Result<AuditPage, AuditLogError>> => reads
    )
    const actorsRead = new Subject<Result<PaginationResponse<User>, UserError>>()
    const getUsersPage = vi.fn(
      (_query: UserListQuery): Observable<Result<PaginationResponse<User>, UserError>> => actorsRead
    )
    const session = signal<AuthSession | null>(
      AuthSession.create("Test", "test@example.test", null, null, 1, null, "en")
    )
    const exports = new Subject<Result<Blob, AuditLogError>>()
    const exportAuditLogs = vi.fn((_filters?: AuditFilters) => exports)
    const download = vi.fn((_blob: Blob) => Result.success(undefined))
    const success = vi.fn()
    TestBed.configureTestingModule({
      imports: [AuditViewer],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: { session } },
        { provide: ObserveAuthSessionUseCase, useValue: { execute: () => new Subject() } },
        {
          provide: UpdateUserStatusByIdUseCase,
          useValue: { execute: vi.fn(() => of(Result.success(undefined))) }
        },
        { provide: USER_REPOSITORY, useValue: { getUsersPage } },
        { provide: AUDIT_LOG_REPOSITORY, useValue: { getAuditLogs, exportAuditLogs } },
        { provide: AuditCsvDownload, useValue: { download } },
        { provide: HotToastService, useValue: { success } },
        provideLocaleScope(() => () => locale())
      ]
    })
    const fixture = TestBed.createComponent(AuditViewer)
    fixture.detectChanges()
    return {
      fixture,
      viewer: fixture.componentInstance,
      element: fixture.nativeElement as HTMLElement,
      reads,
      actorsRead,
      getAuditLogs,
      exports,
      exportAuditLogs,
      download,
      success,
      locale
    }
  }

  it("renders its own chrome in the applied locale and keeps supplied values raw", () => {
    const { element } = setup()
    const text = element.textContent ?? ""
    expect(text).toContain("Audit and traceability viewer")
    expect(text).toContain("See who changed which record and when.")
    expect(text).toContain("Responsible user")
    expect(text).toContain("All actors")
    expect(text).toContain("More filters")
    expect(text).toContain("From (UTC)")
    expect(text).toContain("To (UTC)")
    expect(text).toContain("All entities")
    expect(text).toContain("All actions")
    expect(text).toContain("Loading audit…")
    expect(text).toContain("Days in UTC, both ends included.")
    expect(text).toContain("10000")
    expect(text).toContain("Searching actors…")
    expect(text).not.toContain("Visor de Auditoría")
    expect(text).not.toContain("Más filtros")
    expect(text).not.toContain("Cargando auditoría")
    // Backend codes stay literal, never routed through the catalog.
    expect(element.querySelector('option[value="usuario"]')?.textContent).toBe("usuario")
    expect(element.querySelector('option[value="ACTUALIZAR"]')?.textContent).toBe("ACTUALIZAR")
  })

  it("translates the actor picker, the applied chips and the page fallbacks", () => {
    const { fixture, viewer, element, reads, actorsRead } = setup()
    element.querySelector<HTMLButtonElement>("#audit-actor")!.click()
    fixture.detectChanges()
    actorsRead.next(Result.success(actorsPage))
    actorsRead.complete()
    fixture.detectChanges()
    const list = document.querySelector('[data-slot="combobox-list"]')
    expect(list?.textContent).toContain("All actors")
    expect(list?.textContent).toContain("ana@example.test")
    expect(document.querySelector('[aria-label="Actor pages"]')).not.toBeNull()
    expect(document.querySelector('[aria-label="Previous actors"]')?.textContent).toContain(
      "Previous"
    )
    expect(document.querySelector('[aria-label="Next actors"]')?.textContent).toContain("Next")
    expect(document.body.textContent).toContain("Page 1 of 1")
    viewer.setFrom("2026-09-01")
    viewer.setEntity("usuario")
    fixture.detectChanges()
    const chips = Array.from(element.querySelectorAll("[data-audit-chip]")).map(chip =>
      chip.textContent?.trim()
    )
    expect(chips).toEqual(["From (UTC): 2026-09-01", "Entity: usuario"])
    expect(element.querySelector('[aria-label="Remove From (UTC): 2026-09-01"]')).not.toBeNull()
    expect(element.textContent).toContain("Clear all")
    expect(element.querySelector("[data-audit-secondary-count]")?.getAttribute("aria-label")).toBe(
      "2 additional filters applied"
    )
    reads.next(Result.success(page()))
    reads.complete()
    fixture.detectChanges()
    const text = element.textContent ?? ""
    expect(text).toContain("Showing 1–5 of 17 records")
    expect(text).toContain("Affected entity")
    expect(text).toContain("Record ID")
    expect(text).toContain("IP / Source")
    expect(text).toContain("Detail (diff)")
    expect(element.querySelector('[aria-label="View LOG-9 detail"]')).not.toBeNull()
    // The supplied actor name is printed as-is.
    expect(text).toContain("Actor")
  })

  it("keeps verified results and refresh failures in the applied locale", () => {
    const { fixture, viewer, element, reads, getAuditLogs } = setup()
    reads.next(Result.success(page()))
    reads.complete()
    const refresh = new Subject<Result<AuditPage, AuditLogError>>()
    getAuditLogs.mockReturnValueOnce(refresh)
    viewer.retry()
    fixture.detectChanges()
    expect(element.textContent).toContain("Refreshing audit…")
    refresh.next(Result.failure(new AuditLogError("FORBIDDEN")))
    refresh.complete()
    fixture.detectChanges()
    expect(element.textContent).toContain("We could not read the audit")
    expect(element.textContent).toContain("The retained results may be out of date.")
    expect(element.textContent).not.toContain("pueden estar desactualizados")
    expect(element.querySelectorAll("[data-audit-row]")).toHaveLength(1)
  })

  it("re-renders a confirmed locale change without a remount", () => {
    const { fixture, element, locale } = setup()
    expect(element.textContent).toContain("Audit and traceability viewer")
    locale.set("es")
    fixture.detectChanges()
    expect(element.textContent).toContain("Visor de Auditoría y Trazabilidad")
    expect(element.textContent).not.toContain("Audit and traceability viewer")
  })

  it("hands the reactive locale to the root dialog it opens", () => {
    const { fixture, element, reads } = setup()
    reads.next(Result.success(page()))
    reads.complete()
    fixture.detectChanges()
    const open = vi.spyOn(TestBed.inject(HlmDialogService), "open").mockReturnValue({} as never)
    element.querySelector<HTMLButtonElement>("[data-audit-detail]")!.click()
    const context = open.mock.calls[0][1]?.context as { logId: number; locale?: () => AppLocale }
    expect(context.logId).toBe(9)
    expect(context.locale?.()).toBe("en")
  })

  it("localizes the authored CSV launcher, pending, feedback, alert and fallback without replaying", () => {
    const { fixture, viewer, element, reads, exports, exportAuditLogs, download, success } = setup()
    reads.next(Result.success(page()))
    reads.complete()
    fixture.detectChanges()
    const button = element.querySelector<HTMLButtonElement>("[data-audit-export]")!
    expect(button.textContent).toContain("Export CSV")
    expect(button.textContent).not.toContain("Exportar CSV")
    button.click()
    // The trigger still asks the server exactly once per user action.
    expect(exportAuditLogs).toHaveBeenCalledTimes(1)
    fixture.detectChanges()
    expect(button.textContent).toContain("Exporting…")
    expect(button.querySelector("hlm-spinner")?.getAttribute("aria-label")).toBe("Exporting")
    button.click()
    expect(exportAuditLogs).toHaveBeenCalledTimes(1)
    exports.next(Result.failure(new AuditLogError("EXPORT_LIMIT")))
    exports.complete()
    fixture.detectChanges()
    const alert = element.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain("The download did not start")
    expect(alert?.textContent).toContain("The server rejected the export")
    expect(alert?.textContent).toContain("10000")
    expect(alert?.textContent).toContain("Retry with Export CSV.")
    expect(alert?.textContent).not.toContain("No se inició la descarga")
    expect(download).not.toHaveBeenCalled()
    exportAuditLogs.mockImplementation(() => of(Result.success(new Blob(["CSV"]))) as never)
    const failure = vi.fn(() => Result.failure(new AuditLogError("DOWNLOAD_FAILED")))
    download.mockImplementation(failure as never)
    viewer.exportCsv()
    fixture.detectChanges()
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      "The download could not be started"
    )
    download.mockImplementation((() => Result.success(undefined)) as never)
    viewer.exportCsv()
    fixture.detectChanges()
    expect(success).toHaveBeenCalledExactlyOnceWith("Audit download started")
    expect(exportAuditLogs).toHaveBeenCalledTimes(3)
  })

  it("localizes the export fallback and never replays a late export", () => {
    const { fixture, viewer, element, reads, exportAuditLogs, download, success } = setup()
    reads.next(Result.success(page()))
    reads.complete()
    exportAuditLogs.mockImplementation(() => {
      throw new Error("boom")
    })
    viewer.exportCsv()
    fixture.detectChanges()
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      "The audit could not be exported. Please try again."
    )
    const late = new Subject<Result<Blob, AuditLogError>>()
    exportAuditLogs.mockImplementation(() => late)
    viewer.exportCsv()
    fixture.destroy()
    late.next(Result.success(new Blob(["CSV"])))
    expect(download).not.toHaveBeenCalled()
    expect(success).not.toHaveBeenCalled()
  })

  it("renders the typed read failure in project copy instead of the domain sentence", () => {
    const { fixture, element, reads } = setup()
    reads.next(Result.failure(new AuditLogError("FORBIDDEN")))
    reads.complete()
    fixture.detectChanges()
    const alert = element.querySelector('[role="alert"]')?.textContent
    expect(alert).toContain("You do not have permission to read the audit.")
    expect(alert).not.toContain("No tienes autorización")
  })
})
