import { isPlatformBrowser, Location } from "@angular/common"
import {
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  PLATFORM_ID,
  signal
} from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { ActivatedRoute, Router, RouterLink } from "@angular/router"
import { BrnDialogRef } from "@spartan-ng/brain/dialog"
import { HlmDialogService } from "@spartan-ng/helm/dialog"
import { HotToastService } from "@ngxpert/hot-toast"
import {
  combineLatest,
  distinctUntilChanged,
  EMPTY,
  map,
  startWith,
  Subject,
  switchMap,
  takeUntil
} from "rxjs"
import { HlmAlertImports } from "@spartan-ng/helm/alert"
import { HlmBadgeImports } from "@spartan-ng/helm/badge"
import { HlmButtonImports } from "@spartan-ng/helm/button"
import { HlmEmptyImports } from "@spartan-ng/helm/empty"
import { HlmSpinnerImports } from "@spartan-ng/helm/spinner"
import { CatalogFrame } from "@/app/shared/components/catalog-frame/catalog-frame"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { AuthStore } from "@/app/features/auth/presentation/state/auth.store"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"
import { FieldOperationsError } from "../../../domain/errors/field-operations.error"
import {
  HrDirectoryMessageKey,
  hrDirectoryMessage,
  hrProfileErrorKey
} from "../../i18n/hr-directory.messages"
import {
  staffPageContext,
  staffPagingParams,
  staffReturnFilters,
  staffReturnState,
  staffRouteId
} from "../../navigation/staff-page-context"
import { FieldStaffStore } from "../../state/field-staff.store"
import { StaffEditor } from "../../components/staff-editor/staff-editor"

type Target = { own: true } | { own: false; id: number | null }

@Component({
  selector: "app-staff-detail-page",
  imports: [
    RouterLink,
    CatalogFrame,
    HlmAlertImports,
    HlmBadgeImports,
    HlmButtonImports,
    HlmEmptyImports,
    HlmSpinnerImports
  ],
  templateUrl: "./staff-detail-page.html"
})
export class StaffDetailPage {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly location = inject(Location)
  private readonly injector = inject(Injector)
  private readonly destroyRef = inject(DestroyRef)
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID))
  private readonly store = inject(FieldStaffStore)
  private readonly dialogs = inject(HlmDialogService)
  private readonly toast = inject(HotToastService)
  /** Inherited from the `/admin` shell through `AdminShell`; this page installs no scope. */
  private readonly i18n = inject(LocaleScope)
  /** Emitted synchronously when the route owner changes, before the replacement data is selected. */
  private readonly ownerChanged = new Subject<void>()
  readonly ownerChanged$ = this.ownerChanged.asObservable()
  private editor: BrnDialogRef | undefined
  private readonly navigationState = this.browser
    ? (this.router.currentNavigation()?.extras.state ?? this.location.getState())
    : undefined
  readonly target = signal<Target>({ own: false, id: null })
  private readonly params = signal(this.route.snapshot.queryParamMap)
  private readonly live = signal(false)
  private readonly admissionError = signal<FieldOperationsError | undefined>(undefined)
  private readonly scope = createSessionReadScope(() => {
    this.live.set(false)
    this.admissionError.set(undefined)
  })
  private readonly retries = new Subject<boolean>()
  readonly invalid = computed(() => {
    const target = this.target()
    return !target.own && target.id === null
  })
  readonly detail = computed(() => {
    if (!this.live()) return undefined
    const target = this.target()
    return target.own
      ? this.store.selectMyStaffProfile()
      : target.id === null
        ? undefined
        : this.store.selectStaffById(target.id)
  })
  readonly staff = computed(() => {
    const result = this.detail()?.result,
      target = this.target()
    return result && (target.own || result.id === target.id) ? result : undefined
  })
  readonly busy = computed(() => !!this.detail()?.loading || !!this.detail()?.refreshing)
  readonly error = computed(() => this.admissionError() ?? this.detail()?.error)
  /**
   * An authoritative absence, not a failure: repeating the same `GET` cannot produce the record, so
   * this state never offers a retry and never claims the data is merely stale.
   */
  readonly notFound = computed(() => this.error()?.code === "NOT_FOUND")
  readonly backContext = computed(() => staffPagingParams(staffPageContext(this.params())))
  readonly backState = computed(() => {
    if (!this.browser || !this.live()) return undefined
    const session = this.injector.get(AuthStore).session()
    const owner =
      session && typeof session.expiresAt === "number"
        ? {
            userId: session.id,
            sessionDeadline: session.expiresAt
          }
        : null
    return staffReturnState(staffReturnFilters(this.navigationState, owner), owner)
  })
  /** Labels are copy keys resolved at render; the values stay exactly as supplied. */
  readonly fields = computed<
    readonly { labelKey: HrDirectoryMessageKey; value: string | number | null }[]
  >(() => {
    const staff = this.staff()
    return staff
      ? [
          { labelKey: "profile.fieldId" as const, value: staff.id },
          { labelKey: "profile.fieldDocument" as const, value: staff.document },
          { labelKey: "profile.fieldPhone" as const, value: staff.phone },
          { labelKey: "profile.fieldEmail" as const, value: staff.email },
          { labelKey: "profile.fieldLanguage" as const, value: staff.language },
          { labelKey: "profile.fieldJoinedOn" as const, value: staff.joinedOn },
          { labelKey: "profile.fieldCreatedAt" as const, value: staff.createdAt.toISOString() }
        ]
      : []
  })
  /** Read failure as copy: the code is mapped, the server message is never printed. */
  readonly errorKey = computed<HrDirectoryMessageKey>(() =>
    hrProfileErrorKey(this.error()?.code ?? "")
  )

  constructor() {
    this.destroyRef.onDestroy(() => this.editor?.close())
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.params.set(params))
    combineLatest([this.route.paramMap, this.route.data])
      .pipe(
        map(([params, data]): Target =>
          data["ownStaffProfile"] === true
            ? { own: true }
            : { own: false, id: staffRouteId(params.get("id")) }
        ),
        distinctUntilChanged((a, b) => a.own === b.own && (a.own || b.own || a.id === b.id)),
        switchMap(target => {
          // The owner is replaced: queued dialogs and their feedback must not reach the new record.
          this.ownerChanged.next()
          this.target.set(target)
          this.admissionError.set(undefined)
          this.live.set(false)
          if ((!target.own && target.id === null) || !this.scope.check()) return EMPTY
          this.live.set(true)
          const generation = this.scope.generation()
          return this.retries.pipe(
            startWith(false),
            switchMap(force =>
              target.own
                ? this.store.observeMyStaffProfile(force)
                : this.store.observeStaffById(target.id!, force)
            ),
            takeUntil(this.scope.cancelled$),
            map(result => {
              if (this.destroyRef.destroyed || generation !== this.scope.generation()) return
              // Admission failures have no root entry. Keep only their safe error, never a result copy.
              result.either(
                () => this.admissionError.set(undefined),
                error => this.admissionError.set(this.detail()?.error ? undefined : error)
              )
            })
          )
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  /** Copy of this page in the active locale, placeholders resolved. */
  t(key: HrDirectoryMessageKey, params?: MessageParams): string {
    return hrDirectoryMessage(this.i18n.language(), key, params)
  }

  retry(): void {
    if (this.destroyRef.destroyed || this.invalid() || this.busy() || !this.scope.check()) return
    // A replaced session must re-enter through route navigation, not revive its detached observer.
    if (!this.live()) return
    this.admissionError.set(undefined)
    this.retries.next(true)
  }

  /** The only refresh a confirmed write triggers: one fresh read of this exact record. */
  private readAfterWrite(): void {
    if (this.destroyRef.destroyed || this.invalid() || !this.live() || !this.scope.check()) return
    this.admissionError.set(undefined)
    this.retries.next(true)
  }

  private editorCurrent(): boolean {
    return !this.destroyRef.destroyed && this.live() && !this.invalid() && this.scope.check()
  }

  /**
   * The record's own write entry point: the captured record is edited — profile and access account —
   * by the same dialog the directory uses to register, fenced by this consumer's lifetime.
   */
  edit(): void {
    const staff = this.staff()
    if (!this.editorCurrent() || !staff || this.busy() || this.editor?.open) return
    const generation = this.scope.generation()
    const current = () => this.editorCurrent() && generation === this.scope.generation()
    this.editor = this.dialogs.open(StaffEditor, {
      context: {
        staff: { ...staff },
        owner: this.destroyRef,
        ownerChanged$: this.ownerChanged$,
        // The root dialog service does not reach the `/admin` scope; the page hands it over.
        locale: this.i18n.language,
        onSaved: () => {
          if (!current()) return
          this.toast.success(this.t("profile.updated"))
          if (current()) this.readAfterWrite()
        }
      },
      showCloseButton: false,
      disableClose: true,
      contentClass: "sm:max-w-lg max-h-[90dvh] overflow-y-auto"
    })
  }
}
