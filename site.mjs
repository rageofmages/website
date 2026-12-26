const domains = {
  en: 'rageofmages.gg',
  ru: 'allods.gg',
};

export const siteSections = /** @type {const} */ (['project', 'atlas', 'citadel', 'crystal']);
export const siteLocales = /** @type {const} */ (['en', 'ru']);

/** @typedef {(typeof siteSections)[number]} SiteSection */
/** @typedef {(typeof siteLocales)[number]} SiteLocale */

// Extra repos own their source pages and publish them on an existing site.
/** @type {Readonly<Record<string, SiteSection>>} */
const extraRepos = { scripting: 'atlas' };
export const gameDirectories = ['mystery', 'necromancer'];

export const contentRepos = [...siteSections, ...Object.keys(extraRepos)];

/** @param {string} repo */
export function sectionForRepo(repo) {
  const section = siteSections.find((target) => target === repo);
  if (section) return section;
  if (Object.hasOwn(extraRepos, repo)) return extraRepos[repo];
  throw new Error(`Unknown content repository: ${repo}`);
}

/** @param {SiteSection} section */
export function contentReposFor(section) {
  return [section, ...Object.keys(extraRepos).filter((repo) => extraRepos[repo] === section)];
}

/** @param {SiteSection} section */
export function pagesReposFor(section) {
  return siteLocales.map((language) => {
    const repo = domains[language].replaceAll('.', '-');
    return section === 'project' ? repo : `${section}-${repo}`;
  });
}

/**
 * @param {string} repo
 * @returns {[string, string][]}
 */
export function mountRulesFor(repo) {
  if (sectionForRepo(repo) === repo) return [['', '']];

  // Keep the game first in published URLs so its docs stay grouped together.
  // Pages shared by both games publish directly under the extra repo's name.
  /** @type {[string, string][]} */
  const rules = gameDirectories.map((game) => [`/${game}`, `/${game}/${repo}`]);
  rules.push(['', `/${repo}`]);
  return rules;
}

/**
 * @param {string} repo
 * @param {string} path
 */
export function publishedPathFor(repo, path) {
  for (const [source, published] of mountRulesFor(repo)) {
    if (path === source || path.startsWith(`${source}/`)) {
      return published + path.slice(source.length);
    }
  }
  throw new Error(`Expected a site-root path for ${repo}: ${path}`);
}

const locale = process.env.SITE_LOCALE ?? 'en';
if (locale !== 'en' && locale !== 'ru') {
  throw new Error('SITE_LOCALE must be en or ru.');
}

const section = process.env.SITE_SECTION ?? 'project';
const sectionName = siteSections.find((target) => target === section);
if (!sectionName) {
  throw new Error(`SITE_SECTION must be one of ${siteSections.join(', ')}.`);
}

export const siteLocale = locale;
export const siteSection = sectionName;

/**
 * @param {SiteLocale} language
 * @param {SiteSection} [target]
 */
export function siteOrigin(language, target = 'project') {
  const domain = domains[language];
  return `https://${target === 'project' ? domain : `${target}.${domain}`}`;
}

/**
 * @param {SiteLocale} language
 * @param {SiteSection} target
 */
export function siteLocalPort(language, target) {
  return 4341 + siteSections.indexOf(target) * siteLocales.length + siteLocales.indexOf(language);
}

/**
 * @param {SiteLocale} language
 * @param {SiteSection} target
 */
export function siteLocalOrigin(language, target) {
  return `http://127.0.0.1:${siteLocalPort(language, target)}`;
}

/**
 * @param {SiteLocale} language
 * @param {SiteSection} [target]
 */
export function siteLinkOrigin(language, target = 'project') {
  return process.env.SITE_LOCAL === '1' ? siteLocalOrigin(language, target) : siteOrigin(language, target);
}
