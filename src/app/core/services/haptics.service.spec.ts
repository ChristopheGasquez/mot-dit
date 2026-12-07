import { TestBed } from '@angular/core/testing';

import { HapticsService } from './haptics.service';
import { SettingsService } from './settings.service';

describe('HapticsService', () => {
  const vibrate = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    vibrate.mockReset();
    // Not in jsdom: a device that vibrates
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  });

  afterEach(() => {
    delete (navigator as Partial<Navigator>).vibrate;
    localStorage.clear();
  });

  it('vibrates', () => {
    TestBed.inject(HapticsService).vibrate([30, 60, 30]);

    expect(vibrate).toHaveBeenCalledWith([30, 60, 30]);
  });

  it('does not vibrate when the setting is off', () => {
    TestBed.inject(SettingsService).update({ vibration: false });

    TestBed.inject(HapticsService).vibrate(30);

    expect(vibrate).not.toHaveBeenCalled();
  });

  it('does nothing on a device that cannot vibrate', () => {
    delete (navigator as Partial<Navigator>).vibrate;

    expect(() => TestBed.inject(HapticsService).vibrate(30)).not.toThrow();
  });
});
