import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Dictionary, DictionaryService } from './dictionary.service';
import { GameService, REVEAL_STEP_MS } from './game.service';

// A single solution makes the draw deterministic
const dictionary: Dictionary = {
  solutions: ['JARDIN'],
  accepted: new Set([
    'JARDIN',
    'JOUETS',
    'JAUNES',
    'JUMEAU',
    'JOUEUR',
    'JETONS',
    'JUPONS',
    'TABLES',
  ]),
};

function typeWord(service: GameService, letters: string): void {
  [...letters].forEach((letter) => service.typeLetter(letter));
}

describe('GameService', () => {
  let service: GameService;

  /** Types the letters, plays the row and waits for the end of its reveal. */
  function play(letters: string): void {
    typeWord(service, letters);
    service.submit();
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: DictionaryService, useValue: { get: () => of(dictionary) } }],
    });
    service = TestBed.inject(GameService);
  });

  afterEach(() => vi.useRealTimers());

  it('has no game before the first start', () => {
    expect(service.game()).toBeNull();
    expect(service.status()).toBeNull();
    expect(service.evaluations()).toEqual([]);
    expect(service.keyboard().size).toBe(0);
  });

  it('starts a game with the drawn word and the first letter given (CA-13)', () => {
    service.start('fr', 6, true).subscribe();

    expect(service.game()).toEqual({
      id: expect.any(String),
      lang: 'fr',
      wordLength: 6,
      word: 'JARDIN',
      firstLetterGiven: true,
      guesses: [],
      input: 'J',
      elapsedMs: 0,
    });
    expect(service.status()).toBe('playing');
  });

  it('starts with an empty row without the first letter', () => {
    service.start('fr', 6, false).subscribe();

    expect(service.game()?.input).toBe('');
  });

  it('pre-fills the first letter again on the next row (CA-13)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');

    expect(service.submit()).toBeNull();
    expect(service.game()?.guesses).toEqual(['JOUETS']);
    expect(service.game()?.input).toBe('J');
  });

  it('never deletes the locked first letter (CA-14)', () => {
    service.start('fr', 6, true).subscribe();
    service.typeLetter('A');

    service.deleteLetter();
    service.deleteLetter();

    expect(service.game()?.input).toBe('J');
  });

  it('deletes every typed letter without the first letter', () => {
    service.start('fr', 6, false).subscribe();
    service.typeLetter('T');

    service.deleteLetter();
    service.deleteLetter();

    expect(service.game()?.input).toBe('');
  });

  it('ignores a letter on a full row (CA-15)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETSX');

    expect(service.game()?.input).toBe('JOUETS');
  });

  it('refuses a row too short, unknown or already tried without using a try', () => {
    service.start('fr', 6, false).subscribe();
    typeWord(service, 'JOUE');
    expect(service.submit()).toBe('tooShort');

    typeWord(service, 'TX');
    expect(service.submit()).toBe('unknownWord');

    service.deleteLetter();
    play('S');
    typeWord(service, 'JOUETS');
    expect(service.submit()).toBe('alreadyTried');

    expect(service.game()?.guesses).toEqual(['JOUETS']);
    expect(service.game()?.input).toBe('JOUETS');
  });

  it('colors each guess against the word', () => {
    service.start('fr', 6, false).subscribe();
    typeWord(service, 'TABLES');
    service.submit();

    expect(service.evaluations()).toEqual([
      ['absent', 'correct', 'absent', 'absent', 'absent', 'absent'],
    ]);
  });

  it('is won when the word is found, then ignores any input', () => {
    service.start('fr', 6, true).subscribe();
    play('ARDIN');

    expect(service.status()).toBe('won');
    service.typeLetter('A');
    service.deleteLetter();
    expect(service.submit()).toBeNull();
    expect(service.game()?.input).toBe('J');
    expect(service.game()?.guesses).toEqual(['JARDIN']);
  });

  it('is lost after six wrong guesses', () => {
    service.start('fr', 6, true).subscribe();
    ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS'].forEach(play);
    expect(service.status()).toBe('playing');

    typeWord(service, 'UPONS');
    service.submit();

    expect(service.status()).toBe('lost');
  });

  it('wins on the sixth guess', () => {
    service.start('fr', 6, true).subscribe();
    ['OUETS', 'AUNES', 'UMEAU', 'OUEUR', 'ETONS', 'ARDIN'].forEach(play);

    expect(service.status()).toBe('won');
  });

  it('turns the tiles of a guess over one by one, left to right (CA-07)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    expect(service.revealing()).toBe(true);
    expect(service.revealed()).toBe(0);
    vi.advanceTimersByTime(0);
    expect(service.revealed()).toBe(1);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 5);
    expect(service.revealed()).toBe(6);
    expect(service.revealing()).toBe(true);

    vi.advanceTimersByTime(REVEAL_STEP_MS);
    expect(service.revealing()).toBe(false);
  });

  it('ignores any input while a guess turns over (CA-19)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    typeWord(service, 'AUNES');
    service.deleteLetter();
    expect(service.submit()).toBeNull();
    expect(service.game()?.input).toBe('J');

    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
    service.typeLetter('A');
    expect(service.game()?.input).toBe('JA');
  });

  it('colors the keys once the last tile has turned over (CA-07)', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'AUNES');
    service.submit();

    expect(service.keyboard().size).toBe(0);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);

    expect(Object.fromEntries(service.keyboard())).toEqual({
      J: 'correct',
      A: 'correct',
      U: 'absent',
      N: 'present',
      E: 'absent',
      S: 'absent',
    });
  });

  it('stops the reveal of the previous game when a new one starts', () => {
    service.start('fr', 6, true).subscribe();
    typeWord(service, 'OUETS');
    service.submit();

    service.start('fr', 6, true).subscribe();
    expect(service.revealing()).toBe(false);
    vi.advanceTimersByTime(REVEAL_STEP_MS * 6);
    expect(service.revealed()).toBe(0);
  });
});
