import { LetterState } from '../models/motdit.model';
import { evaluate } from './evaluate';
import { keyboardState } from './keyboard-state';

function statesOf(target: string, guesses: string[]): Map<string, LetterState> {
  return keyboardState(
    guesses,
    guesses.map((guess) => evaluate(guess, target)),
  );
}

describe('keyboardState', () => {
  it('has no state before the first guess', () => {
    expect(keyboardState([], []).size).toBe(0);
  });

  it('gives each letter played its state', () => {
    const states = statesOf('CHIEN', ['NICHE']);

    expect(Object.fromEntries(states)).toEqual({
      N: 'present',
      I: 'present',
      C: 'present',
      H: 'present',
      E: 'present',
    });
  });

  it('keeps a correct letter correct when it is later present (CA-05)', () => {
    const states = statesOf('TERRE', ['BETES', 'ETAPE']);

    expect(states.get('E')).toBe('correct');
  });

  it('turns a present letter correct once it is in place (CA-06)', () => {
    const states = statesOf('CARTE', ['ROBES', 'CARTE']);

    expect(states.get('R')).toBe('correct');
  });

  it('keeps present a letter both absent and present in the same guess', () => {
    const states = keyboardState(['ALLEE'], [['absent', 'present', 'absent', 'absent', 'absent']]);

    expect(states.get('L')).toBe('present');
    expect(states.get('A')).toBe('absent');
  });
});
