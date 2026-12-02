const domains = {
  en: 'rageofmages.gg',
  ru: 'allods.gg',
};

const locale = process.env.SITE_LOCALE ?? 'en';
if (locale !== 'en' && locale !== 'ru') {
  throw new Error('SITE_LOCALE must be en or ru.');
}

const section = process.env.SITE_SECTION ?? 'website';
if (section !== 'website' && section !== 'atlas' && section !== 'citadel' && section !== 'crystal') {
  throw new Error('SITE_SECTION must be website, atlas, citadel, or crystal.');
}

export const siteLocale = locale;
export const siteSection = section;

/**
 * @param {'en' | 'ru'} language
 * @param {'website' | 'atlas' | 'citadel' | 'crystal'} [target]
 */
export function siteOrigin(language, target = 'website') {
  const domain = domains[language];
  return `https://${target === 'website' ? domain : `${target}.${domain}`}`;
}
