/**
 * T3/S2 — local evidence contract of the two execution moves.
 *
 * The limits are the documented backend ones (`EVIDENCIA_MAXIMO_BYTES`,
 * `EVIDENCIA_MAXIMO_PIXELS`, JPEG/PNG verified by content). They are mirrored here so the picker can
 * refuse an unusable file before the request exists and explain why inline; the server remains the
 * authority, re-checks the real bytes and re-encodes the image, so nothing here is an upload promise.
 * The photo never leaves the browser except as the multipart `foto` part of the confirmed transition:
 * no bytes, storage path, filename or object URL is logged, cached, persisted or put in a route.
 */
export const staffEvidenceMaxBytes = 5242880
export const staffEvidenceMaxPixels = 4096
export const staffEvidenceAccept = "image/jpeg,image/png"
const acceptedTypes = ["image/jpeg", "image/png"]

export type StaffEvidenceCheck = { readonly ok: true } | { readonly ok: false; message: string }

const rejected = (message: string): StaffEvidenceCheck => ({ ok: false, message })

/** Synchronous contract check of the chosen file; the byte cap is part of it. */
export function staffEvidenceCheck(file: File): StaffEvidenceCheck {
  if (!acceptedTypes.includes(file.type)) return rejected("La foto debe ser una imagen JPEG o PNG.")
  if (!Number.isFinite(file.size) || file.size <= 0) return rejected("La foto elegida está vacía.")
  if (file.size > staffEvidenceMaxBytes)
    return rejected("La foto no puede superar los 5 MB. Elige una imagen más liviana.")
  return { ok: true }
}

/**
 * Best-effort dimension check. When the browser cannot decode the file here (an older engine, or a
 * file that is not really an image) it reports "not proven oversized" instead of inventing a verdict:
 * the server rejects it with its own business message.
 */
export async function staffEvidenceOversized(file: File): Promise<boolean> {
  const decode = (
    globalThis as {
      createImageBitmap?: (
        input: Blob
      ) => Promise<{ width: number; height: number; close?: () => void }>
    }
  ).createImageBitmap
  if (typeof decode !== "function") return false
  try {
    const bitmap = await decode(file)
    const width = bitmap.width
    const height = bitmap.height
    bitmap.close?.()
    return width > staffEvidenceMaxPixels || height > staffEvidenceMaxPixels
  } catch {
    return false
  }
}

/** Local, revocable preview of the chosen file; never a protected API path. */
export function staffEvidencePreview(file: File): string | null {
  const urls = globalThis.URL as { createObjectURL?: (blob: Blob) => string } | undefined
  if (!urls || typeof urls.createObjectURL !== "function") return null
  try {
    return urls.createObjectURL(file)
  } catch {
    return null
  }
}

/** Releases a preview object URL; an already revoked value must never break the dialog. */
export function releaseStaffEvidencePreview(url: string | null): void {
  if (!url) return
  const urls = globalThis.URL as { revokeObjectURL?: (value: string) => void } | undefined
  if (!urls || typeof urls.revokeObjectURL !== "function") return
  try {
    urls.revokeObjectURL(url)
  } catch {
    // Nothing to report: the preview is dropped either way.
  }
}
