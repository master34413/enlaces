<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="media/banner.png">
  <img src="media/banner.gif" width="100%" alt="Organum">
</picture>

<h1 align="center">Your bookmarks, one new tab away.</h1>

<p align="center">Save open tabs into collections and search them from your keyboard.<br>Free and open source. Stored in your browser. No account required.</p>

<p align="center">
  <a href="https://addons.mozilla.org/firefox/addon/7787aee87d084975832d/"><img src="media/firefox.png" width="222" alt="Add to Firefox"></a>
  <a href="https://github.com/master34413/organum/releases/download/v1.18.0/organum-extension-1.18.0.zip"><img src="media/chrome.png" width="222" alt="Download Chrome ZIP"></a>
</p>

<p align="center"><a href="#installation">Installation</a> · <a href="#quick-save">Quick save</a> · <a href="#privacy">Privacy</a> · <a href="https://organum-kappa.vercel.app/">Website</a> · <a href="README.es.md">Español</a></p>

<p align="center">
  <a href="https://github.com/master34413/organum/actions/workflows/ci.yml"><img alt="Build and tests" src="https://github.com/master34413/organum/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/master34413/organum/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/master34413/organum"></a>
  <a href="https://github.com/master34413/organum/releases"><img alt="GitHub release downloads" src="https://img.shields.io/github/downloads/master34413/organum/total"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-555"></a>
</p>

![Personal library with pinned shortcuts and collections in the Design space](media/library.webp)

## Quick save

Press **Alt + Shift + O** on a web page, type part of a collection name and select a result. Confirm with **Save**. The page stays open. Use **Alt + Shift + S** for the toolbar popup instead. You can reassign both shortcuts in your browser’s extension settings.

<p align="center"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="media/quick-save.png">
  <img src="media/quick-save.gif" width="560" alt="Quick save · Design systems">
</picture></p>

## Installation

| Browser | How to install |
| --- | --- |
| Firefox for desktop | Install the signed extension from Firefox Add-ons. |
| Zen | Install from Firefox Add-ons. If Zen keeps its own new tab, open the library from the Organum toolbar popup. |
| Chrome, Helium, Brave | [Manual ZIP installation](https://github.com/master34413/organum/releases/latest). Extract the ZIP and load the folder as an unpacked extension. |


## What you can do

<details>
<summary>Move links from Organize later to a collection</summary>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="media/move.png">
  <img src="media/move.gif" width="100%" alt="Move links from Organize later to a collection">
</picture>
</details>

<details>
<summary>Find a collection with Ctrl + K and open its gallery</summary>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="media/find.png">
  <img src="media/find.gif" width="100%" alt="Find a collection with Ctrl + K and open its gallery">
</picture>
</details>


- Save the current page or select tabs to save together without closing them.
- Save to **Organize later** and move links to a collection when you have time.
- Keep projects separate with organizations, spaces and collections. Switch between Cards, Rows and Header at the space level.
- Find links, tags or collections with **Ctrl/Cmd + K**. Pin up to nine links and collections per organization.
- Inside a collection, use List or Gallery. Ask Organum to retrieve a page’s title, description or cover when helpful. Preview requests require permission.
- Export or import a JSON backup of your whole library or selected content. Browser profiles have separate libraries.


<details>
<summary>See the Slate theme</summary>

![Design collections in Slate](media/slate.webp)

</details>

## Privacy

Organum stores links locally in IndexedDB and uses no account, library sync or usage analytics. See [Privacy and permissions](docs/PRIVACY.md) for when favicon and preview requests contact websites. Export a JSON backup before uninstalling or clearing browser data.

## FAQ

**Can I move my library to another browser?** Export a JSON backup and import it in the other profile. Changes stay separate after import.

**Why doesn’t the picker open on some pages?** Browsers restrict extensions on internal pages and extension stores. Open the toolbar popup or paste the page address in Organum.

**How do I update a manual installation?** Back up your library, replace the files in the original folder and reload the extension. Keep the original installation.

## Build from source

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

[Community discussions](https://github.com/master34413/organum/discussions) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)
