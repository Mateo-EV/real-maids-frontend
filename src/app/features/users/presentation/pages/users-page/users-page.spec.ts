/// <reference types="node" />
import { readFileSync } from "node:fs"
import { signal } from "@angular/core"
import { UserListQuery } from "../../../domain/models/user-list-query"
import { UserStatistics } from "../../../domain/models/user-statistics"
import { provideHttpClient } from "@angular/common/http"
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing"
import { API_URL } from "@/app/core/tokens/api-url.token"
import { UserRepositoryImpl } from "../../../infrastructure/repositories/user.repository-impl"
import { DeferBlockBehavior, TestBed } from "@angular/core/testing"
import { By } from "@angular/platform-browser"
import { RbacMatrix } from "../../components/rbac-matrix/rbac-matrix"
import { AuditViewer } from "../../components/audit-viewer/audit-viewer"
import { RbacError } from "../../../domain/errors/rbac.error"
import { AuditLogError } from "../../../domain/errors/audit-log.error"
import { provideRouter } from "@angular/router"
import { firstValueFrom, of, Subject, timer, map } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { UserError } from "../../../domain/errors/user.error"
import { RoleError } from "../../../domain/errors/role.error"
import { Lang, User } from "../../../domain/entities/user.entity"
import { Role } from "../../../domain/entities/role.entity"
import { UserSessionError } from "../../../domain/errors/user-session.error"
import { AuditLog } from "../../../domain/entities/audit-log.entity"
import { AuditQuery } from "../../../domain/models/audit-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ObserveAuthSessionUseCase } from "@/app/features/auth/application/use-cases/observe-auth-session.use-case"
import { AuthSession } from "@/app/features/auth/domain/entities/auth-session.entity"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { UserStore } from "../../state/user.store"
import { RolesStore } from "../../state/roles.store"
import { USER_REPOSITORY } from "../../../domain/repositories/user.repository"
import { ROLE_REPOSITORY } from "../../../domain/repositories/role.repository"
import { UsersPage } from "./users-page"
import { provideLocaleScope } from "@/app/core/i18n/locale-scope"
import { USER_SESSION_REPOSITORY } from "../../../domain/repositories/user-session.repository"
import { UserSessionRepositoryImpl } from "../../../infrastructure/repositories/user-session.repository-impl"
import { AUDIT_LOG_REPOSITORY } from "../../../domain/repositories/audit-log.repository"
import { AuditLogRepositoryImpl } from "../../../infrastructure/repositories/audit-log.repository-impl"
import { RBAC_REPOSITORY } from "../../../domain/repositories/rbac.repository"
import { RbacRepositoryImpl } from "../../../infrastructure/repositories/rbac.repository-impl"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import {
  UserStatusContext,
  UserStatusDialog
} from "../../components/user-status-dialog/user-status-dialog"
import type { UserSavedEvent } from "../../components/user-editor/user-write-feedback"

const sessionChanges = new Subject<AuthSession | null>()
const fixedDate = new Date("2026-09-01T00:00:00Z")
let fixtureUsers: User[] = []
let fixtureRoles: Role[] = []
const providerNames = [
  "Carlos Mendoza",
  "Laura Sánchez",
  "María Rodríguez",
  "Johnathan Taylor",
  "David Gómez"
]
function resetFixtures() {
  const givenNames = ["Ana", "Luis", "Elena", "Miguel", "Sofía", "Andrés", "Lucía", "Daniel"]
  const familyNames = ["Vargas", "Torres", "Ramos", "Castillo", "Morales", "Herrera"]
  fixtureUsers = Array.from({ length: 48 }, (_, index) =>
    User.create(
      index + 1,
      providerNames[index] ??
        `${givenNames[(index - 5) % givenNames.length]} ${familyNames[Math.floor((index - 5) / givenNames.length)]}`,
      `persona.${index + 1}@example.test`,
      index === 3 || index % 7 === 6 ? Lang.EN : Lang.ES,
      index !== 4 && index < 43,
      fixedDate,
      fixedDate,
      index === 4 ? 3 : (index % 5) + 1,
      index === 4 || index % 8 === 7
        ? null
        : new Date(Date.UTC(2026, 8, 1, 19 - (index % 12), index % 60))
    )
  )
  fixtureRoles = [
    "Administración",
    "Operaciones",
    "Personal Campo",
    "Cliente (Portal)",
    "Supervisión"
  ].map((name, index) => Role.create(index + 1, name, "", true, fixedDate))
}
const userFake = {
  getUserStatistics: () => of(Result.success({ total: 1200, active: 900, inactive: 300 })),
  getUsersPage: (query: UserListQuery) => {
    const text = query.search?.toLowerCase() ?? ""
    const filtered = fixtureUsers.filter(
      user =>
        (!text ||
          user.name.toLowerCase().includes(text) ||
          user.email.toLowerCase().includes(text)) &&
        (query.roleId === undefined || user.roleId === query.roleId) &&
        (query.isActive === undefined || user.isActive === query.isActive)
    )
    const offset = query.offset ?? 0,
      limit = query.limit ?? 20
    return timer(250).pipe(
      map(() =>
        Result.success({
          items: filtered.slice(offset, offset + limit),
          total: filtered.length,
          offset,
          limit
        })
      )
    )
  },
  createUser: (params: {
    name: string
    email: string
    lang: Lang
    isActive: boolean
    roleId: number
  }) =>
    timer(250).pipe(
      map(() => {
        const now = new Date()
        const user = User.create(
          Math.max(0, ...fixtureUsers.map(item => item.id)) + 1,
          params.name.trim(),
          params.email,
          params.lang,
          params.isActive,
          now,
          now,
          params.roleId
        )
        fixtureUsers = [...fixtureUsers, user]
        return Result.success(user)
      })
    ),
  updateUserById: (
    id: number,
    params: { name: string; email: string; lang: Lang; isActive: boolean; roleId: number }
  ) =>
    timer(250).pipe(
      map(() => {
        const previous = fixtureUsers.find(item => item.id === id)!
        const updated = User.create(
          id,
          params.name.trim(),
          params.email,
          params.lang,
          params.isActive,
          previous.createdAt,
          new Date(),
          params.roleId,
          previous.lastAccess
        )
        fixtureUsers = fixtureUsers.map(item => (item.id === id ? updated : item))
        return Result.success(updated)
      })
    ),
  updateUserStatusById: (id: number, isActive: boolean) =>
    timer(250).pipe(
      map(() => {
        const previous = fixtureUsers.find(item => item.id === id)!
        const updated = User.create(
          id,
          previous.name,
          previous.email,
          previous.lang,
          isActive,
          previous.createdAt,
          new Date(),
          previous.roleId,
          previous.lastAccess
        )
        fixtureUsers = fixtureUsers.map(item => (item.id === id ? updated : item))
        return Result.success(updated)
      })
    ),
  deleteUserById: (id: number) =>
    timer(250).pipe(
      map(() => {
        fixtureUsers = fixtureUsers.filter(item => item.id !== id)
        return Result.success<void>(undefined)
      })
    ),
  getUserById: (id: number) => of(Result.success(fixtureUsers.find(user => user.id === id)!))
}
const roleFake = {
  getRoles: () => timer(250).pipe(map(() => Result.success(fixtureRoles))),
  getRoleById: (id: number) =>
    timer(250).pipe(map(() => Result.success(fixtureRoles.find(role => role.id === id)!))),
  createRole: vi.fn((params: { name: string; description: string; isActive: boolean }) => {
    const role = Role.create(
      Math.max(0, ...fixtureRoles.map(item => item.id)) + 1,
      params.name,
      params.description,
      params.isActive,
      new Date()
    )
    fixtureRoles = [...fixtureRoles, role]
    return of(Result.success(role))
  }),
  updateRoleById: vi.fn(),
  deleteRoleById: vi.fn()
}
const providers = [
  { provide: ObserveAuthSessionUseCase, useValue: { execute: () => sessionChanges } },
  {
    provide: USER_REPOSITORY,
    useValue: {
      getUserStatistics: userFake.getUserStatistics,
      getUsersPage: userFake.getUsersPage,
      createUser: userFake.createUser,
      updateUserById: userFake.updateUserById,
      updateUserStatusById: userFake.updateUserStatusById,
      deleteUserById: userFake.deleteUserById,
      getUserById: userFake.getUserById
    }
  },
  { provide: ROLE_REPOSITORY, useValue: roleFake },
  { provide: USER_SESSION_REPOSITORY, useExisting: UserSessionRepositoryImpl },
  { provide: RBAC_REPOSITORY, useExisting: RbacRepositoryImpl },
  { provide: AUDIT_LOG_REPOSITORY, useExisting: AuditLogRepositoryImpl }
]

async function flush<T>(pending: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(750)
  return pending
}

describe("UsersPage", () => {
  beforeEach(() => {
    resetFixtures()
    vi.useFakeTimers()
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
    vi.restoreAllMocks()
    vi.clearAllMocks()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UsersPage],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        ...providers,
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            session: signal<AuthSession | null>(
              AuthSession.create("Actual identity", "identity@example.test", null, null, 1)
            ),
            logout: vi.fn()
          }
        }
      ]
    })
    TestBed.overrideProvider(USER_SESSION_REPOSITORY, {
      useValue: {
        getSessionCount: () => timer(250).pipe(map(() => Result.success(26))),
        getSessionOwners: (query: { offset?: number; limit?: number; search?: string }) =>
          of(
            Result.success({
              items: [
                { id: 90, name: "Server user", email: "server@example.test", sessionCount: 26 }
              ],
              total: 1,
              offset: 0,
              limit: query.limit ?? 5
            })
          ),
        revokeUserSession: () => timer(250).pipe(map(() => Result.success<void>(undefined))),
        revokeUserSessions: vi.fn(),
        getUserSessionsByUser: vi.fn()
      }
    })
    TestBed.overrideProvider(AUDIT_LOG_REPOSITORY, {
      useValue: {
        getAuditLogs: (query: AuditQuery = {}) =>
          timer(250).pipe(
            map(() => {
              const page = query.page ?? 0,
                size = query.size ?? 20,
                total = query.entity ? 9 : 48
              const items = Array.from(
                { length: Math.min(size, Math.max(0, total - page * size)) },
                (_, index) =>
                  AuditLog.create(
                    page * size + index + 1,
                    90,
                    query.entity ?? "usuario",
                    "ACTUALIZAR",
                    "Server event",
                    "192.0.2.1",
                    new Date("2026-09-01T00:00:00Z"),
                    "Server actor",
                    "42"
                  )
              )
              return Result.success({
                items,
                page,
                size,
                total,
                totalPages: Math.ceil(total / size),
                globalTotal: 90
              })
            })
          ),
        getAuditLogById: vi.fn(),
        exportAuditLogs: vi.fn()
      }
    })
    TestBed.overrideProvider(AuditLogRepositoryImpl, {
      useFactory: () => TestBed.inject(AUDIT_LOG_REPOSITORY)
    })
    TestBed.overrideProvider(RBAC_REPOSITORY, {
      useValue: {
        getPermissions: () =>
          timer(250).pipe(
            map(() =>
              Result.success([
                { id: 73, code: "CUSTOM", module: "Backend", description: "Custom permission" }
              ])
            )
          ),
        getRolePermissions: (roleId: number) =>
          timer(250).pipe(map(() => Result.success({ roleId, permissions: [] }))),
        saveRolePermissions: vi.fn()
      }
    })
    TestBed.overrideProvider(RbacRepositoryImpl, {
      useFactory: () => TestBed.inject(RBAC_REPOSITORY)
    })
  })
  async function setup() {
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    return {
      fixture,
      page: fixture.componentInstance,
      users: TestBed.inject(UserStore),
      roles: TestBed.inject(RolesStore),
      element: fixture.nativeElement as HTMLElement
    }
  }

  it("adopts the shared frame without moving navigation, metrics or catalog controls", async () => {
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(750)
    fixture.detectChanges()
    const root = fixture.nativeElement as HTMLElement
    const frame = root.querySelector("app-catalog-frame.users-catalog")!
    expect(frame).not.toBeNull()
    expect(frame.querySelector('section[aria-labelledby="users-title"]')).not.toBeNull()
    expect(frame.querySelector("header #new-user")).not.toBeNull()
    expect(frame.querySelector("header #user-search")).not.toBeNull()
    expect(frame.querySelector("[catalogDesktop] table")).not.toBeNull()
    expect(frame.querySelector('ul[catalogMobile][aria-label="Usuarios"]')).not.toBeNull()
    expect(frame.querySelector("footer app-table-pagination")).not.toBeNull()
    expect(
      frame.querySelector('footer app-table-pagination nav[aria-label="Paginación de usuarios"]')
    ).not.toBeNull()
    const sectionNavigation = root.querySelector('nav[aria-label="Secciones de administración"]')!
    expect(sectionNavigation).not.toBeNull()
    expect(sectionNavigation.querySelector("[data-users-tab]")).not.toBeNull()
    expect(frame.contains(sectionNavigation)).toBe(false)
    const metrics = root.querySelector('.catalog-metrics[aria-label="Resumen del catálogo"]')!
    expect(metrics).not.toBeNull()
    expect(metrics.querySelectorAll("article")).toHaveLength(4)
    expect(frame.contains(metrics)).toBe(false)
    expect(
      frame.querySelector('nav[aria-label="Secciones de administración"], .catalog-metrics')
    ).toBeNull()
  })

  it("consults role TTL on page return and forces an explicit role retry", async () => {
    const read = vi.spyOn(TestBed.inject(ROLE_REPOSITORY), "getRoles")
    const first = await setup()
    first.fixture.destroy()
    const second = await setup()
    expect(read).toHaveBeenCalledOnce()
    second.fixture.destroy()
    await vi.advanceTimersByTimeAsync(120000)
    expect(read).toHaveBeenCalledOnce()
    const third = await setup()
    expect(read).toHaveBeenCalledTimes(2)
    third.page.retry()
    await flush(third.fixture.whenStable())
    expect(read).toHaveBeenCalledTimes(3)
  })

  it("revalidates retained Audit and RBAC on expired activation without clearing controls or drafts", async () => {
    const auditRead = vi.spyOn(TestBed.inject(AuditLogRepositoryImpl), "getAuditLogs")
    const assignment = vi.spyOn(TestBed.inject(RbacRepositoryImpl), "getRolePermissions")
    const { fixture } = await setup()
    await visit(fixture, "rbac")
    await flush(fixture.whenStable())
    const matrix = fixture.debugElement.query(By.directive(RbacMatrix))
      .componentInstance as RbacMatrix
    matrix.toggle(73, true)
    const draft = matrix.ids()
    await visit(fixture, "audit")
    await flush(fixture.whenStable())
    const viewer = fixture.debugElement.query(By.directive(AuditViewer))
      .componentInstance as AuditViewer
    viewer.setEntity("sesion")
    viewer.advancedOpen.set(true)
    await flush(fixture.whenStable())
    const calls = auditRead.mock.calls.length
    const roleCalls = assignment.mock.calls.length
    await visit(fixture, "users")
    await vi.advanceTimersByTimeAsync(30000)
    expect(auditRead).toHaveBeenCalledTimes(calls)
    await visit(fixture, "rbac")
    expect(assignment).toHaveBeenCalledTimes(roleCalls + 1)
    await flush(fixture.whenStable())
    expect(matrix.ids()).toEqual(draft)
    expect(matrix.dirty()).toBe(true)
    await visit(fixture, "audit")
    expect(auditRead).toHaveBeenCalledTimes(calls + 1)
    expect(viewer.filters()).toEqual({ entity: "sesion" })
    expect(viewer.advancedOpen()).toBe(true)
  })

  it("invalidates sessions before starting the async post-user-mutation count and deduplicates the child effect", async () => {
    const { fixture, page, element } = await setup()
    element.querySelector<HTMLButtonElement>("[data-sessions-tab]")!.click()
    fixture.detectChanges()
    const pending = new Subject<Result<number, UserSessionError>>()
    const invalidation = vi.spyOn(page.sessions, "refreshOwnersAfterUserMutation")
    const read = vi
      .spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount")
      .mockImplementation(() => {
        expect(invalidation).toHaveBeenCalledWith(page.users.mutationRevision())
        expect(page.sessions.countExpiresAt()).toBe(0)
        return pending
      })
    await flush(firstValueFrom(page.users.updateUserStatusById(1, false)))
    fixture.detectChanges()
    expect(read).toHaveBeenCalledOnce()
    expect(pending.observed).toBe(true)
    expect(page.sessions.refreshing()).toBe(true)
    pending.next(Result.success(0))
    pending.complete()
    fixture.detectChanges()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("0")
    expect(page.sessions.loaded()).toBe(true)
    expect(page.sessions.refreshing()).toBe(false)
  })

  it("keeps initial session and audit metric failures unverified and retries independently", async () => {
    const count = vi
      .spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount")
      .mockReturnValueOnce(of(Result.failure(new UserSessionError("NETWORK"))))
    const logs = vi
      .spyOn(TestBed.inject(AuditLogRepositoryImpl), "getAuditLogs")
      .mockReturnValueOnce(of(Result.failure(new AuditLogError("NETWORK"))))
    const { element, fixture } = await setup()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("—")
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("—")
    for (const label of ["Reintentar total de sesiones", "Reintentar total de auditoría"]) {
      Array.from(element.querySelectorAll<HTMLButtonElement>("button"))
        .find(button => button.textContent?.trim() === label)!
        .click()
    }
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(count).toHaveBeenCalledTimes(2)
    expect(logs).toHaveBeenCalledTimes(2)
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("90")
  })

  it("shows cached metric values and status on expired page return and stale errors on failure", async () => {
    const first = await setup()
    first.fixture.destroy()
    const count = vi.spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount")
    const logs = vi.spyOn(TestBed.inject(AuditLogRepositoryImpl), "getAuditLogs")
    const fresh = await setup()
    expect(count).not.toHaveBeenCalled()
    expect(logs).not.toHaveBeenCalled()
    fresh.fixture.destroy()
    await vi.advanceTimersByTimeAsync(120000)
    expect(count).not.toHaveBeenCalled()
    expect(logs).not.toHaveBeenCalled()
    const countRead = new Subject<Result<number, UserSessionError>>()
    const auditRead = new Subject<Result<never, AuditLogError>>()
    count.mockReturnValueOnce(countRead)
    logs.mockReturnValueOnce(auditRead)
    const { element, fixture } = await setup()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("90")
    expect(element.textContent).toContain("Actualizando total de sesiones")
    expect(element.textContent).toContain("Actualizando total de auditoría")
    countRead.next(Result.failure(new UserSessionError("NETWORK")))
    auditRead.next(Result.failure(new AuditLogError("NETWORK")))
    countRead.complete()
    auditRead.complete()
    fixture.detectChanges()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("90")
    expect(element.querySelectorAll('[role="alert"]')).toHaveLength(4)
  })

  it("enables Audit and keeps its filtered count separate from the global source metric", async () => {
    const { fixture, element, page } = await setup()
    const audit = element.querySelector<HTMLButtonElement>("[data-audit-tab]")!
    expect(audit).not.toBeNull()
    expect(audit.disabled).toBe(false)
    await visit(fixture, "audit")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(element.querySelector("app-audit-viewer")).not.toBeNull()
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("90")
    const entity = element.querySelector<HTMLSelectElement>("#audit-entity")!
    entity.value = "sesion"
    entity.dispatchEvent(new Event("change"))
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(element.textContent).toContain("de 9 registros")
    expect(element.querySelector("[data-audit-metric]")?.textContent?.trim()).toBe("90")
    page.section.set("users")
    fixture.detectChanges()
    expect(element.querySelector("#user-search")).not.toBeNull()
    expect(element.querySelector("app-audit-viewer")?.parentElement?.hidden).toBe(true)
  })

  async function visit(
    fixture: ReturnType<typeof TestBed.createComponent<UsersPage>>,
    section: "users" | "rbac" | "audit"
  ) {
    const element = fixture.nativeElement as HTMLElement
    element.querySelector<HTMLButtonElement>(`[data-${section}-tab]`)!.click()
    fixture.detectChanges()
    // Let deferred dependencies resolve naturally; never force a block's rendered state.
    await vi.advanceTimersByTimeAsync(0)
    fixture.detectChanges()
    if (
      section !== "users" &&
      !(
        section === "rbac" &&
        (fixture.componentInstance.initializing() || fixture.componentInstance.loadError())
      )
    ) {
      await vi.waitFor(
        () => {
          fixture.detectChanges()
          expect(
            element.querySelector(section === "rbac" ? "app-rbac-matrix" : "app-audit-viewer")
          ).not.toBeNull()
        },
        { interval: 1 }
      )
    }
  }

  it("loads RBAC only on first visit and retains the role and unsaved draft without reloading", async () => {
    const query = vi.spyOn(TestBed.inject(RbacRepositoryImpl), "getRolePermissions")
    const { fixture, element } = await setup()
    expect(query).not.toHaveBeenCalled()
    expect(element.querySelector("app-rbac-matrix")).toBeNull()
    await visit(fixture, "audit")
    expect(query).not.toHaveBeenCalled()
    await visit(fixture, "rbac")
    const matrix = fixture.debugElement.query(By.directive(RbacMatrix))
      .componentInstance as RbacMatrix
    expect(matrix.loading()).toBe(true)
    await vi.advanceTimersByTimeAsync(500)
    matrix.selectRole("1")
    await vi.advanceTimersByTimeAsync(500)
    matrix.toggle(73, true)
    fixture.detectChanges()
    expect(matrix.dirty()).toBe(true)
    const draft = matrix.ids()
    await visit(fixture, "users")
    const wrapper = element.querySelector("app-rbac-matrix")?.parentElement
    expect(wrapper?.hidden).toBe(true)
    expect(wrapper?.style.display).toBe("none")
    expect(wrapper?.hasAttribute("inert")).toBe(true)
    await visit(fixture, "rbac")
    expect(fixture.debugElement.query(By.directive(RbacMatrix)).componentInstance).toBe(matrix)
    expect(matrix.selectedRoleId()).toBe(1)
    expect(matrix.ids()).toEqual(draft)
    expect(matrix.canSave()).toBe(true)
    expect(matrix.loading()).toBe(false)
    expect(query).toHaveBeenCalledOnce() // Selecting the same fresh role and revisiting reuse TTL.
    expect(wrapper?.hidden).toBe(false)
    expect(wrapper?.style.display).toBe("")
    expect(wrapper?.hasAttribute("inert")).toBe(false)
  })

  it("loads Audit only on first visit and retains filters, page and rows without another query", async () => {
    // jsdom has no overlay geometry; stub only the browser APIs this interaction needs.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    const query = vi.spyOn(TestBed.inject(AuditLogRepositoryImpl), "getAuditLogs")
    const userReads = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage")
    const { fixture, element } = await setup()
    expect(userReads).toHaveBeenCalledOnce() // Users listing only; lookup is lazy.
    const globalCalls = query.mock.calls.length // the independent global metric query is allowed
    expect(element.querySelector("app-audit-viewer")).toBeNull()
    await visit(fixture, "rbac")
    expect(query).toHaveBeenCalledTimes(globalCalls)
    await visit(fixture, "audit")
    await flush(fixture.whenStable())
    const viewer = fixture.debugElement.query(By.directive(AuditViewer))
      .componentInstance as AuditViewer
    expect(userReads).toHaveBeenCalledOnce() // Independent state reuses the same fresh query.
    const entity = element.querySelector<HTMLSelectElement>("#audit-entity")!
    entity.value = "sesion"
    entity.dispatchEvent(new Event("change"))
    await flush(fixture.whenStable())
    fixture.detectChanges()
    element
      .querySelector<HTMLButtonElement>('app-audit-viewer button[aria-label="Página siguiente"]')!
      .click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    const actor = element.querySelector<HTMLButtonElement>("#audit-actor")!
    expect(actor.getAttribute("role")).toBe("combobox")
    const callsBeforeOpening = query.mock.calls.length
    actor.click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(query).toHaveBeenCalledTimes(callsBeforeOpening)
    const expectedActor = viewer.actorOptions().find(actor => actor.id === 1)!
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="combobox-item"]')
    ).find(item => item.textContent?.includes(expectedActor.email))!
    expect(option).toBeDefined()
    option.scrollIntoView = vi.fn()
    option.click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(viewer.filters()).toEqual({ entity: "sesion", userId: 1 })
    const actorLabel = actor.textContent
    expect(actorLabel).toContain(expectedActor.email)
    expect(actorLabel).not.toContain("USR-1")
    viewer.goToPage(2)
    await flush(fixture.whenStable())
    fixture.detectChanges()
    const rows = element.querySelector("app-audit-viewer tbody")!.textContent
    const calls = query.mock.calls.length
    expect(viewer.page()).toBe(2)
    await visit(fixture, "users")
    const wrapper = element.querySelector("app-audit-viewer")?.parentElement
    expect(wrapper?.hidden).toBe(true)
    expect(wrapper?.style.display).toBe("none")
    expect(wrapper?.hasAttribute("inert")).toBe(true)
    await visit(fixture, "audit")
    expect(fixture.debugElement.query(By.directive(AuditViewer)).componentInstance).toBe(viewer)
    expect(viewer.filters()).toEqual({ entity: "sesion", userId: 1 })
    expect(element.querySelector<HTMLButtonElement>("#audit-actor")!.textContent).toBe(actorLabel)
    expect(viewer.selectedActor()?.id).toBe(1)
    expect(userReads).toHaveBeenCalledOnce()
    expect(viewer.page()).toBe(2)
    expect(element.querySelector("app-audit-viewer tbody")!.textContent).toBe(rows)
    expect(query).toHaveBeenCalledTimes(calls)
    expect(wrapper?.hidden).toBe(false)
    expect(wrapper?.style.display).toBe("")
    expect(wrapper?.hasAttribute("inert")).toBe(false)
    expect(element.querySelector("app-audit-viewer")?.textContent).not.toContain("Cargando")
  })

  it("initializes roles and RBAC independently of failed listing and statistics reads", async () => {
    const repository = TestBed.inject(USER_REPOSITORY)
    vi.spyOn(repository, "getUsersPage").mockReturnValue(
      of(Result.failure(new UserError("FORBIDDEN")))
    )
    vi.spyOn(repository, "getUserStatistics").mockReturnValue(
      of(Result.failure(new UserError("FORBIDDEN")))
    )
    const query = vi.spyOn(TestBed.inject(RbacRepositoryImpl), "getRolePermissions")
    const { fixture, page } = await setup()
    expect(page.loadError()).toBe(false)
    expect(page.initializing()).toBe(false)
    expect(page.roles.loaded()).toBe(true)
    expect(page.list.error()?.code).toBe("FORBIDDEN")
    expect(page.statistics.error()?.code).toBe("FORBIDDEN")
    await visit(fixture, "rbac")
    expect(query).toHaveBeenCalledOnce()
  })

  it("keeps RBAC gated only until roles retry succeeds", async () => {
    vi.spyOn(TestBed.inject(RolesStore), "loadRoles").mockReturnValueOnce(
      of(Result.failure(new RoleError("UNEXPECTED")))
    )
    const query = vi.spyOn(TestBed.inject(RbacRepositoryImpl), "getRolePermissions")
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    await visit(fixture, "rbac")
    expect(query).not.toHaveBeenCalled()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(fixture.nativeElement.textContent).toContain("No pudimos cargar los roles")
    expect(query).not.toHaveBeenCalled()
    fixture.nativeElement.querySelector("[data-retry]").click()
    fixture.detectChanges()
    expect(query).not.toHaveBeenCalled()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(0)
    fixture.detectChanges()
    expect(query).toHaveBeenCalledOnce()
  })

  it.each(["rbac", "audit"] as const)(
    "lets hidden %s requests finish, preserves errors/retry and cancels on page destruction",
    async section => {
      const { fixture, element } = await setup()
      const rbacPending = new Subject<Result<never, RbacError>>()
      const auditPending = new Subject<Result<never, AuditLogError>>()
      const pending = section === "rbac" ? rbacPending : auditPending
      const repository =
        section === "rbac"
          ? TestBed.inject(RbacRepositoryImpl)
          : TestBed.inject(AuditLogRepositoryImpl)
      const query =
        section === "rbac"
          ? vi.spyOn(repository as RbacRepositoryImpl, "getRolePermissions")
          : vi.spyOn(repository as AuditLogRepositoryImpl, "getAuditLogs")
      if (section === "rbac")
        vi.mocked(TestBed.inject(RbacRepositoryImpl).getRolePermissions).mockReturnValueOnce(
          rbacPending
        )
      else
        vi.mocked(TestBed.inject(AuditLogRepositoryImpl).getAuditLogs).mockReturnValueOnce(
          auditPending
        )
      await visit(fixture, section)
      expect(pending.observed).toBe(true)
      await visit(fixture, "users")
      expect(pending.observed).toBe(true)
      // A hidden initial request can complete with an error; activation consults freshness.
      if (section === "rbac") rbacPending.next(Result.failure(new RbacError("UNEXPECTED")))
      else auditPending.next(Result.failure(new AuditLogError("UNEXPECTED")))
      pending.complete()
      // RBAC also awaits its independent real permission-catalog query.
      await vi.advanceTimersByTimeAsync(250)
      fixture.detectChanges()
      expect(
        element.querySelector(
          `app-${section === "rbac" ? "rbac-matrix" : "audit-viewer"} [role="alert"]`
        )
      ).not.toBeNull()
      await visit(fixture, section)
      expect(query).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(500)
      const component =
        section === "rbac"
          ? (fixture.debugElement.query(By.directive(RbacMatrix)).componentInstance as RbacMatrix)
          : (fixture.debugElement.query(By.directive(AuditViewer)).componentInstance as AuditViewer)
      component.retry()
      await visit(fixture, "users")
      await vi.advanceTimersByTimeAsync(500)
      await visit(fixture, section)
      expect(
        element.querySelector(
          `app-${section === "rbac" ? "rbac-matrix" : "audit-viewer"} [role="alert"]`
        )
      ).toBeNull()
      expect(query).toHaveBeenCalledTimes(3) // Activation revalidation plus explicit forced retry.
      const cancelled = new Subject<never>()
      query.mockReturnValueOnce(cancelled)
      component.retry()
      await visit(fixture, "users")
      expect(cancelled.observed).toBe(true)
      fixture.destroy()
      expect(cancelled.observed).toBe(false)
    }
  )

  it("opts Users controls into the shared catalog filter contract without local dimensions", async () => {
    const { element } = await setup()
    const row = element.querySelector(".catalog-filter-row")!
    expect(row).not.toBeNull()
    expect(
      row.querySelector(".catalog-filter-search > [data-slot='input-group'] #user-search")
    ).not.toBeNull()
    expect(row.querySelectorAll("[data-slot='native-select']")).toHaveLength(2)
    const createButton = row.querySelector<HTMLButtonElement>("[data-slot='button']#new-user")!
    expect(createButton).not.toBeNull()
    expect(createButton.classList.contains("catalog-action-with-plus")).toBe(true)
    expect(
      createButton.querySelector('ng-icon[name="lucidePlus"]')?.getAttribute("aria-hidden")
    ).toBe("true")
    expect(createButton.textContent).toContain("Nuevo usuario")
    expect(row.querySelector(".h-9, .sm\\:w-60, .xl\\:w-100")).toBeNull()
  })

  it("uses server owner summaries independently of the fixed user catalog and global count", async () => {
    const { element, fixture, page } = await setup()
    const repository = TestBed.inject(USER_SESSION_REPOSITORY)
    const query = vi.spyOn(repository, "getSessionOwners")
    const detail = vi.spyOn(repository, "getUserSessionsByUser")
    expect(page.sessions.loaded()).toBe(true)
    expect(page.sessionCount()).toBe(26)
    element.querySelector<HTMLButtonElement>("[data-sessions-tab]")!.click()
    fixture.detectChanges()
    expect(element.querySelectorAll("details[data-session-user]")).toHaveLength(1)
    expect(element.textContent).toContain("Server user")
    expect(query).toHaveBeenCalledOnce()
    expect(detail).not.toHaveBeenCalled()
    const input = element.querySelector<HTMLInputElement>("#session-search")!
    input.value = "server@example.test"
    input.dispatchEvent(new Event("input"))
    await vi.advanceTimersByTimeAsync(250)
    fixture.detectChanges()
    expect(query).toHaveBeenLastCalledWith({ offset: 0, limit: 5, search: "server@example.test" })
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    expect(page.users).not.toHaveProperty("users")
  })

  it("refreshes owners, exact count and only open detail once for session and user writes, preserving root statistics", async () => {
    const { page, fixture, element } = await setup()
    const repository = TestBed.inject(USER_SESSION_REPOSITORY)
    const owners = vi.spyOn(repository, "getSessionOwners")
    const count = vi.spyOn(repository, "getSessionCount")
    const detail = vi
      .spyOn(repository, "getUserSessionsByUser")
      .mockReturnValue(of(Result.success([])))
    const revoke = vi.spyOn(repository, "revokeUserSession")
    const statistics = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUserStatistics")
    element.querySelector<HTMLButtonElement>("[data-sessions-tab]")!.click()
    fixture.detectChanges()
    expect(owners).toHaveBeenCalledOnce()
    expect(detail).not.toHaveBeenCalled()
    const disclosure = element.querySelector<HTMLDetailsElement>("details[data-session-user='90']")!
    disclosure.open = true
    disclosure.dispatchEvent(new Event("toggle"))
    expect(detail).toHaveBeenCalledOnce()
    await flush(firstValueFrom(page.sessions.revokeSession(90, 2)))
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(250)
    expect(owners).toHaveBeenCalledTimes(2)
    expect(count).toHaveBeenCalledOnce()
    expect(detail).toHaveBeenCalledTimes(2)
    expect(revoke).toHaveBeenCalledOnce()
    expect(statistics).not.toHaveBeenCalled()
    await flush(firstValueFrom(page.users.updateUserStatusById(1, false)))
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(250)
    expect(owners).toHaveBeenCalledTimes(3)
    expect(count).toHaveBeenCalledTimes(2)
    expect(detail).toHaveBeenCalledTimes(3)
    expect(statistics).toHaveBeenCalledOnce()
    expect(page.statistics.loaded()).toBe(true)
    expect(page.sessionCount()).toBe(26)
    fixture.destroy()
    expect(Object.keys(page.sessions.ownerEntries())).toHaveLength(1) // Verified inactive TTL history remains.
    await flush(firstValueFrom(page.sessions.revokeSession(90, 2)))
    expect(owners).toHaveBeenCalledTimes(3)
    expect(count).toHaveBeenCalledTimes(2)
    expect(detail).toHaveBeenCalledTimes(3)
  })

  it("requeries exact count once after revoke, ignores clock and cancels page-owned reads", async () => {
    const { page, fixture, element } = await setup()
    const query = vi.spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount")
    await flush(firstValueFrom(page.sessions.revokeSession(90, 2)))
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(250)
    fixture.detectChanges()
    expect(query).toHaveBeenCalledExactlyOnceWith()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    vi.setSystemTime(new Date("2030-01-01"))
    await vi.advanceTimersByTimeAsync(1000)
    expect(page.sessionCount()).toBe(26)
    const pending = new Subject()
    query.mockReturnValue(pending as never)
    page.loadSessionCount(true)
    expect(pending.observed).toBe(true)
    fixture.destroy()
    expect(pending.observed).toBe(false)
    expect(page.sessions.loaded()).toBe(true) // Cancellation preserves the verified count.
    expect(page.sessions.refreshing()).toBe(false)
  })

  it("refreshes the exact session count once on user mutation and retains verified counts on failed forced retry", async () => {
    const { page, fixture, element } = await setup()
    const count = vi.spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount")
    await flush(firstValueFrom(page.users.updateUserStatusById(1, false)))
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(250)
    fixture.detectChanges()
    expect(count).toHaveBeenCalledOnce()
    count.mockReturnValueOnce(of(Result.failure(new UserSessionError("FORBIDDEN"))))
    page.loadSessionCount(true)
    fixture.detectChanges()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
    expect(element.textContent).toContain("El total puede estar desactualizado")
    const retry = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(
      button => button.textContent?.trim() === "Reintentar total de sesiones"
    )!
    retry.click()
    await vi.advanceTimersByTimeAsync(250)
    fixture.detectChanges()
    expect(element.querySelector("[data-session-metric]")?.textContent?.trim()).toBe("26")
  })
  it("enables RBAC and preserves Users filters after returning", async () => {
    const { element, fixture, page } = await setup()
    page.setSearch("Laura")
    // Stabilize the view before mounting the independently loading matrix.
    await flush(fixture.whenStable())
    fixture.detectChanges()
    const tab = element.querySelector<HTMLButtonElement>("[data-rbac-tab]")!
    expect(tab).not.toBeNull()
    expect(tab.disabled).toBe(false)
    tab.click()
    fixture.detectChanges()
    await vi.advanceTimersByTimeAsync(500)
    fixture.detectChanges()
    expect(element.querySelector("app-rbac-matrix")).not.toBeNull()
    expect(element.querySelectorAll('fieldset[data-module="Backend"]')).toHaveLength(1)
    expect(element.querySelector("app-user-sessions")).toBeNull()
    element.querySelector<HTMLButtonElement>("[data-users-tab]")!.click()
    fixture.detectChanges()
    expect(page.search()).toBe("Laura")
    expect(element.querySelector("#user-search")).not.toBeNull()
  })

  it("starts independent roles/list queries and cancels them on destruction without mutations", async () => {
    const roles = TestBed.inject(RolesStore),
      users = TestBed.inject(UserStore)
    const listing = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage")
    const createRole = vi.spyOn(roles, "createRole")
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    const page = fixture.componentInstance
    expect(roles.loading()).toBe(true)
    expect(users.loading()).toBe(false)
    expect(page.list.loading()).toBe(true)
    expect(page.sessions.loading()).toBe(true)
    expect(listing).toHaveBeenCalledOnce()
    fixture.destroy()
    await vi.advanceTimersByTimeAsync(250)
    expect(roles.loading()).toBe(false)
    expect(users.loading()).toBe(false)
    expect(createRole).not.toHaveBeenCalled()
    expect(roles.roles()).toEqual([])
    expect(page.list.result()).toBeUndefined()
    expect(page.sessions.sessionCount()).toBeUndefined()
    expect(page.sessions.loading()).toBe(false)
    expect(page.loadError()).toBe(false)
  })

  it("does not set page feedback after a cancelled query", async () => {
    const response = new Subject<ReturnType<typeof Result.failure<RoleError>>>()
    vi.spyOn(TestBed.inject(RolesStore), "loadRoles").mockReturnValue(response)
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    const page = fixture.componentInstance
    const setError = vi.spyOn(page.loadError, "set")
    fixture.destroy()
    expect(response.observed).toBe(false)
    response.next(Result.failure(new RoleError("UNEXPECTED")))
    response.complete()
    await Promise.resolve()
    expect(setError).not.toHaveBeenCalled()
  })

  it("renders an empty catalog without creating records at page entry", async () => {
    vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage").mockReturnValue(
      of(Result.success({ items: [], total: 0, offset: 0, limit: 20 }))
    )
    const create = vi.spyOn(TestBed.inject(UserStore), "createUser")
    const { element, page } = await setup()
    expect(element.textContent).toContain("Aún no hay usuarios")
    expect(page.loadError()).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })

  it("keeps icon-only actions named per record on desktop and mobile without role management", async () => {
    const { page, element } = await setup()
    expect(element.textContent).not.toContain("Gestionar roles")
    for (const surface of [
      element.querySelector("tbody")!,
      element.querySelector('ul[aria-label="Usuarios"]')!
    ]) {
      for (const user of page.visibleUsers()) {
        for (const action of [
          "Editar usuario",
          "Eliminar usuario",
          user.isActive ? "Desactivar usuario" : "Activar usuario"
        ]) {
          const button = surface.querySelector<HTMLButtonElement>(
            `button[aria-label="${action} ${user.name}"]`
          )!
          expect(button).not.toBeNull()
          expect(button.textContent?.trim()).toBe("")
          expect(button.querySelector("ng-icon")?.getAttribute("aria-hidden")).toBe("true")
          expect(button.disabled).toBe(false)
        }
      }
    }
  })

  it("retains seven scoped table columns, mobile records and labelled filter controls", async () => {
    const { element, page } = await setup()
    const headings = Array.from(element.querySelectorAll("thead th"))
    expect(headings).toHaveLength(7)
    expect(headings.every(heading => heading.getAttribute("scope") === "col")).toBe(true)
    expect(element.querySelectorAll("tbody tr")).toHaveLength(page.visibleUsers().length)
    expect(element.querySelectorAll('ul[aria-label="Usuarios"] > li')).toHaveLength(
      page.visibleUsers().length
    )
    for (const id of ["user-search", "role-filter", "status-filter"]) {
      expect(element.querySelector(`label[for="${id}"]`)?.textContent?.trim()).toBeTruthy()
      expect(element.querySelector(`#${id}`)).not.toBeNull()
    }
    expect(element.querySelector("main h1#users-title")).not.toBeNull()
  })

  it("reports the created customer reference only for a CLIENTE account creation", async () => {
    const { page } = await setup()
    const success = vi.spyOn(TestBed.inject(HotToastService), "success")
    const open = vi
      .spyOn(TestBed.inject(HlmDialogService), "open")
      .mockReturnValue(undefined as never)
    page.editUser()
    const saved = open.mock.calls.at(-1)![1]!.context as {
      onSaved: (saved?: UserSavedEvent) => void
    }
    saved.onSaved({ created: true, customerCreated: true, customerId: 12 })
    expect(success).toHaveBeenCalledExactlyOnceWith("Usuario y cliente creados · Cliente #12")
    saved.onSaved({ created: true, customerCreated: true, customerId: null })
    expect(success).toHaveBeenLastCalledWith("Usuario y cliente creados")
    saved.onSaved({ created: true, customerCreated: false, customerId: null })
    expect(success).toHaveBeenLastCalledWith("Usuario guardado")
    saved.onSaved({ created: false, customerCreated: false, customerId: 12 })
    expect(success).toHaveBeenLastCalledWith("Usuario guardado")
  })

  it("ignores dialog callbacks after the owning page is destroyed", async () => {
    const { page, fixture } = await setup()
    const success = vi.spyOn(TestBed.inject(HotToastService), "success")
    const open = vi
      .spyOn(TestBed.inject(HlmDialogService), "open")
      .mockReturnValue(undefined as never)
    page.editUser()
    const saved = open.mock.calls.at(-1)![1]!.context as { onSaved: () => void }
    page.deleteUser(page.visibleUsers()[0])
    const deleted = open.mock.calls.at(-1)![1]!.context as { onDeleted: () => void }
    page.changeUserStatus(page.visibleUsers()[0])
    const changed = open.mock.calls.at(-1)![1]!.context as UserStatusContext
    fixture.destroy()
    changed.onChanged()
    saved.onSaved()
    expect(success).not.toHaveBeenCalled()
    deleted.onDeleted()
    expect(success).not.toHaveBeenCalled()
  })

  it("wires both status directions on desktop/mobile to confirmation without mutation or early toast", async () => {
    const { page, users, element } = await setup()
    const update = vi.spyOn(users, "updateUserById")
    const success = vi.spyOn(TestBed.inject(HotToastService), "success")
    const open = vi
      .spyOn(TestBed.inject(HlmDialogService), "open")
      .mockReturnValue(undefined as never)
    for (const surface of [
      element.querySelector("tbody")!,
      element.querySelector('ul[aria-label="Usuarios"]')!
    ]) {
      for (const user of [page.visibleUsers()[0], page.visibleUsers()[4]]) {
        const verb = user.isActive ? "Desactivar" : "Activar"
        const button = surface.querySelector<HTMLButtonElement>(
          `button[aria-label="${verb} usuario ${user.name}"]`
        )!
        expect(button.querySelector('ng-icon[name="lucidePower"]')).not.toBeNull()
        button.click()
        expect(open.mock.calls.at(-1)![0]).toBe(UserStatusDialog)
        const options = open.mock.calls.at(-1)![1]!
        expect(options.disableClose).toBe(true)
        expect(options.showCloseButton).toBe(false)
        const context = options.context as UserStatusContext
        expect(context.user).toBe(user)
        expect(update).not.toHaveBeenCalled()
        expect(success).not.toHaveBeenCalled()
      }
    }
    const context = open.mock.calls.at(-1)![1]!.context as UserStatusContext
    page.setSearch("persona")
    page.setRoleFilter("3")
    page.setStatusFilter("inactive")
    const filters = [page.search(), page.roleFilter(), page.statusFilter(), page.currentPage()]
    context.onChanged()
    expect(success).toHaveBeenCalledExactlyOnceWith(`Usuario ${context.user.name} activado`)
    expect([page.search(), page.roleFilter(), page.statusFilter(), page.currentPage()]).toEqual(
      filters
    )
    const activeUser = (open.mock.calls[0][1]!.context as UserStatusContext).user
    page.changeUserStatus(activeUser)
    ;(open.mock.calls.at(-1)![1]!.context as UserStatusContext).onChanged()
    expect(success).toHaveBeenLastCalledWith(`Usuario ${activeUser.name} desactivado`)
  })

  it("renders catalog copy and counts without duplicating shell identity or navigation", async () => {
    const { element } = await setup()
    expect(element.textContent).not.toContain("Actual identity")
    expect(
      element.querySelector(
        "app-admin-shell, .status-header, header .brand-mark, header .session-controls, .session-avatar, #admin-language"
      )
    ).toBeNull()
    expect(element.textContent).not.toContain("The Real Maids")
    expect(element.textContent).not.toContain("Sistema seguro y activo")
    expect(element.textContent).not.toContain("identity@example.test")
    expect(element.querySelector('ng-icon[name="lucideLogOut"]')).toBeNull()
    const catalogSection = element.querySelector(
      'app-catalog-frame.users-catalog > section[aria-labelledby="users-title"]'
    )!
    expect(catalogSection).not.toBeNull()
    const catalogHeader = catalogSection.querySelector(":scope > header")!
    expect(Array.from(element.querySelectorAll("header"))).toEqual([catalogHeader])
    expect(catalogHeader.querySelector("h1#users-title")?.textContent?.trim()).toBe(
      "Catálogo de Usuarios del Sistema"
    )
    expect(element.querySelector("app-admin-sidebar")).toBeNull()
    expect(element.textContent).toContain("48")
    expect(element.textContent).toContain("900 activos · 300 inactivos")
    expect(element.querySelector(".users-catalog")?.textContent).not.toContain(
      "informados por el servidor"
    )
    expect(element.textContent).not.toContain("CORE BACKOFFICE")
    expect(element.textContent).toContain("Gestiona estados, roles")
    expect(element.textContent).toContain("Total global del servidor")
    expect(element.textContent).not.toContain("3 Móviles")
    expect(element.textContent).toContain("Sesiones vigentes")
    expect(element.querySelector("[data-sessions-tab]")?.textContent).toContain("vigentes")
    expect(element.textContent).not.toMatch(/demostración|simulad/i)
    const catalog = element.querySelector(".users-catalog")!
    const accessibleCopy = Array.from(
      catalog.querySelectorAll("[aria-label], [title], caption, [id$='-help']")
    )
      .map(
        node =>
          `${node.textContent} ${node.getAttribute("aria-label") ?? ""} ${node.getAttribute("title") ?? ""}`
      )
      .join(" ")
    expect(`${catalog.textContent} ${accessibleCopy}`).not.toMatch(
      /demo|demostración|en memoria|fictici|sin backend|no implementad|RF02|HU02|P03|M02/i
    )
    expect(element.querySelector("#credentials-help")).toBeNull()
    const credentials = element.querySelectorAll<HTMLButtonElement>(
      'button[aria-describedby="credentials-help"]'
    )
    expect(credentials).toHaveLength(0)
    expect(element.querySelector('ng-icon[name="lucideKeyRound"]')).toBeNull()
    expect(element.textContent).not.toContain("Super Administrador")
    const tabs = element.querySelectorAll<HTMLButtonElement>("[data-future-tab]")
    expect(tabs).toHaveLength(0)
    expect(element.querySelector<HTMLButtonElement>("[data-audit-tab]")?.disabled).toBe(false)
    expect(element.querySelector("#future-tabs-help")).toBeNull()
    expect(element.textContent).toContain("Nunca accedió")
  })

  it("uses product-facing success toasts only after successful user operation callbacks", async () => {
    const { page, fixture, element } = await setup()
    const success = vi.spyOn(TestBed.inject(HotToastService), "success")
    const open = vi
      .spyOn(TestBed.inject(HlmDialogService), "open")
      .mockReturnValue(undefined as never)
    page.editUser()
    const saved = open.mock.calls.at(-1)![1]!.context as { onSaved: () => void }
    expect(success).not.toHaveBeenCalled()
    saved.onSaved()
    fixture.detectChanges()
    expect(success).toHaveBeenCalledExactlyOnceWith("Usuario guardado")
    page.deleteUser(page.visibleUsers()[0])
    const deleted = open.mock.calls.at(-1)![1]!.context as { onDeleted: () => void }
    expect(success).toHaveBeenCalledTimes(1)
    deleted.onDeleted()
    fixture.detectChanges()
    expect(success).toHaveBeenCalledTimes(2)
    expect(success).toHaveBeenLastCalledWith("Usuario Carlos Mendoza eliminado")
    expect(element.querySelector(".users-catalog")?.textContent).not.toMatch(
      /demo|demostración|en memoria|fictici/i
    )
  })

  it("pairs decorative reference tones with actual roles and explicit status labels on desktop and mobile", async () => {
    const { element } = await setup()
    const rows = Array.from(element.querySelectorAll("tbody tr")).slice(0, 5)
    expect(
      rows.map(row => row.querySelector("[data-avatar-tone]")?.getAttribute("data-avatar-tone"))
    ).toEqual(["navy", "coral", "green", "amber", "neutral"])
    expect(
      rows.map(row => row.querySelector("[data-role-tone]")?.getAttribute("data-role-tone"))
    ).toEqual(["purple", "blue", "green", "amber", "green"])
    for (const surface of [
      element.querySelector("tbody")!,
      element.querySelector('ul[aria-label="Usuarios"]')!
    ]) {
      expect(surface.querySelectorAll('[data-status="active"]')).toHaveLength(9)
      expect(surface.querySelector('[data-status="active"]')?.textContent).toContain("Activo")
      expect(surface.querySelector('[data-status="inactive"]')?.textContent).toContain("Inactivo")
      expect(surface.querySelectorAll("[data-role-tone]")).toHaveLength(10)
    }
    expect(element.querySelectorAll(".kpi-tile")).toHaveLength(4)
    expect(element.querySelector("#new-user")?.classList.contains("catalog-action-with-plus")).toBe(
      true
    )
    expect(
      element.querySelector('#new-user ng-icon[name="lucidePlus"]')?.getAttribute("aria-hidden")
    ).toBe("true")
  })

  it("keeps fallback tones deterministic and independent of record IDs and catalog ordering", async () => {
    const { page, roles } = await setup()
    const presentation = page
    const sample = {
      ...page.visibleUsers()[0],
      name: "Nueva Persona",
      email: "new@example.test",
      id: 900
    }
    const avatar = presentation.avatarTone(sample)
    expect(["navy", "coral", "green", "amber", "neutral"]).toContain(avatar)
    expect(presentation.avatarTone({ ...sample, id: 901 })).toBe(avatar)
    const result = await flush(
      firstValueFrom(roles.createRole({ name: "Rol dinámico", description: "", isActive: true }))
    )
    expect(result.success).toBe(true)
    const role = roles.roles().find(item => item.name === "Rol dinámico")!
    const assigned = { ...sample, roleId: role.id }
    const tone = presentation.roleTone(assigned)
    expect(["purple", "blue", "green", "amber"]).toContain(tone)
    const other = await flush(
      firstValueFrom(roles.createRole({ name: role.name, description: "Otro", isActive: true }))
    )
    expect(other.success).toBe(true)
    expect(presentation.roleTone({ ...assigned, roleId: roles.roles().at(-1)!.id })).toBe(tone)
    expect(presentation.roleTone({ ...assigned, roleId: -1 })).toBe("neutral")
  })

  // Inspect authored tokens: jsdom does not measure rendered OKLCH contrast or hover.
  it.each([":root", ":root.dark"])(
    "defines global navy primary with readable foreground and gold accent in %s",
    selector => {
      const globalCss = readFileSync("src/styles.css", "utf8")
      const block = globalCss.split(`${selector} {`)[1]?.split("}")[0] ?? ""
      expect(block).toMatch(/--primary:\s*var\(--navy\);/)
      expect(block).toMatch(/--primary-foreground:\s*var\(--paper\);/)
      expect(block).toMatch(/--accent:\s*var\(--gold\);/)
      expect(block).toMatch(/--accent-foreground:\s*var\(--navy-deep\);/)
    }
  )

  it("styles only opted-in catalog plus icons with the global gold accent", () => {
    const globalCss = readFileSync("src/styles.css", "utf8")
    expect(globalCss).toMatch(
      /\.catalog-action-with-plus\s*>\s*ng-icon\s*\{\s*color:\s*var\(--gold\);/
    )
  })

  it("centralizes enabled default action hover without changing outline or destructive variants", () => {
    const globalCss = readFileSync("src/styles.css", "utf8")
    expect(globalCss).toMatch(
      /@layer utilities\s*\{\s*\[data-slot="button"\]\.bg-primary:hover:not\(\[data-disabled\]\)\s*\{\s*background-color:\s*var\(--navy-deep\);/
    )
    expect(globalCss).not.toMatch(
      /\[data-slot="button"\][^{]*\.(?:bg-destructive|bg-background)[^{]*\{/
    )
  })

  it("inherits global primary without feature CTA overrides and keeps coral tabs independent", async () => {
    const { element } = await setup()
    const hostScope = element.getAttributeNames().find(name => name.startsWith("_nghost-"))!
    const css = Array.from(document.querySelectorAll("style"))
      .map(style => style.textContent ?? "")
      .find(text => text.includes(`[${hostScope}]`))!
    expect(css).not.toMatch(/--primary(?:-foreground)?:/)
    expect(css).not.toMatch(/\[hlmBtn\].*\.bg-primary.*:hover/)
    expect(css).toMatch(/--users-tab-accent:\s*var\(--coral\)/)
    expect(css).toContain("3px solid var(--users-tab-accent)")
    expect(css).toContain("--users-pink-soft")
    expect(element.querySelector("#new-user")?.classList.contains("bg-primary")).toBe(true)
    expect(element.querySelector("#new-user")?.classList.contains("text-primary-foreground")).toBe(
      true
    )
    expect(element.querySelector("#new-user")?.classList.contains("focus-visible:ring-3")).toBe(
      true
    )
  })

  it("queries server pages and filters without a fixed collection read", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: "http://localhost:8080" }
      ]
    })
    TestBed.overrideProvider(USER_REPOSITORY, {
      useFactory: () => TestBed.inject(UserRepositoryImpl)
    })
    const http = TestBed.inject(HttpTestingController)
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    const response = (page: number, size: number, total: number, first = page * size + 1) => ({
      contenido: Array.from(
        { length: Math.min(size, Math.max(0, total - page * size)) },
        (_, index) => ({
          idUsuario: first + index,
          nombre: `Server user ${first + index}`,
          correo: `server${first + index}@example.test`,
          idRol: 1,
          idioma: "es",
          activo: true,
          ultimoAcceso: null,
          fechaCreacion: "2026-01-01T00:00:00Z",
          fechaActualizacion: "2026-01-01T00:00:00Z"
        })
      ),
      pagina: page,
      tamanio: size,
      totalElementos: total,
      totalPaginas: Math.ceil(total / size)
    })
    const request = (limit = 10) =>
      http.expectOne(
        req =>
          req.url === "http://localhost:8080/api/usuarios" &&
          req.params.get("tamanio") === String(limit)
      )
    http
      .expectOne("http://localhost:8080/api/usuarios/estadisticas")
      .flush({ total: 1200, activos: 900, inactivos: 300 })
    http.expectNone(
      req => req.params.get("tamanio") === "500" || req.params.get("tamanio") === "1000"
    )
    request().flush(response(0, 10, 21, 901))
    await flush(fixture.whenStable())
    fixture.detectChanges()
    const page = fixture.componentInstance
    const element = fixture.nativeElement as HTMLElement
    expect(page.users).not.toHaveProperty("users")
    expect(page.visibleUsers().map(user => user.id)).toEqual(
      Array.from({ length: 10 }, (_, index) => 901 + index)
    )
    expect(page.pageCount()).toBe(3)
    const write = firstValueFrom(page.users.updateUserStatusById(901, false))
    const statusWrite = http.expectOne("http://localhost:8080/api/usuarios/901/estado")
    expect(statusWrite.request.method).toBe("PATCH")
    statusWrite.flush({ ...response(0, 10, 21, 901).contenido[0], activo: false })
    expect((await write).success).toBe(true)
    fixture.detectChanges()
    http.expectNone(
      req => req.params.get("tamanio") === "500" || req.params.get("tamanio") === "1000"
    )
    request().flush(response(0, 10, 21, 901))
    http
      .expectOne("http://localhost:8080/api/usuarios/estadisticas")
      .flush({ total: 1200, activos: 899, inactivos: 301 })
    expect(page.users.mutationRevision()).toBe(1)
    page.goToPage(3)
    const third = request()
    expect(third.request.params.get("pagina")).toBe("2")
    third.flush(response(2, 5, 21))
    fixture.detectChanges()
    expect(page.rangeStart()).toBe(11)
    expect(page.rangeEnd()).toBe(15)
    expect(page.pageCount()).toBe(5)
    expect(page.currentPage()).toBe(3)
    expect(page.list.query()).toEqual({ offset: 10, limit: 5 })
    page.goToPage(4)
    const next = request(5)
    expect(next.request.params.get("pagina")).toBe("3")
    next.flush(response(3, 5, 21))
    fixture.detectChanges()
    expect(page.rangeStart()).toBe(16)
    expect(page.rangeEnd()).toBe(20)
    page.goToPage(3)
    const back = request(5)
    expect(back.request.params.get("pagina")).toBe("2")
    back.flush(response(2, 5, 21))
    expect(page.list.query()).toEqual({ offset: 10, limit: 5 })
    page.setSearch("Server")
    await vi.advanceTimersByTimeAsync(100)
    page.setSearch("SERVER12@")
    await vi.advanceTimersByTimeAsync(249)
    http.expectNone(req => req.params.has("busqueda"))
    await vi.advanceTimersByTimeAsync(1)
    const search = request()
    expect(search.request.params.get("busqueda")).toBe("SERVER12@")
    expect(search.request.params.get("pagina")).toBe("0")
    page.setRoleFilter("0")
    expect(search.cancelled).toBe(true)
    const role = request()
    expect(role.request.params.get("idRol")).toBe("0")
    page.setStatusFilter("inactive")
    expect(role.cancelled).toBe(true)
    const inactive = request()
    expect(inactive.request.params.get("activo")).toBe("false")
    expect(inactive.request.params.get("pagina")).toBe("0")
    inactive.flush(response(0, 5, 1, 800))
    fixture.detectChanges()
    // Do not reapply local filters: these server records remain authoritative.
    expect(page.visibleUsers().map(user => user.id)).toEqual([800])
    expect(element.textContent).toContain("de 1 usuarios")
    await vi.advanceTimersByTimeAsync(120000) // Expired initial page must be fetched again.
    page.clearFilters()
    const reset = request()
    expect(reset.request.params.keys().sort()).toEqual(["pagina", "tamanio"])
    fixture.destroy()
    expect(reset.cancelled).toBe(true)
    http.verify()
  })

  it("requests only filtered ten-row server pages without a fixed catalog method", async () => {
    expect(TestBed.inject(USER_REPOSITORY)).not.toHaveProperty("getUsers")
    const listing = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage")
    const { page, roles, fixture } = await setup()
    expect(page.pageSize).toBe(10)
    expect(page.visibleUsers()).toHaveLength(10)
    page.goToPage(4)
    await flush(fixture.whenStable())
    expect(page.rangeStart()).toBe(31)
    page.setSearch(" CARLOS ")
    expect(page.currentPage()).toBe(1)
    await flush(fixture.whenStable())
    expect(page.visibleUsers().map(user => user.name)).toEqual(["Carlos Mendoza"])
    expect(listing).toHaveBeenLastCalledWith({ offset: 0, limit: 10, search: "CARLOS" })
    page.setSearch("persona.48@")
    await flush(fixture.whenStable())
    expect(page.visibleUsers()).toHaveLength(1)
    page.clearFilters()
    await flush(fixture.whenStable())
    page.goToPage(8)
    page.setRoleFilter(String(roles.roles()[2].id))
    expect(page.currentPage()).toBe(1)
    await flush(fixture.whenStable())
    expect(page.visibleUsers().every(user => user.roleId === roles.roles()[2].id)).toBe(true)
    page.goToPage(2)
    page.setStatusFilter("inactive")
    expect(page.currentPage()).toBe(1)
    await flush(fixture.whenStable())
    expect(page.visibleUsers().every(user => !user.isActive)).toBe(true)
    page.clearFilters()
    await flush(fixture.whenStable())
    expect(page.visibleUsers()).toHaveLength(10)
    expect(listing.mock.calls.length).toBeGreaterThan(1)
  })

  it("keeps server empty-result copy independent of the shared catalog", async () => {
    const { page, fixture, element } = await setup()
    page.retry()
    await flush(fixture.whenStable())
    page.setSearch("no-such-user")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(element.querySelector("[data-incomplete-catalog]")).toBeNull()
    expect(element.textContent).toContain("Sin resultados")
    expect(element.textContent).not.toMatch(
      /Catálogo incompleto|Sin resultados entre los usuarios cargados/
    )
    expect(element.textContent).not.toContain("Aún no hay usuarios")
  })

  it("keeps statistics loading/error unverified with independent retry and caller cancellation", async () => {
    const repository = TestBed.inject(USER_REPOSITORY)
    const read = new Subject<Result<UserStatistics, UserError>>()
    const statistics = vi.spyOn(repository, "getUserStatistics").mockReturnValueOnce(read)
    const listing = vi.spyOn(repository, "getUsersPage")
    const { page, fixture, element } = await setup()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("—")
    expect(element.textContent).toContain("Cargando estadísticas")
    expect(page.visibleUsers()).toHaveLength(10)
    read.next(Result.failure(new UserError("FORBIDDEN")))
    read.complete()
    fixture.detectChanges()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("—")
    expect(page.loadError()).toBe(false)
    expect(page.list.error()).toBeUndefined()
    const retry = Array.from(element.querySelectorAll<HTMLButtonElement>("button")).find(button =>
      button.textContent?.includes("Reintentar estadísticas")
    )!
    retry.click()
    fixture.detectChanges()
    expect(statistics).toHaveBeenCalledTimes(2)
    expect(listing).toHaveBeenCalledOnce()
    expect(page.statistics.loaded()).toBe(true)
    const late = new Subject<Result<UserStatistics, UserError>>()
    statistics.mockReturnValueOnce(late)
    page.retryStatistics()
    fixture.detectChanges()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("1200")
    expect(element.textContent).toContain("Actualizando estadísticas")
    fixture.destroy()
    expect(late.observed).toBe(false)
    expect(page.statistics.loading()).toBe(false)
    expect(page.statistics.refreshing()).toBe(false)
    expect(page.statistics.loaded()).toBe(true)
  })

  it("retains verified statistics and stale feedback through failed refresh and retry without blanking rows", async () => {
    const { page, fixture, element } = await setup()
    const read = new Subject<Result<UserStatistics, UserError>>()
    const statistics = vi
      .spyOn(TestBed.inject(USER_REPOSITORY), "getUserStatistics")
      .mockReturnValueOnce(read)
    page.retryStatistics()
    fixture.detectChanges()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("1200")
    expect(element.textContent).toContain("900 activos · 300 inactivos")
    expect(element.textContent).toContain("Actualizando estadísticas")
    expect(page.visibleUsers()).toHaveLength(10)
    read.next(Result.failure(new UserError("NETWORK")))
    fixture.detectChanges()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("1200")
    expect(element.textContent).toContain("Las estadísticas pueden estar desactualizadas")
    expect(element.textContent).not.toContain("Actualizando estadísticas")
    expect(page.list.error()).toBeUndefined()
    expect(page.visibleUsers()).toHaveLength(10)
    statistics.mockReturnValueOnce(of(Result.success({ total: 0, active: 0, inactive: 0 })))
    Array.from(element.querySelectorAll<HTMLButtonElement>("button"))
      .find(button => button.textContent?.includes("Reintentar estadísticas"))!
      .click()
    fixture.detectChanges()
    expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("0")
    expect(element.textContent).toContain("0 activos · 0 inactivos")
    expect(element.textContent).not.toContain("Las estadísticas pueden estar desactualizadas")
    expect(statistics).toHaveBeenCalledTimes(2)
  })

  it("reuses root statistics on fresh page return and shows stale counts on expired return without polling", async () => {
    const statistics = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUserStatistics")
    const first = await setup()
    first.fixture.destroy()
    const second = await setup()
    expect(statistics).toHaveBeenCalledOnce()
    second.fixture.destroy()
    await vi.advanceTimersByTimeAsync(120000)
    expect(statistics).toHaveBeenCalledOnce()
    const pending = new Subject<Result<UserStatistics, UserError>>()
    statistics.mockReturnValueOnce(pending)
    const third = await setup()
    expect(statistics).toHaveBeenCalledTimes(2)
    expect(third.element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("1200")
    expect(third.element.textContent).toContain("Actualizando estadísticas")
    expect(third.page.visibleUsers()).toHaveLength(10)
    third.fixture.destroy()
    expect(pending.observed).toBe(false)
    expect(third.page.statistics.refreshing()).toBe(false)
  })

  it("uses global account statistics independently of catalog, list filters and pages", async () => {
    const { page, fixture, element } = await setup()
    const active = 900
    expect(page.statistics.result()?.total).toBe(1200)
    expect(page.activeCount()).toBe(active)
    page.setStatusFilter("inactive")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(page.activeCount()).toBe(active)
    expect(element.querySelector("[data-incomplete-catalog]")).toBeNull()
    expect(element.textContent).toContain(`${active} activos`)
    expect(element.textContent).toContain("300 inactivos")
    expect(page.rangeEnd()).toBe(Math.min(10, page.visibleUsers().length))
  })

  it("connects bounded shared navigation to server pages and filter resets", async () => {
    const { page, fixture, element } = await setup()
    const nav = () =>
      element.querySelector('app-table-pagination nav[aria-label="Paginación de usuarios"]')!
    const select = async (number: number) => {
      nav().querySelector<HTMLButtonElement>(`button[aria-label="Página ${number}"]`)!.click()
      await flush(fixture.whenStable())
      fixture.detectChanges()
    }
    expect(nav()).not.toBeNull()
    expect(
      nav().querySelectorAll(
        'button[aria-label^="Página "]:not([aria-label="Página anterior"]):not([aria-label="Página siguiente"])'
      )
    ).toHaveLength(5)
    await select(5)
    expect(page.currentPage()).toBe(5)
    expect(page.visibleUsers()).toHaveLength(8)
    expect(nav().querySelector('button[aria-current="page"]')?.textContent?.trim()).toBe("5")
    nav().querySelector<HTMLButtonElement>('button[aria-label="Página anterior"]')!.click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(page.currentPage()).toBe(4)
    expect(page.visibleUsers()).toHaveLength(10)
    nav().querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!.click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(page.currentPage()).toBe(5)
    page.setSearch("persona.48@")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(page.currentPage()).toBe(1)
    expect(
      nav().querySelectorAll(
        'button[aria-label^="Página "]:not([aria-label="Página anterior"]):not([aria-label="Página siguiente"])'
      )
    ).toHaveLength(1)
    expect(
      nav().querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')?.disabled
    ).toBe(true)
  })

  it("clamps the current page when last-page users are deleted", async () => {
    const { page, users, fixture, element } = await setup()
    page.goToPage(5)
    await flush(fixture.whenStable())
    expect(page.visibleUsers()).toHaveLength(8)
    const listing = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage")
    for (const user of [...page.visibleUsers()])
      await flush(firstValueFrom(users.deleteUserById(user.id)))
    await flush(fixture.whenStable()) // The bounded last-page recovery is a second read.
    expect(listing.mock.calls.slice(-2).map(args => args[0].offset)).toEqual([40, 30])
    expect(page.currentPage()).toBe(4)
    expect(page.visibleUsers()).toHaveLength(10)
    // Later growth must not resurrect the previously invalid page 5.
    await flush(
      firstValueFrom(
        users.createUser({
          name: "New user",
          email: "new@example.test",
          password: "Password1",
          lang: page.visibleUsers()[0].lang,
          roleId: 1,
          isActive: true
        })
      )
    )
    expect(page.currentPage()).toBe(4)
    fixture.detectChanges()
    const nav = element.querySelector('nav[aria-label="Paginación de usuarios"]')!
    expect(nav.querySelector('button[aria-current="page"]')?.textContent?.trim()).toBe("4")
    expect(
      nav.querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')?.disabled
    ).toBe(false)
  })

  it("shows empty filtered results and offers a reset action", async () => {
    const { page, fixture, element } = await setup()
    page.setSearch("no-such-user")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(element.textContent).toContain("Sin resultados")
    const reset = element.querySelector<HTMLButtonElement>("[data-reset-filters]")!
    reset.click()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(page.visibleUsers()).toHaveLength(10)
    expect(page.users).not.toHaveProperty("users")
  })

  it.each(["create", "edit", "status", "delete", "partial"] as const)(
    "refreshes listing and global statistics after %s without a catalog reread or write replay",
    async operation => {
      const { page, users, fixture, element } = await setup()
      page.setSearch("persona")
      await flush(fixture.whenStable())
      const repository = TestBed.inject(USER_REPOSITORY)
      const statistics = vi
        .spyOn(repository, "getUserStatistics")
        .mockReturnValueOnce(of(Result.success({ total: 1201, active: 901, inactive: 300 })))
      const listing = vi
        .spyOn(repository, "getUsersPage")
        .mockReturnValueOnce(of(Result.failure(new UserError("FORBIDDEN"))))
      const user = page.visibleUsers()[0]
      const input = {
        name: user.name,
        email: user.email,
        password: "Password1",
        lang: user.lang,
        roleId: user.roleId,
        isActive: user.isActive
      }
      const method =
        operation === "create"
          ? "createUser"
          : operation === "delete"
            ? "deleteUserById"
            : operation === "status"
              ? "updateUserStatusById"
              : "updateUserById"
      const write = vi
        .spyOn(repository, method)
        .mockReturnValue(
          of(
            operation === "partial"
              ? Result.failure(new UserError("PARTIAL_UPDATE"))
              : Result.success(user)
          ) as never
        )
      const result = await firstValueFrom<Result<User | void, UserError>>(
        operation === "create"
          ? users.createUser(input)
          : operation === "delete"
            ? users.deleteUserById(user.id)
            : operation === "status"
              ? users.updateUserStatusById(user.id, false)
              : users.updateUserById(user.id, input)
      )
      await flush(fixture.whenStable())
      fixture.detectChanges()
      expect(result.success).toBe(operation !== "partial")
      if (!result.success) expect(result.error.code).toBe("PARTIAL_UPDATE")
      expect(write).toHaveBeenCalledOnce()
      expect(statistics).toHaveBeenCalledExactlyOnceWith()
      expect(page.statistics.result()?.total).toBe(1201)
      expect(element.querySelector("[data-user-metric]")?.textContent?.trim()).toBe("1201")
      expect(listing).toHaveBeenCalledExactlyOnceWith({ offset: 0, limit: 10, search: "persona" })
      expect(users.error()?.code).toBe(operation === "partial" ? "PARTIAL_UPDATE" : undefined)
      expect(page.list.error()?.code).toBe("FORBIDDEN")
      expect(element.textContent).not.toContain("No pudimos cargar los roles")
      expect(element.querySelector("[data-list-error]")).not.toBeNull()
      expect(element.querySelector("tbody")).not.toBeNull()
      expect(element.textContent).toContain("pueden estar desactualizados")
      const retry = element.querySelector<HTMLButtonElement>("[data-retry-list]")!
      retry.click()
      await flush(fixture.whenStable())
      fixture.detectChanges()
      expect(listing).toHaveBeenCalledTimes(2)
      expect(listing).toHaveBeenLastCalledWith({ offset: 0, limit: 10, search: "persona" })
      expect(write).toHaveBeenCalledOnce()
      expect(element.querySelector("tbody")).not.toBeNull()
      expect(element.textContent).not.toContain("No pudimos cargar los roles")
      page.retry()
      await flush(fixture.whenStable())
      fixture.detectChanges()
      expect(listing).toHaveBeenCalledTimes(2)
      expect(element.textContent).not.toContain("No pudimos cargar")
    }
  )

  it("does not start a listing refresh after its owning page is destroyed", async () => {
    const { page, users, fixture } = await setup()
    const listing = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUsersPage")
    const statistics = vi.spyOn(TestBed.inject(USER_REPOSITORY), "getUserStatistics")
    const pending = new Subject<Result<User, UserError>>()
    vi.spyOn(TestBed.inject(USER_REPOSITORY), "updateUserStatusById").mockReturnValue(pending)
    const user = page.visibleUsers()[0]
    const subscription = users.updateUserStatusById(1, false).subscribe()
    fixture.destroy()
    pending.next(Result.success(user))
    pending.complete()
    await vi.advanceTimersByTimeAsync(750)
    expect(listing).not.toHaveBeenCalled()
    expect(statistics).not.toHaveBeenCalled()
    expect(page.list.loading()).toBe(false)
    subscription.unsubscribe()
  })

  it("displays query failure with retry and a loading state", async () => {
    const roles = TestBed.inject(RolesStore)
    const load = vi.spyOn(roles, "loadRoles")
    load.mockReturnValueOnce(of(Result.failure(new RoleError("UNEXPECTED"))))
    const fixture = TestBed.createComponent(UsersPage)
    fixture.detectChanges()
    await flush(fixture.whenStable())
    fixture.detectChanges()
    const element = fixture.nativeElement as HTMLElement
    expect(element.textContent).toContain("No pudimos cargar")
    const retry = element.querySelector<HTMLButtonElement>("[data-retry]")!
    retry.click()
    fixture.detectChanges()
    expect(element.textContent).toContain("Cargando roles")
    await flush(fixture.whenStable())
    fixture.detectChanges()
    expect(element.textContent).toContain("Carlos Mendoza")
    expect(load).toHaveBeenCalledTimes(2)
  })

  /**
   * T6a/S1 — the page's own copy is application-owned, so the `/admin` locale scope decides its
   * language. Nothing else moves: records, ids and dates stay literal, the read/paging contract and
   * the pending/error states are the same, and a confirmed language change re-renders this page
   * without remounting it.
   */
  describe("UsersPage in the English locale", () => {
    const locale = signal<"es" | "en">("en")
    beforeEach(() => {
      locale.set("en")
      TestBed.configureTestingModule({
        providers: [...provideLocaleScope(() => () => locale())]
      })
    })

    it("renders the IAM shell, KPIs and user catalog copy in English", async () => {
      const { element } = await setup()
      expect(element.querySelector("nav")?.getAttribute("aria-label")).toBe(
        "Administration sections"
      )
      const tabs = Array.from(
        element.querySelectorAll(
          "nav [data-users-tab], nav [data-sessions-tab], nav [data-rbac-tab], nav [data-audit-tab]"
        )
      ).map(node => node.textContent?.replace(/\s+/g, " ").trim())
      expect(tabs).toEqual([
        "User administration 1200",
        "Active sessions 26 current",
        "Roles and RBAC matrix",
        "Audit viewer"
      ])
      expect(element.querySelector("section.catalog-metrics")?.getAttribute("aria-label")).toBe(
        "Catalog summary"
      )
      const text = element.textContent!
      for (const copy of [
        "Users",
        "900 active · 300 inactive",
        "Active sessions",
        "Global server total",
        "Defined roles",
        "Supervisión",
        "Audit records",
        "Global server total, independent of filters",
        "System user catalog",
        "Manage user statuses, roles and profiles.",
        "Search name or email",
        "All roles",
        "All",
        "Active",
        "Inactive",
        "New user",
        "User catalog: profiles, roles, links, status and last access in UTC.",
        "Showing 1 to 10 of 48 filtered users",
        "Never signed in"
      ]) {
        expect(text).toContain(copy)
      }
      expect(
        Array.from(element.querySelectorAll("thead th")).map(node => node.textContent?.trim())
      ).toEqual([
        "ID / User",
        "Email",
        "Assigned role",
        "Language",
        "Last access · UTC",
        "Status",
        "Actions"
      ])
      expect(element.querySelector("tbody")?.textContent).toContain("ES · Spanish")
      expect(element.querySelector("tbody")?.textContent).toContain("EN · English")
      const row = element.querySelector("tbody tr")!
      for (const action of ["Edit user", "Deactivate user", "Delete user"]) {
        expect(row.querySelector(`button[aria-label="${action} Carlos Mendoza"]`)).not.toBeNull()
      }
      expect(row.querySelector('button[title="Deactivate user"]')).not.toBeNull()
      const mobile = element.querySelector('ul[aria-label="Users"]')!
      expect(mobile).not.toBeNull()
      expect(
        Array.from(mobile.querySelectorAll("li:first-child dl dt")).map(node =>
          node.textContent?.trim()
        )
      ).toEqual(["Email", "Role", "Language", "Access UTC"])
      expect(mobile.textContent).toContain("Spanish")
      expect(element.querySelector("app-table-pagination nav")?.getAttribute("aria-label")).toBe(
        "User pagination"
      )
      expect(element.textContent).not.toMatch(
        /Catálogo de Usuarios del Sistema|Mostrando|Nunca accedió|Paginación de usuarios/
      )
    })

    it("keeps supplied records, identifiers and dates literal in the English locale", async () => {
      const { element, page } = await setup()
      const row = element.querySelector("tbody tr")!
      const first = page.visibleUsers()[0]
      expect(row.textContent).toContain(first.name)
      expect(row.textContent).toContain(first.email)
      expect(row.textContent).toContain(`#USR-${first.id}`)
      expect(row.textContent).toContain("Administración")
      expect(row.querySelector("td:nth-child(5)")?.textContent).toContain("01/09/2026 19:00")
    })

    it("follows a confirmed language change without remounting the page", async () => {
      const { element, fixture } = await setup()
      expect(element.querySelector("nav")?.getAttribute("aria-label")).toBe(
        "Administration sections"
      )
      locale.set("es")
      fixture.detectChanges()
      expect(element.querySelector("nav")?.getAttribute("aria-label")).toBe(
        "Secciones de administración"
      )
      expect(element.textContent).toContain("Catálogo de Usuarios del Sistema")
      locale.set("en")
      fixture.detectChanges()
      expect(element.textContent).toContain("System user catalog")
    })

    it("renders the page-owned read failures and retries in English", async () => {
      const repository = TestBed.inject(USER_REPOSITORY)
      vi.spyOn(repository, "getUsersPage").mockReturnValue(
        of(Result.failure(new UserError("FORBIDDEN")))
      )
      vi.spyOn(repository, "getUserStatistics").mockReturnValue(
        of(Result.failure(new UserError("FORBIDDEN")))
      )
      vi.spyOn(TestBed.inject(USER_SESSION_REPOSITORY), "getSessionCount").mockReturnValue(
        of(Result.failure(new UserSessionError("FORBIDDEN")))
      )
      const { element } = await setup()
      expect(element.textContent).toContain("You do not have permission to view users.")
      expect(element.querySelector("[data-list-error]")?.textContent).toContain(
        "We could not load the users for this filter"
      )
      expect(element.querySelector("[data-list-error]")?.textContent).toContain(
        "Retry the query to continue."
      )
      const labels = Array.from(element.querySelectorAll("button")).map(node =>
        node.textContent?.trim()
      )
      for (const label of ["Retry statistics", "Retry session total", "Retry listing"]) {
        expect(labels).toContain(label)
      }
      expect(element.textContent).not.toContain("No tienes permiso")
    })

    it("emits the page-owned confirmed toasts in English", async () => {
      const { page } = await setup()
      const success = vi.spyOn(TestBed.inject(HotToastService), "success")
      const open = vi
        .spyOn(TestBed.inject(HlmDialogService), "open")
        .mockReturnValue(undefined as never)
      const user = page.visibleUsers()[0]
      page.deleteUser(user)
      const deleted = open.mock.calls.at(-1)![1]!.context as { onDeleted: () => void }
      deleted.onDeleted()
      expect(success).toHaveBeenLastCalledWith(`User ${user.name} deleted`)
      page.changeUserStatus(user)
      const changed = open.mock.calls.at(-1)![1]!.context as { onChanged: () => void }
      changed.onChanged()
      expect(success).toHaveBeenLastCalledWith(`User ${user.name} deactivated`)
      page.changeUserStatus(page.visibleUsers().find(item => !item.isActive)!)
      const activated = open.mock.calls.at(-1)![1]!.context as { onChanged: () => void }
      activated.onChanged()
      expect(success).toHaveBeenLastCalledWith(
        `User ${page.visibleUsers().find(item => !item.isActive)!.name} activated`
      )
    })

    it("resolves the editor toast in English and keeps the returned customer reference literal", async () => {
      const { page } = await setup()
      const success = vi.spyOn(TestBed.inject(HotToastService), "success")
      const open = vi
        .spyOn(TestBed.inject(HlmDialogService), "open")
        .mockReturnValue(undefined as never)
      page.editUser()
      const saved = open.mock.calls.at(-1)![1]!.context as {
        onSaved: (saved?: UserSavedEvent) => void
      }
      saved.onSaved({ created: false, customerCreated: false, customerId: null })
      expect(success).toHaveBeenLastCalledWith("User saved")
      saved.onSaved({ created: true, customerCreated: true, customerId: null })
      expect(success).toHaveBeenLastCalledWith("User and customer created")
      saved.onSaved({ created: true, customerCreated: true, customerId: 12 })
      expect(success).toHaveBeenLastCalledWith("User and customer created · Customer #12")
      expect(success).not.toHaveBeenCalledWith("Usuario guardado")
    })

    it("hands its reactive locale to the three root dialogs it opens", async () => {
      const { page } = await setup()
      const open = vi
        .spyOn(TestBed.inject(HlmDialogService), "open")
        .mockReturnValue(undefined as never)
      const user = page.visibleUsers()[0]
      page.editUser()
      expect((open.mock.calls.at(-1)![1]!.context as { locale?: () => string }).locale?.()).toBe(
        "en"
      )
      page.changeUserStatus(user)
      expect((open.mock.calls.at(-1)![1]!.context as { locale?: () => string }).locale?.()).toBe(
        "en"
      )
      page.deleteUser(user)
      expect((open.mock.calls.at(-1)![1]!.context as { locale?: () => string }).locale?.()).toBe(
        "en"
      )
    })
  })
})
