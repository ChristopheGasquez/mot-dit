import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../public/i18n/fr.json';
import { ConfirmService } from './confirm.service';

describe('ConfirmService', () => {
  let service: ConfirmService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
    });
    service = TestBed.inject(ConfirmService);
  });

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  function ask() {
    const answer = vi.fn();
    service.ask('confirm.abandon').subscribe(answer);
    TestBed.tick();
    const dialog = document.querySelector<HTMLElement>('app-confirm-dialog') as HTMLElement;
    const [confirm, cancel] = [...dialog.querySelectorAll<HTMLButtonElement>('button')];
    return { answer, dialog, confirm, cancel };
  }

  it('shows the title, text and actions of the group of keys', () => {
    const { dialog, confirm, cancel } = ask();

    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('Abandonner la partie ?');
    expect(dialog.textContent).toContain('Elle comptera comme une défaite et le mot sera révélé.');
    expect(confirm.textContent?.trim()).toBe('Abandonner');
    expect(cancel.textContent?.trim()).toBe('Continuer la partie');
  });

  it('gives the focus to the safe answer', async () => {
    const { cancel } = ask();

    await vi.waitFor(() => expect(document.activeElement).toBe(cancel));
  });

  it('answers true on confirm', () => {
    const { answer, confirm } = ask();

    confirm.click();

    expect(answer).toHaveBeenCalledWith(true);
  });

  it('answers false on cancel', () => {
    const { answer, cancel } = ask();

    cancel.click();

    expect(answer).toHaveBeenCalledWith(false);
  });

  it('answers false on Escape', () => {
    const { answer, dialog } = ask();

    dialog.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );

    expect(answer).toHaveBeenCalledWith(false);
  });

  it('answers false on a click outside', () => {
    const { answer } = ask();

    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();

    expect(answer).toHaveBeenCalledWith(false);
  });
});
