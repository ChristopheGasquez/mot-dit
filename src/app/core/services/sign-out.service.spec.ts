import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { AuthService } from './auth.service';
import { ConfirmService } from './confirm.service';
import { SignOutService } from './sign-out.service';
import { ToastService } from './toast.service';

describe('SignOutService', () => {
  const logout = vi.fn<() => Observable<void>>();
  const ask = vi.fn<(key: string) => Observable<boolean>>();
  const show = vi.fn();

  beforeEach(() => {
    logout.mockReset();
    ask.mockReset();
    show.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { logout } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: { show } },
      ],
    });
  });

  it('asks first, and stays signed in on second thoughts', () => {
    ask.mockReturnValue(of(false));

    TestBed.inject(SignOutService).signOut();

    expect(ask).toHaveBeenCalledWith('confirm.signOut');
    expect(logout).not.toHaveBeenCalled();
  });

  it('signs out once confirmed', () => {
    ask.mockReturnValue(of(true));
    logout.mockReturnValue(of(undefined));

    TestBed.inject(SignOutService).signOut();

    expect(logout).toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
  });

  it('tells when it failed', () => {
    ask.mockReturnValue(of(true));
    logout.mockReturnValue(throwError(() => new Error('offline')));

    TestBed.inject(SignOutService).signOut();

    expect(show).toHaveBeenCalledWith('account.signOutError');
  });
});
