# PMR - Frontend [![Deploy static content to Pages](https://github.com/physiome/pmrapp-frontend/actions/workflows/deploy.yml/badge.svg)](https://github.com/physiome/pmrapp-frontend/actions/workflows/deploy.yml)

The next-generation frontend web application for the [Physiome Model Repository](https://models.physiomeproject.org/), built with Vue 3, TypeScript, and Tailwind CSS v4.

## About

A modern, responsive web application for browsing and exploring computational models in the Physiome Model Repository. Built with Vue 3 and powered by [a Rust-based backend](https://github.com/Physiome/pmrplatform), this project represents the next generation of the platform.

**Features:**

- 🎨 Light/Dark theme with system preference support
- 📱 Responsive design with Tailwind CSS v4
- ⚡ Built with Vue 3 Composition API and TypeScript
- 🧩 Atomic design component structure

## Tech Stack

- **Framework:** Vue 3 with TypeScript
- **Build Tool:** Vite
- **Styling:** Tailwind CSS v4
- **Routing:** Vue Router
- **Testing:** Vitest (unit) + Cypress (e2e)
- **Code Quality:** Biome (formatting and linting) + TypeScript

## Project Structure

```
src/
├── assets/          # Global styles and CSS files
├── components/      # Vue components (atomic design)
│   ├── atoms/       # Basic building blocks
│   ├── molecules/   # Simple component groups
│   └── organisms/   # Complex components
├── composables/     # Vue composables
├── layouts/         # Layout components
├── router/          # Vue Router configuration
├── services/        # API service layer
├── types/           # TypeScript type definitions
└── views/           # Page-level components
```

## Getting Started

### Prerequisites

- Node.js 24.20+ (LTS recommended, for compatibility)
- [Bun](https://bun.sh/) 1.4+ (latest recommended)

### Installation

```sh
bun install
```

### Environment Configuration

Copy the example environment file and configure as needed:

```sh
cp .env.example .env
```

**Environment Variables:**

- `VITE_API_BASE_URL` - Base URL for the PMR API server (default: `http://127.0.0.1:9380` for local Rust backend)
- `VITE_DOWNLOAD_API` - Base URL of the service used for COMBINE and workspace archive downloads. _(This will be removed after all download APIs are available on PMR3.)_
- `VITE_DOWNLOAD_HOST` - Optional base URL used for workspace archive links when the site and download API are hosted on different origins. If unset, the app uses the current host. Not required for same-origin production deployments.
- `VITE_AUTH_SESSION_MODE` - Optional. How the login session with the backend is kept: `bearer` (default) stores a token in the browser and works across domains, such as GitHub Pages; `cookie` also sends the backend's session cookie and only works when the app and the backend share the same domain. In both modes, GitHub redirects back to `<app>/callback/oauth`, which must be a callback URL of the backend's GitHub App.
- `VITE_GITHUB_ISSUES_URL` - Optional GitHub issues URL for reporting bugs or providing feedback. Leave it unset or set it to your repository's issues page to override the default value.
- `VITE_GA_MEASUREMENT_ID` - Google Analytics 4 measurement ID. Leave unset to disable analytics.
- `VITE_BASE_PATH` - Deployment path used for generated asset and router URLs.
- `VITE_ENABLE_GH_PAGES_SPA_REDIRECT` - Enables GitHub Pages redirect helper when set to `true`.
- `VITE_FEATURE_COMPARISON_SHEET_CSV_URL` - CSV file URL for the feature comparison page.
- `VITE_LOGIN_DISABLED` - Set to `true` to disable login and hide the login button. If not defined, login is shown by default.
- `VITE_PASSWORD_LOGIN_ENABLED` - Set to `true` to show the username/password form on the login page, for accounts created on the server. If not defined, only GitHub sign-in is shown. Has no effect when login is disabled.

> **Note:** To run the backend locally, see the [pmrplatform](https://github.com/Physiome/pmrplatform/) repository for setup instructions.

### Development

Start the development server with hot-reload:

```sh
bun run dev
```

The app will be available at `http://localhost:5173/pmrapp-frontend/`

### Build

Type-check, compile and minify for production:

```sh
bun run build
```

Preview the production build:

```sh
bun run preview
```

## Testing

### Unit Tests

Run unit tests with Vitest:

```sh
bun run test:unit
```

### End-to-End Tests

Run e2e tests in development mode:

```sh
bun run test:e2e:dev
```

Run e2e tests against production build:

```sh
bun run build
bun run test:e2e
```

### Performance Tests

Performance checks live in `cypress/perf/` and are kept out of the regular e2e suite. They run against the production build and print their measurements to the terminal, prefixed with `PERF>`:

```sh
bun run build
bun run test:perf
```

For example, `large-file.cy.ts` serves a generated ~10 MB CellML file and measures how long the code view takes to show highlighted code, scroll to the end of the file and find a search match. It also reports any long tasks that block the main thread. Change `LINE_PAIRS` in the spec to test other file sizes.

Each measurement has a generous limit, defined in `LIMITS` at the top of the spec. The check fails when a limit is exceeded, so only severe regressions fail CI. The results are written to `cypress/perf-results/`, and you can turn them into a Markdown report with:

```sh
node scripts/perfReport.ts cypress/perf-results
```

In CI, the performance checks only run on pull requests that change the code view or the checks themselves; the file patterns are listed in the **Check for code view changes** step of `.github/workflows/ci.yml`, so add to them when the code view depends on a new file. The report is added to the job summary, and the **Performance report** workflow (`.github/workflows/perf-comment.yml`) posts it as a comment on the pull request, updating the same comment on each push. That workflow runs from the default branch, so changes to it take effect once merged into `main`.

To watch a check run and record a profile in Chrome DevTools, use `cypress open` instead:

```sh
bunx start-server-and-test preview http://localhost:4173 'cypress open --e2e --config-file cypress.perf.config.ts'
```

## Code Quality

[Biome](https://biomejs.dev/) formats and lints all files, including `.vue` templates, `<script>` and `<style>` blocks.

Format, lint (applying safe fixes) and sort imports in one go. Run this before committing:

```sh
bun run check
```

Or run each step on its own:

```sh
bun run format   # format only
bun run lint     # lint and apply safe fixes
```

CI runs the read-only versions and fails on any formatting, lint or import-order difference:

```sh
bun run format:ci
bun run check:ci
```

`biome ci` does not yet check formatting of `.vue` files, which is why `format:ci` is a separate step.

Where a lint rule doesn't fit a deliberate pattern, suppress it on that element with a reason rather than disabling the rule:

```vue
<!-- biome-ignore lint/a11y/noStaticElementInteractions: backdrop click is a mouse convenience -->
```

## Development Tools

### Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/)
- [Vue - Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar) extension (disable Vetur if installed)

### Browser DevTools

**Chrome/Edge/Brave:**

- [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
- Enable Custom Object Formatters in DevTools settings

**Firefox:**

- [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)

## Related Projects

- **Backend:** [pmrplatform](https://github.com/Physiome/pmrplatform/) - Rust-powered backend platform
- **Rust Demo:** [pmr3.demo.physiomeproject.org](https://pmr3.demo.physiomeproject.org/) - Alternative frontend built with Leptos (Rust)
- **Current Production:** [models.physiomeproject.org](https://models.physiomeproject.org/) - Active Physiome Model Repository
