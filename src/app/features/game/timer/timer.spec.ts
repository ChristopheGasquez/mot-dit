import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { GameService } from '../../../core/services/game.service';
import { Timer } from './timer';

describe('Timer', () => {
  const elapsedMs = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [
        Timer,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [{ provide: GameService, useValue: { elapsedMs } }],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('shows the time of the game', () => {
    elapsedMs.mockReturnValue(125_400);
    const fixture = TestBed.createComponent(Timer);
    fixture.detectChanges();

    const timer = (fixture.nativeElement as HTMLElement).querySelector('.timer');
    expect(timer?.textContent?.trim()).toBe('02:05');
    expect(timer?.getAttribute('role')).toBe('timer');
    expect(timer?.getAttribute('aria-label')).toBe('Temps écoulé 02:05');
  });

  it('follows the clock at each tick', () => {
    elapsedMs.mockReturnValue(0);
    const fixture = TestBed.createComponent(Timer);
    fixture.detectChanges();

    elapsedMs.mockReturnValue(1000);
    vi.advanceTimersByTime(250);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('00:01');
  });
});
