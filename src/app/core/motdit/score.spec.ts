import { score } from './score';

describe('score', () => {
  const guesses = (n: number) => Array.from({ length: n }, (_, i) => `WORD${i}`);

  it('rewards length, tries left and speed (CA-42)', () => {
    expect(
      score({
        result: 'won',
        wordLength: 5,
        guesses: guesses(3),
        firstLetterGiven: true,
        durationSeconds: 95,
      }),
    ).toBe(855);
  });

  it('multiplies by 1.2 without the first letter (CA-43)', () => {
    expect(
      score({
        result: 'won',
        wordLength: 7,
        guesses: guesses(5),
        firstLetterGiven: false,
        durationSeconds: 240,
      }),
    ).toBe(972);
  });

  it('gives no speed bonus after 300 s (CA-44)', () => {
    expect(
      score({
        result: 'won',
        wordLength: 6,
        guesses: guesses(6),
        firstLetterGiven: true,
        durationSeconds: 420,
      }),
    ).toBe(600);
  });

  it.each(['lost', 'abandoned'] as const)('is 0 when %s (CA-45)', (result) => {
    expect(
      score({
        result,
        wordLength: 8,
        guesses: guesses(2),
        firstLetterGiven: false,
        durationSeconds: 30,
      }),
    ).toBe(0);
  });
});
