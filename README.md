# Rage of Mages website

The shared Astro app for the English site at `rageofmages.gg`, the Russian site at `allods.gg`, and the Atlas, Citadel, and Crystal subdomains.

## Run locally

Install Node 24, pnpm, and [Pandoc](https://pandoc.org/installing.html) 3.1.1 or later. Clone the content repos next to `website`.

```sh
pnpm install --frozen-lockfile
pnpm dev
SITE_LOCALE=ru pnpm dev
```

## Build targets

The default is `SITE_SECTION=project` and `SITE_LOCALE=en`. Choose one section and language per build. Every target uses the shared Astro app and reads pages from its sibling content repo.

| `SITE_SECTION` | `en` | `ru` | Page source |
| --- | --- | --- | --- |
| `project` | `rageofmages.gg` | `allods.gg` | `../project` |
| `atlas` | `atlas.rageofmages.gg` | `atlas.allods.gg` | `../atlas`, `../scripting` |
| `citadel` | `citadel.rageofmages.gg` | `citadel.allods.gg` | `../citadel` |
| `crystal` | `crystal.rageofmages.gg` | `crystal.allods.gg` | `../crystal` |

```sh
pnpm build
SITE_LOCALE=ru SITE_SECTION=atlas pnpm build
```

Each build writes its selected site to `dist/`. Use `pnpm build --outDir <path>` to keep multiple builds.

## Local preview

With all content repos checked out and Python 3 on `PATH`, run `pnpm local`. It builds all eight sites and serves them on loopback ports `4341` through `4348`. Start at `http://127.0.0.1:4341/` for English or `http://127.0.0.1:4342/` for Russian. Cross-site links and the language switcher open the corresponding local pages. Press Ctrl-C to stop the preview.

## Project pages

| Route | RST files |
| --- | --- |
| `/` | `index.en.rst`, `index.ru.rst` |
| `/projects/` | `projects/index.en.rst`, `projects/index.ru.rst` |
| `/about/` | `about/index.en.rst`, `about/index.ru.rst` |
| `/news/` | `news/index.en.rst`, `news/index.ru.rst` |
| `/news/website-prototype/` | `news/website-prototype/index.en.rst`, `news/website-prototype/index.ru.rst` |

Use lowercase filenames with an `.en.rst` or `.ru.rst` suffix and start each page with its title underlined with equals signs. A directory's `index` file supplies its landing page. The loader converts RST to Markdown with Pandoc during the build. Each page links to its original RST source on GitHub and to the translated page when available.

For a link to another site, use its section name followed by the path from that site's root. The build picks the destination language from the source file.

```rst
`Atlas <atlas:/>`_
`About the project <project:/about/>`_
```

The menu uses the titles of each site’s top-level pages, ordered by URL path. The site name links to the home page. Breadcrumbs follow the published path and link to available parent pages in the current language. Sections link to their child pages, such as individual announcements under News.

## Extra content repos

Each extra repo has a publishing site in `site.mjs`. A leading `mystery` or `necromancer` directory comes first in the published path, followed by the extra repo's name. Shared pages start at the extra repo's name. The same rules map links written with the extra repo's prefix.

| Source link | Published path on Atlas |
| --- | --- |
| `scripting:/` | `/scripting/` |
| `scripting:/mystery/` | `/mystery/scripting/` |
| `scripting:/necromancer/` | `/necromancer/scripting/` |

## GitHub Actions

Each deployment repo runs its `pages.yml` workflow on dispatch or on a push to its own `master`. It calls the reusable build in this repo with one section and language.

- A push to a content repo dispatches its publishing section’s two language sites.
- A change to shared source or workflow files in `website` dispatches all eight sites.

Set the Pages source to **GitHub Actions** and configure the corresponding custom domain in each deployment repo. Give an organization Actions secret named `PAGES_DISPATCH_TOKEN` to `website`, `project`, `atlas`, `citadel`, `crystal`, and `scripting`. Its token needs **Actions: write** access to the eight deployment repos.
