import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core"
import { toSignal } from "@angular/core/rxjs-interop"
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from "@angular/router"
import { filter, map } from "rxjs"

/**
 * A numeric staff detail belongs to the Personal section but is not that section's own page, so
 * its tab is only visually selected and never claims `aria-current`.
 */
export function isStaffDetailPath(url: string): boolean {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, "")
  return /^\/admin\/staff\/\d+$/.test(path)
}

/**
 * Route tabs of the RRHH frame (T1/S1–S2), mirroring the CRM catalog and Operaciones section
 * navigation so all three shells share one visual language: real links, one active page, coral
 * underline, no fake tabs and no own-profile affordance.
 */
@Component({
  selector: "app-rrhh-section-navigation",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="border-b bg-card px-4 sm:px-6" aria-label="Secciones de RRHH">
      <div class="flex flex-wrap items-center gap-x-4">
        <a
          routerLink="/admin/staff"
          routerLinkActive="active-catalog"
          [routerLinkActiveOptions]="{
            paths: 'exact',
            queryParams: 'ignored',
            matrixParams: 'ignored',
            fragment: 'ignored'
          }"
          ariaCurrentWhenActive="page"
          [class.active-catalog-detail]="staffDetail()"
          >Personal</a
        >
        <a
          routerLink="/admin/staff/absences"
          routerLinkActive="active-catalog"
          [routerLinkActiveOptions]="{
            paths: 'subset',
            queryParams: 'ignored',
            matrixParams: 'ignored',
            fragment: 'ignored'
          }"
          ariaCurrentWhenActive="page"
          >Ausencias</a
        >
      </div>
    </nav>
  `,
  styles: `
    a {
      display: inline-flex;
      padding-block: 0.75rem;
      border-bottom: 3px solid transparent;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--muted-foreground);
    }
    a:hover,
    .active-catalog,
    .active-catalog-detail {
      color: var(--primary);
    }
    .active-catalog,
    .active-catalog-detail {
      border-bottom-color: var(--coral);
    }
    a:focus-visible {
      outline: 2px solid var(--ring);
      outline-offset: 3px;
    }
  `
})
export class RrhhSectionNavigation {
  private readonly router = inject(Router)
  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url)
    ),
    { initialValue: this.router.url }
  )
  readonly staffDetail = computed(() => isStaffDetailPath(this.url()))
}
