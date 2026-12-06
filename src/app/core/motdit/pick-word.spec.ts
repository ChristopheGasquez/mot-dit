import { pickWord } from './pick-word';

describe('pickWord', () => {
  const solutions = ['JARDIN', 'POMMES', 'SALADE'];

  it.each([0, 0.5, 0.999])('never draws a word already played (CA-50, random %s)', (value) => {
    const { word, cycleEnded } = pickWord(solutions, new Set(['JARDIN']), () => value);

    expect(['POMMES', 'SALADE']).toContain(word);
    expect(cycleEnded).toBe(false);
  });

  it('ignores played words missing from the list (CA-51)', () => {
    expect(pickWord(solutions, new Set(['TABLE', 'GARDEN']), () => 0)).toEqual({
      word: 'JARDIN',
      cycleEnded: false,
    });
  });

  it('starts a new cycle silently once every solution was played (CA-52)', () => {
    expect(pickWord(solutions, new Set(solutions), () => 0.5)).toEqual({
      word: 'POMMES',
      cycleEnded: true,
    });
  });

  it('only draws solutions', () => {
    for (const value of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) {
      expect(solutions).toContain(pickWord(solutions, new Set(), () => value).word);
    }
  });
});
