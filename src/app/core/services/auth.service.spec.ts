import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';

const API = 'https://api.test';
const REFRESH = `${API}/auth/refresh`;

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: API, adminUrl: 'https://admin.test' } },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('refreshSession', () => {
    it('shares a single refresh between concurrent callers', () => {
      const done = vi.fn();
      auth.refreshSession().subscribe({ complete: done });
      auth.refreshSession().subscribe({ complete: done });

      const req = http.expectOne(REFRESH);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({});

      expect(done).toHaveBeenCalledTimes(2);
    });

    it('starts a new refresh once the previous one is over', () => {
      auth.refreshSession().subscribe();
      http.expectOne(REFRESH).flush({});

      auth.refreshSession().subscribe();
      http.expectOne(REFRESH).flush({});
    });

    it.each([
      'auth.refresh.invalid_token',
      'auth.refresh.token_revoked',
      'auth.refresh.token_reused',
    ])('reports an expired session when the refresh token is rejected (%s)', (code) => {
      const error = vi.fn();
      auth.refreshSession().subscribe({ error });

      http.expectOne(REFRESH).flush({ code }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.sessionExpired()).toBe(true);
      expect(error).toHaveBeenCalled();
    });

    it.each([
      { status: 429, statusText: 'Too Many Requests' },
      { status: 503, statusText: 'Service Unavailable' },
    ])('keeps the session on a $status', (response) => {
      auth.refreshSession().subscribe({ error: () => undefined });

      http.expectOne(REFRESH).flush(null, response);

      expect(auth.sessionExpired()).toBe(false);
    });

    it('keeps the session on a network error', () => {
      auth.refreshSession().subscribe({ error: () => undefined });

      http.expectOne(REFRESH).error(new ProgressEvent('error'));

      expect(auth.sessionExpired()).toBe(false);
    });
  });
});
