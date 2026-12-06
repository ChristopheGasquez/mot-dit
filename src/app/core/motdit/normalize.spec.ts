import { normalize } from './normalize';

describe('normalize', () => {
  it.each([
    { word: 'élève', expected: 'ELEVE', why: 'accents removed (CA-20)' },
    { word: 'cœur', expected: 'COEUR', why: 'œ expanded (CA-21)' },
    { word: 'Ægypte', expected: 'AEGYPTE', why: 'Æ expanded' },
    { word: 'nævus', expected: 'NAEVUS', why: 'æ expanded' },
    { word: 'garçon', expected: 'GARCON', why: 'cedilla removed' },
    { word: 'fêteïùÿ', expected: 'FETEIUY', why: 'every accent removed' },
    { word: 'JARDIN', expected: 'JARDIN', why: 'already normalized' },
    { word: 'arc-en-ciel', expected: 'ARC-EN-CIEL', why: 'other characters kept' },
  ])('$word → $expected ($why)', ({ word, expected }) => {
    expect(normalize(word)).toBe(expected);
  });

  it('counts the length after normalization (CA-21)', () => {
    expect(normalize('cœur')).toHaveLength(5);
  });
});
