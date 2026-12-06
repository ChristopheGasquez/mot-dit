import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, inject, Injector, Type } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

// Child route component: opens the dialog of `data.dialog`, back to the parent route on close
@Component({ selector: 'app-routed-dialog', template: '' })
export class RoutedDialog {
  constructor() {
    const route = inject(ActivatedRoute);
    const router = inject(Router);
    const injector = inject(Injector);
    const dialog = inject(Dialog);
    let leaving = false;
    let ref: DialogRef | undefined;

    (route.snapshot.data['dialog'] as () => Promise<Type<unknown>>)().then((component) => {
      if (leaving) {
        return;
      }
      ref = dialog.open(component, { injector, ...(route.snapshot.data['config'] ?? {}) });
      ref.closed.subscribe(() => {
        // `..` would only drop one URL segment of a multi-segment path (`:id/edit`)
        if (!leaving) {
          router.navigate(['.'], { relativeTo: route.parent });
        }
      });
    });

    // Browser back or another navigation: the route goes, the dialog with it
    inject(DestroyRef).onDestroy(() => {
      leaving = true;
      ref?.close();
    });
  }
}
