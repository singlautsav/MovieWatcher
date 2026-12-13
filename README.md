# MovieWatcher

A personal movie, TV series, and Live TV web application built strictly as a **frontend-only React SPA** for deployment on Vercel. All metadata fetching, stream probing, recommendations, and personal watch state operate 100% client-side in the browser with no backend server or API routes.

## Key Features
- **Instant Personal Experience**: Opens directly into your personal workspace (`Personal` profile auto-initialized in `localStorage`), with optional multi-profile switching and JSON backup import/export on `/profiles`.
- **Browse, Explore & Search**: Curated Home, Movies, and TV hubs, genre/rating/year discovery on `/explore/movie` and `/explore/tv`, and live-popover + infinite-scroll discovery on `/search`.
- **Personal Library (`/library`)**: Manage Continue Watching progress, Watchlist items, and 1-5 star personal ratings.
- **Client-Side Multi-Server Player**: 21 embed servers with non-blocking client-side reachability probing, 1-click server switching, TV season/episode navigation with `?s=&e=` URL sync, trailers, theater mode, and keyboard shortcuts.
- **Live TV (`/live`)**: Public HLS playlists via `iptv-org` with category filters, search, and persistent favorite channels.

## Tech Stack
- **Framework**: React 19 + Vite
- **Routing**: React Router DOM v7
- **Video**: `hls.js` + client-side embed providers
- **Icons**: Lucide React
- **Metadata**: TMDB API v3
- **Linting & Tests**: `oxlint`, Vitest + Testing Library, Playwright

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and add your TMDB credentials:
   ```env
   VITE_TMDB_API_KEY=your_tmdb_api_key_here
   VITE_TMDB_READ_ACCESS_TOKEN=your_tmdb_read_access_token_here
   ```

3. **Run development server**:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` — Start Vite dev server
- `npm run build` — Build static production bundle into `dist/`
- `npm run preview` — Preview production bundle locally
- `npm run lint` — Run `oxlint` static checks
- `npm test` — Run Vitest unit and integration tests
- `npm run test:e2e` — Run Playwright end-to-end tests against `dist/`

## Deployment (Vercel)
MovieWatcher deploys as a strictly static frontend SPA on Vercel using `vercel.json` (`"/(.*)" -> "/index.html"`). Set `VITE_TMDB_API_KEY` and/or `VITE_TMDB_READ_ACCESS_TOKEN` in your Vercel project Environment Variables.
