import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { SignOutService } from './sign-out.service';
import { SyncService } from './sync.service';
import { ToastService } from './toast.service';

describe('SignOutService', () => {
  const logout = vi.fn<() => Observable<void>>();
  const ask = vi.fn<(key: string, params?: object, note?: object) => Observable<boolean>>();
  const show = vi.fn();
  const pending = signal(0);
  const flush = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    logout.mockReset();
    ask.mockReset();
    show.mockReset();
    flush.mockClear();
    pending.set(0);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { logout } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: SyncService, useValue: { flush, pending } },
        { provide: ToastService, useValue: { show } },
      ],
    });
  });

  async function signOut(): Promise<void> {
    TestBed.inject(SignOutService).signOut();
    // Lets the send attempt end
    await Promise.resolve();
    await Promise.resolve();
  }

  it('sends the queue before asking (CA-81)', async () => {
    let sent!: () => void;
    flush.mockReturnValueOnce(new Promise<void>((resolve) => (sent = resolve)));
    ask.mockReturnValue(of(false));

    TestBed.inject(SignOutService).signOut();
    await Promise.resolve();
    expect(flush).toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();

    sent();
    await Promise.resolve();
    await Promise.resolve();
    expect(ask).toHaveBeenCalledWith('confirm.signOut', undefined, undefined);
  });

  it('warns about the games still waiting, which would be lost (CA-81)', async () => {
    ask.mockReturnValue(of(false));

    for (const [count, key] of [
      [1, 'confirm.signOut.unsynced_one'],
      [2, 'confirm.signOut.unsynced_other'],
    ] as const) {
      pending.set(count);
      await signOut();
      expect(ask).toHaveBeenLastCalledWith('confirm.signOut', undefined, {
        key,
        params: { count },
      });
    }
  });

  it('stays signed in on second thoughts', async () => {
    ask.mockReturnValue(of(false));

    await signOut();

    expect(logout).not.toHaveBeenCalled();
  });

  it('signs out once confirmed (CA-82)', async () => {
    ask.mockReturnValue(of(true));
    logout.mockReturnValue(of(undefined));

    await signOut();

    expect(logout).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  it('tells when it failed', async () => {
    ask.mockReturnValue(of(true));
    logout.mockReturnValue(throwError(() => new Error('offline')));

    await signOut();

    expect(show).toHaveBeenCalledWith('account.signOutError');
  });
});
