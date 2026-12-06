import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppConfigService } from '../services/app-config.service';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

const API = 'https://api.test';
const unauthorized = { status: 401, statusText: 'Unauthorized' };

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  const config = { apiUrl: API, adminUrl: 'https://admin.test' };

  beforeEach(() => {
    config.apiUrl = API;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: config },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends API requests with credentials', () => {
    client.get(`${API}/motdit/sync`).subscribe();
    expect(http.expectOne(`${API}/motdit/sync`).request.withCredentials).toBe(true);
  });

  it('leaves front requests untouched', () => {
    client.get('/i18n/fr.json').subscribe();
    expect(http.expectOne('/i18n/fr.json').request.withCredentials).toBe(false);
  });

  it('leaves every request untouched while the config is not loaded', () => {
    config.apiUrl = '';
    client.get('/config.json').subscribe();
    expect(http.expectOne('/config.json').request.withCredentials).toBe(false);
  });

  it('refreshes then replays a request rejected with a 401 without code', () => {
    let body: unknown;
    client.get(`${API}/motdit/sync`).subscribe((value) => (body = value));

    http.expectOne(`${API}/motdit/sync`).flush(null, unauthorized);
    http.expectOne(`${API}/auth/refresh`).flush({});
    http.expectOne(`${API}/motdit/sync`).flush(['ok']);

    expect(body).toEqual(['ok']);
  });

  it('shares one refresh between concurrent requests', () => {
    client.get(`${API}/a`).subscribe();
    client.get(`${API}/b`).subscribe();

    http.expectOne(`${API}/a`).flush(null, unauthorized);
    http.expectOne(`${API}/b`).flush(null, unauthorized);
    http.expectOne(`${API}/auth/refresh`).flush({});
    http.expectOne(`${API}/a`).flush({});
    http.expectOne(`${API}/b`).flush({});
  });

  it('replays only once: a second 401 goes to the caller', () => {
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http.expectOne(`${API}/motdit/sync`).flush(null, unauthorized);
    http.expectOne(`${API}/auth/refresh`).flush({});
    http.expectOne(`${API}/motdit/sync`).flush(null, unauthorized);

    http.expectNone(`${API}/auth/refresh`);
    expect(error).toHaveBeenCalled();
  });

  it('passes business 401s through without refreshing', () => {
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http.expectOne(`${API}/motdit/sync`).flush({ code: 'some.business.error' }, unauthorized);

    http.expectNone(`${API}/auth/refresh`);
    expect(error).toHaveBeenCalled();
  });

  it('passes other errors through without refreshing', () => {
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http.expectOne(`${API}/motdit/sync`).flush(null, { status: 500, statusText: 'Error' });

    http.expectNone(`${API}/auth/refresh`);
    expect(error).toHaveBeenCalled();
  });

  it('turns the player into a guest on a 403 auth.permission.denied, and passes the error on', () => {
    const denyAccess = vi.spyOn(TestBed.inject(AuthService), 'denyAccess');
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http
      .expectOne(`${API}/motdit/sync`)
      .flush({ code: 'auth.permission.denied' }, { status: 403, statusText: 'Forbidden' });

    expect(denyAccess).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });

  it('passes other 403s through', () => {
    const denyAccess = vi.spyOn(TestBed.inject(AuthService), 'denyAccess');
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http
      .expectOne(`${API}/motdit/sync`)
      .flush({ code: 'origin.not_allowed' }, { status: 403, statusText: 'Forbidden' });

    expect(denyAccess).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });

  it('never refreshes on a rejected refresh', () => {
    const error = vi.fn();
    client.post(`${API}/auth/refresh`, {}).subscribe({ error });

    http.expectOne(`${API}/auth/refresh`).flush(null, unauthorized);

    expect(error).toHaveBeenCalled();
  });

  it('passes the refresh error to the caller', () => {
    const error = vi.fn();
    client.get(`${API}/motdit/sync`).subscribe({ error });

    http.expectOne(`${API}/motdit/sync`).flush(null, unauthorized);
    http
      .expectOne(`${API}/auth/refresh`)
      .flush({ code: 'auth.refresh.invalid_token' }, unauthorized);

    expect(error).toHaveBeenCalled();
  });
});
