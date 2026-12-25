# HaatLoop

For the first market visit, use the [interview guide](docs/RESEARCH.md), [pilot runbook](docs/PILOT.md) and [offline outcome log](tools/pilot.html). Open the HTML file directly in a browser.

Fresh finds. Fairer prices. Less waste.

HaatLoop explores two ways to get suitable unsold produce from neighbourhood markets in India. Buyers could reserve for stall pickup or choose home delivery where available. The preview compares illustrative times and fees without taking orders or addresses. Phase 1B includes the homepage, buyer and vendor journeys at `/how-it-works`, a static listing example at `/for-vendors`, and an interactive demo at `/marketplace`. Demand and the business model still need validation.

Phase 2 adds [accounts and vendor onboarding](docs/ACCOUNTS.md). Accounts are disabled by default.

## Run locally

Use Node **24.22.1** (`.nvmrc`) and npm. The repository enforces Node 24 to match the test tooling. With nvm installed, run `nvm install 24.22.1` and `nvm use 24.22.1`.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. No environment values are needed; `.env.example` is intentionally a comment only.

## Quality gates

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

`check` runs typecheck → lint → format:check → test → test:db → build and stops at the first failure. E2E uses the production build on port 3100, with Chromium at 360px and 1280px. Run `build` (or `check`) before E2E. CI installs Chromium with its Linux system dependencies.

| Script         | Purpose                                           |
| -------------- | ------------------------------------------------- |
| `dev`          | Next development server                           |
| `build`        | Production build                                  |
| `start`        | Serve an existing production build                |
| `lint`         | ESLint; warnings fail                             |
| `typecheck`    | Generate Next route types, then strict TypeScript |
| `format`       | Apply Prettier and Tailwind class ordering        |
| `format:check` | Check formatting without changing files           |
| `test`         | Run Vitest once; missing tests fail               |
| `test:e2e`     | Production Chromium smoke test at both widths     |
| `check`        | Sequential local/CI quality gate                  |

## Project guide

- [Product hypothesis](docs/PRODUCT.md)
- [Architecture and future backend requirements](docs/ARCHITECTURE.md)
- [Design tokens and contrast](docs/DESIGN_SYSTEM.md)
- [Roadmap](docs/ROADMAP.md)
- [Decisions](docs/DECISIONS.md)
- [Verified project status](docs/PROJECT_STATUS.md)
- [Empty research templates](docs/RESEARCH.md)

Only labeled demo fixtures contain invented produce examples. Search, filters, sorting and detail views run locally. There is no live inventory, reservation or payment processing. See [visual QA](scripts/README.md) for reproducible screenshots and measurements.
