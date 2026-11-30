/** Synthetic wire fixtures confined to the T4 evidence viewer's tests. */
export const evidenceApi = "https://api.example.test/api/ordenes"

export const evidenceMetadataDto = (id = 17) => [
  {
    idEvidencia: 31,
    tipo: "INICIO",
    tipoContenido: "image/jpeg",
    tamanoBytes: 184320,
    anchoPx: 1200,
    altoPx: 900,
    subidoPor: "Ana Torres" as string | null,
    fechaRegistro: "2026-09-01T17:05:00Z"
  },
  {
    idEvidencia: 32,
    tipo: "FIN",
    tipoContenido: "image/png",
    tamanoBytes: 20480,
    anchoPx: 800,
    altoPx: 600,
    subidoPor: null as string | null,
    fechaRegistro: "2026-09-01T21:30:00Z"
  }
]

export const syntheticJpeg = () =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], { type: "image/jpeg" })

export const url = (id: number, kind: string) => `${evidenceApi}/${id}/evidencias/${kind}`
