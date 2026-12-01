import { TestBed } from "@angular/core/testing"
import { firstValueFrom, of, throwError } from "rxjs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Result } from "@/app/shared/utils/result"
import { AUTH_REPOSITORY } from "../../domain/repositories/auth.repository"
import { AuthSession } from "../../domain/entities/auth-session.entity"
import { AuthError } from "../../domain/errors/auth.error"
import { UpdateLanguageUseCase } from "./update-language.use-case"

describe("UpdateLanguageUseCase", () => {
  const updateLanguage = vi.fn()
  let useCase: UpdateLanguageUseCase

  beforeEach(() => {
    updateLanguage.mockReset()
    TestBed.configureTestingModule({
      providers: [{ provide: AUTH_REPOSITORY, useValue: { updateLanguage } }]
    })
    useCase = TestBed.inject(UpdateLanguageUseCase)
  })

  it("delegates the captured preference to the own-session contract", async () => {
    const session = AuthSession.create("Demo", "demo@example.test", "Cliente", 1000, 7, 4, "en", [])
    const result = Result.success(session)
    updateLanguage.mockReturnValue(of(result))
    const params = { language: "en" as const }

    expect(await firstValueFrom(useCase.execute(params))).toBe(result)
    expect(updateLanguage).toHaveBeenCalledOnce()
    expect(updateLanguage).toHaveBeenCalledWith(params)
  })

  it("leaves observable error handling to its consumer", async () => {
    const error = new Error("offline")
    updateLanguage.mockReturnValue(throwError(() => error))

    await expect(firstValueFrom(useCase.execute({ language: "es" }))).rejects.toBe(error)
  })

  it("never invents a result when the preference is refused", async () => {
    const failure = Result.failure(new AuthError("FORBIDDEN"))
    updateLanguage.mockReturnValue(of(failure))

    expect(await firstValueFrom(useCase.execute({ language: "en" }))).toBe(failure)
  })
})
