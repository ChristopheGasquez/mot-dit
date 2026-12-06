import { TestBed } from '@angular/core/testing';

import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  it('shows a message for two seconds', () => {
    service.show('game.messages.tooShort');

    expect(service.message()).toEqual({ key: 'game.messages.tooShort' });
    vi.advanceTimersByTime(1999);
    expect(service.message()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(service.message()).toBeNull();
  });

  it('replaces the message shown, for two full seconds', () => {
    service.show('game.messages.tooShort');
    vi.advanceTimersByTime(1500);

    service.show('game.messages.unknownWord');
    vi.advanceTimersByTime(1999);

    expect(service.message()).toEqual({ key: 'game.messages.unknownWord' });
    vi.advanceTimersByTime(1);
    expect(service.message()).toBeNull();
  });
});
