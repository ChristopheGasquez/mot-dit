import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { AppConfigService } from '../services/app-config.service';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const apiUrl = inject(AppConfigService).apiUrl;
  // Only API requests carry the session cookies (config and i18n are served by the front);
  // apiUrl is empty until config.json is loaded and would match every URL
  if (!apiUrl || !req.url.startsWith(apiUrl)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const apiReq = req.clone({ withCredentials: true });

  return next(apiReq).pipe(
    catchError((error: unknown) => {
      // Permission removed during the session: back to guest; the caller still gets the error
      if (
        error instanceof HttpErrorResponse &&
        error.status === 403 &&
        error.error?.code === 'auth.permission.denied'
      ) {
        auth.denyAccess();
        return throwError(() => error);
      }
      // Business 401s carry a code; only an expired or missing access token answers 401 without one
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        error.error?.code ||
        req.url.endsWith('/auth/refresh')
      ) {
        return throwError(() => error);
      }
      // Replayed once: a second 401 goes to the caller
      return auth.refreshSession().pipe(switchMap(() => next(apiReq)));
    }),
  );
};
