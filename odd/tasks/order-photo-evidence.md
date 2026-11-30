# Order photo evidence: start and completion

Field staff must attach one mandatory photo when they start a service and another when they finish it, so
administrators and administrative staff can see the evidence later. The images cannot live on the frontend
host or in the browser: the backend runs on Railway, so production storage has to be a persistent server
volume.

**Status: every task is technically implemented locally — T1 `e75fae6` (native review still blocked),
T2 `af02666` (native lineage `review-dba62cc66399b8e5` closed approved), T3 `ce16c77` (parent-observed
checks passed, native review unavailable) and T4 `576c73d` (native lineage `review-a67820aa95ec9eda`
closed approved, authority burned). Technical implementation is not live acceptance and no native
lineage approves delivery.** Nothing is accepted, deployed, migrated or cleaned up in a database, the
production configuration is documented rather than applied, and all work lives on local branches only.
This document stays tracking-only: each continuation edits nothing but this file, runs no code, touches
no database, and creates no branch, commit, push or publish. Traceability:
M05/RF05–RF06/HU05–HU06/P06 (orders) and M05/RF10/HU10/P09 (field staff's assigned services), with
M06/RF07/HU07/P07 as staff context; RNF01, RNF03, RNF07, RNF09, RNF10, RNF12. Uploads/evidence are still
listed as an unconfirmed contract in
[the product guide's open questions](../../docs/README.md#open-questions--do-not-decide-implicitly), so no
endpoint, DTO, permission code or storage rule below is an accepted backend contract.

## Specs

- **S1** — Staff uploads images as proof of the work done (or of something that happened), and administrators
  or administrative staff must be able to see them. Original message, verbatim:

  ```text
  necesito que implementes el tema de que el personal de campo suba imágenes para poder como evidencia de que cumplio el trbajao o algo que haya pasado,
    yes luego lo puedan ver los administradores o administrativos dime que se puede hacer aqui.
  ```

- **S2** — "foto obligatoria para confirmar que llego al lugar y está emepzando el trabajo y otra obligatoria
  al finalizar" — one mandatory photo at start and another at completion; they are conditions of the
  transition, not optional attachments.
- **S3** — "si trabaja frontend y backend, tmb dime luego cual va a ser la arquitectura que usaremos para
  manejar las imágenes y opciones que tenemos en produccion" — both repositories are in scope, and the
  production storage architecture must be stated, not improvised.
- **S4** — "no hay otra opcion de guardarlas local, teninedo en cuenta que el backend esta en railway?" —
  the user asks whether there is any option other than saving the images locally, given that the backend runs
  on Railway. The approved architecture answers it with the backend's own filesystem mounted as a Railway
  **persistent volume** (S6): server-side local storage that survives a redeploy, never the container's
  normal ephemeral disk, and never the browser or the frontend host.
- **S5** — "dejalo así, puedes borrar las ordenes ya que los datos de este entorno son de desarrollo y
  produccion no tiene usuarios reales ni informacion crtiica ni importante, asi que yo quitaré los datos de
  produccion si habian" — existing order data is disposable development data, and the human removes
  production data himself.
- **S6** — Selected production storage option, verbatim: "Volumen persistente de Railway".

## Repository constraints

These come from the project rules, not from a product decision, and apply to every task below:

- The backend remains the only authority for state transitions, authorization and stored bytes. The frontend
  never infers a transition, a permission or a successful upload.
- No invented endpoint, status code, permission code or DTO. Existing conventions hold:
  `ReglaNegocioException` → 400, `OperacionNoPermitidaException` → 403,
  `RecursoNoEncontradoException` → 404, the shared `PaginaResponse` envelope and the Flyway sequence, where
  `V19` is now the evidence migration and `V20` is the next free number.
- Photos are sensitive personal data: no bytes, storage paths, filenames or image URLs in logs, toasts,
  error copy, cache keys or route parameters. Property access instructions and door codes keep their
  existing disclosure rules and never appear in evidence metadata.
- Storage is never a public static directory: no `ResourceHandler`, no CDN URL, no unauthenticated file
  path. Reads go through the authenticated API.
- Frontend writes reuse the existing contracts: stateless `*UseCase.execute()`, root store coordination,
  one pending gate per capability, explicit retry, no optimistic state, no automatic write retry, no
  rollback promise, and the existing owner/session/`DestroyRef`/closing-animation fences.

## Tasks

Order matters: T1 defines storage and enforcement, T2 publishes the read contract agreed with T1, T3 consumes
T1+T2 from the staff app, and T4 consumes T2 from the administration app.

- [x] **T1 — Backend: mandatory start/completion photo and private volume storage.** (S2, S4, S6)
  - **Status: implemented locally** in the backend repository as checkpoint `e75fae6`; the focused proof and
    the independent path-leak finding are recorded in [Checkpoints](#checkpoints-and-review). Local only: no
    push, publish or delivery.
  - Add `V19` with an evidence table (proposed `evidencia_orden`): order FK, evidence kind
    (`INICIO`/`FIN`), opaque storage key, MIME type, byte size, checksum, pixel dimensions, uploader from
    the authenticated session, registration instant. Follow the existing FK convention; never store a
    filesystem path in the row, and never store the original filename either — the backend does not keep or
    use it.
  - Add a storage port plus a filesystem adapter rooted at a configured directory (environment variable,
    for example `EVIDENCIA_DIR`) that in production points at the Railway volume mount. Create directories
    defensively, write atomically, reject traversal, validate the real content type by magic bytes and cap
    the size; the adapter is the only component that knows a path.
  - Enforce the rule inside the existing transactional transition
    (`OrdenService.cambiarEstado`): `PROGRAMADA → EN_PROCESO` requires stored `INICIO` evidence for that
    order, `EN_PROCESO → COMPLETADA` requires stored `FIN` evidence, both before `transicion(...)` and the
    history write. The photo arrives in that same request, so there is no separate upload step and no
    evidence reference to carry; a missing or invalid photo fails with the existing business-rule error
    family (`ReglaNegocioException` → `400`), so no history row, no state change and no orphan file survive a
    refusal.
  - Wire (confirmed against the implemented backend; it supersedes the earlier draft that suggested a
    separate `POST /api/ordenes/{id}/evidencias` plus an evidence reference): one request,
    `PATCH /api/ordenes/{id}/estado` with `multipart/form-data`, part `datos` = the JSON body
    (`{ "estado", "observacion"? }`, `Content-Type: application/json` on the part) and part `foto` = the image.
    The same execution authority as the JSON transition applies (`ORDEN_ACTUALIZAR`, or `ORDEN_ESTADO_ASIGNADA`
    limited to assigned staff). The response is the order detail; the photo is never echoed, and no evidence
    identifier crosses the contract.
  - Document the production configuration (volume mount path, env var, restart/deploy behaviour, backup
    expectation) in the backend README; no credential, secret or `.env` content is committed.
  - Tests: service-level RED→GREEN for both refusals and both successes, adapter tests for MIME/size/traversal,
    and a MockMvc routing test for the multipart transition. Real MySQL/volume behaviour stays unverified
    until a live run exists.
  - Commit: backend local checkpoint `e75fae6` (implementation plus focused proof), recorded from the handoff
    and not verifiable from this repository. No push, publish or delivery commit exists; the delivery commit
    remains **unassigned**.

- [x] **T2 — Backend: authorized evidence read and production configuration guidance.** (S1, S4, S6)
  - **Status: implemented locally** in the backend repository as checkpoint `af02666`. The contract, the
    permission policy and the configuration are recorded in
    [T2 implemented contract](#t2-implemented-contract-checkpoint-af02666).
  - Read contract agreed with T1: metadata for one order plus a byte stream for one evidence record, served
    only by the authenticated API with the stored MIME type, inline disposition, `no-store`, `nosniff`, and
    no storage path, file key, checksum or original filename in the payload, headers or errors.
  - Authorization is `ORDEN_LEER` plus the same order scope `GET /api/ordenes/{id}` already uses. Assigned
    field staff and portal customers are **denied** — the explicit override recorded in the contract
    section replaces the earlier draft that let assigned staff read their own orders.
  - Configuration guidance lives in the backend README: volume mount path, `EVIDENCIA_DIR`,
    `EVIDENCIA_MAXIMO_BYTES`, `EVIDENCIA_MAXIMO_PIXELS`, and the redeploy/backup/instance caveats, with the
    volume declared in the Railway service rather than in the `Dockerfile` or `railway.json`.
  - Commit: backend local checkpoint `af02666` (implementation plus focused proof), recorded from the
    handoff and not verifiable from this repository. No push, publish or delivery commit exists; the
    delivery commit remains **unassigned**.

- [x] **T3 — Frontend: staff capture and upload, server response authoritative.** (S1, S2) — technically implemented, no live acceptance.
  - **Status: technically implemented locally** at checkpoint `ce16c77` with the closing-window correction applied
    and the independent findings closed; the parent's own checks passed and the native review could not start, so
    there is no native approval. Technical implementation is not live acceptance. Recorded in
    [Checkpoints](#checkpoints-and-review).
  - Extend the existing staff service detail flow
    ([status dialog](../../src/app/experiences/staff/presentation/pages/staff-service-detail-page/staff-service-status-dialog/staff-service-status-dialog.ts))
    so `Iniciar servicio` and `Completar servicio` require a photo before the confirmation can be submitted:
    file input with `accept="image/jpeg,image/png"` — no forced `capture`, so a phone still offers both the
    camera and the gallery — local preview, remove/replace before sending, and the documented size/type limits
    explained inline.
  - Upload through `HttpClient` with `FormData` on the existing authenticated transport (never set
    `Content-Type` manually, never bypass the auth interceptor, keep the transfer cache disabled). Add the
    stateless use case and repository/source member plus root write coordination for the order detail; no new
    store, cache, TTL or storage policy. The wire is the single multipart `PATCH /api/ordenes/{id}/estado` from
    T1 — part `datos` = the JSON body, part `foto` = the chosen file, no evidence identifier and no separate
    upload endpoint.
  - Only a confirmed server response may change the visible state. A refusal (missing evidence, wrong owner,
    403, 409, validation) stays inline with the photo and confirmation preserved for explicit retry; a failed
    or cancelled upload never reports the service as started or finished, and no write is replayed
    automatically.
  - Reuse the established lifecycle unchanged: pending blocks duplicate submit and every dismissal, safe
    inline errors keep the draft, and owner/session/destruction/closing-animation fences cancel stale work and
    post-await feedback. Same-session renewal preserves work; SSR and an unconfigured origin dispatch
    nothing. Cancellation cannot undo a dispatched upload.
  - Never put the image, its bytes, filename or URL in the route, a toast, a log or a cache key. Object URLs
    are revoked on replace, removal, dismissal, confirmed success, owner/session replacement and destroy, and
    a local check still in flight is invalidated by each of those, so a closing overlay cannot acquire a
    preview, a file or a request afterwards.
  - Tests: dialog/page specs for required-photo blocking, confirmed success, server refusal, retry and
    fencing; transport spec for the multipart request and error mapping. Browser camera/keyboard/responsive
    acceptance remains pending.
  - Commit: **unassigned** — no commit is authorized by this bootstrap.

- [x] **T4 — Frontend: administration evidence display plus end-to-end and production guidance.** (S1, S3) — technically implemented, no live acceptance.
  - **Status: technically implemented locally** at checkpoint `576c73d`, verified by the parent after the
    verifier's low finding was fixed, and closed by native lineage `review-a67820aa95ec9eda` (approved; the
    authority was burned by acknowledgement). A native lineage approval is not a delivery approval. The private
    viewer, its strict decoding, the demand-loaded bytes, the revocation/fencing rules and the production
    configuration guidance are recorded in [Checkpoints](#checkpoints-and-review) and in
    [the product guide](../../docs/README.md#order-photo-evidence--private-administration-viewer-t4).
  - On the verified order detail used by administrators and administrative staff
    ([order detail page](../../src/app/features/operations/presentation/pages/service-order-detail-page/)),
    show the evidence for the start and the completion: kind, uploader name as supplied, UTC instant, and an
    explicit open action. Because the endpoint is authenticated, load bytes through the HTTP client into an
    object URL — never a bare `<img src>` to a protected path, never a public link, never an invented
    thumbnail service.
  - Keep independent loading, verified-empty, error and retry states per order; a failure never fabricates
    evidence and never hides the rest of the detail. Revoke object URLs on destroy, and do not surface
    property access instructions, door codes or other sensitive detail in the evidence view.
  - Production and end-to-end guidance, recorded as a checklist rather than a claim: publish backend and
    frontend together (the contract is new on both sides), keep the static frontend host unchanged, require
    HTTPS, mount the Railway persistent volume before the first real upload, and confirm the existing
    healthcheck and restart policy still pass. The human removes production data himself (S5); no deletion is
    performed by this work.
  - End-to-end verification to run once the pieces exist: assigned staff starts a service with a photo →
    order becomes `EN_PROCESO` and the admin sees that image; staff completes it with a second photo → order
    becomes `COMPLETADA` and the admin sees both; a missing photo, a foreign order and a non-assigned staff
    member are all refused by the server; an upload failure keeps the dialog usable.
  - Tests: page/panel specs for render, empty, error, retry and URL revocation. Live backend/CORS,
    cross-profile permission and redaction, and Chrome/Edge/Firefox acceptance remain pending.
  - Commit: **local checkpoint `576c73d`** (implementation plus focused proof, not pushed and not published).
    The delivery commit remains **unassigned**: no PR, publish, release or deployment exists or is authorized.

## T2 implemented contract (checkpoint `af02666`)

**Policy.** Reads require exactly `ORDEN_LEER` and reuse the order scope of `GET /api/ordenes/{id}`
(`OrdenService.ordenVisible(id)`): the same visibility and the same `404` for a missing or out-of-scope order,
so no second scope resolution can diverge. In the seeded `V2__permisos_por_rol.sql` that authority belongs to
`ADMINISTRADOR` and `ADMINISTRATIVO`, the S1 audience.

**Override of an earlier draft.** An earlier version of this document allowed assigned field staff
(`ORDEN_LEER_ASIGNADA`) to read evidence for their own orders. That is **explicitly superseded**: the
implemented cut grants `ORDEN_LEER` only, and assigned staff and portal customers (`ORDEN_LEER_PROPIA`)
receive `403` without touching the evidence table or the volume. If the product later wants staff to see their
own photos, that needs its own authorization proof rather than a relaxed check.

| Element          | Exact path or shape                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoints        | `GET /api/ordenes/{id}/evidencias` (metadata list) and `GET /api/ordenes/{id}/evidencias/{tipo}` (bytes, `tipo` = `INICIO` or `FIN`), both `@PreAuthorize("hasAuthority('ORDEN_LEER')")`                |
| Controller       | `controller/EvidenciaOrdenController.java`                                                                                                                                                              |
| Read service     | `service/EvidenciaOrdenService.java`                                                                                                                                                                    |
| Response DTO     | `dto/OrdenDtos.java` → `EvidenciaOrdenResponse(idEvidencia, tipo, tipoContenido, tamanoBytes, anchoPx, altoPx, subidoPor, fechaRegistro)`; no key, path, checksum or filename                           |
| Entity and enum  | `entity/EvidenciaOrden.java`, `entity/EvidenciaOrdenTipo.java`, `repository/EvidenciaOrdenRepository.java`                                                                                              |
| Storage adapter  | `service/EvidenciaOrdenAlmacenArchivo.java` behind `EvidenciaOrdenAlmacen`, with `EvidenciaOrdenArchivo`, `EvidenciaOrdenImagen`, `EvidenciaOrdenPropiedades` and `EvidenciaOrdenNoDisponibleException` |
| Migration        | `V19__evidencia_orden_foto_inicio_fin.sql`                                                                                                                                                              |
| Focused T2 tests | `EvidenciaOrdenApiTest` (14), `EvidenciaOrdenLecturaTest` (6), `OrdenVisibilidadEvidenciaTest` (6), `EvidenciaOrdenAlmacenLecturaAcotadaTest` (6), on top of the T1 enforcement suites                  |

**Bounded read (race fixed here).** The size cap is enforced while the bytes are read from the same open
descriptor, not with a prior `Files.size()`: at most `EVIDENCIA_MAXIMO_BYTES + 1` is requested, reading stops
as soon as the cap is exceeded, and a file replaced or grown between a size check and the read can no longer
slip past the limit, nor can the pending-chunk arithmetic overflow on a huge cap. An independent finding
reported exactly that race; it was fixed in the checkpoint and `EvidenciaOrdenAlmacenLecturaAcotadaTest` now
covers the exact boundary, the overflow by one byte, the empty stream and a `Long.MAX_VALUE` cap. A missing
row is `404`; an unreadable or empty row is a sanitized generic `500`, never a `404` that hides a storage loss.

**Configuration (from the backend README).** Mount `/data/evidencia` and set
`EVIDENCIA_DIR=/data/evidencia`; optional `EVIDENCIA_MAXIMO_BYTES=5242880` and
`EVIDENCIA_MAXIMO_PIXELS=4096`. Without `EVIDENCIA_DIR` writes fail closed and reads answer the generic `500`.
The volume survives a redeploy and is lost with the volume itself; there is no backup policy yet, and more
than one service instance would need a confirmed shared volume. These values are documented, not applied: no
deployment, no volume creation and no database cleanup was performed.

## Dependencies

| Step | Depends on  | Reason                                                                                                    |
| ---- | ----------- | --------------------------------------------------------------------------------------------------------- |
| T1   | —           | Owns the migration, the storage adapter and the transition enforcement.                                   |
| T2   | T1 contract | Read shape, evidence identifier and error family must match the upload DTO; one slice if it changes.      |
| T3   | T1, T2      | The staff app cannot upload or confirm a transition before the server enforces it.                        |
| T4   | T2          | The admin view reads the authorized evidence endpoint; display without a read contract would be invented. |

## Checkpoints and review

| Item                                     | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1 local implementation                  | Backend checkpoint `e75fae6` (recorded from the handoff, not verifiable from this repository): migration, storage adapter rooted at the configured directory, upload endpoint and the mandatory-evidence transition enforcement, with its focused specs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| T1 focused proof                         | Parent-observed with Maven: **65/65 passed** in the focused backend slice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Independent finding on T1                | An independent review of the T1 candidate found a storage **path leak** (stored location reachable where it should not be). It was fixed in the same checkpoint and a regression test now covers it. Not reproduced by the parent's own 65/65 run, and not a claim that no other leak remains.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| T2 local implementation                  | Backend checkpoint `af02666` (recorded from the handoff, not verifiable from this repository): metadata list and byte reads, the `ORDEN_LEER`-only policy, the bounded-read fix and its regression. Contract and exact paths in [T2 implemented contract](#t2-implemented-contract-checkpoint-af02666).                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| T2 focused proof                         | Parent-observed with Maven: **104/104 passed** in the focused backend slice.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Independent findings on T2               | (a) An access proof confirmed `ORDEN_LEER` is the only authority: assigned field staff and portal customers are refused, and a denial does no repository or volume work. (b) A **bounded-read race** (size taken before reading, so a replaced or grown file could exceed the cap) was fixed with a regression test.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| T3 implementation                        | **Implemented locally at checkpoint `ce16c77`.** Both staff moves require one photo and send the single multipart `PATCH /api/ordenes/{id}/estado` (`datos` JSON + `foto`), through a stateless use case and the root order-store write coordination. No wire, store, cache or TTL change beyond that.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| T3 correction (independent finding)      | An independent review found that the awaited local photo check could recreate a preview **after** Cancel or an owner replacement during the closing animation, because dismissal released the URL without invalidating the check and the post-await guard lacked an overlay/owner/session test. Reproduced with a deterministic deferred decode on both paths, then fixed: dismissal, owner replacement and confirmed outcomes now invalidate the check, and the resumed check requires a current overlay/owner/session.                                                                                                                                                                                                                       |
| T3 focused proof                         | Writer-observed: page spec **47/47** (was 45 before the two new regression cases), `features/operations` + `experiences/staff` **1475/1475 across 49 files**, `tsc` app and spec clean. Parent-observed: its own **47** page cases plus the **1475** writer run, both passing. Technical evidence only; no live backend, CORS, browser or native acceptance follows from it.                                                                                                                                                                                                                                                                                                                                                                   |
| T2 native review                         | **Closed approved** — native lineage `review-dba62cc66399b8e5`. Recorded from the handoff; this document cannot verify the artifact itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| T3 native review                         | **Not started — provider unavailable at START.** Lineage creation answered `candidate-owner-preparation-failed` (`ETIMEDOUT`), `lineage_created: false`; no artifact exists, no auto retry ran and none is planned. T3 therefore carries **no native approval**, and the provider was not retried.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| T3 independent findings                  | Both findings raised on the T3 candidate are **closed as fixed** in `ce16c77` (closing-window preview acquisition after Cancel and after an owner replacement, reproduced with a deterministic deferred decode and now covered by two regression cases) and the independent re-verification confirmed the closures. Manual/live/browser proof is still not implied by that closure.                                                                                                                                                                                                                                                                                                                                                            |
| T4 implementation                        | **Technically implemented locally at checkpoint `576c73d`.** The private viewer on the verified order detail: a closed `Fotos de evidencia` disclosure, one metadata read per open, bytes read only on an explicit action into a local object URL, strict decoding, per-stage image state, `403` denial that drops the refused list and every preview, revocation on close/collapse/replacement/destroy, no read on the server platform, and the production configuration + acceptance guide recorded in the product guide.                                                                                                                                                                                                                    |
| T4 focused proof                         | Writer-observed in the frontend: viewer spec **13/13**, order detail specs **64/64** (61 pre-existing cases preserved, plus the consumer-wiring, owner-replacement and session-fence cases), `features/operations` **1371/1371 across 45 files**, `experiences/staff` **120/120**, `tsc` app and spec clean, `npm run build` exit `0` with the known bundle/`agenda-board.css` budget warnings. The parent confirmed **1487/1487** operations + staff before this correction and **77/77** on its own suite after it; the four added cases bring the writer's operations + staff pair to **1491/1491**. The production build prerendered **seven static routes** and kept only the known budget warnings (initial bundle, `agenda-board.css`). |
| T4 correction (independent verifier)     | The independent verifier returned **PASS with one low finding**: a blank `subidoPor` rendered an empty field although the documented absence copy is `No registrado`. Reproduced through the public viewer, then fixed purely at presentation: `null`, blank and whitespace-only all render `No registrado`, while a nonblank supplied name is printed verbatim (not trimmed, not rewritten). Policy, decoding, root lifetimes and wire behaviour are unchanged.                                                                                                                                                                                                                                                                               |
| T4 proof gap closed                      | The targeted gap — deferred metadata/bytes across an admin order owner replacement and across logout/session replacement — is covered in the order-detail harness: the pending read is cancelled and cannot be flushed, the new owner mounts its own closed disclosure with no stale row, `Cargando evidencias` state or preview, a ready preview's object URL is revoked on logout, and neither path dispatches a non-`GET` request. A temporary mutation removing the preview release made the session case fail (`expected [] to deeply equal [ 'blob:detail-1' ]`) before it was restored, so the assertion bites.                                                                                                                         |
| T4 implementation boundary               | The evidence reads are an additive `OrderEvidenceRepository` port carried by the existing repository token and implemented by the same root repository, so routes, guards, providers, HTTP/auth composition and store lifetimes are unchanged. `OperationsRepository` keeps its members, which leaves the full-repository fixture `operations-contracts.spec.ts` valid without editing it — that file sits outside this candidate's authorized surfaces.                                                                                                                                                                                                                                                                                       |
| T4 review note                           | The viewer reads only after the operator opens the disclosure, because auto-loading metadata on mount changed 28 of the 31 pre-existing detail cases; the disclosure is also the repository's established pattern for sensitive content (property access, customer history). Absolute URLs are never used for the bytes.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| T4 native review                         | **Closed approved** — native lineage `review-a67820aa95ec9eda`, and the authority was burned through the acknowledgement, so it cannot be reused. It approves the reviewed candidate only: the tracking stays explicit that a native lineage approval is **not** a delivery approval, and no publish, deployment or release follows from it.                                                                                                                                                                                                                                                                                                                                                                                                   |
| Native lineage `review-be70df16f2990633` | **Still blocked — admission refused for artifact subject mismatch.** No review ran, the candidate stays **unreviewed**, and no retry was attempted. T1 therefore remains blocked and unreviewed; this is a recorded gap, never an approval.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Broad preserved suite                    | 697 tests run, **1 failure**: a pre-existing client-statistics error unrelated to this feature. Recorded as reported; not fixed here and not attributed to this work.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Not verified                             | No live MySQL, no Railway volume mount, no concurrency/parallel-upload behaviour, no CORS, no cross-profile permission/redaction run (including the `403` for assigned staff and portal customers on the evidence reads), no browser/keyboard/responsive acceptance, no native approval for T1 or T3 (T4's candidate is approved, which is not delivery approval), no live acceptance of any task, and no deployment, database cleanup or volume creation.                                                                                                                                                                                                                                                                                     |

## Informational follow-ups — later work, this candidate not reopened

These came out of the closing verification of T4. None of them is a defect of the approved candidate,
none changes its acceptance, and none is exercised here: each would be a separate, later slice with its
own proof.

| ID     | Observation                                                                                                                                                                                                                                                                                      | Why it is inert today                                                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R2-001 | The documented response shape includes `subidoPor`, but that JSON property may be **absent** rather than `null` in a real response. The frontend decoder requires the key to be present, so an omitted property would surface as `INVALID_RESPONSE` instead of the `No registrado` absence copy. | The contract published with T2 keeps the property, the local fixture always sends it, and no live backend response has been observed. Reconciling the docs with a shape that omits an optional key is contract work, never a silent parser relaxation. |
| R3-001 | A `403` denial shown for the metadata list is cleared when the disclosure collapses, so reopening re-reads. If that reopen read fails **transiently**, the panel presents a retryable error instead of the earlier permission outcome.                                                           | Collapsing deliberately drops the refused payload and the latch is per-open by design; a stale authorization verdict is never cached as permission. Persisting a denial across opens would be a policy change.                                         |
| R4-001 | The same class applies to a bytes denial: opening is refused while the latch holds, but once the panel is reopened the earlier denial for that stage is no longer presented if the next read is transient.                                                                                       | Same reason as R3-001: the latch is intentionally per-open. A stage-level denial memory needs its own decision about staleness versus permission, and its own tests.                                                                                   |

## Estimate and delivery

Forecast: **more than 400 authored changed lines** across two repositories once migrations, storage adapter,
endpoints, DTOs, frontend transport/use cases/UI and their tests are counted — roughly 350–500 for T1,
200–300 for T2, 250–400 for T3 and 200–350 for T4, advisory only. T1's and T2's local implementations
landed inside that forecast; the estimate stands for the remaining work. Delivery strategy: **ask-on-risk**.
That choice applies to a later publish decision only, and it has not been spent: no PR, chain, push,
deployment or publish exists or is authorized, and the forecast is never a reason to drop tests, comments or
documentation to shrink the diff.

## Open questions — not decided here

1. Allowed formats and maximum file size per image, and whether more than one photo per transition is allowed.
2. Whether the backend strips EXIF/metadata, and whether thumbnails are generated or the original is served.
3. Retention: whether evidence is ever deleted, and who may delete it. Nothing in this document authorizes a
   delete endpoint or a purge job.
4. Whether completion evidence may be uploaded after the fact by an administrator (for example, when the
   staff member's phone failed) or the rule stays strictly "no photo, no transition".
5. Read shape and permission names — **answered by T2 `af02666`**: a metadata list plus bytes by stage, with
   `ORDEN_LEER` as the only authority. Kept here as resolved, not open.
6. Volume path, env var name, backup/restore expectation and whether more than one service instance will ever
   mount the volume.
7. Administrator scope — **answered by T2**: the same order scope as `GET /api/ordenes/{id}`, so `ORDEN_LEER`
   sees evidence for every order it can already read. The backend stays authoritative either way.

## Acceptance boundary

| Item             | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented      | T1 (`e75fae6`) and T2 (`af02666`) implemented locally in the backend repository; T3 implemented locally at `ce16c77` (staff dialog, multipart transition, store coordination) with the closing-window correction applied and its independent findings closed; T4 technically implemented locally at `576c73d` (private disclosure viewer, strict decoding, demand-loaded bytes, object-URL revocation/fencing, production guidance). Every task is thus technically implemented locally; **none is live-accepted**. Nothing is deployed, published, migrated and the production configuration was not applied.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Verified         | Focused parent-observed Maven runs: T1 **65/65**, T2 **104/104**. Independent corrections with regressions: T1 path leak, T2 bounded-read race, T3 closing-window preview acquisition (both T3 findings re-verified as closed); plus the T2 access proof that `ORDEN_LEER`-only is enforced. Broad backend suite: 697, 1 pre-existing failure. Frontend T3: page spec 47/47 (writer) and 47 (parent), operations + staff 1475/1475 across 49 files, `tsc` clean. Frontend T4 (writer-observed after the verifier's low finding was fixed): viewer 13/13, order detail 64/64, operations 1371/1371 across 45 files, staff 120/120, `tsc` clean, `npm run build` exit 0; parent-confirmed operations + staff 1487/1487 pre-correction, then 77/77 on its own suite after the fix, and the writer's 1491/1491 pair; the production build prerendered seven static routes with only the known budget warnings. Technical evidence only: it is not live acceptance, and native approval of the T4 candidate is not delivery approval. |
| Commits          | T1 `e75fae6` and T2 `af02666` are local backend checkpoints on local branches, not pushed and not published. T3 (`ce16c77`) and T4 (`576c73d`) are local frontend checkpoints, not pushed and not published. Their delivery commits remain **unassigned**. No PR, push, deployment or release exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Destructive work | None. No database cleanup, migration run against a live database, order or production data deletion, and no volume creation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Review           | T2 is **approved** by native lineage `review-dba62cc66399b8e5` (recorded from the handoff). T1's native lineage `review-be70df16f2990633` stays blocked (admission refused). T3's native review never started — the provider was unavailable at START (`candidate-owner-preparation-failed`, `ETIMEDOUT`, `lineage_created: false`), so T3 has **no native approval**; its two independent findings are closed as fixed. T4's independent verifier returned PASS with one low finding, fixed and covered, and its native lineage `review-a67820aa95ec9eda` is **closed approved with the authority burned** through the acknowledgement — that approval covers the reviewed candidate only and is **not** a delivery approval. The informational follow-ups R2-001, R3-001 and R4-001 are recorded as later work and do not reopen this candidate.                                                                                                                                                                               |
| Declared gaps    | No live MySQL, Railway volume, concurrency, CORS or cross-profile acceptance (including the evidence `403` for assigned staff and portal customers); no browser/keyboard/responsive evidence; no deployment or database cleanup; no live acceptance of any task and no delivery approval; no native approval for T1 or T3 (T2 and T4 are approved by their lineages); the production configuration remains documented rather than applied.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Log

### L1 — Original request

```text
necesito que implementes el tema de que el personal de campo suba imágenes para poder como evidencia de que cumplio el trbajao o algo que haya pasado,
  yes luego lo puedan ver los administradores o administrativos dime que se puede hacer aqui.
```

### L2 — Parent decisions recorded for this bootstrap

- **Production image storage:** the human selected "Volumen persistente de Railway" (S6) from the offered
  production options. Recorded here as the parent's selection, not as an invented requirement of the
  functional source.
- **No deletion:** this bootstrap performs no deletion, no database command, no branch and no commit. The
  human's S5 authorization to drop existing development orders is preserved as a spec quote; it is not
  exercised by this task, and removing production data remains the human's own action.

### L3 — Repository inspection (observed, read-only)

- Backend repository `D:\java\sistema_the_real_maids\backend` (Spring Boot, Maven wrapper): `railway.json`
  deploys with `builder: DOCKERFILE`, `healthcheckPath: /api/health`, `restartPolicyType: ON_FAILURE`,
  `restartPolicyMaxRetries: 5`; the `Dockerfile` copies only `app.jar` into a JRE image and declares no
  volume. Flyway migrations present are `V1`–`V18`, so the next free migration is `V19`.
- A search across `src/main` for `MultipartFile`, `multipart`, `ResourceHandler`, `WebMvcConfigurer` and
  `spring.servlet` returned no matches: there is no upload endpoint, no multipart configuration and no
  static resource handler today.
- `OrdenController` exposes `GET /api/ordenes`, `GET /{id}`, `POST`, `PUT /{id}`, `PATCH /{id}/estado`,
  `PUT /{id}/programacion`, `PUT /{id}/asignaciones`, with `ORDEN_LEER`/`ORDEN_LEER_ASIGNADA`/`ORDEN_LEER_PROPIA`
  reads and `ORDEN_ACTUALIZAR`/`ORDEN_ESTADO_ASIGNADA`/`ORDEN_DESACTIVAR`/`ORDEN_MARCAR_PAGADA` on the status
  patch. `OrdenService.cambiarEstado` already enforces `PROGRAMADA → EN_PROCESO → COMPLETADA`, and
  `exigirEjecucion` restricts a field staff member to orders they are assigned to — the exact seam where a
  mandatory photo belongs.
- Frontend: the staff service detail page and its `staff-service-status-dialog` already own
  `Iniciar servicio`/`Completar servicio` with the existing pending/fencing behavior; the admin order detail
  page lives at `src/app/features/operations/presentation/pages/service-order-detail-page/`. A search across
  `src/app` for `FormData`/`multipart` returned no matches, so no upload path exists in the frontend either.
- The product guide still lists "uploads/evidence" among the unconfirmed OpenAPI contracts, so this feature
  cannot start from an assumed contract.

### L4 — Documentation-only scope and test-first exception

This task wrote only this file. Strict TDD is not active for it: there is no runtime behavior to observe, so
RED/GREEN would be fabricated evidence. The applicable verification is documentation-only — Prettier on this
file, a verbatim-quote check against the supplied messages, a structure check (specs, four tasks with
unassigned commits, estimate and delivery strategy, log) and a link check of the relative paths above. No
source file, test, build, formatter run over other files, database command, branch or commit is part of it.

### L5 — T1 local implementation and focused proof checkpoint

T1 landed in the backend repository as local checkpoint `e75fae6` (recorded from the handoff, not verifiable
from this repository): the `V19` evidence migration, the storage adapter rooted at the configured directory,
the multipart upload endpoint and the mandatory-evidence enforcement inside the transactional transition.
Focused proof is parent-observed with Maven at **65/65**. An independent review of that candidate found a
storage **path leak**; it was corrected in the checkpoint and a regression test now covers it, so the finding
is closed as a fix rather than left open — but it is one finding on one candidate, not proof that no other
disclosure path exists. The checkpoint is local: no push, no publish and no delivery commit.

### L6 — Native lineage review admission refused

Native lineage `review-be70df16f2990633` was refused admission for an **artifact subject mismatch**: the
review never started, no artifact was created and nothing was approved. No retry was attempted and none is
planned from this document, so the T1 candidate remains natively unreviewed and that gap is preserved rather
than papered over.

### L7 — Broad preserved suite and unverified environment

A broader preserved run executed **657 tests with 1 failure**, a **pre-existing client-statistics error**
unrelated to this feature. It is recorded as reported: not fixed here, not attributed to the evidence work and
not used to claim a green suite. No live MySQL, no Railway volume mount, no concurrency/parallel-upload run,
no CORS and no cross-profile acceptance was performed, so the production storage behaviour is still unproven.

### L8 — Tracking-only continuation

This continuation edited only this file: no application or backend source, no test, no Git operation, no
database command, no deletion and no publishing. T2's spec block was intentionally left byte-identical while
its backend writer is reading it; the T2 progress state lives in the Checkpoints section instead. The S4
explanatory gloss was corrected to state the approved architecture — the backend's own filesystem mounted as a
Railway persistent volume, not the ephemeral container disk — while the verbatim quote stays untouched. The
applicable verification is documentation-only, so RED/GREEN remain not active by justified exception, and only
Prettier was run on this file.

### L9 — T2 local implementation and focused proof checkpoint

T2 landed in the backend repository as local checkpoint `af02666` (recorded from the handoff, not verifiable
from this repository): the metadata and bytes reads with `ORDEN_LEER`, the read service, the sanitized error
and header behaviour, and the configuration guidance. Focused proof is parent-observed with Maven at
**104/104**. Two independent findings were corrected inside the checkpoint rather than deferred: the access
proof showed the read authority is really `ORDEN_LEER` alone (assigned staff and portal customers refused
without repository or volume work), and a **bounded-read race** — the cap was derived from a size query taken
before the read, so a file replaced or grown in between could exceed it — was fixed by enforcing the cap on
the open descriptor and is now covered by `EvidenciaOrdenAlmacenLecturaAcotadaTest`. Neither finding's fix is
proof that no other defect exists.

### L10 — Read policy overrides the earlier draft; T3 starts

The technical policy is recorded explicitly in
[T2 implemented contract](#t2-implemented-contract-checkpoint-af02666): only `ORDEN_LEER` plus the existing
order scope, which in the seeded permissions is `ADMINISTRADOR` and `ADMINISTRATIVO`. That **overrides** the
earlier draft in this document that let assigned field staff (`ORDEN_LEER_ASIGNADA`) read their own orders,
and it adds no customer-facing read (`ORDEN_LEER_PROPIA`). Exact DTO and stage paths come from the backend
README plus the source names it documents, so T3 and T4 consume one published shape. T3 is now **in progress**
with an active writer, and its spec block was left untouched for that reason.

### L11 — Broad suite, native status and environment boundary

The broad preserved run executed **697 tests with 1 failure**, the same pre-existing client-statistics error,
which stays unfixed and unattributed here. T2 is classified highest-risk with review due but is **not
approved**: no native artifact exists for it, and T1's lineage `review-be70df16f2990633` remains blocked on
its admission refusal. No acceptance, deployment, database cleanup, migration run or volume creation happened
in this continuation; both checkpoints live on local branches only, unpushed. This continuation performed no
code change and no Git operation — only this document was edited, so the verification is documentation-only
and RED/GREEN stay not active by justified exception.

### L12 — T3 correction: no preview acquired after a dismissal or an owner replacement

Scope: T3 only. The inherited surfaces were narrowed to the staff status dialog (TS) and its owning page spec;
this document was the only other file touched, to correct the stale draft wire wording and record the state.
No wire, store, use-case, source or repository change: the parent verified that the real backend and frontend
already agree on the single multipart `PATCH /api/ordenes/{id}/estado` with a `datos` (application/json) part
and a `foto` part, and no evidence reference, so the implementation was left as it is and only the prose that
still suggested a separate `POST /api/ordenes/{id}/evidencias` was corrected (T1 and T3 bullets).

The independent finding, reproduced before any fix:

1. `choosePhoto` awaits the local dimension check (`createImageBitmap`) and then adopted the file. Dismissal
   (`cancel()`) and the owner replacement (`ownerChanged$`) only released the preview URL: neither invalidated
   the in-flight check, and the post-await guard only tested the generation counter and component destruction.
2. Deterministic deferred decode, cancel while checking: `created` held `blob:staff-evidence-1` — a preview
   object URL acquired after the user dismissed the confirmation, then revoked only by the later destroy.
3. Deterministic deferred decode, owner replacement (`/staff/services/17` → `/staff/services/18`, overlay still
   alive while closing): `created` held `blob:staff-evidence-1` again, i.e. a sensitive image URL acquired for
   an owner that no longer owns the confirmation.
4. Both cases asserted the preserved behaviour in the same test: dismissal stays allowed while the check runs
   (only `pending()` blocks it) and no HTTP request exists in the window.

Fix: `cancel()`, the `ownerChanged$` subscription and both confirmed outcomes now drop the whole draft
(invalidating the check generation, clearing the pending flag, the file and the URL), and the resumed check
requires a current overlay/owner/session before it adopts anything. Normal replacement, removal, cancel,
success and the pending-write dismissal guard keep their previous behaviour, covered by the unchanged cases.

Evidence (focused page target, deterministic, no live calls): RED reproduced with the two new cases failing on
`created` before the fix; GREEN after it — page spec **47/47**, `features/operations` + `experiences/staff`
**1475/1475 across 49 files**, `tsc -p tsconfig.app.json` and `tsc -p tsconfig.spec.json` exit `0`, Prettier
`--check` clean on the two touched source files. PRESERVE: the pre-existing cases for required photo, replace,
remove, cancel, success, server refusal/retry, pending dismissal, `404` handling and the legacy JSON transport
were kept and still pass.

Review state recorded by the parent: T2 native lineage `review-dba62cc66399b8e5` is **closed approved**; T1's
lineage stays **blocked** (admission refused, unreviewed); T3 is **not verified** until the parent runs its own
checks. This continuation ran no live backend, no CORS, no browser and no database work, read or edited no
`environment.ts`, and performed no Git operation, so T4 remains untouched and S1/S2/S3 stay only partly covered
by technical evidence.

### L13 — T3 local checkpoint verified; native review never started

T3 is recorded as the local frontend checkpoint `ce16c77` (a local branch commit, not pushed and not
published): the mandatory-photo confirmation, the single multipart `PATCH /api/ordenes/{id}/estado`,
the stateless use case and the root store write coordination, plus the closing-window correction from
L12. The writer observed page spec **47/47**, `features/operations` + `experiences/staff`
**1475/1475 across 49 files** and `tsc` app/spec clean; the parent then ran its own checks (its **47**
page cases and the **1475** writer run, both passing) and the independent re-verification closed both
findings raised on that candidate. The native review of T3 **did not run**: the provider was
unavailable at START, lineage creation answered `candidate-owner-preparation-failed`
(`ETIMEDOUT`) with `lineage_created: false`, no artifact or authority was created, and no retry was
attempted or is planned. T3 therefore carries **no native approval** — that gap is recorded, never
implied away. No live backend, CORS, browser or database work was performed.

### L14 — T4 implemented locally: the private administration viewer

Scope: T4 only, in this repository. The verified order detail of `/admin/operations/orders/:id` now
renders a closed `Fotos de evidencia` disclosure; opening it reads
`GET /api/ordenes/{id}/evidencias` once, and each stage's bytes are read only after an explicit
`Ver foto` through `GET /api/ordenes/{id}/evidencias/{tipo}` with `responseType: "blob"`. The
authorized blob becomes a local object URL that is revoked on close, on collapse, on a `403` denial,
on owner/session/route replacement and on destroy, and every completion is fenced so a closed panel
cannot acquire a preview. `403` is authoritative (the refused list and every preview are dropped, and
only a successful authorized read clears the latch); transient failures keep verified rows with a
GET-only retry; the server platform dispatches no read. Nothing is cached, persisted, optimistically
patched, logged, routed or turned into a public link, and no property access instruction or door code
enters the projection.

Two decisions are worth reviewing. **Demand-loaded disclosure.** Loading the metadata automatically
on mount broke **28 of the 31** pre-existing order-detail cases, because that page's specs assert the
exact request set; the disclosure keeps those 31 cases plus the T6E contracts intact (now 62/62 with
the new wiring case) and matches the repository's established pattern for sensitive content (property
access, customer history, lead follow-ups). **Additive port instead of widening the interface.**
`OperationsRepository` keeps its members and the evidence reads live in an `OrderEvidenceRepository`
carried by the same token and implemented by the same root repository, so neither composition,
providers, store lifetimes nor routes change. The alternative — adding the two members to
`OperationsRepository` — would have forced a two-line edit to
`domain/operations-contracts.spec.ts`, a file outside this candidate's authorized surfaces; the port
split keeps the change inside them and leaves that fixture valid. Both points are flagged for review,
not hidden.

Evidence (writer-observed, deterministic, synthetic fixtures, no live call): viewer spec **11/11**
(no read before the disclosure opens; the exact metadata request and the strict decode including the
duplicate-stage refusal; verified-empty; one retry read; the `403` latch and its clearance; the
explicit blob read with its response type and conflict context; object-URL creation and revocation on
close, collapse and destroy with the cancelled in-flight read; the denial that drops list and
previews; the pending completion fenced by that denial; no dispatch on the server platform), order
detail specs **62/62**, `features/operations` **1367/1367 across 45 files**, `experiences/staff`
**120/120** (T3 unchanged), `tsc -p tsconfig.app.json` and `tsc -p tsconfig.spec.json` exit `0`,
`npm run build` exit `0` with the known initial-bundle and `agenda-board.css` budget warnings, and
Prettier `--check` clean on the touched files. PRESERVE: the pre-existing detail cases, the staff
upload behaviour, the JSON/multipart transition, the store gate and every other repository contract
still pass.

Production guidance was written down, not applied: the Railway persistent volume is declared in the
service (never in the `Dockerfile` or `railway.json`), mounted at `/data/evidencia` with
`EVIDENCIA_DIR=/data/evidencia`, optional `EVIDENCIA_MAXIMO_BYTES=5242880` and
`EVIDENCIA_MAXIMO_PIXELS=4096`; it survives a redeploy, dies with the volume, has no backup policy yet
and assumes a single instance; the static frontend host stays unchanged and HTTPS is required. No
volume creation, deployment, database command, deletion, credential or live user data is involved.
Live backend/CORS, the evidence `403` for assigned staff and portal customers, redaction, the sanitized
`500`, browser keyboard/responsive acceptance and native review remain pending, so T4 stays
**pending verification**.

### L15 — T4 correction: blank uploader is the documented absence; fence proof added

One bounded correction after the independent verifier returned **PASS with one low finding**: the
viewer printed an empty field when `subidoPor` was a blank string (for example `""`), although the
documented absence copy is `No registrado`. Reproduced through the public viewer first — the new case
failed with `expected '' to be 'No registrado'` — and then fixed only at presentation: `null`, blank and
whitespace-only names all render `No registrado`, while a nonblank supplied name is printed verbatim,
neither trimmed nor rewritten. The strict decode, the wire shape, the denial policy, the root
lifetimes and the object-URL rules were not touched, and no new normalization was added to the domain
or the source.

The same continuation closed the targeted proof gap with the existing harness instead of new
infrastructure. In the order-detail spec, a **deferred metadata read** is interrupted by an owner
route replacement: the request is cancelled and cannot be flushed, no stale row survives, and the new
owner mounts its own closed disclosure with no preview and no `Cargando evidencias` state. A **deferred
bytes read** is interrupted by a logout after a ready preview exists: the object URL is revoked, the
read is cancelled and no protected DOM remains. Both cases assert that no non-`GET` request is
dispatched, so fencing a read never turns into a write or a replay. A temporary mutation that removed
the preview release made the session case fail (`expected [] to deeply equal [ 'blob:detail-1' ]`) and
was restored immediately, which shows the new assertion actually bites rather than passing vacuously.

Evidence (writer-observed, deterministic, synthetic fixtures, no live call): viewer spec **13/13**,
order detail specs **64/64**, `features/operations` **1371/1371 across 45 files**, `experiences/staff`
**120/120**, `tsc -p tsconfig.app.json` and `tsc -p tsconfig.spec.json` exit `0`, `npm run build` exit
`0` with the unchanged budget warnings, and Prettier `--check` clean on the touched files. The parent
confirmed **1487/1487** operations + staff before this correction; the four added cases bring that pair
to **1491/1491**. PRESERVE: every pre-existing detail, upload and viewer case still passes. No policy,
root lifetime, route, provider or storage change was made; no Git operation, live API, database or
Railway action was performed and `environment.ts` was neither read nor edited. Remaining gaps are
unchanged: no live backend/CORS, no Railway volume, no cross-profile permission/redaction run, no
browser keyboard/responsive acceptance and no native review.

### L16 — Tracking-only closeout of T4 (technical implementation, not live acceptance)

This continuation edited **only this file**: no application or backend source, no test, no Git
operation, no live call, no database or Railway action, and no read or edit of `environment.ts`.
T4 is recorded as the local frontend checkpoint **`576c73d`** with the presentation-only blank-uploader
correction applied. After that fix the parent observed **77/77** on its own suite, the writer observed
**1491/1491** for `features/operations` + `experiences/staff`, and the production build prerendered
**seven static routes** while keeping only the known budget warnings (initial bundle and
`agenda-board.css`).

T4's native lineage **`review-a67820aa95ec9eda` is closed approved**, and the authority was burned
through the acknowledgement, so it cannot be reused. That approval covers the reviewed candidate and is
**not** a delivery approval: no publish, deployment, release or delivery commit exists or is implied,
and the delivery commit stays unassigned. T1's native lineage `review-be70df16f2990633` remains blocked
(admission refused) and T3's native review still never started (provider unavailable at START,
`lineage_created: false`); neither gap is affected by T4's approval.

Three informational follow-ups are recorded as **later work, not defects of this candidate and not
reopening it**: **R2-001** the documented `subidoPor` property may be absent from a real response
rather than `null`, which the strict decoder would answer with `INVALID_RESPONSE`; **R3-001** and
**R4-001** the per-open denial latch is cleared on collapse, so a reopen that then fails transiently
presents a retryable error instead of the earlier permission outcome. Each needs its own decision and
proof, so none is corrected here.

The task boxes for T3 and T4 are now marked as technically implemented to match T1/T2, with the status
lines, the acceptance boundary and this log keeping the distinction explicit: technical implementation
is not live acceptance. The production configuration (Railway volume at `/data/evidencia`,
`EVIDENCIA_DIR`, the optional caps) remains documented rather than applied, no live acceptance exists
for any task, and no deletion, cleanup or volume creation was performed. Verification for this
continuation is documentation-only: Prettier check on this file, plus a link/label check against the
recorded facts. RED/GREEN are not active here by justified exception — there is no runtime behaviour
to observe in a tracking-only edit.
