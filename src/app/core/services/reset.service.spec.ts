import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { Session } from '../models/motdit.model';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { ResetService } from './reset.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

const DATA = 'https://api.test/motdit/data';
const USER = 'user:u1';
const KEYS = ['games', 'played', 'stats', 'queue', 'current'];

describe('ResetService', () => {
  const session = signal<Session>({ profile: USER, name: 'Ada' });
  const ask = vi.fn<(key: string) => Observable<boolean>>();
  const count = vi.fn();
  const show = vi.fn();
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    session.set({ profile: USER, name: 'Ada' });
    ask.mockReset();
    count.mockReset();
    show.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: 'https://api.test' } },
        { provide: AuthService, useValue: { session } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: SyncService, useValue: { count } },
        { provide: ToastService, useValue: { show } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    KEYS.forEach((key) => localStorage.setItem(`motdit:${USER}:${key}`, '[]'));
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function stored(): string[] {
    return KEYS.filter((key) => localStorage.getItem(`motdit:${USER}:${key}`) !== null);
  }

  /** Answers the two confirmations in turn. */
  function answer(first: boolean, second = true): void {
    ask.mockImplementation((key) => of(key === 'confirm.reset' ? first : second));
    TestBed.inject(ResetService).reset();
  }

  it('asks twice, and does nothing on second thoughts', () => {
    answer(false);
    expect(ask.mock.calls.map(([key]) => key)).toEqual(['confirm.reset']);

    answer(true, false);
    expect(ask.mock.calls.map(([key]) => key)).toEqual([
      'confirm.reset',
      'confirm.reset',
      'confirm.resetFinal',
    ]);

    http.expectNone(DATA);
    expect(stored()).toEqual(KEYS);
  });

  it('erases the game data once the API has answered, the game being played aside (CA-84)', () => {
    answer(true);
    const request = http.expectOne(DATA);
    expect(request.request.method).toBe('DELETE');
    expect(stored()).toEqual(KEYS);

    request.flush({ code: 'motdit.data.deleted' });

    expect(stored()).toEqual(['current']);
    expect(count).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  it('erases nothing and tells when the API fails (CA-85)', () => {
    answer(true);

    http.expectOne(DATA).flush({}, { status: 500, statusText: 'Server Error' });

    expect(stored()).toEqual(KEYS);
    expect(show).toHaveBeenCalledWith('account.resetError');
  });

  it('leaves alone an account that left the device meanwhile', () => {
    answer(true);
    session.set({ profile: 'guest' });

    http.expectOne(DATA).flush({});

    expect(stored()).toEqual(KEYS);
  });
});
