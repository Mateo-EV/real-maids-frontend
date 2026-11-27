import { writeFileSync } from "node:fs"

const apiUrl = process.env.API_URL

if (!apiUrl) {
  throw new Error("Falta la variable API_URL")
}

// Public Cloudflare Turnstile site key of the quote form. It is bundled with the app, so it is
// never a secret; the Turnstile secret is server-only configuration and is never read here.
// Absent or blank fails closed with null, which leaves the quote form unconfigured.
const turnstileSiteKey = process.env.PUBLIC_TURNSTILE_SITE_KEY?.trim() || null

const environment = {
  production: true,
  apiUrl,
  label: "Producción",
  turnstileSiteKey
}

writeFileSync(
  "src/environments/environment.production.ts",
  `export const environment = ${JSON.stringify(environment, null, 2)};\n`
)
