import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from "@angular/core"
import { NgIcon, provideIcons } from "@ng-icons/core"
import { lucideChevronDown, lucideRefreshCw } from "@ng-icons/lucide"
import {
  BrnCombobox,
  BrnComboboxAnchor,
  BrnComboboxInput,
  BrnComboboxPopoverTrigger,
  BrnComboboxTrigger
} from "@spartan-ng/brain/combobox"
import { HlmButton } from "@spartan-ng/helm/button"
import { HlmComboboxImports } from "@spartan-ng/helm/combobox"
import { HlmInput } from "@spartan-ng/helm/input"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { AppLocale, toAppLocale } from "@/app/core/i18n/locale"
import { MessageParams } from "@/app/core/i18n/messages"
import { CatalogComboboxMessageKey, catalogComboboxMessage } from "./catalog-combobox.messages"

/** One option of the loaded page: the value is reported on selection, the label is what users see. */
export interface CatalogComboboxOption {
  readonly value: string
  readonly label: string
}

/**
 * Presentational catalog picker. The consumer owns the server search, the loaded page, the
 * selection and the effective page metadata, so nothing here queries, filters or pages locally (S9).
 * It also owns the copy of its own actions and states, resolved in the session locale (T9/S1-S2).
 */
@Component({
  selector: "app-catalog-combobox",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    HlmButton,
    HlmInput,
    HlmComboboxImports,
    BrnComboboxAnchor,
    BrnComboboxInput,
    BrnComboboxPopoverTrigger,
    BrnComboboxTrigger
  ],
  providers: [provideIcons({ lucideChevronDown, lucideRefreshCw })],
  templateUrl: "./catalog-combobox.html"
})
export class CatalogCombobox {
  readonly id = input.required<string>()
  readonly label = input.required<string>()
  /**
   * The three copy inputs below are optional: a consumer that supplies them keeps exactly that text
   * in every locale, and one that omits them gets this component's own copy in the session locale.
   */
  readonly placeholder = input<string>()
  readonly emptyLabel = input<string>()
  readonly searchPlaceholder = input<string>()
  /**
   * A catalog whose contract has no search parameter hides the box entirely instead of
   * offering a control that cannot narrow the verified page. The reload action stays.
   */
  readonly searchable = input(true)
  readonly selectedLabel = input("")
  readonly options = input<readonly CatalogComboboxOption[]>([])
  readonly loading = input(false)
  readonly errorLabel = input("")
  /**
   * Optional copy locale for a consumer this component cannot inherit it from: an overlay created by
   * the root dialog service does not reach the private shell's scope, so its consumer hands the same
   * reactive reading it already uses over here. Omitting it keeps the inherited scope, which is the
   * authored Spanish outside every private experience (T9/S1-S2).
   */
  readonly locale = input<AppLocale>()
  readonly page = input(1)
  readonly pageCount = input<number>()
  readonly searchChange = output<string>()
  readonly selectChange = output<string>()
  readonly reload = output<void>()
  readonly pageChange = output<number>()

  /** Panel state owned here so Escape can close it and hand focus back to the trigger. */
  protected readonly open = signal<"open" | "closed">("closed")
  /** Last search handed to the consumer; the server decides which options come back. */
  protected readonly search = signal("")
  /** Consumers pass a label, so the matching option is only known through the loaded page. */
  protected readonly selectedValue = computed(
    () => this.options().find(option => option.label === this.selectedLabel())?.value ?? null
  )
  /** Id of the option the key manager highlights, for the search input's aria-activedescendant. */
  protected readonly activeOption = signal<string | null>(null)
  protected readonly hasPagination = computed(() => this.pageCount() !== undefined)
  protected readonly canGoBack = computed(() => this.page() > 1)
  protected readonly canGoForward = computed(() => this.page() < (this.pageCount() ?? 1))
  private readonly combobox = viewChild(BrnCombobox)

  /** Always true: a loaded page is a slice, never a catalog to filter in the browser. */
  protected readonly showOption = () => true

  /**
   * Session locale of this subtree: the private shell's scope inside `/admin` and `/portal`, or the
   * consumer's handed-over reading when this picker is rendered by a root-created overlay, and the
   * root scope (no verified session, therefore Spanish) everywhere else. That is why the copy below
   * is exactly the authored Spanish outside a private experience.
   */
  private readonly inheritedScope = inject(LocaleScope)
  private readonly language = computed(() =>
    toAppLocale(this.locale() ?? this.inheritedScope.language())
  )

  protected readonly placeholderText = computed(() => this.placeholder() ?? this.t("placeholder"))
  protected readonly emptyText = computed(() => this.emptyLabel() ?? this.t("empty"))
  protected readonly searchPlaceholderText = computed(
    () => this.searchPlaceholder() ?? this.t("searchPlaceholder")
  )
  protected readonly pageStatusText = computed(() =>
    this.t("pageStatus", { page: this.page(), total: this.pageCount() ?? this.page() })
  )

  /** Reads the locale signal, so a confirmed locale change re-renders without a remount. */
  protected t(key: CatalogComboboxMessageKey, params?: MessageParams): string {
    return catalogComboboxMessage(this.language(), key, params)
  }

  constructor() {
    effect(onCleanup => {
      const combobox = this.combobox()
      if (!combobox) return
      const subscription = combobox.keyManager.change.subscribe(() => {
        this.activeOption.set(combobox.keyManager.activeItem?.id() ?? null)
      })
      onCleanup(() => subscription.unsubscribe())
    })
  }

  protected searchOptions(value: string): void {
    this.search.set(value)
    this.searchChange.emit(value)
  }

  protected selectOption(value: unknown): void {
    if (typeof value === "string" && this.options().some(option => option.value === value))
      this.selectChange.emit(value)
  }

  /**
   * The combobox only reports `valueChange` when its own value changes, so clicking the option that
   * already represents the selection stays silent. Every explicit click is a selection.
   */
  protected selectClickedOption(value: string): void {
    if (value === this.selectedValue()) this.selectChange.emit(value)
  }

  protected closeOnEscape(event: Event, trigger: HTMLButtonElement): void {
    event.stopPropagation()
    this.open.set("closed")
    trigger.focus()
  }
}
