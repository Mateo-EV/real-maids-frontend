/**
 * T4/S3 — authorized read projection of one order photo evidence.
 *
 * It mirrors the documented `EvidenciaOrdenResponse` (`idEvidencia`, `tipo`, `tipoContenido`,
 * `tamanoBytes`, `anchoPx`, `altoPx`, `subidoPor`, `fechaRegistro`) and is a read projection, never a
 * SQL row: the storage key, the volume path, the checksum and the original filename do not exist in
 * this shape because the backend never publishes them.
 *
 * `INICIO` proves the arrival and the start of the work; `FIN` proves the work is done. Only the
 * operator audience that already reads every order (`ORDEN_LEER`) may read them; assigned field staff
 * and portal customers are refused by the server, so nothing here is an authorization claim.
 */
export type OrderEvidenceKind = "INICIO" | "FIN"

/** Closed MIME set the backend stores: it re-encodes every accepted photo as JPEG or PNG. */
export type OrderEvidenceContentType = "image/jpeg" | "image/png"

export interface OrderEvidenceSummary {
  readonly id: number
  readonly kind: OrderEvidenceKind
  readonly contentType: OrderEvidenceContentType
  /** Bytes verified when the photo was stored, not a measurement of the current read. */
  readonly byteSize: number
  readonly widthPx: number
  readonly heightPx: number
  /** Current name of the account that uploaded it, or the documented absence. */
  readonly uploadedBy: string | null
  readonly registeredAt: Date
}

/**
 * Verified bytes of one stage. The content type comes from the response header (the stored MIME),
 * never from a URL, a filename or the blob's own declared type.
 */
export interface OrderEvidenceImage {
  readonly kind: OrderEvidenceKind
  readonly contentType: OrderEvidenceContentType
  readonly bytes: Blob
}
