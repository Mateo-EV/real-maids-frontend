import { Routes } from "@angular/router"
import { authGuard } from "@/app/features/auth/presentation/guards/auth.guard"
import { provideQuickbooksMemory } from "../infrastructure/quickbooks-memory.providers"

/**
 * T2 (S1–S3): one lazily loaded screen under the existing admin shell. The shell owns the
 * layout and navigation, so this group only adds `/admin/quickbooks`, installs the feature's
 * own in-memory composition for the route lifetime and reuses the application's authentication
 * guard exactly like every other module: no role ACL, dedicated guard or environment gate.
 */
export const QUICKBOOKS_ROUTES: Routes = [
  {
    path: "",
    title: "QuickBooks | The Real Maids",
    canActivate: [authGuard],
    providers: [provideQuickbooksMemory()],
    loadComponent: () =>
      import("./pages/quickbooks-connection-page/quickbooks-connection-page").then(
        component => component.QuickbooksConnectionPage
      )
  }
]
