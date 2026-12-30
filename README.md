# datazeromi — portfolio, interactive observatory and AI ecosystem

**Business Operations & Data Analyst | Process Automation & Applied AI | Power BI, Python, SQL, SAP ERP**

## Who is Mikael

Mikael F. de Matos works at the intersection of three areas:

- **Operations & data** — 7 years in administrative, tax and logistics processes, with SAP, Power BI, Python and SQL.
- **Process automation** — turning manual routines into automated flows backed by data.
- **Applied AI** — LLM-powered agents that answer, analyse and register work in real time.

This repository is the code behind that work: a portfolio, an interactive observatory and a small AI ecosystem, all in one site.

## What datazeromi is

[datazeromi.vercel.app](https://datazeromi.vercel.app) has three layers:

1. **Portfolio** — Mikael's live GitHub profile: repositories, languages, skills, telemetry and contributions, plus the My Projects page and the My Streaming library.
2. **Interactive observatory** — Realtime World Analysis, a 3D globe with 177 clickable countries, live events, USGS seismic data, NASA EONET events, World Bank series and AI-generated forecasts.
3. **Leak & Muza ecosystem** — two AI agents that live across the site. Leak is the personal and social agent: he welcomes visitors, answers questions about Mikael's career and registers conversations and meeting requests. Muza is the second agent, a second Mikael who controls the automated ecosystem and is called by Leak with the `@muza` command for specific and complex matters.

## Projects

| Project | Link | What it is |
| --- | --- | --- |
| Mikael's hub / myagent | [myecosystem.space](https://www.myecosystem.space) | Hub and API of the Leak & Muza ecosystem. |
| datazeromi | [datazeromi.vercel.app](https://datazeromi.vercel.app) | This site: portfolio, Realtime World Analysis observatory and Leak & Muza entry points. |
| 6Point | [6point.vercel.app](https://6point.vercel.app) | Online demo product: an AI second brain with long-term memory, voice mode and a Telegram bot. |
| Toca do Coelho | [tocadocoelho.vercel.app](https://tocadocoelho.vercel.app) | Online demo product: late-night snack bar storefront with menu, opening hours and store status. |
| Leak & Muza (myagent) | [myagent-mikael.vercel.app](https://myagent-mikael.vercel.app/) | Full production deployment of the two agents. |

6Point and Toca do Coelho are demo products online. They are published demos, not paying-client statements.

## Stack

**Site**

- React 19 + Vite 7
- Framer Motion
- d3-geo, topojson-client and world-atlas (3D globe)
- @tsparticles (particles)
- lucide-react (icons)
- Vercel Serverless Functions (`/api`)
- Neon PostgreSQL (`@neondatabase/serverless`)
- Vercel Blob (media uploads)
- Groq API (AI forecasts and Leak & Muza)
- GitHub REST API (live profile data)
- Firebase Admin (optional profile sync script)

**Mikael's working stack**

- Power BI, SQL, SAP ERP
- Python
- Process automation
- Applied AI / AI agents

## Run locally

Requirements: Node.js 20+ (or a version compatible with Vite 7 and React 19) and npm.

```bash
git clone https://github.com/mikaeldmts/dashboard.git
cd dashboard
npm install
```

Copy `.env.example` to `.env.local` and fill the variables you need. The site works without keys for public GitHub data (rate limits are lower), but the AI agents, admin panel, database and uploads need their own variables. See `.env.example` for the full list.

Start the dev server (Vite also mounts the `/api` routes locally):

```bash
npm run dev
```

Open `http://127.0.0.1:5500`.

Other scripts:

```bash
npm run dev:open      # start and open the browser
npm run build         # production build into dist/
npm run preview       # serve the production build on port 4173
npm run test          # vitest run, including the visual smoke when Chromium is available
npm run sync:profile  # optional: sync the GitHub profile with Firebase Admin
```

The visual smoke (`tests/smoke-pages.test.js`) launches Chromium, builds the site and screenshots the main pages. If the browser cannot start, the suite fails with `SMOKE_BROWSER_MISSING` instead of skipping. To run the unit tests without that smoke locally:

```bash
SKIP_SMOKE=1 npm test
```

## Repository layout

- `src/` — React app (pages, components, hooks, i18n, styles, data)
- `api/` — Vercel Serverless Functions (Leak, Muza, chat, world intel, GitHub, streaming, admin)
- `public/` — static assets
- `assets/` — admin panel scripts and styles
- `scripts/` — utility scripts (`sync-profile.mjs`)
- `tests/` — Vitest tests
- `index.html`, `login.html`, `admin-*.html` — Vite entry points

## Languages

The interface supports Portuguese and English. The welcome page also shows greetings in five languages, and the dashboard keeps its spoken-language list as configured in the site data.
