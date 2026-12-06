import { evaluate } from './evaluate';

describe('evaluate', () => {
  it.each([
    {
      ca: 'CA-01',
      target: 'MATIN',
      guess: 'MAMAN',
      states: ['correct', 'correct', 'absent', 'absent', 'correct'],
    },
    {
      ca: 'CA-02',
      target: 'JARDIN',
      guess: 'JUPONS',
      states: ['correct', 'absent', 'absent', 'absent', 'present', 'absent'],
    },
    {
      ca: 'CA-03',
      target: 'ALLER',
      guess: 'LILAS',
      states: ['present', 'absent', 'correct', 'present', 'absent'],
    },
    {
      ca: 'CA-04',
      target: 'ROUTE',
      guess: 'TOTEM',
      states: ['present', 'correct', 'absent', 'present', 'absent'],
    },
  ])('$guess against $target ($ca)', ({ target, guess, states }) => {
    expect(evaluate(guess, target)).toEqual(states);
  });

  it('marks every letter of the found word as correct', () => {
    expect(evaluate('JARDIN', 'JARDIN')).toEqual(Array(6).fill('correct'));
  });

  it('marks every letter absent when none is in the target', () => {
    expect(evaluate('BOUCH', 'TAPIS')).toEqual(Array(5).fill('absent'));
  });
});
