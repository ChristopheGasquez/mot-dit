import { validateGuess } from './validate-guess';

describe('validateGuess', () => {
  // Accepted words: solutions and extra (ELEVE is accepted without being a solution)
  const accepted = new Set(['SALADE', 'JARDIN', 'POMMES', 'ELEVE']);

  it('refuses an incomplete row (CA-10)', () => {
    expect(validateGuess('SALA', accepted, { wordLength: 6, guesses: [] })).toBe('tooShort');
  });

  it('refuses a word missing from the accepted list (CA-11)', () => {
    expect(validateGuess('SALADX', accepted, { wordLength: 6, guesses: [] })).toBe('unknownWord');
  });

  it('refuses a word already guessed in this game (CA-12)', () => {
    expect(
      validateGuess('SALADE', accepted, { wordLength: 6, guesses: ['JARDIN', 'SALADE'] }),
    ).toBe('alreadyTried');
  });

  it('accepts a known word not guessed yet', () => {
    expect(validateGuess('SALADE', accepted, { wordLength: 6, guesses: ['JARDIN'] })).toBeNull();
    expect(validateGuess('ELEVE', accepted, { wordLength: 5, guesses: [] })).toBeNull();
  });
});
