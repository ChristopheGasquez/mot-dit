import { formatPlayedAt } from './format-played-at';

// Local times, as the player sees them
const NOW = new Date(2026, 11, 9, 21, 30);

function at(...parts: [number, number, number, number, number]): string {
  return new Date(...parts).toISOString();
}

describe('formatPlayedAt', () => {
  it('says today, with the time', () => {
    expect(formatPlayedAt(at(2026, 11, 9, 20, 14), NOW, 'fr')).toEqual({
      day: 'today',
      date: '9 déc.',
      time: '20:14',
    });
  });

  it('says yesterday, even a few minutes before midnight', () => {
    expect(formatPlayedAt(at(2026, 11, 8, 23, 58), NOW, 'fr').day).toBe('yesterday');
    expect(formatPlayedAt(at(2026, 11, 9, 0, 1), NOW, 'fr').day).toBe('today');
  });

  it('gives the short date before', () => {
    expect(formatPlayedAt(at(2026, 11, 5, 20, 47), NOW, 'fr')).toEqual({
      day: 'date',
      date: '5 déc.',
      time: '20:47',
    });
  });

  it('adds the year of another year', () => {
    expect(formatPlayedAt(at(2025, 11, 31, 10, 0), NOW, 'fr').date).toBe('31 déc. 2025');
  });

  it('follows the language of the interface', () => {
    expect(formatPlayedAt(at(2026, 11, 5, 20, 47), NOW, 'en')).toEqual({
      day: 'date',
      date: 'Dec 5',
      time: '08:47 PM',
    });
  });
});
