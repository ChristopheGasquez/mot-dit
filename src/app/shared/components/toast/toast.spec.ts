import { LiveAnnouncer } from '@angular/cdk/a11y';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { ToastMessage, ToastService } from '../../../core/services/toast.service';
import { Toast } from './toast';

describe('Toast', () => {
  const message = signal<ToastMessage | null>(null);
  const announce = vi.fn();

  beforeEach(() => {
    message.set(null);
    announce.mockReset();
    TestBed.configureTestingModule({
      imports: [
        Toast,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: ToastService, useValue: { message } },
        { provide: LiveAnnouncer, useValue: { announce } },
      ],
    });
  });

  it('shows nothing without a message', () => {
    const fixture = TestBed.createComponent(Toast);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.toast')).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it('shows the message and reads it out once', () => {
    const fixture = TestBed.createComponent(Toast);
    message.set({ key: 'game.messages.unknownWord' });
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.toast')?.textContent?.trim(),
    ).toBe('Mot inconnu');
    fixture.detectChanges();
    expect(announce).toHaveBeenCalledExactlyOnceWith('Mot inconnu');
  });
});
