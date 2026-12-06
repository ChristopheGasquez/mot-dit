import en from '../../public/i18n/en.json';
import fr from '../../public/i18n/fr.json';

function keys(translation: object, prefix = ''): string[] {
  return Object.entries(translation).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keys(value as object, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('Translations', () => {
  it('have the same keys in French and English', () => {
    const frKeys = keys(fr);
    const enKeys = keys(en);

    expect({
      missingInEn: frKeys.filter((key) => !enKeys.includes(key)),
      missingInFr: enKeys.filter((key) => !frKeys.includes(key)),
    }).toEqual({ missingInEn: [], missingInFr: [] });
  });
});
