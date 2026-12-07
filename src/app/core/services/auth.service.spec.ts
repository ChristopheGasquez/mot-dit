import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MeResponse } from '../models/me.model';
import { Session } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';

const API = 'https://api.test';
const ME = `${API}/auth/me`;
const REFRESH = `${API}/auth/refresh`;
const unauthorized = { status: 401, statusText: 'Unauthorized' };

function me(id: string, permissions = ['realm:motdit']): MeResponse {
  return { id, name: `Player ${id}`, permissions } as MeResponse;
}

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let config: { apiUrl: string; adminUrl: string };

  function create(stored?: Session): AuthService {
    if (stored) {
      localStorage.setItem('motdit:session', JSON.stringify(stored));
    }
    config = { apiUrl: API, adminUrl: 'https://admin.test' };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: config },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    return auth;
  }

  function storedSession(): Session {
    return JSON.parse(localStorage.getItem('motdit:session') ?? 'null');
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('reads the stored session at startup', () => {
    create({ profile: 'user:A', name: 'Ada' });

    expect(auth.session()).toEqual({ profile: 'user:A', name: 'Ada' });
    expect(auth.signedIn()).toBe(true);
  });

  it('starts as a guest without a stored session', () => {
    create();

    expect(auth.session()).toEqual({ profile: 'guest' });
    expect(auth.signedIn()).toBe(false);
  });

  describe('checkSession', () => {
    it('does not call the API without a config', () => {
      create();
      config.apiUrl = '';

      auth.checkSession();

      http.expectNone(ME);
    });

    it('signs a guest in with an account that has access', () => {
      create();

      auth.checkSession();
      http.expectOne(ME).flush(me('B'));

      expect(auth.session()).toEqual({ profile: 'user:B', name: 'Player B' });
      expect(storedSession()).toEqual({ profile: 'user:B', name: 'Player B' });
      expect(auth.signedInAnew()).toBe(true);
      expect(auth.verified()).toBe(true);
    });

    it('carries the game a guest is playing over to the account (CA-137)', () => {
      create();
      localStorage.setItem('motdit:guest:current', '{"id":"g1"}');
      localStorage.setItem('motdit:guest:games', '[]');

      auth.checkSession();
      http.expectOne(ME).flush(me('B'));

      expect(localStorage.getItem('motdit:user:B:current')).toBe('{"id":"g1"}');
      expect(localStorage.getItem('motdit:guest:current')).toBeNull();
      // The guest games wait for the player's answer
      expect(localStorage.getItem('motdit:guest:games')).toBe('[]');
    });

    it('updates the name of the same account and keeps its data', () => {
      create({ profile: 'user:A', name: 'Old name', lastServerTime: '2026-12-01T00:00:00Z' });
      localStorage.setItem('motdit:user:A:games', '[]');

      auth.checkSession();
      http.expectOne(ME).flush(me('A'));

      expect(auth.session()).toEqual({
        profile: 'user:A',
        name: 'Player A',
        lastServerTime: '2026-12-01T00:00:00Z',
      });
      expect(localStorage.getItem('motdit:user:A:games')).toBe('[]');
      expect(auth.signedInAnew()).toBe(false);
    });

    it('removes the data of the previous account on an account switch', () => {
      create({ profile: 'user:A', name: 'Player A', lastServerTime: '2026-12-01T00:00:00Z' });
      localStorage.setItem('motdit:user:A:queue', '[]');

      auth.checkSession();
      http.expectOne(ME).flush(me('B'));

      expect(auth.session()).toEqual({ profile: 'user:B', name: 'Player B' });
      expect(localStorage.getItem('motdit:user:A:queue')).toBeNull();
      expect(auth.signedInAnew()).toBe(true);
    });

    it('keeps a guest as a guest when the account has no access', () => {
      create();
      localStorage.setItem('motdit:guest:games', '[]');

      auth.checkSession();
      http.expectOne(ME).flush(me('B', []));

      expect(auth.session()).toEqual({ profile: 'guest' });
      expect(auth.accessDenied()).toBe(true);
      expect(localStorage.getItem('motdit:guest:games')).toBe('[]');
      expect(auth.signedInAnew()).toBe(false);
      expect(auth.verified()).toBe(false);
    });

    it('confirms the account until it leaves the device', () => {
      create({ profile: 'user:A', name: 'Player A' });
      expect(auth.verified()).toBe(false);

      auth.checkSession();
      http.expectOne(ME).flush(me('A'));
      expect(auth.verified()).toBe(true);

      auth.denyAccess();
      expect(auth.verified()).toBe(false);
    });

    it('turns a signed-in player into a guest when the account lost its access', () => {
      create({ profile: 'user:A', name: 'Player A' });
      localStorage.setItem('motdit:user:A:games', '[]');

      auth.checkSession();
      http.expectOne(ME).flush(me('A', []));

      expect(auth.session()).toEqual({ profile: 'guest' });
      expect(storedSession()).toEqual({ profile: 'guest' });
      expect(auth.accessDenied()).toBe(true);
      expect(localStorage.getItem('motdit:user:A:games')).toBeNull();
    });

    it.each([
      { status: 0, statusText: 'Unknown Error' },
      { status: 429, statusText: 'Too Many Requests' },
      { status: 503, statusText: 'Service Unavailable' },
    ])('changes nothing on a $status', (response) => {
      create({ profile: 'user:A', name: 'Player A' });

      auth.checkSession();
      http.expectOne(ME).flush(null, response);

      expect(auth.session()).toEqual({ profile: 'user:A', name: 'Player A' });
      expect(auth.reconnectNeeded()).toBe(false);
    });

    it('asks a signed-in player to sign in again once the session has expired', () => {
      create({ profile: 'user:A', name: 'Player A' });
      auth.sessionExpired.set(true);

      expect(auth.reconnectNeeded()).toBe(true);
      expect(auth.session().profile).toBe('user:A');
    });

    it('never asks a guest to sign in again', () => {
      create();
      auth.sessionExpired.set(true);

      expect(auth.reconnectNeeded()).toBe(false);
    });

    it('clears the expired session once signed in again', () => {
      create({ profile: 'user:A', name: 'Player A' });
      auth.sessionExpired.set(true);

      auth.checkSession();
      http.expectOne(ME).flush(me('A'));

      expect(auth.reconnectNeeded()).toBe(false);
    });
  });

  it('keeps the serverTime of the last sync in the session', () => {
    create({ profile: 'user:A', name: 'Ada' });

    auth.saveServerTime('2026-12-06T10:00:00.000Z');

    const expected = { profile: 'user:A', name: 'Ada', lastServerTime: '2026-12-06T10:00:00.000Z' };
    expect(auth.session()).toEqual(expected);
    expect(storedSession()).toEqual(expected);
  });

  it('builds the admin profile URL', () => {
    create();

    expect(auth.profileUrl).toBe('https://admin.test/me');
  });

  it('builds the admin sign-in URL back to the current page', () => {
    create();

    expect(auth.loginUrl).toBe(
      `https://admin.test/auth/login?returnUrl=${encodeURIComponent(location.href)}`,
    );
  });

  describe('logout', () => {
    it('forgets the account once the API has answered', () => {
      create({ profile: 'user:A', name: 'Player A' });
      localStorage.setItem('motdit:user:A:games', '[]');
      auth.sessionExpired.set(true);
      const done = vi.fn();

      auth.logout().subscribe({ complete: done });
      expect(auth.session().profile).toBe('user:A');

      const req = http.expectOne(`${API}/auth/logout`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush({}, { status: 201, statusText: 'Created' });

      expect(done).toHaveBeenCalled();
      expect(auth.session()).toEqual({ profile: 'guest' });
      expect(storedSession()).toEqual({ profile: 'guest' });
      expect(localStorage.getItem('motdit:user:A:games')).toBeNull();
      expect(auth.sessionExpired()).toBe(false);
    });

    it('keeps everything when the logout fails', () => {
      create({ profile: 'user:A', name: 'Player A' });
      localStorage.setItem('motdit:user:A:games', '[]');
      const error = vi.fn();

      auth.logout().subscribe({ error });
      http.expectOne(`${API}/auth/logout`).flush(null, { status: 429, statusText: 'Too Many' });

      expect(error).toHaveBeenCalled();
      expect(auth.session()).toEqual({ profile: 'user:A', name: 'Player A' });
      expect(localStorage.getItem('motdit:user:A:games')).toBe('[]');
    });
  });

  describe('denyAccess', () => {
    it('leaves a guest untouched but for the message', () => {
      create();

      auth.denyAccess();

      expect(auth.session()).toEqual({ profile: 'guest' });
      expect(auth.accessDenied()).toBe(true);
    });
  });

  describe('refreshSession', () => {
    beforeEach(() => create());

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

      http.expectOne(REFRESH).flush({ code }, unauthorized);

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
