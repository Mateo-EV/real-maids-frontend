import { DialogRef as CdkDialogRef } from "@angular/cdk/dialog"
import { DestroyRef, inject } from "@angular/core"
import { takeUntilDestroyed } from "@angular/core/rxjs-interop"
import { filter, merge, tap } from "rxjs"
import { createSessionReadScope } from "@/app/features/auth/presentation/state/session-read-scope"

/**
 * Employee dialog lifecycle, mirroring the customer editor: native closing is disabled and every
 * user dismissal follows the pending Cancel guard, while the session scope cancels detached work.
 */
export function staffDialogLifecycle(cancel: () => void, expired: () => void) {
  const destroyRef = inject(DestroyRef)
  const overlay = inject(CdkDialogRef).overlayRef
  let ended = false
  const scope = createSessionReadScope(() => {
    ended = true
    if (!destroyRef.destroyed) expired()
  })
  scope.check()
  const generation = scope.generation()
  merge(
    overlay.backdropClick(),
    overlay.outsidePointerEvents(),
    overlay.keydownEvents().pipe(
      filter(e => e.key === "Escape" && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey),
      tap(e => e.preventDefault())
    )
  )
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe(cancel)
  return {
    cancelled$: scope.cancelled$,
    current: () =>
      !destroyRef.destroyed && !ended && scope.check() && generation === scope.generation()
  }
}
