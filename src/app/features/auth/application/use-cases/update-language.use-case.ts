import { inject, Injectable } from "@angular/core"
import { Observable } from "rxjs"
import { Result } from "@/app/shared/utils/result"
import { AuthSession } from "../../domain/entities/auth-session.entity"
import { AuthError } from "../../domain/errors/auth.error"
import { AUTH_REPOSITORY, AuthRepository } from "../../domain/repositories/auth.repository"
import { UpdateLanguageParams } from "../../domain/params/update-language.params"

@Injectable({ providedIn: "root" })
export class UpdateLanguageUseCase {
  private readonly authRepository = inject<AuthRepository>(AUTH_REPOSITORY)

  execute(params: UpdateLanguageParams): Observable<Result<AuthSession, AuthError>> {
    return this.authRepository.updateLanguage(params)
  }
}
