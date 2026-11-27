// Fail closed until an explicitly approved HTTPS API origin is configured.
// `turnstileSiteKey` is the PUBLIC Turnstile site key of the quote form (never the secret). It
// stays null, so the public quote form reports that verification is unavailable instead of
// pretending to accept requests. `scripts/generate-env.mjs` does not emit this key yet, so a
// build:vercel run also leaves it unconfigured.
export const environment = {
  label: "Producción",
  production: true,
  apiUrl: null as string | null,
  turnstileSiteKey: null as string | null
} as const
