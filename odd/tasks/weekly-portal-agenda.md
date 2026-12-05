# Weekly agenda for both private portals

Feature: the authenticated customer portal and the field-staff experience open on a weekly agenda of
their own services, drawn with the calendar already used by the Operations agenda instead of a second
one. The work spans two repositories — this frontend and `D:\java\sistema_the_real_maids` — and this
document is only its tracking artifact: T1 implements nothing.

## Specs

- **S1.** Human request, verbatim (Spanish): "quiero que tanto los clientes y personal de campo en su
  portal, vean su agenda semanal en primera vista en un calendario usando el mismo componente de
  calendario que hemos usado en la agenda del modeulo de operaciones. Esta vista de agenda debe ser
  una nueva seccion".
- **S2.** Accepted option, verbatim: "Ambos portales, con cambio de backend". Recorded as the chosen
  label only; it adds no requirement beyond S1.

## Tasks

- **T1.** Tracking bootstrap: create this document. Docs-only, so no behavior test cycle applies and
  none is claimed; acceptance for the task itself is Prettier write/check plus validation of every
  relative link. Done as of L5; the feature it tracks remains unimplemented.
- **T2.** Backend, in the separate repository and as its own local work unit: a customer-own agenda
  query that reuses the existing own-order authority (`ORDEN_LEER_PROPIA`) with the customer resolved
  on the server from the authenticated session, so no customer identifier travels from the client.
  Docs and tests belong to the same unit. Operations permissions, `ASIGNACION_LEER`/`ASIGNACION_LEER_PROPIA`
  and the existing `GET /api/agenda` contract stay unchanged.
- **T3.** Frontend: add the new agenda section to both private experiences (`/portal` and `/staff`)
  and feed it with the shared calendar — one board/layout, no copy of the Operations component. Ship
  source, presentation and route tests together, then request independent verification. Done as two
  local commits, `5fc1f30` (transport/state) and `03ac24b` (routed consumer, board, docs and their
  route/session/denial/locale regressions), with the evidence and the still-open gaps in L12 and L13.

## Boundaries

| Unit        | Repository                       | Local state                                                                                       |
| ----------- | -------------------------------- | ------------------------------------------------------------------------------------------------- |
| T2 backend  | `D:\java\sistema_the_real_maids` | local commit `156f393`, built on `d4bc12e`; 734 changed lines across 7 files; review approved     |
| T3 frontend | this repository                  | local commits `5fc1f30` (447 lines) and `03ac24b` (1,344 lines), both on `7bcd8a3`; no push/merge |

T2 in the separate repository adds the customer-own window only: `GET /api/agenda/propia` under
`ORDEN_LEER_PROPIA`, with the customer resolved on the server from the authenticated account, the
shared `AgendaResponse` body and `asignados` always empty. `GET /api/agenda`, its permissions and its
optional `idPersonal` filter are unchanged. Its reported evidence is 59/59 in the writer's run, an
independent 58/58 from an earlier revision plus a diagnosed non-positive-id guard, and a parent
correction that closed at 9/9; its native review closed as `review-72cd9c28482188f3` with two
non-blocking avisos (the mocked inverted-range test uses equal dates), and nothing has run against a
live database (see L9).

Execution bounds for T2+T3: about 600–850 authored lines total, kept as separate repositories and
separate review slices so each slice is reviewable on its own. That forecast stays as it was written
so the miss is visible: the authored total came to 2,525 changed lines — T2 734, T3 447 in `5fc1f30`
and 1,344 in `03ac24b` — roughly three times the upper bound, recorded rather than folded back into
the estimate. The slice separation held. Publishing is not authorized — no push, deploy or release —
and any risk found must be raised for a human decision instead of being resolved locally. Nothing was
staged or committed by this bootstrap (T1); the slices above were committed later, by the parent.

## Log

- L1 (user, verbatim): "quiero que tanto los clientes y personal de campo en su portal, vean su
  agenda semanal en primera vista en un calendario usando el mismo componente de calendario que hemos
  usado en la agenda del modeulo de operaciones. Esta vista de agenda debe ser una nueva seccion".
- L2 (user, accepted option, verbatim): "Ambos portales, con cambio de backend". Decision: a separate
  authenticated customer-own agenda query whose scope the backend derives from the authenticated
  session; the staff side keeps the existing `GET /api/agenda` under `ASIGNACION_LEER_PROPIA`; the
  Operations permissions and the Operations board are left intact.
- L3 (repository context, read-only inspection): the existing calendar is
  [agenda-board.ts](../../src/app/features/operations/presentation/components/agenda-board/agenda-board.ts)
  over [agenda-layout.ts](../../src/app/features/operations/presentation/navigation/agenda-layout.ts);
  its read path is [agenda-http.source.ts](../../src/app/features/operations/infrastructure/source/agenda-http.source.ts)
  sending `GET /api/agenda?desde&hasta&idPersonal`, while the backend `AgendaController` requires
  `ASIGNACION_LEER` or `ASIGNACION_LEER_PROPIA`. The two consumers that would gain the section are
  [portal.routes.ts](../../src/app/experiences/portal/portal.routes.ts) with its shell section list and
  [staff.routes.ts](../../src/app/experiences/staff/staff.routes.ts) with its two current entries.
  Base: `main` at `7bcd8a3`; backend branch `mateo`.
- L4 (pre-existing working tree, out of scope): `src/app/experiences/admin/admin.routes.ts`,
  `src/app/features/operations/presentation/pages/service-order-detail-page/service-order-detail-page.testing.ts`
  and `src/environments/environment.ts` were already modified before this document existed. They are
  outside this work unit and were not edited, staged or reverted.
- L5 (evidence, this bootstrap only): Prettier `--write` and `--check` ran on this file, and the five
  relative links above resolve to files that exist. No feature evidence exists yet for T2 or T3: no
  endpoint, no route, no read, no test run and no build has been observed, and the change is
  unstaged and uncommitted. Every later reference to tests, builds or browser behaviour must record
  what was actually observed.
- L6 (T2, reported by the orchestrating parent; not observed here): the backend slice is local commit
  `156f393` on top of `d4bc12e` in `D:\java\sistema_the_real_maids`, 734 changed lines across 7
  files (`backend/README.md`, `AgendaController`, `ProgramacionRepository`, `ProgramacionService` and
  three test classes). It exposes `GET /api/agenda/propia` under `ORDEN_LEER_PROPIA`, resolving the
  customer on the server, and leaves `GET /api/agenda` and its permissions untouched. Reported
  evidence: 59/59 in the writer's run, an independent 58/58 from an earlier revision plus a diagnosed
  non-positive-id guard, and a parent correction run that closed at 9/9. Native review is still
  pending and nothing has run against a live MySQL database.
- L7 (T3 implementation, this slice): `/portal/agenda` and `/staff/agenda` now mount ONE shared view
  ([weekly-own-agenda-page.ts](../../src/app/features/operations/presentation/pages/weekly-own-agenda-page/weekly-own-agenda-page.ts))
  over the existing `AgendaBoard`/`agendaWeekWindow`; no calendar library, no second store and no copy
  of the Operations board. The route data picks the read and the destination: the portal uses the new
  customer-own `GET /api/agenda/propia` (date-only, `asignados` empty) and the staff tree the existing
  date-only `GET /api/agenda`; cards open `/portal/services/:id` or `/staff/services/:id` only. The
  board gained one default-preserving input so the customer copy never claims «Sin personal
  asignado», and its week column weekday now resolves in the consumer's locale (Spanish unchanged).
  Both shells list «Mi agenda» first; at this checkpoint `/portal` still opened `requests` and
  `/staff` still opened `services`, and the agenda routes were declared last because the composition
  test pinned that order without being editable. L10 supersedes both decisions.
- L8 (T3 evidence, observed here): RED was the missing `getOwnAgenda`/`GetOwnAgendaUseCase` (compile
  failures), the unknown `assignedStaffVisible` binding, the missing copy keys and the routes/shells
  the specs already expected. GREEN: one combined run of `features/operations`, `experiences`,
  `core` and the root route specs passed 2186/2186 across 93 files; `tsc` on `tsconfig.app.json` and
  `tsconfig.spec.json` is clean; Prettier `--write` and `--check` pass on every touched file. No
  production build was run: it writes outside the authorized edit surfaces. Nothing was verified
  against a running API or browser, native review is unrun, and nothing is staged or committed — the
  three pre-existing dirty files listed in L4 are byte-identical to their state before this slice.
- L9 (T2, reported by the orchestrating parent; not observed here): the backend slice's native review
  closed as `review-72cd9c28482188f3` on `156f393`, with two non-blocking avisos on the mocked
  inverted-range test, which compares equal dates instead of a genuinely inverted range. Nothing on
  this side changes because of it, and the same baseline, live-database and browser gaps remain.
- L10 (T3 correction, this slice): the user reaffirmed the verbatim «en primera vista» requirement and
  confirmed that the agenda is meant to be the first view on entry, not only the first navigation
  link. Both empty child redirects now point at `agenda`, so bare `/portal` and `/staff` land on the
  weekly view; every other destination, deep link and audience guard is untouched, and a guarded guest
  keeps landing on `/login?returnUrl=%2Fportal%2Fagenda` (or `%2Fstaff%2Fagenda`) with no private read.
  `src/app/app.routes.spec.ts` was authorized for this slice and rewritten to assert the declared
  redirect destination and the child paths instead of positional indexes, keeping its existing
  service/detail coverage; the agenda route declarations therefore stay where they are. A `403` now
  also retires an already verified week on this page: no card, no order link and no board, and a later
  transient failure cannot bring the denied records back — only a successful authorized read clears
  the latch. The latch lives in
  [weekly-own-agenda-page.ts](../../src/app/features/operations/presentation/pages/weekly-own-agenda-page/weekly-own-agenda-page.ts),
  so `AgendaStore`'s same-key stale retention and the `/admin/operations/agenda` consumer are
  unchanged and no global auth behaviour was added.
- L11 (T3 correction evidence, observed here): RED — both bare entries still opened
  requests/services, the destination assertions failed, and the denied week still drew its previous
  card. GREEN — `features/operations`, `experiences`, `core` and the root route specs passed
  2193/2193 across 93 files, including the `403` retirement (no old record, no later resurrection),
  the transient-failure stale pair and the untouched Operations agenda spec; `tsc` on
  `tsconfig.app.json` and `tsconfig.spec.json` is clean; Prettier `--write`/`--check` pass on every
  touched file. The production build was left to the parent (build output under the ignored `dist/`
  is verification output, not a source edit). Still open: live backend/CORS, browser acceptance and
  native review of this frontend slice; nothing is staged or committed, and the three L4 files are
  still byte-identical.
- L12 (T3 integration and verification, reported by the orchestrating parent; the commit contents were
  re-read here): the frontend slice is now two local commits on `7bcd8a3`. `5fc1f30` carries the
  customer-own agenda transport and state — 447 changed lines across 11 files. `03ac24b` carries the
  routed portal/staff consumer, the `assignedStaffVisible` board input, the agenda copy, `docs/README.md`
  and their tests — 1,344 changed lines across 20 files — and is deliberately one portal behaviour with
  its route, session, denial and locale regressions together, not a separable pile. T2's `156f393` is
  closed for this unit: its native review `review-72cd9c28482188f3` was approved and consumed, and both
  advisories only need an equal-date MockMvc fixture, so they are not production failures.
  Reported evidence: the four targeted specs pass 64/64 in the parent's run and 64/64 independently;
  the writer's affected-suite run passed 2,193/2,193 across 93 files; both typechecks and Prettier pass.
  The parent's `npx --no-install ng build` exited 0 and prerendered seven routes, with the bundle
  warning 774.54/500 kB and the agenda stylesheet 7.44/4 kB, plus a test warning that
  `src/test-setup.ts` is bundled but not typechecked. L11's "build left to the parent" is therefore
  closed; nothing above about the earlier RED/GREEN runs changes.
- L13 (T3 native review and remaining gaps, reported by the orchestrating parent; nothing retried
  here): each exact committed slice was submitted on its own, and each submission failed to START with
  `candidate-owner-preparation-failed` / `ETIMEDOUT`. The actor is unknown, no lineage exists, there is
  no approval and there was no automatic retry; the provider's `next_action` is
  `resolve-native-operation-failure`, so this document records the failure and does not diagnose or
  retry it. Risk, recorded as the parent's item 2: the frontend slice has no native review at all —
  the passing suites are technical evidence, not review. Still open on this side: live MySQL, the real
  `ORDEN_LEER_PROPIA` / `ASIGNACION_LEER_PROPIA` split, CORS, `asignados` redaction as observed on the
  wire, browser keyboard/responsive acceptance, and the full frontend suite (only the affected 93 spec
  files ran). No push, deployment or merge happened; this tracking document is itself still untracked,
  and the three L4 files stay byte-identical.
