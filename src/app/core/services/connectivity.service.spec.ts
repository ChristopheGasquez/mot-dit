import { TestBed } from '@angular/core/testing';

import { ConnectivityService } from './connectivity.service';

describe('ConnectivityService', () => {
  let onLine: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  });

  afterEach(() => vi.restoreAllMocks());

  it('starts from the browser state', () => {
    onLine.mockReturnValue(false);

    expect(TestBed.inject(ConnectivityService).online()).toBe(false);
  });

  it('follows the network going away and coming back', () => {
    const connectivity = TestBed.inject(ConnectivityService);

    onLine.mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    expect(connectivity.online()).toBe(false);

    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(connectivity.online()).toBe(true);
  });
});
