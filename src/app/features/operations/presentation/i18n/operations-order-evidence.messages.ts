import { AppLocale } from "@/app/core/i18n/locale"
import { formatMessage, MessageParams } from "@/app/core/i18n/messages"
import type { OperationsErrorCode } from "../../domain/errors/operations.error"

/**
 * T7/S1 — authored copy of the WP7 order photo evidence panel (`app-order-evidence`), the private
 * viewer of the verified order detail.
 *
 * It is a flow-owned catalog instead of an entry in the shared `core/i18n` catalog: that one is
 * namespaced by owner and would otherwise grow with every feature, while this copy is resolved only
 * by this consumer. The runtime is the existing one — `/admin` installs `LocaleScope` through
 * `AdminShell`, the order detail is rendered below that shell, so this panel inherits the scope,
 * reads `language()` from it and re-renders when the confirmed session language changes. Nothing
 * here installs or replaces a scope, and a panel rendered outside a scope keeps the authored
 * Spanish, which is why an unverified session is Spanish.
 *
 * Content the backend supplies never travels through this file: the stage code, the uploader name
 * (or its documented absence, which this panel classifies but never rewrites) and the UTC
 * registration instant are printed literally in every locale. Access instructions and door codes do
 * not enter this view at all.
 *
 * Failure copy is project copy, not backend text. The domain maps its typed `OperationsErrorCode` to
 * a hardcoded Spanish sentence, so this catalog carries the same sentences per code and the two
 * mappings bind the union exhaustively: adding a code later cannot ship without copy in both locales
 * and no server message is printed. Failures are stored as keys and resolved where they are
 * rendered, so a confirmed locale change re-renders the sentence already on screen.
 */
const SOURCE_MESSAGES = {
  "panel.summary": "Fotos de evidencia",
  "panel.description":
    "Una foto de llegada (INICIO) y otra de trabajo terminado (FIN). Las imágenes se abren con una acción explícita y solo se consultan con permiso de lectura de órdenes.",
  "panel.loading": "Cargando evidencias…",
  "panel.loadingLabel": "Cargando evidencias",
  "panel.deniedTitle": "No tienes permiso para consultar las evidencias de esta orden.",
  "panel.deniedDescription":
    "La autorización la decide el servidor. El resto del detalle sigue disponible.",
  "panel.stale": "Los datos pueden estar desactualizados.",
  "panel.retry": "Reintentar",
  "panel.emptyTitle": "No se registraron fotos de evidencia para esta orden.",
  "panel.emptyDescription":
    "Las fotos de inicio y de fin son obligatorias al ejecutar el servicio.",
  "photo.start": "Inicio (llegada)",
  "photo.end": "Fin (trabajo terminado)",
  "photo.startName": "inicio",
  "photo.endName": "fin",
  "photo.show": "Ver foto",
  "photo.hide": "Ocultar",
  "photo.showLabel": "Ver foto de {kind}",
  "photo.hideLabel": "Ocultar foto de {kind}",
  "photo.alt": "Foto de evidencia de {kind}",
  "photo.loading": "Cargando foto…",
  "photo.loadingLabel": "Cargando foto",
  "photo.retry": "Reintentar foto",
  "field.uploader": "Subido por",
  "field.registeredAt": "Registro (UTC)",
  "field.unregistered": "No registrado",
  "error.listNotFound": "No se encontraron evidencias para esta orden.",
  "error.listInvalidResponse": "La respuesta de evidencias no es válida. Reintenta la consulta.",
  "error.listUnavailable":
    "No se pudieron cargar las evidencias: el servicio no está disponible en este momento.",
  "error.listUnexpected": "No se pudieron cargar las evidencias. Inténtalo de nuevo.",
  "error.photoNotFound": "La foto de esta etapa ya no está disponible. Reintenta la consulta.",
  "error.photoInvalidResponse": "La foto recibida no es válida.",
  "error.photoUnexpected": "No se pudo abrir la foto. Reintenta.",
  "error.photoPreview": "No se pudo mostrar la foto en este navegador.",
  "error.session": "La sesión no está disponible. Vuelve a iniciar sesión."
} as const

/** Every key the evidence panel can render, derived from the Spanish source. */
export type OperationsOrderEvidenceMessageKey = keyof typeof SOURCE_MESSAGES

const ENGLISH_MESSAGES: Readonly<Record<OperationsOrderEvidenceMessageKey, string>> = {
  "panel.summary": "Evidence photos",
  "panel.description":
    "One arrival photo (INICIO) and one of the finished work (FIN). Images open only through an explicit action and are read only with order read permission.",
  "panel.loading": "Loading evidence…",
  "panel.loadingLabel": "Loading evidence",
  "panel.deniedTitle": "You do not have permission to view the evidence of this order.",
  "panel.deniedDescription":
    "The server decides the authorization. The rest of the detail is still available.",
  "panel.stale": "The data may be out of date.",
  "panel.retry": "Retry",
  "panel.emptyTitle": "No evidence photos were recorded for this order.",
  "panel.emptyDescription": "The start and end photos are mandatory when the service is executed.",
  "photo.start": "Start (arrival)",
  "photo.end": "End (work finished)",
  "photo.startName": "start",
  "photo.endName": "end",
  "photo.show": "Show photo",
  "photo.hide": "Hide",
  "photo.showLabel": "Show {kind} photo",
  "photo.hideLabel": "Hide {kind} photo",
  "photo.alt": "Evidence photo of the {kind} stage",
  "photo.loading": "Loading photo…",
  "photo.loadingLabel": "Loading photo",
  "photo.retry": "Retry photo",
  "field.uploader": "Uploaded by",
  "field.registeredAt": "Recorded (UTC)",
  "field.unregistered": "Not recorded",
  "error.listNotFound": "No evidence was found for this order.",
  "error.listInvalidResponse": "The evidence response is not valid. Retry the request.",
  "error.listUnavailable":
    "The evidence could not be loaded: the service is unavailable right now.",
  "error.listUnexpected": "The evidence could not be loaded. Try again.",
  "error.photoNotFound": "The photo of this stage is no longer available. Retry the request.",
  "error.photoInvalidResponse": "The received photo is not valid.",
  "error.photoUnexpected": "The photo could not be opened. Retry.",
  "error.photoPreview": "The photo could not be displayed in this browser.",
  "error.session": "Your session is not available. Sign in again."
}

/**
 * Copy key of every typed failure of the evidence metadata list. Exhaustive over the domain union,
 * so a code added later cannot ship without both locales.
 */
const LIST_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrderEvidenceMessageKey>> = {
  NOT_FOUND: "error.listNotFound",
  FORBIDDEN: "error.listUnexpected",
  CONFLICT: "error.listUnexpected",
  INVALID_DATA: "error.listUnexpected",
  UNAVAILABLE: "error.listUnavailable",
  UNKNOWN: "error.listUnexpected",
  UNCONFIGURED: "error.listUnavailable",
  UNAUTHENTICATED: "error.session",
  INVALID_RESPONSE: "error.listInvalidResponse",
  UNSUPPORTED: "error.listUnexpected"
}

/** Copy key of every typed failure of the evidence bytes read; exhaustive as well. */
const IMAGE_ERROR_KEYS: Readonly<Record<OperationsErrorCode, OperationsOrderEvidenceMessageKey>> = {
  NOT_FOUND: "error.photoNotFound",
  FORBIDDEN: "error.photoUnexpected",
  CONFLICT: "error.photoUnexpected",
  INVALID_DATA: "error.photoUnexpected",
  UNAVAILABLE: "error.photoUnexpected",
  UNKNOWN: "error.photoUnexpected",
  UNCONFIGURED: "error.photoUnexpected",
  UNAUTHENTICATED: "error.session",
  INVALID_RESPONSE: "error.photoInvalidResponse",
  UNSUPPORTED: "error.photoUnexpected"
}

/** Copy key for a typed metadata failure; the sentence is resolved where it is rendered. */
export function orderEvidenceListErrorKey(
  code: OperationsErrorCode
): OperationsOrderEvidenceMessageKey {
  return LIST_ERROR_KEYS[code] ?? "error.listUnexpected"
}

/** Copy key for a typed photo failure; the sentence is resolved where it is rendered. */
export function orderEvidenceImageErrorKey(
  code: OperationsErrorCode
): OperationsOrderEvidenceMessageKey {
  return IMAGE_ERROR_KEYS[code] ?? "error.photoUnexpected"
}

const CATALOGS: Readonly<
  Record<AppLocale, Readonly<Record<OperationsOrderEvidenceMessageKey, string>>>
> = {
  es: SOURCE_MESSAGES,
  en: ENGLISH_MESSAGES
}

/**
 * Copy of the evidence panel in `locale`, with the authored stage placeholders resolved. An
 * unsupported locale resolves to the Spanish source, the same fallback the private scopes use when
 * the loaded session carries no verified language.
 */
export function operationsOrderEvidenceMessage(
  locale: AppLocale,
  key: OperationsOrderEvidenceMessageKey,
  params?: MessageParams
): string {
  return formatMessage((CATALOGS[locale] ?? SOURCE_MESSAGES)[key], params)
}
