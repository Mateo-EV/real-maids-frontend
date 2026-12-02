import { UserErrorCode } from "../../../domain/errors/user.error"
import {
  IamUserDialogsMessageKey,
  iamUserFieldErrorKey
} from "../../i18n/iam-user-dialogs.messages"

/**
 * What the editor reports only after a confirmed write, so the page can compose the feedback
 * without guessing from refreshed rows: `created` distinguishes an alta from an edición, and the
 * customer reference is the returned `idCliente` of a CLIENTE account creation.
 */
export interface UserSavedEvent {
  readonly created: boolean
  readonly customerCreated: boolean
  readonly customerId: number | null
}

/** A failure the user can only fix in one specific input of the editor. */
export interface UserFieldError {
  readonly field: "email"
  /** Copy key of the field failure; the editor resolves it in the locale it renders. */
  readonly key: IamUserDialogsMessageKey
}

/**
 * Field-specific failures carry a documented marker, so they render next to the input they belong
 * to instead of in the general alert. The email is shared and unique across `usuario` and
 * `cliente`; the backend 409 is the authority, this mapping only points at the copy that explains
 * it. The general write failures live in the same catalog (`iamUserWriteErrorKey`).
 */
export function userFieldError(code: UserErrorCode): UserFieldError | null {
  const key = iamUserFieldErrorKey(code)
  return key ? { field: "email", key } : null
}
