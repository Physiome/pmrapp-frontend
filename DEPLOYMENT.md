# PMR Frontend Deployment Guide

This document covers deployment to production environments other than GitHub Pages, such as AWS, VM-based Nginx, or other static hosting providers.

## Scope

- This app is a static Vue/Vite build output (`dist/`).
- Production target is a root domain with `VITE_BASE_PATH=/`.
- GitHub Pages-specific fallback behaviour is optional and controlled by the `VITE_ENABLE_GH_PAGES_SPA_REDIRECT` environment variable.

## Prerequisites

- Node.js: `>=24.20.0` (see [package.json](package.json)).
- [Bun](https://bun.sh/) `>=1.4.0` (used for install/build commands in this repository).
- Environment variables configured for your production API/auth endpoints:
  - `VITE_API_BASE_URL`;
  - `VITE_DOWNLOAD_API`;
  - `VITE_AUTH_SESSION_MODE`;
  - `VITE_GITHUB_ISSUES_URL`;
  - `VITE_GA_MEASUREMENT_ID`;
  - `VITE_BASE_PATH`;
  - `VITE_ENABLE_GH_PAGES_SPA_REDIRECT`;
  - `VITE_FEATURE_COMPARISON_SHEET_CSV_URL`;
  - `VITE_LOGIN_DISABLED`; and
  - `VITE_PASSWORD_LOGIN_ENABLED`.

- Optional when the app host and download API host differ:
  - `VITE_DOWNLOAD_HOST`.

## Build-Time Environment Variables

Set these environment variables in your CI/CD configuration or shell before running `bun run build`. See [`.env.example`](.env.example) for the full local-development template and its placeholder values. Vite embeds these values in the generated client bundle, so <ins>**do not**</ins> use them for secrets.

### Required for a Full Production Deployment

- `VITE_API_BASE_URL`: Base URL of the PMR backend API used for search, exposures, and workspaces. Example: `https://pmr3.demo.physiomeproject.org/`.
- `VITE_DOWNLOAD_API`: Base URL of the service that provides COMBINE and workspace archive downloads. _(This will be removed after all download APIs are available on PMR3.)_
- `VITE_FEATURE_COMPARISON_SHEET_CSV_URL`: CSV file URL for the feature comparison page. Example: `https://example.com/feature-comparison.csv`.

The API and download URLs are required for their respective features. GitHub sign-in settings (the GitHub App's client ID) are read from the backend's `/api/auth/github` endpoint, so they need no build-time variables. `vite build` fails if any required variable is missing or invalid.

### Optional or Deployment-Specific Variables

- `VITE_GITHUB_ISSUES_URL`: Optional GitHub issues URL for reporting bugs or providing feedback. Leave it unset or set it to your repository's issues page to override the default value.
- `VITE_GA_MEASUREMENT_ID`: Google Analytics 4 measurement ID. Set it to a value such as `G-ABC123DEFG` to enable analytics; leave it unset to disable analytics.
- `VITE_BASE_PATH`: Deployment path used for generated asset and router URLs. Use `/` for a root-domain deployment. It defaults to `/` when omitted. GitHub Pages project deployments instead use a repository path, such as `/pmrapp-frontend/`.
- `VITE_ENABLE_GH_PAGES_SPA_REDIRECT`: Enables the GitHub Pages query-string redirect helper. It defaults to `false`. Set it to `true` only for GitHub Pages project deployments; use `false` for Nginx, S3/CloudFront, and other standard hosts with SPA rewrite rules.
- `VITE_DOWNLOAD_HOST`: Optional base URL for workspace archive links when download routes are served from a different origin than the app. If unset, the app uses the current host. Not required for same-origin production deployments.
- `VITE_AUTH_SESSION_MODE`: Optional. How the login session with the backend is kept. It defaults to `bearer`, which stores a token in the browser and works when the app and the backend are on different domains (e.g. GitHub Pages). Set it to `cookie` when the app and the backend share the same domain: requests also send the backend's session cookie. In both modes, GitHub redirects back to `<app>/callback/oauth`, which must be registered as a callback URL of the backend's GitHub App; the app checks the OAuth `state` there. The backend's own `/login/oauth` callback is not used, as it does not check the `state` yet.
- `VITE_LOGIN_DISABLED`: Optional flag that disables login and hides the login button. Set it to `true` to disable login; leave it unset to show login by default.
- `VITE_PASSWORD_LOGIN_ENABLED`: Optional flag that shows the username/password form on the login page, for accounts created on the server. Set it to `true` to show the form; leave it unset to show only GitHub sign-in. It has no effect when `VITE_LOGIN_DISABLED` is `true`.

For example, a standard root-domain production environment can use:

```dotenv
VITE_API_BASE_URL=https://api.pmrapp.com
VITE_DOWNLOAD_API=https://downloads.pmrapp.com
VITE_AUTH_SESSION_MODE=cookie
VITE_GITHUB_ISSUES_URL=https://github.com/Physiome/pmrapp-frontend/issues
VITE_GA_MEASUREMENT_ID=G-ABC123DEFG
VITE_BASE_PATH=/
VITE_ENABLE_GH_PAGES_SPA_REDIRECT=false
VITE_FEATURE_COMPARISON_SHEET_CSV_URL=https://example.com/feature-comparison.csv
```

## Production Build

```sh
bun install
bun run build
```

Build output is generated in `dist/`.

## Important Routing Behaviour (SPA)

The app is a single-page application: the build output (`dist/`) only contains `index.html`, the compiled assets, and the files copied from `public/`. There are **no** physical files or folders on the server for application routes such as:

- `/exposure` — the exposures listing page
- `/exposure/4e4` — a specific exposure's detail page
- `/workspace/baylor_hollingworth_chandler_2002` — a specific workspace's detail page

Once the browser has loaded `index.html`, the Vue Router (see [src/router/index.ts](src/router/index.ts)) decides which page to render. But if a user opens one of these URLs directly or refreshes the page, the server receives a request for a path that doesn't exist on disk and would normally respond with 404.

**Therefore the hosting platform must return `index.html` for any request that doesn't match a real file** — commonly known as an "SPA fallback" (or "history-mode rewrite"). Worked examples for Nginx, CloudFront, and other hosts are given in the [Deployment Patterns](#deployment-patterns) section.

Without this fallback, refreshing a deep link such as `/exposure/4e4` returns 404.

## Deployment Patterns

### Option 1: Nginx on VM/Bare Metal (`/var/www` style)

1. Build in CI or on server:

```sh
bun install
bun run build
```

2. Copy `dist/` contents to your web root, for example:

```sh
sudo mkdir -p /var/www/pmrapp
sudo rsync -av --delete dist/ /var/www/pmrapp/
```

3. Use an Nginx server block similar to:

```nginx
server {
  listen 80;
  server_name www.pmrapp.com pmrapp.com;

  root /var/www/pmrapp;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

4. Reload Nginx.

```sh
sudo systemctl reload nginx   # or: sudo nginx -s reload
```

### Option 2: AWS S3 + CloudFront

1. Build with production variables (`VITE_BASE_PATH=/` and `VITE_ENABLE_GH_PAGES_SPA_REDIRECT=false`).
2. Upload `dist/` contents to S3 bucket origin.
3. Configure CloudFront custom error response to serve `/index.html` for 403/404 (SPA fallback).
4. Attach your domain (for example `www.pmrapp.com`) and TLS certificate.

### Option 3: Other Static Hosts

Any host is acceptable if it supports:

- Serving static files from `dist/`.
- Rewriting unknown application routes to `index.html`.
- Supplying environment variables at build time.

## Suggested CI Build Steps (Non-GitHub Pages)

```sh
bun install --frozen-lockfile
bun run build
```

Then publish the `dist/` artefact using your platform's deployment mechanism.

## GitHub Actions Template for Production

A non-GitHub Pages workflow template is available at [.github/workflows/deploy-production-template.yml](.github/workflows/deploy-production-template.yml).

Behaviour:

- On push to `production`, it performs a production build and uploads `dist/` as an artefact.
- On manual run (`workflow_dispatch`), it can also run a deployment placeholder job when `run_deploy=true`.

Defaults in this template are aligned with standard production hosting:

- `VITE_BASE_PATH=/`
- `VITE_ENABLE_GH_PAGES_SPA_REDIRECT=false`

Before using it for live deployment, replace the placeholder step with your provider commands, for example:

- AWS: `aws s3 sync dist/ s3://<bucket> --delete` and CloudFront invalidation.
- VM/Nginx: `rsync` the `dist/` artefact to your web root (for example `/var/www/pmrapp`).

## Environment Profiles

- GitHub Pages:
  - `VITE_BASE_PATH=/pmrapp-frontend/` (or another repository path)
  - `VITE_ENABLE_GH_PAGES_SPA_REDIRECT=true`
- Standard production:
  - `VITE_BASE_PATH=/`
  - `VITE_ENABLE_GH_PAGES_SPA_REDIRECT=false`

## Validation Checklist

- Build succeeds with Bun.
- `bun run build` fails with a clear message when a required variable is missing or invalid (verify by unsetting one and rebuilding).
- `/` loads correctly on the production domain.
- Deep-link refresh works (e.g., `/workspace/...` doesn't return 404).
- API requests resolve to production backend URLs.
- OAuth callback and login flow work.
- Optional analytics loads, when configured.
