import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter, take, tap } from 'rxjs/operators';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  constructor() {
    const loader = inject(DOCUMENT).querySelector('.app-loader');
    // The startup screen stays until the first page; a redirect is not the end
    inject(Router)
      .events.pipe(
        filter(
          (event) =>
            event instanceof NavigationEnd ||
            event instanceof NavigationError ||
            (event instanceof NavigationCancel &&
              event.code !== NavigationCancellationCode.Redirect),
        ),
        take(1),
        tap(() => loader?.remove()),
      )
      .subscribe();
  }
}
