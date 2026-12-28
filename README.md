# Rage of Mages website

The shared Astro app for the English site at `rageofmages.gg`, the Russian site at `allods.gg`, and the Atlas, Citadel, and Crystal subdomains.

## Run locally

Install Node 24, pnpm, and [Pandoc](https://pandoc.org/installing.html) 3.1.1 or later. Install [D2](https://www.d2lang.com/tour/install/) 0.7.1 to build pages with diagrams. Clone the content repos next to `website`.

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

Each target also needs `../project` for the localized homepage title used by links back to the project.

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
| `/#projects` | The `projects` heading in `index.en.rst` and `index.ru.rst` |
| `/about/` | `about/index.en.rst`, `about/index.ru.rst` |
| `/news/` | `news/index.en.rst`, `news/index.ru.rst` |
| `/news/website-prototype/` | `news/website-prototype/index.en.rst`, `news/website-prototype/index.ru.rst` |

Use lowercase filenames with an `.en.rst` or `.ru.rst` suffix and start each page with its title underlined with equals signs. A directory's `index` file supplies its landing page. The loader converts RST to Markdown with Pandoc during the build. Each page links to its original RST source on GitHub and to the translated page when available.

For a link to another site, use its section name followed by the path from that site's root. The build picks the destination language from the source file.

```rst
`Atlas <atlas:/>`_
`About the project <project:/about/>`_
```

Within a chapter page, `~:` selects the current chapter and `!:` selects the other chapter on the same site. A leading `/` starts from the selected chapter's root. Use `./` and `../` to navigate from the current page's published location within that chapter. Links that go above the chapter root fail the build. A query string or fragment is preserved.

```rst
`Items in this chapter <~:/items/>`_
`Items in the other chapter <!:/items/>`_
`This page in the other chapter <!:./>`_
`Parent page <~:../#overview>`_
```

For example, on `/mystery/scripting/maps/m10/`, `!:./` points to `/necromancer/scripting/maps/m10/`.

## YAML-backed widgets

The widget directives are `human`, `monster`, `monster-loot`, `material`,
`quality`, `item`, `magic-item`, `shape`, `equipment-slot`, and `spell`.
Each takes either a YAML filename in the page's directory or an indented
YAML body.

```rst
.. item::

   id: 33038
   shape: '`Shaman Staff <~:/shapes/shaman-staff/>`_'

.. human:: ./characteristics.yaml
   :type: hidden
```

The directive reads the exact file it names. Use `./characteristics.yaml`
when the languages share data and specify `./characteristics.en.yaml` or
`./characteristics.ru.yaml` in the corresponding page when the data differs.
The `human` and `monster` widgets accept `:type: hidden`. Put the option
before the blank line that starts an inline YAML body.

### Inline RST in YAML values

Text fields in table widgets accept inline RST. For `human` and `monster`,
the optional `notes` field renders in the Notes row.

```yaml
notes: 'Carries a `Wood Staff <~:/items/common-wood-staff/>`_.
  See `the other chapter <!:/humans/>`_.'
```

Use one paragraph with inline markup such as links, emphasis, and code.
The cell uses the same chapter and language context as the page.

## D2 diagrams

Put D2 source in a `code-block:: d2` directive. The build renders sketch-style SVGs at 75% of their natural width and height. Use `:alt:` for the text alternative.

```rst
.. code-block:: d2
   :alt: A map event activates a trigger, which runs a script.

   direction: right
   event: Map event
   trigger: Trigger
   script: Script
   event -> trigger -> script
```

## TeX math

Use the RST `:math:` role for inline formulas and `.. math::` for displayed equations. Pandoc converts both to MathML during the build.

```rst
The mean is :math:`\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i`.

.. math::

   \sum_{i=1}^{n} x_i = n\bar{x}
```

## Main menu

The project sites list their own top-level pages and the Atlas, Citadel, and Crystal links from their home pages.

On Atlas, Citadel, and Crystal, a page can opt into the main menu with `.. menu: true` directly below its title, with a blank line on either side.

```rst
Page title
==========

.. menu: true

Page content.
```

The default is `false`. Each translation opts in separately. The rule applies to pages from any repo that publishes to the site. Pandoc treats the marker as a comment. The home page supplies the header's site name and home link.

Menus order page links by URL path. Menus and breadcrumbs use localized page titles. Breadcrumbs follow the published path and link to available parent pages. Sections link to their child pages, such as individual announcements under News.

## Extra content repos

Each extra repo has a publishing site in `site.mjs`. A leading `mystery` or `necromancer` directory comes first in the published path, followed by the extra repo's name. Shared pages start at the extra repo's name. The same rules map links written with the extra repo's prefix.

| Source link | Published path on Atlas |
| --- | --- |
| `scripting:/` | `/scripting/` |
| `scripting:/mystery/` | `/mystery/scripting/` |
| `scripting:/necromancer/` | `/necromancer/scripting/` |

## GitHub Actions

Each deployment repo runs its `pages.yml` workflow on dispatch or on a push to its own `master`. It calls the reusable build in this repo with one section and language.

- A content push dispatches the two language sites for its publishing section.
- A push that changes `project/index.en.rst` or `project/index.ru.rst` also dispatches Atlas, Citadel, and Crystal in both languages.
- A push to shared source or workflow files in `website` dispatches all eight sites.

Set the Pages source to **GitHub Actions** and configure the corresponding custom domain in each deployment repo. Give an organization Actions secret named `PAGES_DISPATCH_TOKEN` to `website`, `project`, `atlas`, `citadel`, `crystal`, and `scripting`. Its token needs **Actions: write** access to the eight deployment repos.
