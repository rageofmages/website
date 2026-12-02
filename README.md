# Rage of Mages website

The shared Astro app for the English site at `rageofmages.gg`, the Russian site at `allods.gg`, and the Atlas, Citadel, and Crystal subdomains.

## Run locally

Install [Pandoc](https://pandoc.org/installing.html) so it is available on `PATH`.

```sh
npm ci
npm run dev
SITE_LOCALE=ru npm run dev
```

## Build targets

The default is the English umbrella site. Choose one `SITE_SECTION` and one `SITE_LOCALE` per build. Every target uses the shared app in this checkout. For a workstream target, place its content repo next to `website`.

| `SITE_SECTION` | `en` | `ru` | Page source |
| --- | --- | --- | --- |
| `website` | `rageofmages.gg` | `allods.gg` | This checkout |
| `atlas` | `atlas.rageofmages.gg` | `atlas.allods.gg` | `../atlas` |
| `citadel` | `citadel.rageofmages.gg` | `citadel.allods.gg` | `../citadel` |
| `crystal` | `crystal.rageofmages.gg` | `crystal.allods.gg` | `../crystal` |

```sh
npm run build
SITE_LOCALE=ru SITE_SECTION=atlas npm run build
```

Each build writes its selected site to `dist/`. Use `npm run build -- --outDir <path>` to keep multiple builds.

## Source pages

| Route | RST files |
| --- | --- |
| `/` | `index.en.rst`, `index.ru.rst` |
| `/projects/` | `projects/index.en.rst`, `projects/index.ru.rst` |
| `/about/` | `about/index.en.rst`, `about/index.ru.rst` |
| `/news/` | `news/index.en.rst`, `news/index.ru.rst` |

The subdomain builds read the corresponding language files from the Atlas, Citadel, or Crystal checkout. Use lowercase filenames with an `.en.rst` or `.ru.rst` suffix and start each page with its title underlined with equals signs. A directory's `index` file supplies its landing page. The loader converts RST to Markdown with Pandoc during the build. Each page links to its original RST source on GitHub and to the translated page when available.

The menu uses the titles of each site’s top-level pages, ordered by URL path. The site name links to the home page. Sections link to their child pages, such as individual announcements under News.

## GitHub Actions

Each deployment repo runs its `pages.yml` workflow on dispatch or on a push to its own `master`. It calls the reusable build in this repo with one section and language.

- A push to a workstream repo dispatches its two language sites.
- A push limited to localized RST in `website` dispatches both umbrella sites.
- A change to shared source or workflow files in `website` dispatches all eight sites.

Set the Pages source to **GitHub Actions** and configure the corresponding custom domain in each deployment repo. Give an organization Actions secret named `PAGES_DISPATCH_TOKEN` to `website`, `atlas`, `citadel`, and `crystal`. Its token needs **Actions: write** access to the eight deployment repos.
