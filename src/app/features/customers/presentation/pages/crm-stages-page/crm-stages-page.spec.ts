import { PLATFORM_ID } from "@angular/core"
import { TestBed } from "@angular/core/testing"
import { BehaviorSubject, Subject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { Result } from "@/app/shared/utils/result"
import { ListFunnelStagesUseCase } from "../../../application/use-cases/acquisition.use-cases"
import { FunnelStage } from "../../../domain/entities/funnel-stage.entity"
import { CustomerError } from "../../../domain/errors/customer.error"
import { CrmStagesPage } from "./crm-stages-page"

type StageResult = Result<readonly FunnelStage[], CustomerError>

function setup(server = false, locale?: "en") {
  const requests: Subject<StageResult>[] = []
  const load = vi.fn(() => {
    const response = new Subject<StageResult>()
    requests.push(response)
    return response
  })
  const session = new BehaviorSubject<AuthSession | null>(
    AuthSession.create("Test", "identity@example.test", null, Date.now() + 600000, 7)
  )
  TestBed.configureTestingModule({
    imports: [CrmStagesPage],
    providers: [
      { provide: ListFunnelStagesUseCase, useValue: { execute: load } },
      { provide: AuthStore, useValue: { session: () => session.value } },
      { provide: ObserveAuthSessionUseCase, useValue: { execute: () => session } },
      ...(locale ? provideLocaleScope(() => () => locale) : []),
      ...(server ? [{ provide: PLATFORM_ID, useValue: "server" }] : [])
    ]
  })
  const fixture = TestBed.createComponent(CrmStagesPage)
  fixture.detectChanges()
  const element = fixture.nativeElement as HTMLElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const respond = async (value: StageResult) => {
    requests.at(-1)!.next(value)
    requests.at(-1)!.complete()
    await settle()
  }
  const click = async (label: string) => {
    const button = [...element.querySelectorAll<HTMLButtonElement>("button")].find(
      item => item.textContent?.trim() === label
    )
    expect(button, label).toBeDefined()
    button!.click()
    await settle()
  }
  return { fixture, element, requests, load, session, settle, respond, click }
}

afterEach(() => vi.restoreAllMocks())

describe("CrmStagesPage", () => {
  it("renders one read-only catalog frame with loading, then server rows on desktop and mobile", async () => {
    const s = setup()
    expect(s.load).toHaveBeenCalledOnce()
    expect(s.element.textContent).toContain("Cargando etapas")
    await s.respond(
      Result.success([
        FunnelStage.create(12, "Contactado", 1, false),
        FunnelStage.create(14, "Cerrado", 2, true)
      ])
    )
    const frame = s.element.querySelector("app-catalog-frame")!
    expect(
      frame.querySelector('section[aria-labelledby="crm-stages-title"]')?.getAttribute("aria-busy")
    ).toBe("false")
    expect(frame.querySelector("header h1")?.textContent).toContain("Etapas del embudo")
    expect([...frame.querySelectorAll("th")].map(th => th.textContent?.trim())).toEqual([
      "Etapa",
      "Orden",
      "Final"
    ])
    const table = frame.querySelector("[catalogDesktop] table")!
    expect(
      [...table.querySelectorAll("tbody tr")].map(row =>
        [...row.querySelectorAll("td")].map(cell => cell.textContent?.trim())
      )
    ).toEqual([
      ["Contactado", "1", "No"],
      ["Cerrado", "2", "Sí"]
    ])
    const cards = frame.querySelector("[catalogMobile]")!
    expect(cards.textContent).toContain("Cerrado")
    expect(cards.textContent).toContain("Final")
    expect(frame.querySelectorAll("button")).toHaveLength(0)
    expect(frame.textContent).not.toMatch(/Crear|Editar|Activar|Desactivar|Eliminar/)
    expect(frame.textContent).toContain("Catálogo de sólo lectura")
    expect(s.load).toHaveBeenCalledOnce()
  })

  it("surfaces a safe retryable error, keeps verified rows on a failed refresh and forces the retry", async () => {
    const s = setup()
    await s.respond(Result.failure(new CustomerError("FORBIDDEN")))
    expect(s.element.querySelector('[role="alert"]')?.textContent).toContain(
      "No se pudieron cargar las etapas."
    )
    await s.click("Reintentar etapas")
    expect(s.load).toHaveBeenCalledTimes(2)
    await s.respond(Result.success([FunnelStage.create(12, "Contactado", 1, false)]))
    expect(s.element.textContent).toContain("Contactado")
    s.fixture.componentInstance.retry()
    await s.settle()
    expect(s.element.textContent).toContain("Actualizando etapas…")
    expect(s.element.textContent).toContain("Contactado")
    await s.respond(Result.failure(new CustomerError("NETWORK")))
    expect(s.element.textContent).toContain("No se pudieron actualizar las etapas.")
    expect(s.element.textContent).toContain("Contactado")
  })

  it("renders the verified empty catalog without inventing rows", async () => {
    const s = setup()
    await s.respond(Result.success([]))
    expect(s.element.textContent).toContain("No hay etapas registradas")
    expect(s.element.querySelector("[catalogDesktop] table")).toBeNull()
    expect(s.element.querySelectorAll("button")).toHaveLength(0)
  })

  it("does not dispatch a stage read during SSR", () => {
    const s = setup(true)
    expect(s.load).not.toHaveBeenCalled()
    expect(s.element.textContent).not.toContain("No hay etapas registradas")
    s.fixture.destroy()
  })

  // T5c/S1: the catalog copy follows the session language; the stage record and its supplied
  // level/final flag stay literal, and the read itself does not change.
  it("renders its own copy in the session language while supplied values stay literal", async () => {
    const s = setup(false, "en")
    expect(s.load).toHaveBeenCalledOnce()
    expect(s.element.textContent).toContain("Loading stages…")
    const frame = s.element.querySelector("app-catalog-frame")!
    expect(frame.querySelector("header h1")?.textContent).toContain("Funnel stages")
    expect(frame.textContent).toContain("Read-only catalog of stages")
    await s.respond(
      Result.success([
        FunnelStage.create(12, "Contactado", 1, false),
        FunnelStage.create(14, "Cerrado", 2, true)
      ])
    )
    expect([...frame.querySelectorAll("th")].map(th => th.textContent?.trim())).toEqual([
      "Stage",
      "Order",
      "Final"
    ])
    const table = frame.querySelector("[catalogDesktop] table")!
    expect(
      [...table.querySelectorAll("tbody tr")].map(row =>
        [...row.querySelectorAll("td")].map(cell => cell.textContent?.trim())
      )
    ).toEqual([
      ["Contactado", "1", "No"],
      ["Cerrado", "2", "Yes"]
    ])
    expect(frame.querySelector("table caption")?.textContent?.trim()).toBe("Prospect funnel stages")
    const cards = frame.querySelector("[catalogMobile]")!
    expect(cards.getAttribute("aria-label")).toBe("Funnel stages")
    expect(cards.textContent).toContain("Not final")
    expect(frame.textContent).toContain("Read-only catalog")
    expect(frame.textContent).not.toContain("Etapas del embudo")
    expect(frame.textContent).not.toContain("No final")
    expect(s.load).toHaveBeenCalledOnce()
  })

  it("maps read failures and the empty state to its own copy in the session language", async () => {
    const s = setup(false, "en")
    await s.respond(Result.failure(new CustomerError("FORBIDDEN")))
    expect(s.element.querySelector('[role="alert"]')?.textContent).toContain(
      "Funnel stages could not be loaded."
    )
    await s.click("Retry stages")
    expect(s.load).toHaveBeenCalledTimes(2)
    await s.respond(Result.success([]))
    expect(s.element.textContent).toContain("No stages registered")
    expect(s.element.textContent).toContain("The server returned no funnel stages.")
    expect(s.element.textContent).not.toContain("No hay etapas registradas")
  })
})
