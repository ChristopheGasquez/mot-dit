/**
 * A word drawn among the solutions not played yet. When every solution has been played, the
 * cycle ends silently: the word comes from the full list and the caller resets the played words.
 * Played words missing from the list (older dictionary) are ignored.
 */
export function pickWord(
  solutions: readonly string[],
  played: ReadonlySet<string>,
  random: () => number,
): { word: string; cycleEnded: boolean } {
  const available = solutions.filter((word) => !played.has(word));
  const cycleEnded = available.length === 0;
  const pool = cycleEnded ? solutions : available;
  return { word: pool[Math.floor(random() * pool.length)], cycleEnded };
}
