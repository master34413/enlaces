# Organum

**A free, open-source bookmark manager for your new tab.** Save one page or a whole window, sort links into collections, and find them from your keyboard. Your library stays in your browser profile. No account required.

[Install for Firefox](https://addons.mozilla.org/en-US/firefox/addon/7787aee87d084975832d/) · [Website (English)](https://organum-kappa.vercel.app/en.html) · [Sitio e instalación (español)](https://organum-kappa.vercel.app/)

| Browser | How to install |
| --- | --- |
| Firefox for desktop | Install the signed extension from Firefox Add-ons. |
| Zen | Install from Firefox Add-ons. If Zen keeps its own new tab, open the library from the Organum toolbar popup. |
| Chrome, Helium, Brave | [Manual ZIP installation](https://organum-kappa.vercel.app/en.html). Extract the ZIP and load the folder as an unpacked extension. |

### What you can do

- Save the current page or select tabs to save together without closing them.
- Save to **Organize later** and move links to a collection when you have time.
- Keep projects separate with organizations, spaces and collections. Switch between Cards, Rows and Header at the space level.
- Find links, tags or collections with **Ctrl/Cmd + K**. Pin up to nine links and collections per organization.
- Inside a collection, use List or Gallery. Ask Organum to retrieve a page’s title, description or cover when helpful. Preview requests require permission.
- Export or import a JSON backup of your whole library or selected content. Browser profiles have separate libraries.

Organum stores links locally in IndexedDB and uses no account, library sync or usage analytics. See [Privacy and permissions](docs/PRIVACY.md) for when favicon and preview requests contact websites. Export a JSON backup before uninstalling or clearing browser data.

### Build from source

Use Node.js 24 LTS.

```sh
npm ci
npm test
npm run dev
npm run build
npm run package:extension
npm run package:firefox
```

| Command | Output |
| --- | --- |
| `npm run build` | Standalone web app in `dist/`. |
| `npm run package:extension` | Chromium extension in `dist-extension/` and ZIP in `release/`. |
| `npm run package:firefox` | Gecko extension in `dist-extension-firefox/` and an unsigned ZIP for testing. For everyday use, install from Firefox Add-ons. |

For browser checks, run `npx playwright-core install chromium` before the commands in [Contributing](CONTRIBUTING.md). For setup, migration and temporary Firefox testing, see the [extension guide](docs/EXTENSION.md).

### Project

[Changelog](CHANGELOG.md) · [Report a bug or propose an improvement](https://github.com/master34413/organum/issues) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
