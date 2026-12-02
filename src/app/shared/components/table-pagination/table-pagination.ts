import { Component, computed, inject, input, output } from "@angular/core"
import {
  HlmPagination,
  HlmPaginationContent,
  HlmPaginationEllipsis,
  HlmPaginationItem,
  HlmPaginationLink
} from "@spartan-ng/helm/pagination"
import { LocaleScope } from "@/app/core/i18n/locale-scope"
import { MessageParams } from "@/app/core/i18n/messages"
import { pageTokens } from "@/app/shared/pagination/page-tokens"
import { TablePaginationMessageKey, tablePaginationMessage } from "./table-pagination.messages"

@Component({
  selector: "app-table-pagination",
  imports: [
    HlmPagination,
    HlmPaginationContent,
    HlmPaginationEllipsis,
    HlmPaginationItem,
    HlmPaginationLink
  ],
  host: { class: "block min-w-0 max-w-full" },
  template: `
    <nav hlmPagination [aria-label]="navLabel()">
      <ul hlmPaginationContent class="flex-wrap justify-center">
        <li hlmPaginationItem>
          <button
            hlmPaginationLink
            size="sm"
            type="button"
            [attr.aria-label]="t('nav.previousLabel')"
            [disabled]="disabled() || currentPage() <= 1"
            (click)="selectPage(currentPage() - 1)"
          >
            {{ t("nav.previous") }}
          </button>
        </li>
        @for (token of tokens(); track token) {
          <li hlmPaginationItem>
            @if (isPage(token)) {
              <button
                hlmPaginationLink
                size="sm"
                type="button"
                [isActive]="token === currentPage()"
                [attr.aria-label]="t('nav.page', { page: token })"
                [disabled]="disabled()"
                (click)="selectPage(token)"
              >
                {{ token }}
              </button>
            } @else {
              <hlm-pagination-ellipsis [srOnlyText]="t('nav.ellipsis')" />
            }
          </li>
        }
        <li hlmPaginationItem>
          <button
            hlmPaginationLink
            size="sm"
            type="button"
            [attr.aria-label]="t('nav.nextLabel')"
            [disabled]="disabled() || currentPage() >= pageCount()"
            (click)="selectPage(currentPage() + 1)"
          >
            {{ t("nav.next") }}
          </button>
        </li>
      </ul>
    </nav>
  `
})
export class TablePagination {
  private readonly i18n = inject(LocaleScope)

  readonly currentPage = input.required<number>()
  readonly pageCount = input.required<number>()
  readonly disabled = input(false)
  /**
   * Caller copy of the `nav`, translated by the page that owns it. Omitting it falls back to this
   * component's own label in the active locale instead of pinning a language here.
   */
  readonly label = input<string>()
  readonly pageSelected = output<number>()
  protected readonly tokens = computed(() => pageTokens(this.currentPage(), this.pageCount()))
  protected readonly navLabel = computed(() => this.label() ?? this.t("nav.label"))

  /** Chrome in the locale of the enclosing private scope; Spanish when there is none. */
  protected t(key: TablePaginationMessageKey, params?: MessageParams): string {
    return tablePaginationMessage(this.i18n.language(), key, params)
  }

  protected isPage(token: number | string): token is number {
    return typeof token === "number"
  }

  protected selectPage(page: number): void {
    if (!this.disabled() && Number.isSafeInteger(page) && page >= 1 && page <= this.pageCount())
      this.pageSelected.emit(page)
  }
}
