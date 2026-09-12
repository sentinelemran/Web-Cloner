# Site Vault

A browser-based tool that downloads a webpage's full front-end — HTML, CSS, JavaScript, and images — and packages everything into a ready-to-use `.zip` file. No install, no backend, no build step.

## Features

- **One-field workflow** — paste a URL, click *Fetch site*
- **Full asset capture** — pulls linked stylesheets, scripts, and images, plus fonts/background images referenced inside CSS `url(...)` rules
- **Automatic path rewriting** — all references in the saved HTML and CSS point to the downloaded local copies, so the result opens correctly offline
- **Live fetch log** — see each file as it's fetched, with size and success/failure status
- **CORS fallback** — retries through a public read-only proxy when a site blocks direct cross-origin requests
- **Preview before download** — open the reconstructed page in a new tab before saving
- **Selective capture** — toggle CSS, JS, images, and CSS-embedded assets on or off

## Demo

Open `index.html` in any modern browser — everything runs client-side.

## Project Structure

```
├── index.html    # Page markup and hero section
├── style.css     # Styling, layout, and theme
└── script.js     # Fetch, parse, rewrite, and zip logic
```

## How It Works

1. Fetches the target page's raw HTML (falling back to a CORS proxy if needed)
2. Parses the HTML and finds all `<link rel="stylesheet">`, `<script src>`, and `<img src>` references
3. Downloads each asset, plus any `url(...)` references inside fetched CSS files (fonts, background images)
4. Rewrites every reference to a local relative path (`assets/css/`, `assets/js/`, `assets/img/`)
5. Bundles the rewritten HTML and all downloaded assets into a `.zip` using [JSZip](https://stuk.github.io/jszip/)

## Limitations

- Sites that require login, or that render their content entirely with JavaScript after page load (many single-page apps), will only capture the raw markup — not the fully rendered result.
- Some servers block cross-origin requests outright; the proxy fallback won't work for every site.
- Intended for personal archiving, offline reference, and learning how a page is built — not for republishing someone else's content as your own.

## Tech Stack

- HTML5 / CSS3
- Vanilla JavaScript
- [JSZip](https://stuk.github.io/jszip/) (via CDN)

## Author

Built by **Osman Gani**.
