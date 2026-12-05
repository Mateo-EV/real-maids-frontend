# Operations — area D

Domain coverage of requests, quotes, contracts, orders, scheduling and assignments (M04/M05/M07/M08, RF04–RF06/RF08–RF09, HU04–HU06/HU08–HU09; RNF09/RNF10/RNF12). All ten assigned SQL tables are represented. WP7 T5 adds request list/detail HTTP transport, a repository implementation, stateless read/write application actions and opt-in composition. A root presentation read store is also implemented. Standalone read-only request inbox and detail consumers are implemented in separate checkpoints. Application-root composition and protected lazy request routes now connect both consumers through the approved Operaciones entry. No dependency changes are added. Backend capabilities are not evidence of a finished frontend workflow.

## WP7 T5 — Request-read HTTP boundary

The root-provided [ServiceRequestsHttpSource](infrastructure/source/service-requests-http.source.ts) implements cold list/detail GETs for M04/RF04/HU04/P05 (RNF09/RNF10/RNF12). It is connected to application read actions through the repository boundary below to the routed read consumers.

- `GET /api/solicitudes` maps optional customer/state/registration-calendar filters and shared offset/limit to `idCliente/estado/desde/hasta/pagina/tamanio`, default 0/20. Requested sizes above 100 remain transportable; validated effective server metadata determines the returned offset/limit/total. Preserve server order without slicing or fabricated totals. Server own-scope may override a requested customer filter; the adapter neither invents an authenticated customer ID nor rejects those legitimate returned IDs.
- `GET /api/solicitudes/{id}` validates positive int32 input and exact returned request identity. Unknown DTOs, pages, IDs, required fields, nullable/empty text, real calendars and explicit-offset instants are validated by the [feature-local decoder](infrastructure/source/service-requests-http.validation.ts). Desired dates stay calendar strings; registration/update instants map to Date, registrar names remain names rather than fabricated user IDs. No business timezone or browser-derived today is selected.
- Existing API-origin validation/auth interceptor policy is reused unchanged; SSR/unconfigured reads dispatch nothing, transfer cache is disabled, unsubscribe cancels and repeated subscriptions remain uncached. No retries, raw backend messages, credentials, demo fallback or storage policy is added. Safe typed failures include invalid/malformed success responses, including successful-status transport parse errors.

[OperationsRepositoryImpl](infrastructure/repositories/operations.repository-impl.ts) implements the entire existing interface and injects the root HTTP source. `getRequests`/`getRequest`, `createRequest`, `updateRequest` and `cancelRequest` delegate to it. `getOrders`/`getOrder` now delegate to the separate order HTTP source below. `createOrder`, `scheduleOrder`, `getActiveReschedulingReasons` and the WIP `replaceAssignments` also delegate to that source. The other 18 methods return a typed `UNSUPPORTED` failure with zero HTTP: `updateOrder`, `getAgenda`; quote list/detail/create/update and quote-line read/create/update; contract list/detail/create/update; order-status read/create/update; and full rescheduling-reason read/create/update. Active-reason consultation is not catalog administration. Historical unsupported counts below describe their own checkpoints; the current WIP inventory includes team replacement but not agenda repository forwarding. [ListServiceRequestsUseCase/GetServiceRequestByIdUseCase](application/use-cases/service-request-read.use-cases.ts) are stateless `execute()` actions. Opt-in [provideOperationsRequestReads](operations.providers.ts) aliases the domain token with `useExisting`, retaining the same root repository/source instances and existing HTTP/auth providers. It is installed in [application composition](../../core/config/app.config.ts) without changing existing HTTP/auth providers. Read consumers/navigation and request creation/update/cancellation state and consumers are connected below; orders/manual assignment/agenda and full WP7 remain pending.

Observed technical evidence: parent RED compiled with six expected failures/two passes; a later public successful-status parsing regression failed with UNKNOWN instead of INVALID_RESPONSE, then the local mapping fix passed **32/32** tests across the HTTP and existing domain-contract specs. Production browser/server build passed with one prerendered route, warning 646.28/500 kB. This is focused transport evidence, not a new full-suite run, live backend/CORS/permission/redaction or browser acceptance. The separate composition RED compiled with seven missing-GET failures/two passes (DI alias and all unsupported methods), then forwarding the two reads passed **60/60** Operations tests across four files and the same browser/SSR build with one prerendered route (646.28/500 kB warning). [Public composition tests](infrastructure/repositories/operations-read-composition.spec.ts) cover query/projection/error/cancellation forwarding, singleton aliasing and unsupported methods. Full T5/WP7 remain pending.

### Request presentation read state

Root [ServiceRequestsStore](presentation/state/service-requests.store.ts) exposes `observeRequests/selectRequests` and `observeRequest/selectRequest`; selectors return reactive snapshots (`result/loading/refreshing/error/expires`), not a copied current catalog. Caller query snapshots normalize defaults, blank/cased states and all documented filters before admission; invalid keys dispatch no HTTP or evict verified entries. Source order and effective page metadata remain unchanged.

The existing shared read-resource/session-scope pattern supplies 30000ms success-only freshness, checked on consumer reads/revisits without polling. Same-key reads share cancellation/refcounts; force joins an existing flight. Verified same-key results, including empty/zero, survive refresh failures with visible error state; failure never renews freshness. Each list/detail registry admits at most 20 entries and protects active views. Consumer subscriptions own activity; logout/expiry/identity or fixed-deadline replacement clears/fences data, while same-session renewal preserves it. SSR initializes neither auth nor reads. Cached presentation data is not authorization; no persistence, business timezone or browser-derived today is introduced.

[State tests](presentation/state/service-requests.store.spec.ts) first compiled with 13 expected failures/two passes; the final candidate passed **76/76** Operations tests across five files and browser/SSR build with one prerendered route (646.28/500 kB warning). This is not a new app-wide full-suite run or backend/browser acceptance. This state-only checkpoint added no root binding/routes/writes; the later integration below connects the read consumers without adding an unused future invalidation API.

### Approved consumer navigation

The user selected the new sidebar label `Operaciones` for the internal request → order → agenda workflow; other module entries remain unchanged. The first bounded consumer slice is read-only request list/detail, not quote/pricing or full P05 acceptance. No sidebar link, application provider installation or UI route is delivered by the helpers alone.

[Navigation helpers](presentation/navigation/service-request-page-context.ts) use zero-based URL `page`/`size` and shared offset=`page * size`/limit internally. Positive decimal int32 route IDs include leading zeros; malformed/duplicate/incomplete/overflow context defaults both fields to 0/20. Serialization checks safe aligned offset/limit, emits only numeric page/size and uses actual returned effective metadata. Requested sizes above 100 are not clamped by URL parsing; response-size caps belong to the transport. Existing staff/lead helpers and URL contracts are unchanged; no personal filters, credentials, roles or session identifiers are serialized.

[Helper tests](presentation/navigation/service-request-page-context.spec.ts) first compiled with eight expected failures/49 passes; the completed candidate passed **133/133** Operations tests across six files and browser/SSR build with one prerendered route. The current initial-bundle warning is 646.36/500 kB. This is technical helper evidence, not UI/live/backend/browser acceptance.

### Request inbox leaf checkpoint

[ServiceRequestsPage](presentation/pages/service-requests-page/service-requests-page.ts) observes/selects the existing root store with local paging controls and consumer-owned cancellation. It reuses CatalogFrame/Helm responsive table/cards and global theme: initial validated 0/20, actual server order/effective metadata and explicit detail-link page/size, no automatic duplicate read after a server-size change. Verified same-query stale data remains visible with updating/error/retry feedback; unrelated-query rows are hidden. One generation/revision/destruction-fenced out-of-range recovery is allowed per navigation/retry, without rewriting the stored page or fabricating totals. Session renewal preserves work; replacement clears old scope, and component teardown never destroys unrelated root observers. SSR/guest dispatch no reads.

[Inbox public tests](presentation/pages/service-requests-page/service-requests-page.spec.ts) observed RED15 failures/two passes, then GREEN **17/17** without weakening assertions. They cover effective navigation, safe text/null dates, cache refresh/errors, bounded recovery and lifecycle fences through actual store/HTTP/Router composition. No filters, KPIs, lookups, quote/pricing, role ACL or write controls are added. This leaf was checkpointed separately from detail; the protected integration below now connects both. Full T5 writes remain pending. Deterministic DOM evidence does not certify live backend/CORS, browser keyboard/responsive/AXE or backend authorization acceptance.

### Request detail leaf checkpoint

[ServiceRequestDetailPage](presentation/pages/service-request-detail-page/service-request-detail-page.ts) observes/selects the root detail resource with a positive decimal int32 route ID. Invalid IDs dispatch nothing; independent query-only page/size return-context updates do not restart the same-ID observation. Route replacement/destruction and session replacement release/fence the page's reads, without cancelling unrelated root observers or automatically retrying a detached old target. Same-session renewal preserves work. Successful cached reads/revisits use existing freshness; explicit retry forces GET. Verified same-ID stale data survives refresh/errors; malformed/wrong-target responses are never rendered as another request or a fabricated empty profile.

CatalogFrame/Helm renders supplied request/customer/property/service/status/registrar fields, literal calendar dates, UTC instants and plain-text nullable/empty description. No customer/staff/actor lookup, secrets, invented linked entity, role inference or write action is added. The explicit back link carries only validated numeric effective page/size; native browser-back restoration is not promised.

[Detail public tests](presentation/pages/service-request-detail-page/service-request-detail-page.spec.ts) observed RED13 failures/two passes then GREEN **15/15**, unchanged assertions. Stable combined Operations verification passed **165/165 across eight files** plus browser/SSR production build, one prerendered route, warning646.36/500kB. This includes both leaf consumers but is not a new app-wide full suite, production route/guard installation, live API/CORS/permissions/redaction or keyboard/responsive/browser acceptance. The separate integration below connects the root provider/protected routes/toast scopes and approved Operaciones sidebar entry; request writes and full T5/WP7 remain pending.

### Protected request-read integration

[OPERATIONS_ROUTES](operations.routes.ts) is lazy-loaded by the existing protected [admin shell routes](../../experiences/admin/admin.routes.ts). `/admin/operations` redirects to `requests`; `/admin/operations/requests` and `/admin/operations/requests/:id` lazy-load the two actual pages behind the unchanged auth guard. Each page route owns complete `provideCatalogToast()` providers and inherits the root stores. Operaciones is a new sidebar group destination; IAM/CRM/RRHH, the disabled Cotizaciones/Programaciones buttons (the disabled Landing entry was removed later), and the temporary `/admin` → users redirect are preserved. No orders/agenda route, new role ACL, service-type catalog consumer or write launcher is implied.

[Public integration tests](operations.routes.spec.ts), root DI and preserved admin/sidebar tests passed **49/49 across four files** after compiled RED15 failures/34 passes. Authentication cases use the actual root AuthStore login and interceptor against synthetic HTTP responses, checking exact existing returnUrl, Bearer, one bounded GET and no guest private reads. An intermediate failed run exposed test-fixture assumptions (not a reason to weaken security); the audit records corrections. Independent item2 guard verification passed **37/37 across three files** without severe findings. Current-root full verification passed **2245/2245 tests across 145 files** and browser/SSR production build, one prerendered route, warning **651.28/500 kB**. The earlier leaf build is not proof of this root delta. Live backend/CORS, backend authorization/redaction and Chrome/Edge/Firefox keyboard/responsive acceptance remain pending.

### Request creation application boundary (consumer connected below)

`ServiceRequestsHttpSource.createRequest()` adds a cold, captured-payload `POST /api/solicitudes` sending only `idCliente/idPropiedad/idTipoServicio/descripcion/fechaDeseada`. The [create-only validator](infrastructure/source/service-requests-create.validation.ts) checks positive int32 IDs, nullable text up to 2000 UTF-16 units and nullable real calendar dates. It preserves supplied text/null bytes for backend normalization; active references, ownership, business-clock date policy and actor remain backend-owned. No browser-derived today/timezone, client status/actor metadata or catalog lookup is introduced.

Successful unknown responses reuse the unchanged strict request decoder and must match the dispatched customer/property/service-type references. Action-specific safe failure copy preserves existing typed codes without changing read messages/helpers. No automatic write retry or replay; cancelling observation does not prove rollback of dispatched backend effects. SSR/unconfigured execution sends no HTTP and transfer cache stays disabled. Root repository `createRequest` now forwards through the existing HTTP source and [CreateServiceRequestUseCase.execute](application/use-cases/service-request-write.use-cases.ts). The root presentation mutation action is implemented below; the create-only form is connected in the later consumer slice below; the other26 capabilities remain UNSUPPORTED/zero HTTP after the update and cancellation boundaries below. Source readiness does not deliver request creation or close T5.

[Public create tests](infrastructure/source/service-requests-create-http.spec.ts) observed compiled RED23 failures/29 unchanged read passes, then **52/52** across the create/read HTTP specs without changing assertions. Broad Operations regression passed **199/199 across ten files** and browser/SSR production build passed with one prerendered route, warning **652.26/500 kB**. The root integration's earlier2245/145 full-suite result predates this transport; live API/CORS/permissions/redaction/browser acceptance remains pending.

Creation composition observed compiled RED3 failures/9 passes, then **202/202 Operations tests across ten files** and browser/SSR build with one prerendered route, warning **652.29/500 kB**. Public composition tests verify singleton aliases, cold payload forwarding, typed write failure and cancellation while preserving reads and the remaining28 unsupported methods. This is not full T5 or live acceptance.

### Caller-owned request creation state

`ServiceRequestsStore.createRequest()` forwards the stateless action with a captured payload, a reactive `writing` projection and duplicate-write guard. Writes remain cold/caller-owned, uncached and never replayed. Confirmed success alone invalidates all request query variants, the actual returned detail ID and `CustomerHistoryStore.invalidateCustomer()` for the actual owner. Active request observers consume one shared ref-counted forced GET per affected key; inactive queries only expire. No root subscription, optimistic array/total or duplicate page reload is added. Verified same-key data survives refresh failure; a failed refresh never changes a confirmed POST into an automatic retry.

Existing 30000ms success TTL, 20-entry pinned history, root lifetime and shared resource/session helpers remain unchanged. Logout/expiry/replacement cancels and fences old work; same identity/deadline renewal preserves it. Old write finalizers cannot decrement a replacement-session pending write. SSR/guest calls dispatch nothing, and cancelling an HTTP observer does not certify backend rollback.

Public mutation/read tests observed compiled RED11 failures/16 existing read passes, then **27/27** after fixing a generic compilation error (not counted as runtime proof). Independent item4 concurrency verification passed **59/59 across four files** without severe findings. The aggregate passed **213/213 Operations tests across eleven files** and browser/SSR build, one prerendered route, warning **652.29/500 kB**. [Mutation tests](presentation/state/service-requests-create.store.spec.ts) preserve the earlier failed compilation record separately from runtime evidence. This source state is not the creation form or full T5.

### Create-only request consumer

1. Open Operaciones → Solicitudes → Crear solicitud.
2. Select a verified active customer from server pages, its owner property and a real service type. Required choices start blank; optional description/date stay local.
3. Submit only after verification. Confirmed success emits generic route-local feedback and existing store invalidation refreshes observers once.

[ServiceRequestEditor](presentation/components/service-request-editor/service-request-editor.ts) uses Signal Forms/Helm and root projections rather than copied catalog results. It retains only safe chosen customer ID/name/query across effective page gaps. Customer change synchronously cancels/reset property context; labels exclude access instructions/door codes. Independent loading/error/empty/retry states preserve drafts. Dispatch checks actual membership and `expires > Date.now()` for all three resources; expiry/invalidation requires explicit revalidation, including same-ID effective-page revisits without resetting properties or issuing extra reads. Cache freshness is not authorization or a business-today policy.

Pending blocks duplicate save and user dismissal. Existing dialog/session/owner/DestroyRef/navigation/closing-animation fences protect writes and feedback; renewal preserves work, SSR sends nothing, and unsubscribe does not certify rollback. The editor trims optional text/blank to null and sends only the documented five fields. The application installs existing `provideServiceCatalogReads()`/useExisting with unchanged HTTP/auth providers. There is no local ACL, actor/status input, availability guarantee, customer catalog download, optimistic row/total, duplicate reload or automatic write retry.

[Public editor tests](presentation/components/service-request-editor/service-request-editor.spec.ts) added four freshness regressions (separate exact120000ms TTL expiry and invalidated unobserved customer page): clean RED4fail/21pass, then **55/55 across editor/inbox/core specs** after the local fix, preserving existing assertions. A first RED attempt also exposed an incorrect new fixture's size20 versus effective2; that cascade is recorded, not counted as four-rule proof. Independent corrected verification passed55/55 across three files, resolving the freshness finding without remaining candidate-caused findings. Current post-fix full verification passed **2363/2363 across 149 files** and browser/SSR production build, one prerendered route, warning **655.94/500 kB**. The later editing and cancellation checkpoints below connect their consumers; remaining operations and full WP7/live/backend acceptance remain pending.

Chrome156.0.8078.80 functional smoke passed at1440×1000 and390×844 using isolated browser contexts and synthetic HTTP only: public login, required choices, safe retry/draft retention, keyboard focus, pending dismissal guards, exact payload, viewport fit and one observed refresh. Mobile initially exposed an unreachable Save button; the local dialog now reuses CRM's `max-h-[90dvh] overflow-y-auto`, pinned by public DOM assertions. The final authorized run kept workspace files frozen. Earlier navigation/detachment failure has no demonstrated cause. This is not live backend/CORS/permission/redaction, exhaustive accessibility or Edge/Firefox acceptance; no E2E target/dependency was added.

### Request cancellation HTTP/application boundary

`ServiceRequestsHttpSource.cancelRequest(id, {reason})` captures input without synchronous malformed-input exceptions. A cold explicit subscription validates positive int32 target and the [cancel-only reason validator](infrastructure/source/service-requests-cancel.validation.ts), sending only trimmed nonblank `motivo` (1–250 UTF-16 units) to `POST /api/solicitudes/{id}/cancelacion`, with transfer cache disabled. The unchanged strict decoder must return the same target in `cancelada` state. Safe action-local errors preserve existing typed mapping, including parse-200 `INVALID_RESPONSE` and HTTP405 `UNKNOWN`; no raw backend messages, logging, preflight, automatic retry or rollback/idempotency promise.

Repository and stateless [CancelServiceRequestUseCase.execute](application/use-cases/service-request-write.use-cases.ts) forward through existing root instances; 26 other methods remain unsupported. Current source-confirmed backend semantics lock a registered request, change its state/timestamp and audit the trimmed reason. These irreversible, non-idempotent effects remain backend-owned; repeated explicit subscriptions are separate writes, not implicit retries. That transport checkpoint alone does not deliver a consumer; the later root state and explicit confirmation checkpoints below connect it.

[Public cancellation HTTP tests](infrastructure/source/service-requests-cancel-http.spec.ts) plus [composition tests](infrastructure/repositories/operations-read-composition.spec.ts) compiled with RED75 failures/15 passes, then passed **90/90 across two files**, preserving read/create/update assertions. Independent Risk:item1 verification passed **425/425 Operations tests across 17 files** in an isolated current-candidate copy, jointly with the separately scoped editing unit, without severe/blocking findings. Parent current combined verification passed **2495/2495 across 153 files** and production browser/SSR build, one prerendered route, warning **656.43/500 kB**. Native assessment was unavailable because the working candidate required an intended-untracked declaration; this is not approval, real backend/audit/CORS/permission acceptance or full T5/WP7.

### Request update HTTP/application boundary

`ServiceRequestsHttpSource.updateRequest()` adds a cold, captured four-field `PUT /api/solicitudes/{id}`. The [update-only validator](infrastructure/source/service-requests-update.validation.ts) validates the positive int32 target/property/type IDs, nullable description up to 2000 UTF-16 units and nullable real calendar date. It sends only `idPropiedad/idTipoServicio/descripcion/fechaDeseada`; customer identity is immutable and absent from this payload. No preflight lookup, fabricated prior customer, browser-derived today, local active-reference ACL or write retry is introduced. The backend owns registered-only updates, changed-date policy and unchanged inactive references/no-op semantics.

The unchanged strict decoder validates returned target/property/type identities. Safe action-local errors preserve typed codes without exposing backend text or changing create/read helper bodies. SSR/unconfigured dispatch sends nothing, transfer cache is disabled, and cancellation never promises rollback. The repository forwards through the root source and [UpdateServiceRequestUseCase.execute()](application/use-cases/service-request-write.use-cases.ts); 27 other capabilities remain explicitly unsupported. No update state/dialog or request cancellation is delivered by this transport.

[Update public HTTP tests](infrastructure/source/service-requests-update-http.spec.ts) and [composition tests](infrastructure/repositories/operations-read-composition.spec.ts) observed compiled RED55 failures/12 passes, then **67/67 across two files**, unchanged assertions. The combined working tree with the separate creation-UI candidate passed **2359/2359 tests across 149 files** and browser/SSR production build, one prerendered route, warning **655.94/500 kB**. Those combined results are not a standalone update-only full-suite run, native approval, full T5 or live backend/CORS/permission/redaction/browser acceptance.

### Caller-owned request update state

`ServiceRequestsStore.updateRequest(id, params, expectedCustomerId)` captures the four-field payload and the legitimately loaded owner's customer ID, never inferring a customer from authentication or sending that expected owner in PUT. It shares the existing create/write gate and caller-owned cancellation. A wrong-owner success is rejected before cache invalidation or feedback. Confirmed success expires all request pages, the target detail and actual owner history; active observers revalidate once without optimistic patches, duplicate reloads or write replay.

Session replacement clears/fences writes and old finalizers; same-session renewal preserves work. Existing root lifetimes, read TTL/capacity/session helpers and SSR safety remain unchanged. [Public state tests](presentation/state/service-requests-update.store.spec.ts) cover the captured payload, owner checks, shared gate, invalidation, read recovery and session cancellation. Independent Risk:item4 verification and the parent spot-check each passed **425/425 Operations tests across 17 files** for the combined current candidate; parent full verification passed **2495/2495 across 153 files** plus production SSR (656.43/500 kB warning). These are combined results, not a state-only full-suite run or native/live acceptance. The presentation consumer is checkpointed separately below.

### Caller-owned request cancellation state

`ServiceRequestsStore.cancelRequest(id, {reason}, expectedCustomerId)` captures the caller's payload and legitimately loaded customer context. The expected owner is never inferred from authentication or sent in POST. The cold action shares the existing create/update write gate, rejects invalid owner IDs and wrong-owner success, and fences session-old results/finalizers. Only validated confirmed success invalidates all request pages, the target detail and actual owner history; active reads refresh once through the existing registries, with no optimistic state, duplicate reload, orphan root subscription or POST replay.

[Public cancellation state tests](presentation/state/service-requests-cancel.store.spec.ts) preserve resource snapshots and counters on rejected results, exercise shared gates, current-session finalizers and GET-only recovery. The combined current candidate passed parent **2525/2525 tests across 155 files** plus production SSR (one prerendered route;656.43/500kB warning). Independent focused runtime verification passed **455/455 Operations tests across 19 files** in a fresh same-drive isolated copy, complementing the earlier no-blocker static review. Its first cross-drive setup failed before tests; moving only the temporary copy to the dependency drive resolved the installed Angular CSS-resource path issue without app/config/dependency/timeout changes. The parent spot-check of the same Operations command also passed455/455 across19 files. This is combined candidate evidence, not a state-only full suite or native/live acceptance. The confirmation consumer is a separate checkpoint.

### Loaded-request editing consumer

1. Open Operaciones → Solicitudes → request detail → Editar solicitud for a verified matching registered request.
2. Keep the captured customer; replace property/service type/description/calendar date through the existing Signal Forms editor. Unchanged captured references, including inactive/missing options, retain identity; changed choices require current fresh verified active membership.
3. Confirm save. Safe errors preserve drafts; validated success alone emits generic route-local feedback. Existing root observations refresh once; failed revalidation offers GET-only retry, never PUT replay.

The [editor](presentation/components/service-request-editor/service-request-editor.ts) and [detail page](presentation/pages/service-request-detail-page/service-request-detail-page.ts) fence route owner, session, destruction and closing-animation work. Same-owner query/history changes preserve the pending editor and draft; replacing the owner cancels it. Pending blocks duplicate save and Cancel/Escape/outside dismissal. Detail-local Helm/Brain/CDK dialog providers preserve inherited/default settings except closeOnNavigation=false, leaving unrelated root dialogs unchanged. Already-destroyed views use public synchronous forceClose; live close retains its normal animation. No shared library/helper/auth/root-store lifetime changes are added.

[Editor tests](presentation/components/service-request-editor/service-request-editor-update.spec.ts) and [detail tests](presentation/pages/service-request-detail-page/service-request-detail-page-update.spec.ts) use real stores/HTTP/public controls. The history regression first failed from CDK automatic disposal; component-local policy exposed an NG0911 teardown issue, corrected by destroyed-only disposal. The test's omitted Router bootstrap then caused a5000ms timeout; public initialNavigation after Harness.create installs its location listener without duplicate initial navigation. No assertions/timeouts were weakened. Final focused history/read/create checks passed60/60. Independent Operations verification and parent spot-check each passed425/425 across17 files; parent full2495/153+production SSR passed(one prerender656.43/500kB warning). Frozen Chrome156 creation/editing checks passed1440×1000/390×844 over synthetic HTTP, including safe409retry, query-history pending guards, viewport fit/plain text, one refresh and GET-only recovery. These results do not certify native approval/live backend/CORS/permissions/redaction, independent full-suite/browser, exhaustive accessibility or Edge/Firefox acceptance. The later confirmation checkpoint below completes technical request consumers; full WP7 and external acceptance remain pending.

### Explicit cancellation confirmation consumer

1. Open Operaciones → Solicitudes → a loaded registered request → Cancelar solicitud.
2. Confirm the captured request/customer context and irreversible action. Supply Motivo (obligatorio), trimmed to 1–250 UTF-16 units; raw surrounding whitespace is permitted when the trimmed value is valid.
3. Use Confirmar cancelación. Safe failures preserve the draft; uncertain outcomes instruct checking status before another explicit attempt. Confirmed validated success alone emits generic route-local feedback and closes the dialog.

[ServiceRequestCancelDialog](presentation/components/service-request-cancel-dialog/service-request-cancel-dialog.ts) reuses Helm/Signal Forms and unchanged customerDialogLifecycle. It reads no catalogs, exposes no actor/status/ACL/secret inputs and never infers a customer from authentication. Pending blocks duplicate save and Cancel/Escape/outside dismissal. The detail page captures request/revision/session/overlay and owner cancellation, preserving same-ID query navigation and renewal while fencing owner replacement, leaving the route, destruction and post-await closing-animation feedback. Existing detail-local dialog policy remains unchanged. Root observers revalidate once; a refresh failure leaves verified stale data with GET-only retry, never POST replay or optimistic state.

[Public confirmation tests](presentation/pages/service-request-detail-page/service-request-detail-page-cancel.spec.ts) and state tests passed71/71 combined with preserved editing suites after meaningful RED28fail/43pass. An initial broader check failed from authored fixture assumptions (paged URL matching, progress-button text and an older no-cancel assertion); test-only corrections preserved application behavior/contracts and assertions' intended effects. Parent full2525/155+production SSR passed (one prerender;656.43/500kB warning). Independent focused runtime and parent spot-check each passed455/455 Operations tests across19 files; the earlier static review found no blockers. Frozen Chrome156 cancellation passed1440×1000/390×844, including explicit reason, safe409retry, pending/history/dismissal guards, viewport/focus, exact POST and one refresh/GET-only recovery; creation/editing regressions also passed both sizes. A new browser probe initially queried an intentionally aria-hidden background link by role; only its DOM locator changed, not the application or timeout. Technical T5 consumers are connected; this is not native approval, independent browser/full-suite/SSR, live backend/CORS/authorization/redaction, exhaustive accessibility or Edge/Firefox acceptance. Orders/manual assignment/calendar and full WP7 remain pending.

## T6 first boundary — order reads, no consumer yet

Root [ServiceOrdersHttpSource](infrastructure/source/service-orders-http.source.ts) implements cold browser/config-guarded `GET /api/ordenes` and `GET /api/ordenes/{id}` for M05/RF05–RF06/HU05–HU06/P06 (RNF09/RNF10/RNF12). [ListServiceOrdersUseCase/GetServiceOrderByIdUseCase](application/use-cases/service-order-read.use-cases.ts) forward through the unchanged domain token/useExisting/root repository composition. No route, store, cache policy, write launcher or agenda consumer is delivered by this boundary.

- List maps trimmed uppercase status plus optional customer/staff/scheduled-calendar filters to estado/idCliente/idPersonal/desde/hasta and aligned offset/limit to pagina/tamanio, default0/20. Returned effective size/offset/total and server order are authoritative; requested size above100 is transportable and actual response limits are validated. Backend caller-relative scope may differ from filters; never infer authenticated customer/staff IDs, download/slice a catalog or fabricate totals.
- Detail validates the positive int32 requested order ID and checks property ID/customer against that order before projecting access instructions/door code. Those fields stay in detail only, never summaries/logs; safe failure reveals no values. This frontend identity check does not certify backend permission/redaction. [Order-local validation](infrastructure/source/service-orders-http.validation.ts) preserves nullable/empty text, zero counts, open supplied status/role codes, schedule/history order and actual IDs without SQL-only identities. Business calendar/time strings retain nanosecond precision; explicit-offset timestamps become Date. Bounded numeric BigDecimal responses become canonical two-decimal text/null without financial arithmetic or a guessed timezone.
- Existing API_URL/origin/auth policy remains unchanged; transfer cache stays disabled, SSR/unconfigured dispatches no HTTP, unsubscribe cancels and new subscriptions read again without cache, retry or demo fallback. Error codes reuse existing Operations mapping but expose safe order-local copy, including parse-200 INVALID_RESPONSE. No request/shared helper/lifetime/auth/dependency change is added. Only these two reads leave the unsupported set;24 order-write/agenda/proposed methods remain UNSUPPORTED/zero HTTP.

[Public DI/HTTP tests](infrastructure/source/service-orders-http.source.spec.ts) observed meaningful compiled RED50 failures/26 preserved request passes after fixing a new test's HttpErrorResponse-as-HttpEvent compilation error (not counted as runtime RED). Scoped GREEN passed105/105 across order/read-composition/request HTTP suites. Historical read-source parent full2575/156+production SSR passed(one prerender661.99/500kB warning). Independent focused verification and the parent spot-check each passed505/505 Operations tests20files, using a fresh same-drive isolated copy for the independent run, without blockers. This is source/application evidence, not order UI/store/write/agenda, independent full-suite/SSR/browser, native approval, live backend/CORS/authorization/redaction or full T6/WP7 acceptance.

## T6 order creation HTTP/application — no consumer yet

[CreateServiceOrderUseCase](application/use-cases/service-order-write.use-cases.ts) forwards through the existing root repository to a cold, captured `POST /api/ordenes`. Send only `idSolicitud`, nullable `montoEstimado` and nullable `observacion`; no preflight GET, copied customer/property/type, actor/status/date/generated ID, optimistic data or local mutation is added. The [create-only validator](infrastructure/source/service-orders-create.validation.ts) checks positive int32 request ID, plain decimal text with at most two fractional digits in0..99999999.99 converted to the documented JSON number/null, and literal nullable observation up to2000 characters. Capture malformed/throwing input safely without synchronous exceptions. Conversion validates the representation; it does not calculate prices or perform financial arithmetic.

A successful unknown response must have a positive order ID, the captured request link and initial PENDIENTE state before the unchanged detail decoder checks nested DTOs and property/customer identity. Return actual stored values, not an input echo. Reads, shared helpers, root composition/auth policy and their contracts remained unchanged;23 remaining methods were unsupported at this historical creation checkpoint (current T6H inventory above). Error codes remain safe/action-local, transfer cache disabled, SSR/unconfigured dispatch nothing and no demo/cache/retry is introduced.

Backend creation locks a registered request, marks it attended and creates the order; it is an irreversible, non-idempotent cross-record write. Separate explicit subscriptions are separate POSTs, and unsubscribe cannot certify rollback. The transport does not refresh caches or supply a store, form, route or working order-creation consumer; those remain later slices.

[Public creation tests](infrastructure/source/service-orders-create-http.spec.ts) observed compiled RED47 failures/76 preserved read passes, then GREEN123/123 across creation/read/composition. Historical creation-source parent full2622/157+production SSR passed(one prerender663.09/500kB warning). Independent focused verification passed552/552 Operations tests21files in a fresh same-drive isolated copy without blockers; the parent spot-check of the same Operations command also passed552/552 across21 files. This is source/application proof only, not native approval, independent full-suite/SSR/browser, live backend/CORS/permissions/redaction/cross-record rollback, order UI, scheduling/team/calendar or full T6/WP7 acceptance.

## T6 numeric order navigation — routes still pending

[Feature-local helpers](presentation/navigation/service-order-page-context.ts) and [public tests](presentation/navigation/service-order-page-context.spec.ts) cover M05/RF05–RF06/HU05–HU06/P06 (RNF09/RNF10/RNF12): numeric zero-based page/size, default0/20 for malformed/duplicate/unsafe pairs, safe aligned effective metadata and independent positive decimal int32 order IDs. Sizes above100 are not silently clamped; links emit only numeric paging, never customer/staff/search/session context. Existing request/staff helpers stay unchanged. Compiled navigation RED52/52 preceded current Operations629/23 GREEN and independent629/23 PASS. No order route/page is activated by these helpers; parent full+SSR exited0(one prerender663.09/500kB warning), but its temporary log count is unavailable. No native/live/backend/browser or full WP7 acceptance is implied.

## T6A root order-read state — consumers still pending

Root [ServiceOrdersStore](presentation/state/service-orders.store.ts) exposes `selectOrders/observeOrders` and `selectOrder/observeOrder` through the named read use cases/repository (M05/RF05–RF06/HU05–HU06/P06; RNF09/RNF10/RNF12). Selectors return reactive result/loading/refreshing/error/expires snapshots; normalized full queries are captured before admission and actual server order/effective metadata remain unchanged. Independent20-entry list/detail registries pin active/in-flight keys and reject excess admission without disturbing verified entries or counters. Human S5 approves30000ms success-only freshness checked on reads/revisits, never polling: normal/forced observers join ref-counted flights, final cancellation settles status, and verified same-key stale/empty/zero results survive errors; failed forced reads expire immediately. Existing resource/session helpers remain unchanged, including lazy Auth, fixed-deadline/identity replacement/expiry and destruction cancellation/fencing, same-session renewal preservation and zero SSR auth/read initialization. No sensitive-field logging, new storage, permission inference or auth/provider-lifetime change; cached details are presentation, not authorization. [Public state tests](presentation/state/service-orders.store.spec.ts) with [controlled fixtures](presentation/state/service-orders.store.testing.ts) observed compiled RED23fail/2pass; combined Operations GREEN629/629 across23 files, independent629/23 without blockers and final parent629/23 passed. Parent full+production SSR exited0(one prerender663.09/500kB warning), but its full count is unavailable. No native approval or independent full/SSR/browser claim. At this historical T6A checkpoint no mutation/invalidation/debug API or write-cache coordination was delivered; current T6C below adds root creation, its used request-read seam and exactly-once actual-owner history invalidation. Order routes/pages/forms/manual scheduling/team/calendar, full T6/WP7 and live API/CORS/permissions/redaction/browser acceptance remain pending; earlier source-checkpoint counts above are historical evidence.

## T6C caller-owned order creation coordination

Root [ServiceOrdersStore](presentation/state/service-orders.store.ts) now exposes `createOrder(params, expectedCustomerId)` for M05/RF05–RF06/HU05–HU06/P06 (RNF09/RNF10/RNF12). It captures only requestId/estimatedAmount/observation before returning a cold caller-owned action through the lazily resolved existing CreateServiceOrderUseCase. Expected customer must be legitimate loaded context, never wire data or auth inference. The reactive writing/duplicate gate belongs to the order store, not a global transaction with request mutations. Safe Result failures and current-generation finalizers settle pending work; unsubscribe/session replacement/expiry/destruction cancel and fence old results, while same-session renewal preserves work. SSR/guest dispatch no writes or lazy mutation dependencies; SSR initializes neither auth nor storage. Read-only consumers remain independent of mutation/history dependency initialization.

Only confirmed current-generation Result success matching the expected customer expires all order queries and returned order detail, then request pages/linked request detail through the used narrow [ServiceRequestsStore.invalidateAfterOrderCreation](presentation/state/service-requests.store.ts) seam. Active caller-owned observations share exactly one forced GET per affected key with ref-counted cancellation; inactive entries only expire, without root reload subscriptions or admission of absent details. Order store alone calls actual-owner history invalidation once; the request seam does not change history, writing, revisions or toasts. Revalidation failure preserves verified same-key stale data/error for GET-only retry, never replays POST or turns confirmed write success into failure. Existing30000ms freshness/pinned20-entry registries, shared resource/session helpers, HTTP/auth/domain contracts and root lifetimes are unchanged.

[Public create coordination tests](presentation/state/service-orders-create.store.spec.ts), [new controlled fixtures](presentation/state/service-orders-create.store.testing.ts) and [real request-seam tests](presentation/state/service-requests-order-invalidation.spec.ts) cover cold capture, owner validation, duplicate gates, safe failure, active/inactive invalidation, shared cancellation, stale GET recovery, reentrant replacement/finalizers, renewal/expiry/destruction and SSR/guest/lazy-dependency boundaries. Parent-reported compiled RED34fail/630pass → GREEN664/664 across25 files preserves the629 prior tests and adds35. Parent full2734/2734 across161 and production SSR exited0 with one prerender (663.09/500kB warning); independent664/25 passed without severe blockers in one same-drive isolated copy, without source edits. The final parent spot-check also passed664/25. This is technical evidence, not native approval or independent full-suite/SSR/browser acceptance; the older T6A full count remains unavailable.

Backend creation irreversibly changes a registered request to attended and creates a PENDIENTE order. There is no optimism, copied customer/property/type/actor/status, automatic write retry or rollback/idempotency guarantee; cancellation cannot prove absence of remote effects and separate explicit subscriptions remain separate writes. No order form/launcher/page/route, scheduling/team/calendar consumer or premature destination is delivered. Mapped order list/detail routes remain future work; full T6/WP7 and live backend/CORS/permissions/redaction/browser acceptance remain pending. The numeric navigation checkpoint above remains unchanged.

## T6H scheduling and active reasons — HTTP/application only

M05/RF05–RF06/HU05–HU06/P06 (RNF09/RNF10/RNF12): [ServiceOrdersHttpSource](infrastructure/source/service-orders-http.source.ts) now connects `scheduleOrder` and `getActiveReschedulingReasons` through the existing root repository/useExisting composition and stateless [ScheduleServiceOrderUseCase](application/use-cases/service-order-write.use-cases.ts)/[GetActiveReschedulingReasonsUseCase](application/use-cases/service-order-read.use-cases.ts). This adds no scheduling mutation store, cache coordination, form, launcher or route; HTTP/auth/domain/provider/store lifetimes are unchanged.

- Scheduling safely captures only `date/startTime/endTime/reasonId` at call time, including throwing-getter input. Subscription validates positive int32 target/reason IDs, real calendar and clock syntax through the [schedule/reason validator](infrastructure/source/service-orders-schedule.validation.ts), then sends cold `PUT /api/ordenes/{id}/programacion` with only `fecha/horaInicio/horaFin/idMotivo`, including nullable end/reason. Success decodes flat `OrdenResponse` into `ServiceOrderSummary` with requested-target validation, not a detail/property/history wrapper or input echo. Backend owns minute truncation, default end, conditional active reason, conflicts, weekly availability, permissions, order state and history. No frontend ACL, timezone, today or time arithmetic is inferred.
- Cold `GET /api/catalogos/motivos-reprogramacion` validates ordered unique positive int32 IDs, names and nullable descriptions into actual summaries. Literal text, empty description, null and empty arrays remain distinct; no `isActive` or SQL-only fields are fabricated. This read does not implement catalog administration.
- Both operations return safe Result/errors, disable transfer cache and dispatch nothing on SSR/unconfigured origins. Cancellation is caller-owned; no retry, source cache, optimism, rollback or idempotency guarantee. The existing order decoder bodies remain unchanged; only the summary decoder export is additive.

[Scheduling HTTP tests](infrastructure/source/service-orders-schedule-http.spec.ts), [active-reason HTTP tests](infrastructure/source/rescheduling-reasons-http.spec.ts) and [composition tests](infrastructure/repositories/operations-read-composition.spec.ts) accompany the boundary. Parent-reported compiled RED88fail/718pass → unchanged-assertion/fixture GREEN806/806 across29 files; all717 prior Operations cases preserved. Parent full2876/2876 across165 and production SSR exit0/one prerender (664.88/500kB warning), serial job2 exit0/81s. These are parent checks, not independent UI verification or native approval.

The historical H checkpoint excluded the eight implemented, parent-tested order-list/detail leaf files. They remain unverified development work preserved in private WIP checkpoints: independent Risk2/4 runtime proof is unavailable after a300-second wait timeout and a later456-second build/worker crash, with no independent test counts. Runner remediation was retired unresolved under S7, not fixed or waived. No usable order route/form/launcher, integration/browser acceptance or new native approval is claimed; aggregate classification is not review. Scheduling state/form/routes, team mutation state/UI and calendar consumers remain separate future tasks; current source/application WIP is distinguished below. Full T6/WP7 and live backend/CORS/permissions/redaction/Chrome/Edge/Firefox acceptance remain pending.

## Current WP7 development work — not accepted delivery

S8 («continua con wp7 hasta terminar») authorizes continued implementation, including T6F route/navigation integration and T7B agenda application forwarding, while proof gaps remain explicit. The parent recorded separate private WIP checkpoints: list `d28cecb`, detail `bc78833`, team `e8b5258` and agenda `b2681a4`. These preserve all pending evidence; checkpointing is neither task completion, delivery, publishing nor native approval. Existing request/staff/CRM consumers are unchanged. No order routes, creation form, scheduling/team UI or calendar consumer exists yet.

Order list/detail leaves comprise eight implemented files with53 parent-tested UI cases; independent Risk2/4 proof remains unavailable. Team replacement HTTP/application is wired in seven WIP files, including explicit empty removal. Parent-reported checks reached879/30 Operations,2949/166 full and production SSR exit0/one prerender (665.88/500kB warning). Independent Risk1 verification returned PARTIAL after one300-second wait, with no exit result/test count; team replacement is not accepted or complete. The current repository inventory retains20 unsupported methods, including `getAgenda`; H's21-method count remains valid for that historical checkpoint.

Standalone agenda HTTP source/validator/spec/helper and only the `AgendaEntry.serviceTypeName` nullable correction are implemented. Parent-reported Operations checks reached974/31; the full suite failed with3042/3044 (two Auth guard failures). Unchanged focused Auth checks reached14/14, but no cause is proven and the full failure remains unresolved. A separate production SSR build exited0 with one prerender (665.88/500kB warning); it does not erase failed tests. Agenda has no repository/application/root wiring, store/calendar consumer, TTL, default date or timezone implementation yet.

Continue authorized code work without further Auth diagnosis, unavailable-verifier replay, weakened tests or dependency/timeout changes. Independent team/UI proof, full-suite closure, native approval and live API/CORS/permission/redaction/browser acceptance remain pending; neither T6/T7 nor full WP7 is complete. Historical H evidence (806/29,2876/165, SSR664.88/500kB and155 valid relative links) remains checkpoint-specific, not proof of these WIP units.

## Schema coverage

Authoritative fields: `D:/java/sistema_the_real_maids/realmaids_mysql_64_tablas.sql`, area D. Each class below has its own named entity file, with private positional constructors/static `create()` following User. Factories only materialize values; they do not calculate totals, enforce transitions or infer identities.

| SQL table                | Entity export and path                                               |
| ------------------------ | -------------------------------------------------------------------- |
| `cotizacion`             | [Quote](domain/entities/quote.entity.ts)                             |
| `detalle_cotizacion`     | [QuoteLine](domain/entities/quote-line.entity.ts)                    |
| `contrato_servicio`      | [ServiceContract](domain/entities/service-contract.entity.ts)        |
| `solicitud_servicio`     | [ServiceRequest](domain/entities/service-request.entity.ts)          |
| `estado_orden`           | [OrderStatus](domain/entities/order-status.entity.ts)                |
| `orden_servicio`         | [ServiceOrder](domain/entities/service-order.entity.ts)              |
| `historial_estado_orden` | [OrderStatusHistory](domain/entities/order-status-history.entity.ts) |
| `motivo_reprogramacion`  | [ReschedulingReason](domain/entities/rescheduling-reason.entity.ts)  |
| `programacion`           | [ServiceSchedule](domain/entities/service-schedule.entity.ts)        |
| `asignacion`             | [ServiceAssignment](domain/entities/service-assignment.entity.ts)    |

Quote linkage uses Angular `leadId` for the SQL `id_prospecto` column; the backend/schema naming is unchanged.

No assigned table/column is omitted from the schema entities. Source-system/external IDs remain nullable metadata. Request/order `updatedAt` is nullable even though SQL supplies an update default: a default is not NOT NULL. Actors and parent links remain primitive IDs; no cross-area entity imports exist.

## Confirmed backend capabilities

Read-only source evidence relative to `D:/java/sistema_the_real_maids/backend`:

| Evidence paths                                                                                                                                                                                                | Confirmed capability                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/java/utp/edud/pe/backend/controller/SolicitudController.java`; `dto/SolicitudRequest.java`, `dto/ActualizarSolicitudRequest.java`, `dto/SolicitudResponse.java` under the same backend Java package | Paged requests, detail, create, update and cancellation. Create includes customer/property/service type IDs; update cannot change customer; actor/status/timestamps are server-owned. |
| `src/main/java/utp/edud/pe/backend/controller/OrdenController.java`; `src/main/java/utp/edud/pe/backend/dto/OrdenDtos.java`                                                                                   | Paged orders/detail; create from request; update estimated amount/observation; change state; schedule/re-schedule; replace the whole assigned team, including an empty list.          |
| `src/main/java/utp/edud/pe/backend/controller/AgendaController.java`; `src/main/java/utp/edud/pe/backend/dto/OrdenDtos.java`                                                                                  | Agenda between local calendar dates, optional staff filter.                                                                                                                           |
| `src/main/java/utp/edud/pe/backend/controller/CatalogoController.java`; `src/main/java/utp/edud/pe/backend/dto/OrdenDtos.java`                                                                                | Active rescheduling reasons, not administrative mutations.                                                                                                                            |
| `src/main/java/utp/edud/pe/backend/dto/PropiedadResponse.java`                                                                                                                                                | Property projection included in order detail.                                                                                                                                         |

The abbreviated request DTO locators above expand to `src/main/java/utp/edud/pe/backend/dto/`. These are source-confirmed capabilities, not proof of runtime availability or authenticated acceptance.

[OperationsRepository](domain/repositories/operations.repository.ts) marks confirmed methods separately. Its [read projections](domain/models/operations-read.models.ts) preserve response information without fabricating SQL fields absent from DTOs: request responses provide registrar names rather than user IDs; history lacks row IDs/status IDs; schedules provide reason/registrar names rather than their IDs; order responses expose status codes and contextual customer/service-type names rather than the complete SQL order. Schema entities are therefore **not directly hydratable from those responses**. The order property projection is area-owned and uses primitive customer IDs, avoiding a domain dependency loop.

Read queries extend shared `PaginationParams` and return shared `PaginationResponse<T>`. Request transport now maps pagination and Spanish wire fields without a duplicate page type; order reads, creation and scheduling have the separate adapters described above. WIP team replacement is wired through HTTP/application; agenda has standalone transport only, with repository/application forwarding still pending. Other order writes and proposed capabilities still await adapters. Confirmed date filters are request registration days and order scheduled days, respectively. Agenda uses a list, not a guessed paged response.

## Proposed domain contracts and write boundaries

Quote/list/detail/create/update, quote-line reads/create/update, contract/list/detail/create/update, order-status catalog reads/create/update and full rescheduling-reason administration are **proposed**. No quote/contract administration endpoint or business workflow is claimed. Quote children are addressed under quote IDs; histories/schedules/assignments are obtained through confirmed order detail/list projections rather than arbitrary history CRUD.

[Explicit params](domain/params/operations.params.ts) exclude generated IDs, quote/contract numbers, order codes, totals/subtotals, actor IDs, history entries and identity timestamps. Proposed quote create accepts line input; line subtotal and quote totals remain server-derived. Contract customer identity cannot be changed by update. Confirmed order creation accepts request ID only plus estimated amount/observation, never arbitrary initial state/property/contract. Order update is restricted to amount/observation. Scheduling cannot set `isCurrent`, history or registrar; assignment replacement cannot supply SQL assignment IDs, crew IDs or timestamps. There is no standalone create/update-history param because history is server-generated by actions. No unsupported deletion, conversion or reopening rule is invented.

Status/role values are open strings under S6, not enums inferred from SQL seeds or Java DTO enums. The confirmed request adapter validates `registrada`/`atendida`/`cancelada`; order values include `EN_PROCESO`/`COMPLETADA`/`PAGADO`/`CANCELADA`, assignment roles `RESPONSABLE`/`APOYO`; backend validation and authorization remain authoritative. This foundation does not implement a state machine, scheduling conflict checks or role-derived ACL. Existing IAM contracts remain untouched.

[OperationsError](domain/errors/operations.error.ts) supplies a typed Error subclass with proposed safe categories, not a promised backend error format. All methods return `Observable<Result<T, OperationsError>>` through shared Result. `OPERATIONS_REPOSITORY` remains a typed InjectionToken; its opt-in provider aliases the root implementation, without installing it in application composition.

## Types and security

INT IDs/quantities/order indexes are `number`; cross-area FKs are primitive IDs. This area has no BIGINT columns; new BIGINT IDs elsewhere use `string`. DECIMAL totals/prices/amounts are exact decimal strings, with no frontend financial arithmetic. DATE/TIME values are strings preserving local calendar/clock semantics; DATETIME values are `Date`, preserving the supplied object in factories. All SQL nullable columns use `| null`, including optional relationships and dates. Catalog names, roles, source systems and statuses are open strings because there are no CHECK constraints in area D.

No password/session hashes, encrypted QuickBooks credentials or processor token references are modeled; none occur in these tables. Property access details in the confirmed detail projection are operationally sensitive and must not be logged or treated as authorization. No SQL/backend execution or secret-configuration inspection took place. No operational timezone is selected by this domain work.

## Verification surface

[Factory tests](domain/operations.spec.ts) check every field and nullable column of all ten entities, exact decimal bytes, leap-day DATE/TIME strings, nondefault flags/custom catalog strings and Date reference preservation. [Contract tests](domain/operations-contracts.spec.ts) check feature errors, token resolution, Result failures for every capability, shared-page success/metadata, empty assignment replacement and compile-time generated-field/write restrictions. The [HTTP boundary tests](infrastructure/source/service-requests-http.source.spec.ts) add request transport evidence described above. No live API, browser or full integration acceptance is claimed.

## Current WP7 consumer integration (S10)

This checkpoint supersedes earlier pending-consumer statements for T6F/T6G/T6K/T7B/T7C only; historical evidence remains historical. Protected requests, orders and agenda are connected under `/admin/operations`, preserving the requests default, sidebar labels, existing guard and complete route-owned toast scopes. The repository now retains 18 unsupported methods; agenda forwarding does not add a cache or TTL.

- Verified registered request detail opens order creation with captured IDs, nullable bounded decimal/observation, guarded pending state and an explicit link to the actual returned order. No automatic navigation, duplicate reload or write retry.
- Loaded order detail opens scheduling and destructive full-team replacement, including explicitly confirmed empty removal. Existing root write coordination serializes create/schedule/team and validates target/owner before confirmed order/detail/history invalidation. Caller-owned reason and paged staff choices, unchanged dialog lifecycle and owner/session/closing fences remain. Backend state/conflict/permission rules remain authoritative.
- Agenda has a page-owned finite SignalStore and renders a read-only day/week/month board whose cards open their real order. The board is the project's own markup over the semantic tokens: `@fullcalendar` was removed from `package.json`, from the `angular.json` styles and from the code, so no third-party calendar styles the agenda any more. Day and week draw one column per queried date over an hour axis derived from the returned shifts themselves (never a fixed business range), placing simultaneous orders in side-by-side lanes; month draws a Monday-first day table with a compact chip per shift, which collapses to one row per day below 48rem. Every card prints the supplied code, literal clock text and status — color is never the only signal — plus the customer in semibold, the property as secondary, the assigned staff by name and, when the backend supplies it, the service type — the same fields in day and week, because clipping follows the card height, not the view. The status is a tone pill that shares the first line with the code and wraps under it on narrow cards, a 3 px tone edge marks the state at a glance, the surface fades downward so a long shift does not read flat, `Sin personal asignado` is italic secondary so absence does not look like a value, and the whole supplied projection stays in the accessible label. The month chip adds a second line with customer and staff, while its own visible first line stays clock and code: its full projection, status included, is in the accessible label and title. A verified empty reading draws the empty board of the queried window (`data-agenda-empty`, no invented hour axis) instead of a "no results" sentence; before the first verified read nothing is drawn. Truncation is per field, so a short shift keeps its code, clock and status readable. A returned shift whose clock cannot be placed stays visible in a separate list instead of disappearing. By explicit user decision it opens on the current week: the reference date defaults to the browser's own civil day and the view is `Semana`, whose window is the Monday→Sunday week containing that date (Sunday closes its own week, never Monday). `day` and `month` derive their window from the same reference date, a blank reference date dispatches nothing, and the page labels the control `Fecha de referencia` with one plain-language hint (Día = la fecha elegida · Semana = lunes a domingo · Mes = el mes completo), because the previous wording did not read clearly. No operational timezone, polling, cross-visit cache/TTL, inferred staff identity, availability promise, drag or recurrence writes, and still no prev/next or today action: the reference-date control is the only way to move the window. Shifts returned outside the consulted window are never drawn on another day; the page reports them above the board. Its own stylesheet weighs 7.44 kB compiled and exceeds the project's 4 kB `anyComponentStyle` warning, which the human explicitly chose to keep and document rather than raise the budget or cut the view: compaction already dropped it from 7.43 kB, and the same budget's 8 kB error ceiling is still ~1.4 kB away, so growth in the board's CSS needs attention.

Verification note (agenda current-week default): the whole suite cannot run as one command in this environment — Vitest forks one worker per CPU and aborts with `FATAL ERROR: Zone Allocation failed - process out of memory` (exit 134) even with free system memory. A throwaway gitignored runner config (`tmp/vitest-evidence.config.ts`) with `minWorkers/maxWorkers: 1` and `fileParallelism: false` runs the same specs and assertions; note that with `isolate: false` a genuine failure then masks every later file in the same worker, so failures must be re-checked per file. Chunked runs with that config: `features/operations` **1229/1229 in 40 files**, `features/users` **657/657 in 45**, `features/customers` + `features/field-operations` **910/920 in 44**, `features/auth` + `core` + `shared` + app specs **363/364 in 25**. The 11 remaining failures (`customer-detail-page.spec.ts` route query assertions, `customer-preferences.spec.ts` "general" conflict, `shared/notifications/catalog-toast.spec.ts` service identity) predate this change: nothing outside `features/operations` imports the agenda helpers. Production build: exit 0, one prerendered route.

Observed parent checks: Operations **1192/1192 across 37 files passed**; full suite **3260 passed / 2 failed (3262 across 173)**, in the same Auth guard cases previously recorded. No cause or correction is inferred and Auth was not changed. Production/SSR **exit 0**, one prerender, initial bundle **668.47/500 kB warning**. Independent verification and browser/live API/CORS/authorization/redaction acceptance remain pending. Implementation is present, not full WP7 acceptance or native approval.

### S12 local integration and deferred validation

The user authorized local commits and merge into main, without push. A temporary Auth diagnostic candidate passed 3262/3262, but did not prove the original cause; it is archived under ignored tmp, and the Auth spec is restored exactly, with no Auth production changes. Therefore the retained-delivery evidence remains Operations1192/1192 and SSRexit0, with the earlier full-suite3260/3262 Auth failures explicitly deferred. Independent source review found no severe defect; its old runtime run timed out. The new browser probe remained an unexecuted draft and is not acceptance evidence. Local integration is not full WP7/live/backend/browser approval.

## Operaciones shell with section tabs and list filters

`OPERATIONS_ROUTES` keeps the empty-path redirect to `requests` and now wraps the five consumers (`requests`, `requests/:id`, `orders`, `orders/:id`, `agenda`) in one guarded shell. The auth guard sits on the shell; each child keeps only its own `provideCatalogToast()` scope. [`OperationsShell`](presentation/pages/operations-shell/operations-shell.ts) renders [`OperationsSectionNavigation`](presentation/components/operations-section-navigation/operations-section-navigation.ts) as a sibling of `<router-outlet />`, so switching tabs never re-creates the frame or dispatches another read. The tabs are real router links with `active-catalog` and `ariaCurrentWhenActive="page"`, mirroring `CrmCatalogNavigation`; the three list/program pages no longer render their own section links or the duplicated `Operaciones` label.

Both list tabs own a shared [`CatalogFilters`](../../shared/components/catalog-filters/catalog-filters.ts) row instead of copying classes. Requests use `estado`, `idCliente`, `desde` and `hasta`; orders use `estado`, `idCliente`, `idPersonal`, `desde` and `hasta` — exactly the optional parameters each HTTP source already serializes, with `pagina`/`tamanio` always present:

- Request states keep the documented contract allow-list `registrada|atendida|cancelada`.
- Order states carry the backend `CodigoEstadoOrden` code on the wire (`PENDIENTE`, `PROGRAMADA`, `EN_PROCESO`, `COMPLETADA`, `PAGADO`, `CANCELADA`) and display the catalog name (`Pendiente`, `Programada`, `En proceso`, `Completada`, `Pagado`, `Cancelada`). There is no status catalog endpoint on either side, so these fixed lists are the only permitted values.
- Every change restarts at offset zero while keeping the effective page size; `buildQuery` is reused by paging and by the single bounded out-of-range recovery, so a page change cannot drop active filters. Blank means the key is omitted, and dates stay native `YYYY-MM-DD` calendar strings with no timezone or "today" inference.
- Filters are page state, not URL state: they reset on session replacement and are lost on tab change, like the existing paging context. Detail links keep carrying only `page`/`size`.
- The customer (`CustomersStore` 0/20) and staff (`FieldStaffStore` 0/20 active) pickers read one loaded page and never imply a whole catalog. A chosen identity keeps its captured label with `· no disponible en esta página` rather than being silently cleared or re-queried; only clearing the filter drops it. Catalog loading and failure stay visible with explicit retry.
- `Crear solicitud` now matches `Crear cliente`/`Crear prospecto`: projected into the filter row as `catalog-action-with-plus`, `size="sm"`, plus icon.

`CatalogFilters` gained optional `dates`/`dateChange` and an optional search block that renders only when `searchInputId` is supplied, so a list whose contract has no text search shows no dead input; its customers/leads consumers keep their previous behavior.

## T3 order photo evidence — the multipart transition

M05/RF05–RF06/HU05–HU06/P06 with M05/RF10/HU10/P09 context (RNF09/RNF10/RNF12). Starting and
completing a service require one photo each, and the photo is a condition of the transition, not an
optional attachment a separate upload precedes. The staff confirmation therefore uses the documented
multipart variant of the same resource; the JSON variant stays for any caller without evidence.

| Piece                            | Decision                                                                                                                                                                                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /api/ordenes/{id}/estado` | Same URL, same method, same `apiConflictContext`. With a photo the body is `multipart/form-data`; without one it is the unchanged JSON `{ estado, observacion }`.                                                                                                                                                   |
| `datos` part                     | A `Blob` with its own `application/json` content type, carrying exactly the documented `{ estado, observacion }` the JSON body carries.                                                                                                                                                                             |
| `foto` part                      | The chosen browser `File`, forwarded untouched. A plain blob would not bind as `MultipartFile` server-side, so the part keeps its name even though nothing in this app renders or logs it.                                                                                                                          |
| Framing                          | No `Content-Type` is ever set by hand: the browser owns the boundary, and Angular's own detection returns `null` for `FormData`. `transferCache` stays `false`; the global origin/auth interceptor is untouched.                                                                                                    |
| Wire preconditions               | `evidencePhoto()` refuses a non-file, an empty file, a type other than `image/jpeg`/`image/png` and anything above the documented 5 MB cap before the request exists, as `INVALID_DATA`. The server still verifies the real magic bytes, re-encodes the image and enforces 4096 px per side.                        |
| Write coordination               | `ServiceOrdersStore.changeOrderStatus(id, params, evidence, expectedCustomerId)` shares the store's single pending gate and, only on a confirmed current-generation success naming that order and customer, expires the order pages, that order's detail and the owner history once. A refusal invalidates nothing. |
| Responses                        | The multipart answer is the same order-detail envelope, decoded with the same guards as the `GET`, so identity, `INVALID_RESPONSE` and the documented 400 business sentence behave exactly as in the JSON variant. `NOT_FOUND` is still a refusal, never proof of absence.                                          |

`ChangeOrderStatusWithEvidenceUseCase` is the stateless application action
([service-order-status-evidence.use-case.ts](application/use-cases/service-order-status-evidence.use-case.ts));
`ChangeOrderStatusUseCase` and the JSON transport remain for callers without evidence. No store,
cache, TTL, storage or upload endpoint was added, and nothing about the image (bytes, path,
filename, object URL) enters state, a toast, a log, a cache key or a route.

Evidence: [service-orders-status-http.spec.ts](infrastructure/source/service-orders-status-http.spec.ts)
drives the real public source method through `HttpTestingController` for the multipart shape (parts,
`datos` JSON, bytes, missing `Content-Type`), the byte-cap boundary, unsupported/empty/non-file
refusals before HTTP, error mapping, response identity, cancellation and SSR;
[service-orders.store.spec.ts](presentation/state/service-orders.store.spec.ts) covers the gate,
identity rejection, one-shot invalidation and the unchanged refusal passthrough. Live backend,
Railway volume, CORS, cross-profile permission/redaction and browser camera/keyboard acceptance
remain unverified.

## T4 order photo evidence — the private administration viewer

M05/RF05–RF06/HU05–HU06/P06 with M06/RF07/HU07/P07 context (RNF01, RNF03, RNF07, RNF09, RNF10,
RNF12). The verified order detail of `/admin/operations/orders/:id` now shows the start and the
completion photo to the operator audience that already reads every order (`ORDEN_LEER`, which the
seeded permissions grant to `ADMINISTRADOR` and `ADMINISTRATIVO`). Assigned field staff
(`ORDEN_LEER_ASIGNADA`) and the customer portal (`ORDEN_LEER_PROPIA`) are refused by the server; the
panel infers no ACL from a role name and no transition from the presence of a photo.

| Piece                | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Metadata read        | `GET /api/ordenes/{id}/evidencias` through `ListOrderEvidenceUseCase`, decoded strictly: `idEvidencia` positive int32, `tipo` in `INICIO`/`FIN`, `tipoContenido` in `image/jpeg`/`image/png`, positive `tamanoBytes`/`anchoPx`/`altoPx`, `subidoPor` text or the documented null, `fechaRegistro` as a supplied instant. Duplicate stage or identity is `INVALID_RESPONSE`; order is the supplied one.                                                                   |
| Bytes read           | `GET /api/ordenes/{id}/evidencias/{tipo}` through `GetOrderEvidenceImageUseCase` with `responseType: "blob"` and `observe: "response"`. The stored MIME comes from the response header, the body must be a non-empty blob, and the request is never a bare `<img src>` to the protected path.                                                                                                                                                                            |
| Wire rules           | Both reads keep `transferCache: false` and use the shared auth interceptor unchanged; `apiConflictContext()` preserves the documented `404` (order out of scope or a stage without a photo) instead of folding it into a generic transport error. `403` stays authoritative.                                                                                                                                                                                             |
| When it reads        | Nothing on the verified detail until the operator opens the native `Fotos de evidencia` disclosure, then one metadata read; the bytes of a stage only after an explicit `Ver foto`. There is no polling, no cache, no TTL, no store and no extra root subscription, so a retry is always a real read.                                                                                                                                                                    |
| Disclosure behaviour | Collapsing drops the metadata DOM, revokes every preview and fences in-flight reads; reopening reads once more. The panel is keyed by the page's route/session view, so an owner, session, deadline or route replacement destroys it and revokes.                                                                                                                                                                                                                        |
| Preview handling     | The authorized blob becomes a local object URL created on the explicit open, revoked on close, on collapse, on denial, on replacement and on destroy. No filename, storage path, checksum, byte count or image URL is logged, cached, routed or turned into a public link.                                                                                                                                                                                               |
| Denial and failures  | `403` on the list or on the bytes is authoritative: the panel drops the refused list and every preview, fences pending completions and states the permission outcome with an explicit retry; only a successful authorized read clears it, and a later transient failure cannot present the denial as staleness. A transient failure keeps verified rows with a stale notice and a GET-only retry; a `404` on the bytes is reported, never surfaced as an invented photo. |
| Sensitivity          | The view shows kind, uploader name and the UTC registration instant only. A `null`, blank or whitespace-only `subidoPor` renders as the project's absence copy (`No registrado`), never as an empty cell; a nonblank supplied name is printed verbatim, neither trimmed nor rewritten. Property access instructions and door codes stay in their own disclosure and never enter this projection; nothing here certifies backend redaction or authorization.              |
| SSR and session      | The server platform dispatches no evidence read, and the panel renders nothing without a verified owner. Same-session renewal preserves the page; logout, expiry or an identity/deadline replacement destroys the panel and its previews.                                                                                                                                                                                                                                |

PRESERVE: `ServiceOrderDetailPage` keeps its single order observation, its keyed views, its access
disclosure, its write dialogs and its 30000 ms order-read freshness untouched. The new capability is
an additive port (`OrderEvidenceRepository`) on the existing repository token, implemented by the same
root `OperationsRepositoryImpl`, so `provideOperationsRequestReads()` composition, HTTP and auth
providers, store lifetimes and routes are unchanged. `OperationsRepository` itself keeps its previous
members; the token requires both interfaces because the single implementation owns both capabilities.
This keeps `operations-contracts.spec.ts`, which builds a full `OperationsRepository` fixture, valid
without editing it.

Evidence: [order-evidence.spec.ts](presentation/components/order-evidence/order-evidence.spec.ts)
drives the real use cases, repository and HTTP source through `HttpTestingController` for: no read
before the disclosure opens; the exact metadata request (URL, no params, `transferCache: false`,
conflict context) and the strict decode including the duplicate-stage refusal; the verified-empty
state; a retryable error with exactly one retry read; the `403` denial and its clearance only by an
authorized read; the explicit byte read (`responseType: "blob"`, conflict context) and object-URL
creation; revocation on close, on collapse and on destroy with the cancelled in-flight read; the
denial that drops the verified list and every preview; the pending completion fenced by that denial;
the blank/whitespace-only uploader rendered as `No registrado` next to a nonblank supplied name kept
verbatim; and no dispatch on the server platform. The order detail spec
adds the consumer wiring (the disclosure exists only on the verified detail, reads once when opened,
mounts no bytes and no access secret), the deferred owner-replacement fence (a pending metadata read is
cancelled, the discarded production request cannot be flushed, and the new owner mounts its own closed
disclosure with no stale row, preview or `Cargando evidencias` state) and the deferred session fence (a
ready preview's object URL is revoked, a pending bytes read is cancelled and no protected DOM survives a
logout) — both asserting that no non-`GET` request is ever dispatched. Every pre-existing detail case
still passes. Technical only: no live backend/CORS run, no Railway volume, no cross-profile permission
or redaction proof, and no Chrome/Edge/Firefox keyboard or responsive acceptance.

## T2 order agenda refusals — the stable `errores.agenda` marker

M05/RF05–RF06/HU05–HU06/P06 with M06/RF07/HU07/P07 as staff context (RNF09, RNF10, RNF12). Backend
commit `d0512f7` publishes a stable discriminator beside the unchanged numeric `codigo` when
scheduling or team assignment is refused by an agenda rule, so the client never has to read the human
`mensaje` (which is exactly what the observed refusal «El horario 17:00-20:00 del VIERNES está fuera
de la disponibilidad de Adriana Vega» made necessary):

| Status | `errores.agenda`          | Rule                                                   |
| ------ | ------------------------- | ------------------------------------------------------ |
| `400`  | `FUERA_DE_DISPONIBILIDAD` | The schedule falls outside the configured weekly hours |
| `400`  | `CHOQUE_DE_HORARIO`       | Another active service already overlaps that schedule  |
| `409`  | `AUSENCIA_APROBADA`       | An approved absence covers the programmed date         |

- [OrderAgendaRefusal](domain/errors/operations.error.ts) is the closed marker set, carried as an
  additive optional field of `OperationsError` (`agendaRefusal`, `null` everywhere else) so the root
  store, the repository signatures, the shared `requestError` mapping and `OPERATIONS_REPOSITORY`
  stay untouched: `manualWrite` already forwards a failed `Result` unchanged, so the marker reaches
  the consumer without any store change.
- [service-orders-agenda-rejection.ts](infrastructure/source/service-orders-agenda-rejection.ts)
  reads only `errores.agenda` from the uniform error body, and only when the numeric `codigo` mirrors
  the HTTP status and the marker is documented for **that** status. Absent, non-object, non-string,
  array, unknown (`OTRO_RECHAZO`, `constructor`) or status-mismatched markers are dropped, so the
  write keeps its original `400 → INVALID_DATA` / `409 → CONFLICT` mapping instead of claiming a
  reason the server did not state. The marker is captured per subscription: a later refusal cannot
  reuse a previous one. Nothing of the body is projected — no `mensaje`, `timestamp`, staff name,
  order code or absence id — and no request is retried, so the uncertain-outcome copy is unchanged.
- Only `scheduleOrder` and `replaceAssignments` read the marker; every other write and every read
  keeps its own mapping and `agendaRefusal: null`.
- [Order-dialog copy](presentation/i18n/operations-order-dialogs.messages.ts) gains
  `error.agendaAvailability` / `error.agendaOverlap` / `error.agendaAbsence` in both authored locales,
  each an actionable sentence (pick another time, change that person, reassign or pick another date)
  that names no one. `operationsOrderWriteErrorKey(code, agendaRefusal)` is the reusable mapping: it
  resolves the marker only for the two codes those refusals use (`INVALID_DATA`/`CONFLICT`) and
  otherwise returns the unchanged code copy, so any later page can render the same localized text
  without re-deriving it.
- **Current wiring (visible today).** The two order write dialogs that already consume these writes
  pass the marker: [`ServiceOrderScheduleDialog`](presentation/components/service-order-schedule-dialog/service-order-schedule-dialog.ts)
  and [`ServiceOrderTeamDialog`](presentation/components/service-order-team-dialog/service-order-team-dialog.ts)
  call `operationsOrderWriteErrorKey(result.error.code, result.error.agendaRefusal)`. They keep storing
  only the copy key in `errorKey`, so an applied locale change re-renders the refusal instead of
  freezing text, the dialog keeps its draft, its pending gate, its dismissal rules and its
  no-retry/no-rollback behaviour, and a confirmed success still closes it and calls `onSaved`. A
  refusal without a documented marker keeps its previous sentence.
- **Future page, not this slice.** The separate assignment page (T3) reuses the same mapping and the
  same `agendaRefusal` field verbatim, and it is the piece that still owes the calendar, the
  order-scoped availability read, the catalog picker and the route. No route, ACL, picker, timezone or
  booking guarantee is added here.

PRESERVE: every pre-existing assertion of the two adapter specs still passes, including the
parametrized `400/409` cases that flush a body without `errores` and still expect `INVALID_DATA`/
`CONFLICT` plus no raw text; the dialogs' payloads, confirmation rule, pending fencing and success
handling are untouched. Observed evidence: the first marker RED run stopped on the absent
`agendaRefusal` field and the one-argument mapping (16 TypeScript errors across the three focused
specs), then with the domain type, reader and copy in place but the adapter unwired the same three
specs reported **7 failed/151 passed** on exactly the marker assertions and GREEN at **158/158 across
3 files**; the rendered-copy RED run failed **5/18** in the two dialog specs and reached GREEN
**18/18** once both dialogs passed the marker, with the markerless PRESERVE cases green in both runs.
The detail-page specs stay at **69/69 across 3 files**, the whole
`npx --no-install ng test --watch=false --include='src/app/features/operations'` run is at
**1508/1508 across 61 files**, and `tsc` app and spec both exit 0. Technical only: no live
backend/CORS refusal was observed and no browser/keyboard acceptance is claimed.

## T3 team assignment page — availability calendar and absence gate

M05/RF05–RF06/HU05–HU06/P06 with M06/RF07/HU07/P07 and M03/RF03/HU03 context (RNF09, RNF10, RNF12);
[spec](../../../../odd/tasks/order-team-availability.md). The in-detail full-replacement modal is no
longer an entry point.

- **Route.** `/admin/operations/orders/:id/team` is a child of the existing guarded
  [`OPERATIONS_ROUTES`](operations.routes.ts) shell, declared as a **peer of `orders/:id`**, so the
  Operaciones tab navigation and the KPI frame stay mounted and the shell's `authGuard` is inherited
  without repeating it on the child. It keeps one complete route-owned `provideCatalogToast()` next to
  the other five consumers, and the page links back to the order with the existing page/size context.
  `ADMIN_ROUTES` holds no `operations/...` sibling: the earlier top-level route was removed. The child
  declares no document `title`, so the registered/localized `Operaciones | The Real Maids` applies; a
  dedicated "Equipo de la orden" title would need the private-title catalog in `core/i18n`, outside
  this slice's surfaces.
  The detail page's entry is now `manageTeam()`: it navigates with the verified owner instead of opening
  a dialog, and its label states the intent (`Asignar equipo` when the order has no team,
  `Cambiar equipo` otherwise). The `service-order-team-dialog` component is no longer referenced by any
  consumer; it and its T7d localization spec are retained untouched so no coverage is dropped, and its
  deletion is a separate decision.
- **One page, two intents.** `ServiceOrderTeamPage` seeds the draft from the supplied team once per
  owner, keeping unrecognized roles blank (`previousRole` stays visible). Title, submit label, the
  confirmation sentence and the diff (`Se agrega` / `Se retira` / `Cambia de rol`) are the only place
  the create/change difference appears; the destructive `TODAS las asignaciones` confirmation is
  reserved for an empty draft, exactly as before. Plain `form()` validation keeps the 20-unique /
  one-`RESPONSABLE` / explicit-role rules.
- **Program first (S6).** Without a current schedule the page renders `Programa antes de asignar` plus
  a link to the order, renders no editor and dispatches no availability read: `probeKey` needs the
  order's own civil day. Scheduling stays in the existing dialog.
- **Catalog picker + Helm select (S1).** The staff choice is the shared
  [CatalogCombobox](../../shared/components/catalog-combobox/catalog-combobox.ts): one active
  `FieldStaffQuery` (`offset/limit 0/20`, active only), 250 ms debounced server search on
  `busqueda`, in-panel reload and paging from the returned effective metadata, options labelled with
  the supplied name plus document. `add()` re-verifies the chosen identity against the page it was
  chosen from and never invents an id. Each member's role is the composed Spartan
  [`hlm-select`](../../../../libs/ui/select/src/lib/hlm-select.ts): `hlm-select` with
  `[value]`/`(valueChange)`, `hlm-select-trigger` + `hlm-select-value`, and
  `*hlmSelectPortal` + `hlm-select-content` + `hlm-select-item` — never a native select used as a
  directive. The empty role is not an item: the trigger shows the `Elige un rol` placeholder until an
  explicit `RESPONSABLE`/`APOYO` is chosen, and `setRole` accepts only those two documented codes.
- **Availability calendar (S3/S4).** `AgendaBoard` gained two additive inputs, `windows` and
  `blockedDates`: supplied working-hour windows widen the hour axis (so a candidate with no shift that
  day is still readable) and are drawn as dashed bands behind the shifts, and a supplied all-day flag
  draws one destructive band with the authored label. `agendaTimeGrid` takes an optional third
  `windows` argument; every existing caller and assertion is unchanged, and no new component CSS was
  added (the board's stylesheet already sits near the 4 kB warning).
  The page reads the staff detail and the agenda **only on explicit focus** (`Ver calendario`), anchored
  to `order.schedule.date` (view `day`), and renders the recorded weekly hours as text. A gap between
  shifts is never presented as free time and an empty weekly list renders `no declara horario semanal:
no significa disponibilidad ilimitada`.
- **Absence gate (S4/S7, L13).** `GetAssignmentsAvailabilityUseCase` is the only source: the page asks
  once per `orderId|date|sorted staffIds`, skips an already verified key (no spurious query), and keeps
  `{ loading, failed, mismatch, result }` in one page signal. A nonempty save is refused unless the
  answer is present for the current key and names the order **and its own `fecha`**; a flagged
  candidate refuses it again with the offending members listed. The empty draft needs no check. No
  absence listing, `motivo`, type or id is read, stored, routed or logged; the flag is presentation and
  never an authorization.
- **Write (unchanged semantics).** One `orders.replaceAssignments(id, { assignments }, customerId)`
  through the root store's pending coordination, fenced by session/owner/destruction, guarded against
  duplicate submits, and followed by exactly one store invalidation, one route-local toast and a
  navigation back to the refreshed detail. No optimistic rows/totals, no write replay, no rollback
  promise. Refusals reuse `operationsOrderWriteErrorKey`, so the documented `errores.agenda` markers
  keep their actionable sentences, and a status/permission failure keeps the draft visible.
- **Error visibility (S7/S8).** A refused save renders a heading _and_ a body, both authored copy, so
  the user reads which kind of failure happened instead of one generic title. The catalog gained
  `errorTitle.*` headings (forbidden, not found, conflict, invalid data, session, unconfirmed and the
  three agenda refusals), the page-owned `error.invalidDataUnmarked` body and three pre-write
  headings (`probeRequiredTitle`, `absenceStaleTitle`, `blockedSaveTitle`).
  `OperationsOrderWriteErrorKey` is the closed union of rendered sentences, `WRITE_ERROR_TITLES` is
  exhaustive over it, and `operationsOrderWriteErrorCopy(code, agendaRefusal)` returns `{ title, body }`:
  a documented marker keeps its own reason and actionable sentence; a `400` with no marker reads as
  `El servidor rechazó los datos enviados` plus the fallback that states what to check, because
  inventing an availability reason would assert something the server never said; a markerless `409`
  keeps the generic conflict sentence; and only a genuinely unconfirmed outcome keeps
  `No se pudo confirmar la operación` with the “may have been processed” body. `operationsOrderWriteErrorKey`
  is unchanged for the dialogs that already consumed it, and no backend `mensaje`, name, id or
  absence reason ever reaches either locale. The notice is one `hlmAlert` with `role="alert"`,
  `tabindex="-1"` and `data-team-notice`; an `effect` waits for it to exist, then focuses it and calls
  `scrollIntoView({ block: "nearest" })`, so the refusal is perceivable at the save point while the
  draft, the confirmation and the tab order stay intact (browser- and destruction-guarded).
  A live refusal whose body carried `errores.agenda` still rendered the generic title because
  `authInterceptor` rewrites `400`/`409` before the adapter unless the request opts into
  `apiConflictContext()`; that opt-in belongs to a separate transport slice and is not part of this
  page, which is why the markerless reading exists as its own state.
- **One desktop row (S8).** The editor (draft, composed role select, `CatalogCombobox` picker and
  absence gate) and the calendar (`AgendaBoard`, hours, services, weekly hours, notice) are the two
  children of `[data-team-workspace]`: stacked by default, a two-column grid from `lg`
  (`minmax(0,24rem) minmax(0,1fr)`), with `min-w-0` and no fixed width on either region, so the
  calendar takes the remaining width and is framed next to the team instead of below the whole member
  list, and the page never gains a horizontal scrollbar of its own. The page container moved from
  `max-w-6xl` to `max-w-7xl` for that room. The board, its geometry helper, the reads, the absence probe,
  the pending/fence rules and the write are untouched: the calendar is still read only on the explicit
  `Ver calendario` focus, because a deliberate candidate choice remains the normal path.

### T3 evidence and open boundaries

Focused page spec (`service-order-team-page.spec.ts`, 21 cases) covers: first-vs-change copy,
program-first without an availability read, a role chosen through the composed Helm select by click
**and** by keyboard (`ArrowDown` opens the listbox, `Enter` selects, both supported in jsdom), a failed
probe blocking the save until an explicit retry,
a flagged candidate blocking the save while its all-day band renders on the focused day, a mismatched
`fecha` treated as unverified, the documented refusals (`409 AUSENCIA_APROBADA`, `403`) with the draft
preserved, the typed-marker heading, the markerless `400` reading as an explicit server rejection, the
markerless `409` keeping its generic copy, the uncertain outcome keeping its own body, the notice being
focused with the draft intact, the editor and calendar regions sharing one row, the picker → probe →
`PUT` path with the diff, empty removal behind the destructive
confirmation, duplicate-submit and session-replacement cancellation, destruction cancellation, server
and guest dispatch nothing, and a malformed route id dispatching nothing. The detail page's manual spec
keeps its team workflow cases, adapted to the new entry (picker option labels, in-panel paging, the
captured-set probe), and its scheduling lifecycle loop is unchanged.

The router integration spec pins the correction behaviorally: the assignment route is rendered inside
`app-admin-shell` with exactly one `app-operations-section-navigation`, the same three tabs, `Órdenes`
as the single active page, one order read, one verified staff page, one order-scoped absence check and
no non-GET request; the guest matrix adds the team URL and asserts the login redirect with no `/api/`
request at all. The structural cases pin the child list, the absent child `canActivate`, six distinct
route toast scopes and the absence of any `operations/...` sibling in `ADMIN_ROUTES`.

S8 correction (headings, reveal and one desktop row), observed RED then GREEN: with the previous
generic heading restored the page spec failed **5/21** (`expected 'No se confirmó el equipoEl servidor
r…' to contain 'El servidor rechazó los datos enviados'`, and the same mismatch for the availability
marker, the generic `409`, the uncertain case and the reveal case), and restoring the whole previous
markup made it **6/21** (adding `one workspace row: expected null not to be null`); before the helper
existed the catalog spec failed to compile (`TS2724 … no exported member named
'operationsOrderWriteErrorCopy'`). GREEN: **31/31 in 2 files** for the two focused specs (21 page
cases, 10 catalog cases: typed-marker heading, markerless-400 rejection with its fallback, markerless
`409`, uncertainty, focus/draft preservation, and the two shrinkable regions of one row).
`--include='src/app/features/operations/**/*.spec.ts'` → **1603 passed / 8 failed in 1611 cases across
64 files**, the eight failures all in the untracked `service-orders-agenda-auth.spec.ts` of the
disjoint transport slice, whose assertions expect the `apiConflictContext()` opt-in this page does not
add; every other Operations file passed. `tsc --noEmit` on the app and spec programs exited 0 and
Prettier ran on the five touched files. Not claimed: live backend/CORS, rendered-browser behaviour of
the new row, the transport fix, or native review — the availability reason renders only after that
disjoint change lands, and a markerless answer shows the unmarked-`400` copy meanwhile.

Observed locally: `npx --no-install ng test --watch=false
--include='src/app/features/operations/**/*.spec.ts'` → **1585/1585 across 63 files** (writer run);
`ng test` on the admin/app/private-title route specs → 73/73 (the new route did not change their
expectations); `npx tsc -p tsconfig.app.json --noEmit` and `-p tsconfig.spec.json --noEmit` clean.

### T4 verification evidence (docs-only update)

Full record in [the spec](../../../../odd/tasks/order-team-availability.md) L26–L31.

- **Backend refusal markers `d0512f7`:** 24/24 own + 24/24 independent, native review closed.
- **Backend availability read `d4bc12e`:** 42/42 own + 42/42 independent, including a no-database
  Hibernate HQL compilation of the new query; native review closed. No real MySQL execution observed.
- **Frontend slices `939666d`, `527710a`:** 84/84 parent and 242/242 independent. The frontend native
  review has not started because the routed T3 declaration is still untracked.
- **Routed T3 page:** writer 1585/1585 across 63 files; parent focused 102/102; independent **exit 1**
  at 1584/1585 with one `operations.routes.spec.ts` shell case over a 5 s timeout, no causal
  implementation finding, and no retry.
- **Production build (`npx --no-install ng build`):** exit 0, 7 prerenders, initial **773.40/500 kB**
  and agenda CSS **7.44/4 kB** — the already recorded budget warnings, not new failures.
- **Full `ng test --watch=false`:** 5481 passed / 6 failed, i.e. 341 passed / 4 failed of 345 files —
  five Prospectos (conversion, detail, follow-ups) and one Users (retained Audit/RBAC). Origin not
  reproduced.
- **Backend full suite (`./mvnw -o test`):** **exit 1** with 726 run, 725 passed, 0 assertion failures,
  1 error, 0 skipped. The single error is
  `ClientePaginacionServiceTest.agregadoDeEstadisticasCompilaEnHqlYCuentaTambienLosInactivos`, a
  Hibernate `AnnotationException` because `Prospecto.tipoServicio` points at `TipoServicio` outside
  that test's persistence unit. One HQL-compilation error in a customer-statistics case, not an
  assertion failure and not in the availability reads this page consumes. Origin not reproduced, no
  rerun.

Not claimed: the six frontend full-suite failures and that one backend error are unexplained — no
baseline was compared and nothing was re-run, so neither pre-existing nor regression is claimed. No
real MySQL execution was observed for either backend read, and the routed T3 page has no native review
because its declaration is uncommitted. Live backend/CORS and real absence races,
permission/redaction proof, Edge/Firefox/keyboard/responsive acceptance and any completion of WP7
remain open. The backend contract (`GET /api/ordenes/{id}/asignaciones/disponibilidad`,
`d4bc12e`) and the stable refusal markers (`d0512f7`) are pre-existing and were not modified here.
