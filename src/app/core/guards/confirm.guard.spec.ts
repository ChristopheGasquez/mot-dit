import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { ConfirmService } from '../services/confirm.service';
import { confirmGuard } from './confirm.guard';

describe('confirmGuard', () => {
  const dismiss = vi.fn<() => boolean>();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: ConfirmService, useValue: { dismiss } }],
    });
  });

  function check(): ReturnType<typeof confirmGuard> {
    return TestBed.runInInjectionContext(() =>
      confirmGuard(
        null,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );
  }

  it('lets the screen go without a confirmation', () => {
    dismiss.mockReturnValue(false);

    expect(check()).toBe(true);
  });

  it('closes the confirmation and keeps the screen (CA-93)', () => {
    dismiss.mockReturnValue(true);

    expect(check()).toBe(false);
  });
});
