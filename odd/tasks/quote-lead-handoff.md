# Public quote → structured lead fields → guided request

Replace the packed `observacion` literals with their own fields, offer the real web-visible service types
on the public form, and let an operator turn a lead into a service request from the lead itself. Tracking-only
bootstrap: no code, tests, commits or data changes. Frontend + `D:/java/sistema_the_real_maids`, backend first.

## Specs

- **S1.** (user, original request, verbatim incl. its typos) "está muy bien, ya lo verifique y tood está correcto, pero esos datos de observacion lo crrecto sería que estuvieran en campos propios, además los tipos de servicio no son los mismos que se encuentran para las órdenes/ solicitude, y tmb a parte deberia haber una forma de facilitar llevar esos datos del rpospecto para creale una solicitud enseguida. Alguna pregunta?" — carries three asks: (a) the observation literals belong in their own fields; (b) the public service types differ from the ones used by requests/orders; (c) the lead's data should reach a request with little friction.
- **S2.** (user, option selected) "Solo los activos marcados como visibles en la web" — the public list is the active service types flagged as web-visible, not a separate public list.
- **S3.** (user, option selected) "Una acción guiada desde el prospecto" — the handoff starts from the lead, as a guided operator action.
- **S4.** (user, option selected) "podemos eliminarlos porque la verdad estamos en entorno de desarrollo, no hay nada de datos reales ni en produccion ni en este entorno" — about the observations already stored; refined by the final accepted authorization in D2, which chose **not** to delete or migrate them.
- **S5.** (user, option selected) "Mantener la regla actual" — the existing duplicate-email/dedup rule on capture stays as it is.
- **S6.** (user, option selected) "Sí, implementá en ambos repositorios" — frontend and backend, in slices.

## Decisions

Redaction of the accepted scope agreed with the user; this section paraphrases scope, it is **not** a
verbatim quote (the quotes live in S1–S6 and in L1–L2).

- **D1 — Public-only projection.** The new own fields hold exactly what the public form captures (postal
  code, requested service, home size, preferred day). No internal CRM-only columns, no invented fields,
  no captions reused as data (S1a).
- **D2 — History is left untouched.** The final authorization explicitly chose to leave the existing
  observations alone: **no migration, no backfill, no repair, no deletion of existing prospectos**. The
  structured fields apply to captures made after the change. Additive schema (nullable columns, and the
  mark in D3) may be necessary for that; additive schema is **not** a data migration and the two must not
  be confused. Existing rows keep rendering their stored observation text as-is (S1a, S4).
- **D3 — Web visibility is a backend-managed mark.** The public catalogue requires both the existing
  `activo` state and a new web-visible flag; that flag is set by the backend/project (seed or data, not
  by a screen). No new administration screen is added, and `activo` alone is not the web criterion. The
  frontend never infers the flag from a role or a name (S2).
- **D4 — One canonical service type.** The public selector offers the same `tipo_servicio` rows that
  requests and orders use, so the lead stores that service type **ID**; no parallel public list, no label
  matching and no mapping table. Display labels may stay public-facing, but the stored identity is the
  shared one (S1b, S6).
- **D5 — Guided, operator-confirmed handoff.** On a verified lead, an explicit operator action confirms
  the linked customer, the property and the service type before creating the request through the existing
  request creation path. No automatic request, no inferred customer/property/price/availability, and
  backend validation stays authoritative (S1c, S3).
- **D6 — Preserve current CRM behaviour.** The non-enumerable public response and the duplicate-email
  rule are unchanged; dedup stays server-side (S5).
- **D7 — Prior reports and boundaries preserved.** Earlier acceptance evidence recorded for the quote
  capture and the CRM lead slices is not reopened or superseded by this document. Out of scope: prices,
  quotations, orders, scheduling, availability commitments, catalogue administration UI, role ACL
  inference, secrets, and any edit outside the slices enumerated in Tasks.

## Evidence

Read-only inspection only; no build, test, backend, database or service was run.

| Observed                                                                                                                                                                                                          | Where                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| The public capture accepts exactly eight fields and stores only name/phone/email plus a controlled literal string `"Solicitud pública de cotización. ZIP: …"` in `observacion`; `direccionReferencia` stays null. | `PublicQuoteDtos.Solicitud`, `PublicQuoteService.observacion` (backend `83c5b98`) |
| `TipoServicio` has `activo` but **no** web-visibility column, so D3/D2 need an additive schema change.                                                                                                            | `entity/TipoServicio.java`                                                        |
| Internal service types come from `GET /api/catalogos/tipos-servicio` (`ServiceTypeSummary`, active-only projection), the same catalogue the request editor uses.                                                  | `features/service-catalog`, `service-request-editor.ts`                           |
| A request is created with `customerId`, `propertyId`, `serviceTypeId`, `description`, `desiredDate`; it requires a customer **and** one of that customer's properties.                                            | `CreateServiceRequestParams`                                                      |
| The lead projection has no location/type/size/preferred-day fields; conversion returns a `Customer` (`convertLead`), so the guided action may need the existing conversion and property flows.                    | `domain/entities/lead.entity.ts`, `acquisition.repository.ts`                     |
| Backend branch `feature/quote-lead-handoff` exists at `83c5b98` with no feature commit yet.                                                                                                                       | `git log --oneline -3`                                                            |

## Tasks

- [x] T1 — S1–S4: contract exploration and spec delta; inspect the actual OpenAPI/SQL for `prospecto`,
      `tipo_servicio`, `categoria_servicio` and `solicitud_servicio` and settle, in writing: the exact
      structured field set and their types, the additive columns, the web-visibility mark, and whether the
      closed cleaning-type/home-size literals survive alongside the canonical service type. risk: medium ·
      slice: docs/spec · commit: none (mapped; no code, no separate artefact — recorded in L4).
- [x] T2 — S1–S2, S4–S6: backend in `D:/java/sistema_the_real_maids` on `feature/quote-lead-handoff`:
      additive schema plus the web-visible mark, the public catalogue/exposure of those service types, and
      capture of the new fields only for new submissions; existing observations untouched (no backfill, no
      deletion), dedup and the non-enumerable response preserved. risk: high (public write + schema) ·
      slice: backend · commit: `d35a6f2` (T2a) and `830fca5` (T2b), both committed only.
- [x] T3 — S1–S2, S4: frontend public form posts the canonical web-visible service type and the
      structured values, and the lead detail renders them as their own fields (public-only projection) while
      older records still show their stored observation. risk: medium · slice: frontend ·
      commit: `1881551` (T3a) and `6ffc9e2` (T3b), both committed only.
- [x] T4 — S1, S3: guided action on the verified lead detail — explicit operator confirmation of the
      linked customer, chosen property and canonical service type, then the existing request creation;
      reuse the existing conversion/property/request flows where they already exist, no automatic
      request and no invented customer, property or price. risk: high (cross-feature write) · slice:
      frontend, plus the protected backend link read it needs · commit: `fd8d3b1` and `8e2dac0` (T4a
      backend), `8018a94` (T4b guided prefill) and `73f3202` (T4c handoff), all committed only; T4c has
      no native approval — a recorded gap, not an approval (L10).
- [x] T5 — S1–S6: verification and documentation: focused and full suites in both repositories, production
      build, evidence recorded in `README.md`, `docs/README.md` and this log, with live backend/CORS,
      permission and browser acceptance declared as pending unless actually observed. risk: medium ·
      slice: verification/docs · commit: none (documentation delta only, see L11).

## Log

- L1: "está muy bien, ya lo verifique y tood está correcto, pero esos datos de observacion lo crrecto
  sería que estuvieran en campos propios, además los tipos de servicio no son los mismos que se encuentran
  para las órdenes/ solicitude, y tmb a parte deberia haber una forma de facilitar llevar esos datos del
  rpospecto para creale una solicitud enseguida. Alguna pregunta?" (original message, typos preserved).
- L2: Selected options, verbatim: «Solo los activos marcados como visibles en la web» (S2); «Una acción
  guiada desde el prospecto» (S3); «podemos eliminarlos porque la verdad estamos en entorno de desarrollo,
  no hay nada de datos reales ni en produccion ni en este entorno» (S4); «Mantener la regla actual» (S5);
  «Sí, implementá en ambos repositorios» (S6). Final accepted authorization: leave the old observations
  untouched — no migration, no backfill, no deletion of existing records; the structured fields are for
  future new captures only; additive schema may be necessary and is not a data migration; the web
  visibility mark is backend-managed with no new administration screen; preserve the CRM dedup rule and
  the prior reports; public-only field projection; one canonical service type ID; explicit operator
  confirmation for the request after the linked customer/property choice, reusing existing flows where
  they exist; no broad unauthorized edits.
- L3: Bootstrap scope exclusion and evidence. Only this document was created: no code, tests, builds,
  commits or staging; no backend, database or service was started and no SQL was executed. `git status`
  showed the pre-existing local modification of `src/environments/environment.ts`, which was not read,
  diffed, printed, staged or touched, and no other file was modified. Test-first does not apply here and
  is a justified exception (documentation-only change) with no RED/GREEN claimed; verification was
  `npx --no-install prettier --write odd/tasks/quote-lead-handoff.md`, its `--check` and
  `git diff --check -- odd/tasks/quote-lead-handoff.md`.
- L4: T1 mapped, no code. The structured projection is exactly what the public form captures — postal
  code, requested service, home size and preferred day — and nothing else: no internal CRM-only columns,
  no caption reused as data. The public service type is the shared `tipo_servicio` identity, so the lead
  stores that ID and no parallel public list, label match or mapping table is introduced. Web visibility is
  a backend-managed mark that combines with `activo`, set by seed/data and never by a screen and never
  inferred from a role or a name. The closed cleaning-type/home-size literals do not survive as data beside
  the canonical type — keeping both would create two sources of truth for the same fact — so the previous
  observation-packed text is legacy display only. Additive nullable columns (plus the mark) cover the new
  fields; the existing observations are neither migrated nor deleted.
- L5: T2a backend `d35a6f2` (627 lines) and T2b backend `830fca5` (+890/−202) on
  `feature/quote-lead-handoff`, in `D:/java/sistema_the_real_maids`. T2a: native review
  `review-ba76b8b08bd1ac46` approved; 14/14 parent and independent tests plus a 62-test worker regression.
  The `V17` migration is default-off and was **not** applied, so the mark starts off and no service type is
  publicly visible until it is set. T2b: native review `review-a6bae1973dd1a0fe` approved; 117/117 parent
  and independent, worker 138. It adds the structured optional detail and the new strict `serviceTypeId` as
  one joint release with T2a, so no old cleaning-type literal is guessed or fallback-parsed. `V18` is
  additive and was **not** applied; no prior observation or prospecto record was changed.
- L6: T3a frontend `1881551` (+892/−101) and T3b frontend `6ffc9e2` (+455/−8). Behaviour: the public form
  reads the web-visible active catalogue and posts the canonical service type ID with the structured
  values; the verified lead detail renders those values as their own fields, while records captured before
  the change keep showing their stored observation text. Combined parent run 292/292 across 15 files and a
  production build exit 0 reporting seven static routes; the independent source/spec review reported no
  blocking findings. Both committed-only native attempts reached START and ended `ETIMEDOUT` in the
  provider with no lineage and were not retried, so the frontend slice has no native approval — a recorded
  gap, not an approval. No frontend environment change: `src/environments/environment.ts` was not read,
  diffed, printed, staged or modified, no secret was added, and the existing capture (server-side dedup,
  non-enumerable response, Turnstile verified server-side) is preserved. No live backend/CORS or cross-stack
  run was observed, and the `V17`/`V18` migrations remain unapplied.
- L7: Status and method for this documentation delta. T1 is mapped, T2 and T3 are implemented and committed
  in their repositories, T4 is in progress and T5 is pending; nothing beyond that evidence is claimed, and
  the previously recorded observational/compatibility gaps stay open. Scope was documentation only:
  `odd/tasks/quote-lead-handoff.md` and `docs/README.md`, no source, configuration or credential file read
  or edited, no staging, no commit. Test-first does not apply and is a justified exception
  (documentation-only change, no executable behaviour) with no RED/GREEN claimed; verification was
  `npx --no-install prettier --write` and `--check` on both paths plus
  `git diff --check -- docs/README.md`, with formatting kept scoped to the added text.
- L8: T4a backend `fd8d3b1` (protected prospect customer link) and `8e2dac0` (nonpositive identities
  omitted) on `feature/quote-lead-handoff`, in `D:/java/sistema_the_real_maids`. The protected detail
  reports `idClienteVinculado` from the client row that really references the prospect: one read by id,
  no lock, no state filter, so an inactive client keeps its id and is revalidated by the existing
  customer read. The key is omitted without a link, with ambiguous cardinality (the case conversion
  itself rejects) and for a null/zero/negative identity; cardinality is decided before the value is
  looked at. Nothing is derived from email, actor role or the `convertido` flag, no other client field
  is published, and the list response plus `CLIENTE_LEER` are unchanged. Native review
  `review-e68f001df1da275c` and `review-156d96580f4b0a00` approved; 68 backend parent tests that need no
  database; the independent source review reported one finding, which `8e2dac0` corrected.
- L9: T4b frontend `8018a94` (+824/−19). `ServiceRequestPrefill` is CREATE-only in-memory context, never
  a wire payload and never an authorization claim. The customer is immutable and re-read through the
  existing detail entry, so dispatch needs a fresh, successful, active projection of the same id; an
  expired/failed/loading/inactive/non-int32 identity blocks the save with its own message. Property and
  service type are optional seeds that pass the same positive-int32 rule as a picked choice, the
  preferred day stays the literal calendar day, the owner-property list follows the captured owner and a
  seeded property can be cleared; an edit never accepts a prefill. Parent run 168/168, independent
  source pass, native review `review-d74d91f76f490e6d` approved.
- L10: T4c frontend `73f3202` (+1134/−18). On a verified prospect captured by the public form,
  `Crear solicitud` opens a private guide that verifies the linked customer through the existing detail
  read and offers two explicit continuations: the unchanged create-only request editor (owner of the
  property choice) or creating a property for the same customer and resuming the guide. The guide sends
  nothing: no automatic request, no inferred customer/property/price/availability, no customer from the
  email and no guided editing of an existing property. An unconverted prospect without a published link
  goes through the existing explicit conversion and resumes only after that confirmed dialog closes; a
  converted one without a link is explained and re-read instead of guessing. Route owner/revision,
  loaded prospect, session generation and the open overlay fence every step. Parent run 282/282 and
  independent source pass. The committed-only native attempt reached START and ended
  `candidate-owner-preparation-failed`/`ETIMEDOUT` with no lineage and was not retried, so T4c has **no**
  native approval — a recorded gap, not an approval.
- L11: T5 technical pass and documentation delta; nothing here is acceptance or a rollout approval.
  Frontend: `npx --no-install ng test --watch=false` → 4650/4650 across 260 files; production
  `npx --no-install ng build --configuration production` → exit 0, seven prerendered routes, only the
  existing warnings (initial bundle 759.49/500 kB, `agenda-board.css` 7.44/4 kB). Backend: one offline
  selector run, `./mvnw -o -Dtest=PublicQuoteServiceTypeMigracionTest,PublicQuoteServiceTypeServiceTest,
PublicQuoteServiceTypeApiTest,PublicQuoteDtosTest,PublicQuoteServiceTest,PublicQuoteApiTest,
PublicQuoteCapturaEstructuradaMigracionTest,PublicQuoteMigracionTest,PublicQuotePropiedadesTest,
ProspectoApiTest,CaptacionServiceTest test` → 148/148, no whole-backend suite. No deployment, no live
  database, no Turnstile challenge, no CORS, no permission/redaction and no browser keyboard/responsive
  check was executed; `V17`/`V18` remain unapplied, no web mark was set, no prospecto record was
  migrated/marked/deleted and no source or environment file changed. `docs/README.md` now carries the
  T4a/T4b/T4c bullets, the evidence and a minimal staging checklist (release together because of
  `serviceTypeId`, verify `V17`/`V18` on an approved isolated database before any deployment, mark the
  intended active service types on purpose, use a new distinct test contact with a valid widget, confirm
  the four fields, convert/choose/add property, verify active owner and types, submit explicitly, and
  expect no guided property editing, no automatic property selection and no duplicate-email change);
  `README.md` got only a concise Spanish operator pointer. `AGENTS.md` was deliberately not edited to
  avoid unrelated CRLF churn. Test-first is a justified exception (documentation-only change) with no
  RED/GREEN claimed. No environment file was read, diffed, printed, staged or touched.
- L12: Final verification of this documentation delta: `npx --no-install prettier --write` and
  `--check` on `README.md` and `odd/tasks/quote-lead-handoff.md` (clean), `git diff --check` on the three
  edited paths (clean) and a byte check confirming `docs/README.md` kept its pre-existing CRLF/LF layout
  (`docs/` is prettier-ignored), so the diff holds only the added text. Nothing was staged or committed.
