export type AuthErrorCode =
  | "INVALID_CREDENTIALS"
  | "UNEXPECTED"
  | "NETWORK"
  | "INVALID_RESPONSE"
  | "UNCONFIGURED"
  | "CANCELLED"
  | "INVALID_ACCESS"
  | "INVALID_REFRESH"
  | "INVALID_PROFILE"
  | "STORAGE"
  | "COORDINATION"
  | "FORBIDDEN"
  /** The backend rejected the own password change (wrong current password or a business rule). */
  | "INVALID_PASSWORD_CHANGE"
  /**
   * The requested language is not one of the two documented wire values, or the backend refused it:
   * nothing was applied and the published locale stays as it was.
   */
  | "INVALID_LANGUAGE"
  /** A second own-preference write was submitted while the first one is still in flight. */
  | "CONFLICT"

export class AuthError extends Error {
  constructor(public readonly code: AuthErrorCode) {
    // Never include server bodies, credentials or transport details in user-facing errors.
    super(code === "INVALID_CREDENTIALS" ? "Invalid credentials" : "Authentication unavailable")
    this.name = "AuthError"
  }
}
