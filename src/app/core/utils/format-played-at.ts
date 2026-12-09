/** When a game was played, in local time: today, yesterday or its short date; and its time. */
export interface PlayedAt {
  day: 'today' | 'yesterday' | 'date';
  date: string;
  time: string;
}

export function formatPlayedAt(playedAt: string, now: Date, lang: string): PlayedAt {
  const played = new Date(playedAt);
  const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(played);
  const midnight = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Rounded: a day of a daylight saving change lasts 23 or 25 hours
  const days = Math.round((midnight(now) - midnight(played)) / 86_400_000);
  const date = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    ...(played.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  }).format(played);
  return { day: days === 0 ? 'today' : days === 1 ? 'yesterday' : 'date', date, time };
}
