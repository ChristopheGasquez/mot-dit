import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { LetterState } from '../../../core/models/motdit.model';
import { Keyboard, KeyboardLayout } from './keyboard';

describe('Keyboard', () => {
  let fixture: ComponentFixture<Keyboard>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        Keyboard,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
    });
  });

  function render(
    layout: KeyboardLayout,
    states: ReadonlyMap<string, LetterState> = new Map(),
  ): HTMLElement {
    fixture = TestBed.createComponent(Keyboard);
    fixture.componentRef.setInput('layout', layout);
    fixture.componentRef.setInput('states', states);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Each row as the names of its keys. */
  function rows(keyboard: HTMLElement): string[] {
    return [...keyboard.querySelectorAll('.keyboard__row')].map((row) =>
      [...row.querySelectorAll('button')]
        .map((key) => key.getAttribute('aria-label') ?? key.textContent?.trim())
        .join(' '),
    );
  }

  function key(keyboard: HTMLElement, name: string): HTMLButtonElement {
    return [...keyboard.querySelectorAll('button')].find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === name,
    ) as HTMLButtonElement;
  }

  it('lays out AZERTY, Delete at bottom right and Enter on its own row', () => {
    const keyboard = render('azerty');

    expect(rows(keyboard)).toEqual([
      'A Z E R T Y U I O P',
      'Q S D F G H J K L M',
      'W X C V B N Effacer',
      'Valider le mot',
    ]);
    expect(keyboard.querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier AZERTY');
  });

  it('lays out QWERTY', () => {
    const keyboard = render('qwerty');

    expect(rows(keyboard)).toEqual([
      'Q W E R T Y U I O P',
      'A S D F G H J K L',
      'Z X C V B N M Effacer',
      'Valider le mot',
    ]);
    expect(keyboard.querySelector('.keyboard')?.getAttribute('aria-label')).toBe('Clavier QWERTY');
  });

  it('keeps an empty slot at the left of the last letter row, where Delete used to be', () => {
    const lastLetters = render('azerty').querySelectorAll('.keyboard__row')[2];

    expect(lastLetters.firstElementChild?.classList).toContain('keyboard__spacer');
  });

  it('tells the keys pressed', () => {
    const keyboard = render('azerty');
    const pressed: string[] = [];
    fixture.componentInstance.letter.subscribe((letter) => pressed.push(letter));
    fixture.componentInstance.delete.subscribe(() => pressed.push('delete'));
    fixture.componentInstance.enter.subscribe(() => pressed.push('enter'));

    key(keyboard, 'Z').click();
    key(keyboard, 'Effacer').click();
    key(keyboard, 'Valider le mot').click();

    expect(pressed).toEqual(['Z', 'delete', 'enter']);
  });

  it('colors each key with the state of its letter (CA-05)', () => {
    const keyboard = render(
      'azerty',
      new Map<string, LetterState>([
        ['M', 'correct'],
        ['A', 'present'],
        ['O', 'absent'],
      ]),
    );

    expect(key(keyboard, 'M').dataset['state']).toBe('correct');
    expect(key(keyboard, 'A').dataset['state']).toBe('present');
    expect(key(keyboard, 'O').dataset['state']).toBe('absent');
    expect(key(keyboard, 'Z').hasAttribute('data-state')).toBe(false);
  });
});
