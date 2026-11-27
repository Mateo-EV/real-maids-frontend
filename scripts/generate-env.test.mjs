import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

/**
 * Regression coverage for the build-time environment generator used by `npm run build:vercel`.
 *
 * The script is exercised through its real command interface (`node scripts/generate-env.mjs`) in a
 * throwaway working directory, so the assertions cover the observable contract a build depends on:
 * exit status, stdout/stderr, the written module and the fact that only the caller's working
 * directory is touched. Every value below is an explicit synthetic fixture: never a real Turnstile
 * key, never the documented Cloudflare test keys that satisfy a challenge, and never a backend
 * secret.
 */
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url))
const GENERATOR = join(REPO_ROOT, "scripts", "generate-env.mjs")
const TRACKED_PRODUCTION_ENV = join(REPO_ROOT, "src", "environments", "environment.production.ts")

const OUTPUT_FILE = "environment.production.ts"
const MODULE_PREFIX = "export const environment = "
const MODULE_SUFFIX = ";\n"

const FIXTURE_API_URL = "https://api.fixture.invalid"
const FIXTURE_SITE_KEY = "fixture-public-site-key-not-a-turnstile-key"
const FIXTURE_BACKEND_SECRET = "fixture-backend-secret-must-never-be-emitted"
const STALE_SENTINEL = 'export const environment = { turnstileSiteKey: "stale" };\n'

function runGenerator(t, options = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "generate-env-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))

  const environmentDir = join(cwd, "src", "environments")
  mkdirSync(environmentDir, { recursive: true })
  if (options.sentinel !== undefined) {
    writeFileSync(join(environmentDir, OUTPUT_FILE), options.sentinel, "utf8")
  }

  const env = { ...process.env }
  delete env.API_URL
  delete env.PUBLIC_TURNSTILE_SITE_KEY
  delete env.TURNSTILE_SECRET_KEY
  if (options.apiUrl !== undefined) env.API_URL = options.apiUrl
  if (options.siteKey !== undefined) env.PUBLIC_TURNSTILE_SITE_KEY = options.siteKey
  if (options.secretKey !== undefined) env.TURNSTILE_SECRET_KEY = options.secretKey

  const result = spawnSync(process.execPath, [GENERATOR], { cwd, env, encoding: "utf8" })

  return {
    cwd,
    environmentDir,
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    spawnError: result.error,
    entries: () => readdirSync(environmentDir),
    read: () => readFileSync(join(environmentDir, OUTPUT_FILE), "utf8"),
    exists: () => {
      try {
        readFileSync(join(environmentDir, OUTPUT_FILE))
        return true
      } catch {
        return false
      }
    }
  }
}

function parseGeneratedEnvironment(source) {
  assert.ok(
    source.startsWith(MODULE_PREFIX),
    `generated module must keep its export shape, got: ${source.slice(0, 40)}`
  )
  assert.ok(
    source.endsWith(MODULE_SUFFIX),
    "generated module must keep its trailing terminator and final newline"
  )
  return JSON.parse(source.slice(MODULE_PREFIX.length, source.length - MODULE_SUFFIX.length))
}

test("writes the configured public site key beside the existing API configuration", t => {
  const run = runGenerator(t, {
    apiUrl: FIXTURE_API_URL,
    siteKey: FIXTURE_SITE_KEY,
    sentinel: STALE_SENTINEL
  })

  assert.equal(run.spawnError, undefined)
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout, "")
  assert.equal(run.stderr, "")
  assert.deepEqual(parseGeneratedEnvironment(run.read()), {
    production: true,
    apiUrl: FIXTURE_API_URL,
    label: "Producción",
    turnstileSiteKey: FIXTURE_SITE_KEY
  })
  // The generator replaces the caller's existing module, it never appends to it.
  assert.ok(!run.read().includes("stale"))
})

test("trims the configured site key before writing it", t => {
  const run = runGenerator(t, {
    apiUrl: FIXTURE_API_URL,
    siteKey: `  ${FIXTURE_SITE_KEY}\n\t`
  })

  assert.equal(run.status, 0, run.stderr)
  assert.equal(parseGeneratedEnvironment(run.read()).turnstileSiteKey, FIXTURE_SITE_KEY)
})

test("fails closed with a null site key when PUBLIC_TURNSTILE_SITE_KEY is absent", t => {
  const run = runGenerator(t, { apiUrl: FIXTURE_API_URL })

  assert.equal(run.status, 0, run.stderr)
  const environment = parseGeneratedEnvironment(run.read())
  assert.equal(environment.turnstileSiteKey, null)
  // Absent must still be an explicit key: the app reads an optional property, and a missing key
  // would make the written module drift from the documented template.
  assert.ok(Object.keys(environment).includes("turnstileSiteKey"))
})

test("fails closed with a null site key when PUBLIC_TURNSTILE_SITE_KEY is blank", t => {
  const run = runGenerator(t, { apiUrl: FIXTURE_API_URL, siteKey: " \t\n " })

  assert.equal(run.status, 0, run.stderr)
  assert.equal(parseGeneratedEnvironment(run.read()).turnstileSiteKey, null)
})

test("keeps the existing API_URL requirement unchanged", t => {
  const withoutAnyValues = runGenerator(t, { sentinel: STALE_SENTINEL })

  assert.equal(withoutAnyValues.status, 1)
  assert.match(withoutAnyValues.stderr, /Falta la variable API_URL/)
  assert.equal(withoutAnyValues.stdout, "")
  // A missing API_URL must not produce a half-written module, even with a site key present.
  assert.equal(withoutAnyValues.exists(), true)
  assert.equal(withoutAnyValues.read(), STALE_SENTINEL)

  const withSiteKeyOnly = runGenerator(t, { siteKey: FIXTURE_SITE_KEY })
  assert.equal(withSiteKeyOnly.status, 1)
  assert.match(withSiteKeyOnly.stderr, /Falta la variable API_URL/)
  assert.equal(withSiteKeyOnly.exists(), false)
})

test("never copies the backend Turnstile secret into the generated module", t => {
  const run = runGenerator(t, {
    apiUrl: FIXTURE_API_URL,
    siteKey: FIXTURE_SITE_KEY,
    secretKey: FIXTURE_BACKEND_SECRET
  })

  assert.equal(run.status, 0, run.stderr)
  const written = run.read()
  assert.ok(!written.includes(FIXTURE_BACKEND_SECRET))
  assert.ok(!written.includes("TURNSTILE_SECRET_KEY"))
  assert.ok(!run.stdout.includes(FIXTURE_BACKEND_SECRET))
  assert.deepEqual(Object.keys(parseGeneratedEnvironment(written)).sort(), [
    "apiUrl",
    "label",
    "production",
    "turnstileSiteKey"
  ])
})

test("serializes site keys with quotes, backslashes and newlines without breaking the module", t => {
  const hostileSiteKey = "key\"with'quotes\\backslash\nnewline</script>*/"
  const run = runGenerator(t, { apiUrl: FIXTURE_API_URL, siteKey: hostileSiteKey })

  assert.equal(run.status, 0, run.stderr)
  const written = run.read()
  assert.equal(
    written,
    `${MODULE_PREFIX}${JSON.stringify(
      {
        production: true,
        apiUrl: FIXTURE_API_URL,
        label: "Producción",
        turnstileSiteKey: hostileSiteKey
      },
      null,
      2
    )}${MODULE_SUFFIX}`
  )
  assert.equal(parseGeneratedEnvironment(written).turnstileSiteKey, hostileSiteKey)
})

test("writes only the caller's fixture module and leaves the tracked file untouched", t => {
  const trackedBefore = readFileSync(TRACKED_PRODUCTION_ENV, "utf8")
  const run = runGenerator(t, {
    apiUrl: FIXTURE_API_URL,
    siteKey: FIXTURE_SITE_KEY,
    secretKey: FIXTURE_BACKEND_SECRET
  })

  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(run.entries(), [OUTPUT_FILE])
  assert.equal(readFileSync(TRACKED_PRODUCTION_ENV, "utf8"), trackedBefore)
})
