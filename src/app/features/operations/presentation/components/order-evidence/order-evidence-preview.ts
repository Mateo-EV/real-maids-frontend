/**
 * T4/S4 — local, revocable object URL of one authorized photo.
 *
 * The bytes came through the authenticated HTTP client; this URL is the only thing the DOM sees and it
 * dies with the panel. It is never persisted, logged, cached, put in a route or shared across owners,
 * and a browser without `createObjectURL` reports "no preview" instead of a broken protected URL.
 */
export function createEvidencePreview(bytes: Blob): string | null {
  const urls = globalThis.URL as { createObjectURL?: (blob: Blob) => string } | undefined
  if (!urls || typeof urls.createObjectURL !== "function") return null
  try {
    return urls.createObjectURL(bytes)
  } catch {
    return null
  }
}

/** Releases a preview; an already revoked value must never break the panel. */
export function releaseEvidencePreview(url: string | null): void {
  if (!url) return
  const urls = globalThis.URL as { revokeObjectURL?: (value: string) => void } | undefined
  if (!urls || typeof urls.revokeObjectURL !== "function") return
  try {
    urls.revokeObjectURL(url)
  } catch {
    // Nothing to report: the preview is dropped either way.
  }
}
