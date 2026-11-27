// Public build-time configuration; never put credentials here.
// `turnstileSiteKey` is the PUBLIC Turnstile site key used by the quote form; the secret stays on
// the server. It is intentionally empty here so the widget fails closed: set your own public test
// key in a local, uncommitted edit if you need to exercise the challenge (D6 keeps development
// values out of the repository).
export const environment = {
  label: "Desarrollo",
  production: false,
  apiUrl: "http://localhost:8080",
  turnstileSiteKey: "" as string
} as const
