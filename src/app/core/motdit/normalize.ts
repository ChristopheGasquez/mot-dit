/**
 * A word as the game knows it: uppercase, ligatures expanded (Œ → OE, Æ → AE), accents and cedilla
 * removed. Other characters stay: the dictionary script rejects any word that is not A to Z.
 * Imported as is by scripts/dictionaries (run by Node without compiling): no imports, no enums.
 */
export function normalize(word: string): string {
  return word
    .toUpperCase()
    .replaceAll('Œ', 'OE')
    .replaceAll('Æ', 'AE')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}
