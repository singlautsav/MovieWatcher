import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const useWebServer = process.env.PLAYWRIGHT_USE_WEB_SERVER === '1';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const fulfillFromDist = async (route, urlString) => {
  const { pathname } = new URL(urlString);
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, rel);

  if (
    candidate.startsWith(DIST_DIR + path.sep) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    await route.fulfill({
      status: 200,
      contentType: MIME_TYPES[ext] || 'application/octet-stream',
      body: fs.readFileSync(candidate),
    });
    return;
  }

  if (!path.extname(rel)) {
    const indexPath = path.join(DIST_DIR, 'index.html');
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: fs.readFileSync(indexPath),
    });
    return;
  }

  await route.fulfill({ status: 404, body: 'Not Found' });
};

const SVG_PLACEHOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#18181b"/></svg>';

const SAMPLE_M3U = [
  '#EXTM3U',
  '#EXTINF:-1 tvg-id="NDTV.in" group-title="News",NDTV India',
  'https://mock-hls.example.com/ndtv.m3u8',
  '#EXTINF:-1 tvg-id="StarSports.in" group-title="Sports",Star Sports 1',
  'https://mock-hls.example.com/sports.m3u8',
  '#EXTINF:-1 tvg-id="AajTak.in" group-title="News",Aaj Tak Live',
  'https://mock-hls.example.com/aajtak.m3u8',
].join('\n');

const MOVIE_550 = {
  id: 550,
  title: 'Fight Club',
  media_type: 'movie',
  backdrop_path: '/fc-bg.jpg',
  poster_path: '/fc.jpg',
  release_date: '1999-10-15',
  runtime: 139,
  vote_average: 8.4,
  overview: 'An insomniac office worker and a devil-may-care soap maker form an underground fight club.',
  genres: [{ id: 18, name: 'Drama' }],
  external_ids: { imdb_id: 'tt0137523' },
  videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'qtRKdVHc-cE' }] },
  credits: { cast: [{ id: 819, name: 'Edward Norton', character: 'The Narrator', profile_path: '/en.jpg' }], crew: [] },
  recommendations: {
    results: [
      {
        id: 603,
        title: 'The Matrix',
        media_type: 'movie',
        poster_path: '/matrix.jpg',
        release_date: '1999-03-31',
        vote_average: 8.7,
      },
    ],
  },
  similar: { results: [] },
};

const MOVIE_603 = {
  id: 603,
  title: 'The Matrix',
  media_type: 'movie',
  backdrop_path: '/matrix-bg.jpg',
  poster_path: '/matrix.jpg',
  release_date: '1999-03-31',
  runtime: 136,
  vote_average: 8.7,
  overview: 'A computer hacker learns about the true nature of reality.',
  genres: [{ id: 28, name: 'Action' }],
  videos: { results: [] },
  credits: { cast: [], crew: [] },
  recommendations: { results: [] },
  similar: { results: [] },
};

const TV_1399 = {
  id: 1399,
  name: 'Game of Thrones',
  media_type: 'tv',
  backdrop_path: '/got-bg.jpg',
  poster_path: '/got.jpg',
  first_air_date: '2011-04-17',
  vote_average: 8.4,
  overview: 'Nine noble families fight for control over the lands of Westeros.',
  genres: [{ id: 10765, name: 'Sci-Fi & Fantasy' }],
  seasons: [
    { season_number: 1, episode_count: 2 },
    { season_number: 2, episode_count: 2 },
  ],
  videos: { results: [] },
  credits: { cast: [], crew: [] },
  recommendations: { results: [] },
  similar: { results: [] },
};

const setupMockNetwork = async (page, state = { failTmdb: false }) => {
  const apiRequests = [];

  await page.route('**/*', async (route) => {
    const url = route.request().url();

    if (!useWebServer && url.startsWith('http://moviewatcher.local')) {
      if (new URL(url).pathname.startsWith('/api/')) {
        apiRequests.push(url);
        await route.abort();
        return;
      }
      await fulfillFromDist(route, url);
      return;
    }

    if (url.startsWith('http://127.0.0.1:4173') || url.startsWith('http://localhost:4173')) {
      if (new URL(url).pathname.startsWith('/api/')) {
        apiRequests.push(url);
        await route.abort();
        return;
      }
      await route.continue();
      return;
    }

    if (url.includes('fonts.googleapis.com')) {
      await route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      return;
    }

    if (url.includes('fonts.gstatic.com')) {
      await route.fulfill({ status: 200, contentType: 'font/woff2', body: '' });
      return;
    }

    if (url.includes('image.tmdb.org')) {
      await route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: SVG_PLACEHOLDER,
      });
      return;
    }

    if (
      url.includes('raw.githubusercontent.com/iptv-org') ||
      url.includes('cdn.jsdelivr.net/gh/iptv-org') ||
      url.includes('iptv-org.github.io')
    ) {
      await route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        body: SAMPLE_M3U,
      });
      return;
    }

    if (url.includes('api.themoviedb.org/3')) {
      if (state.failTmdb) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ status_message: 'Simulated failure' }),
        });
        return;
      }

      const parsed = new URL(url);
      const path = parsed.pathname.replace(/^\/3/, '');

      if (path === '/movie/550') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOVIE_550) });
        return;
      }
      if (path === '/movie/603') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOVIE_603) });
        return;
      }
      if (path === '/tv/1399') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TV_1399) });
        return;
      }
      if (path === '/tv/1399/season/1') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            episodes: [
              { episode_number: 1, name: 'Winter Is Coming', overview: 'S1 E1 overview' },
              { episode_number: 2, name: 'The Kingsroad', overview: 'S1 E2 overview' },
            ],
          }),
        });
        return;
      }
      if (path === '/tv/1399/season/2') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            episodes: [
              { episode_number: 1, name: 'The North Remembers', overview: 'S2 E1 overview' },
              { episode_number: 2, name: 'The Night Lands', overview: 'S2 E2 overview' },
            ],
          }),
        });
        return;
      }
      if (path === '/genre/movie/list') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ genres: [{ id: 28, name: 'Action' }, { id: 18, name: 'Drama' }] }),
        });
        return;
      }
      if (path === '/genre/tv/list') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ genres: [{ id: 10765, name: 'Sci-Fi & Fantasy' }] }),
        });
        return;
      }
      if (path === '/search/multi') {
        const q = (parsed.searchParams.get('query') || '').toLowerCase();
        const results = q.includes('matrix') ? [MOVIE_603] : [MOVIE_550, TV_1399];
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ total_pages: 1, results }),
        });
        return;
      }
      if (path.startsWith('/discover/tv') || path.includes('/trending/tv') || path === '/tv/top_rated') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ total_pages: 1, results: [TV_1399] }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ total_pages: 1, results: [MOVIE_550, MOVIE_603] }),
      });
      return;
    }

    // External embed providers, YouTube, QR API, etc. -> lightweight 200 OK
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body>Mock External Resource</body></html>',
    });
  });

  return apiRequests;
};

const assertNoHorizontalOverflow = async (page) => {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
};

test.describe('MovieWatcher End-to-End', () => {
  let pageErrors;
  let consoleErrors;
  let apiRequests;
  let networkState;
  let allowSimulated500ConsoleError;

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    consoleErrors = [];
    networkState = { failTmdb: false };
    allowSimulated500ConsoleError = false;

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        if (allowSimulated500ConsoleError && msg.text().includes('Failed to load resource')) {
          return;
        }
        consoleErrors.push(msg.text());
      }
    });

    apiRequests = await setupMockNetwork(page, networkState);
  });

  test.afterEach(() => {
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(apiRequests).toEqual([]);
  });

  test('browsing, hubs, Explore genre reset, Search, and 404 work without profile gate or overflow', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');

    // Lands directly on Home without blocking profile wall
    await expect(page.getByRole('heading', { level: 1, name: 'Fight Club' })).toBeVisible();
    await expect(page.getByText("Who's watching?")).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    // Switch Movies & TV hubs (desktop via primary nav; mobile via route navigation)
    if (isMobile) {
      await page.goto('/movies');
    } else {
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'Movies', exact: true })
        .click();
    }
    await expect(page).toHaveURL(/\/movies$/);
    await expect(page.getByText('Trending Movies')).toBeVisible();

    if (isMobile) {
      await page.goto('/tv');
    } else {
      await page
        .getByRole('navigation', { name: 'Primary navigation' })
        .getByRole('link', { name: 'TV Shows', exact: true })
        .click();
    }
    await expect(page).toHaveURL(/\/tv$/);
    await expect(page.getByText('Trending TV Shows')).toBeVisible();

    // Explore: select genre then switch movie -> tv resets genre
    await page.goto('/explore/movie');
    await expect(page.getByRole('heading', { name: 'Explore Movies' })).toBeVisible();
    if (isMobile) {
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
    }
    const genreSelect = page.getByLabel('Genre', { exact: true });
    await genreSelect.selectOption('28');
    await expect(genreSelect).toHaveValue('28');
    if (isMobile) {
      await page.getByRole('button', { name: 'Close filters' }).click();
    }

    await page
      .getByRole('group', { name: 'Media type' })
      .getByRole('link', { name: 'TV Shows', exact: true })
      .click();
    await expect(page).toHaveURL(/\/explore\/tv$/);
    if (isMobile) {
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
    }
    await expect(page.getByLabel('Genre', { exact: true })).toHaveValue('');
    if (isMobile) {
      await page.getByRole('button', { name: 'Close filters' }).click();
    }
    await assertNoHorizontalOverflow(page);

    // Search: discovery chips + live query
    await page.goto('/search');
    await expect(page.getByText('🔥 Trending Today').first()).toBeVisible();
    const searchInput = page.getByLabel('Search movies, TV shows, actors');
    await searchInput.fill('Matrix');
    await expect(page.getByText('The Matrix').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // 404 route
    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
  });

  test('player movie & TV workflows, server switch, watchlist/rating, and /library persistence across reload', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';

    // Movie player: no S1 E1, server selection, watchlist + rating
    await page.goto('/play/movie/550');
    await expect(page.getByRole('heading', { name: 'Fight Club' })).toBeVisible();
    await expect(page.locator('.tv-ep-badge')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Add to My List' }).click();
    await expect(page.getByRole('button', { name: 'Remove from My List' })).toBeVisible();
    await page.getByRole('button', { name: 'Rate 5 out of 5 stars' }).click();

    await page.getByRole('button', { name: /Server selector/i }).click();
    const serverMenu = page.getByRole('listbox', { name: 'Available stream servers' });
    await expect(serverMenu).toBeVisible();
    if (isMobile) {
      await expect(serverMenu).toHaveClass(/mobile-sheet/);
    }
    await serverMenu.getByRole('option', { name: /^Server 2\b/ }).click();
    await expect(page.getByTitle('Video Player')).toHaveAttribute(
      'src',
      'https://hexa.su/watch/movie/550'
    );

    // TV player: episode navigation + season rollover + ?s=&e= sync
    await page.goto('/play/tv/1399');
    await expect(page.getByRole('heading', { name: 'Game of Thrones' })).toBeVisible();
    await expect(page).toHaveURL(/\/play\/tv\/1399\?s=1&e=1$/);

    await page.getByRole('button', { name: 'Next Episode' }).click();
    await expect(page).toHaveURL(/\/play\/tv\/1399\?s=1&e=2$/);

    await page.getByRole('button', { name: 'Next Episode' }).click();
    await expect(page).toHaveURL(/\/play\/tv\/1399\?s=2&e=1$/);
    await expect(page.locator('.tv-ep-badge')).toHaveText('S2 : E1');

    // Library persistence across full page reload
    await page.goto('/library');
    await page.reload();
    await assertNoHorizontalOverflow(page);

    await expect(page.getByRole('heading', { name: 'My Library' })).toBeVisible();
    const continueSection = page.locator('section', { hasText: 'Continue Watching' });
    await expect(continueSection.getByText('Fight Club')).toBeVisible();
    await expect(continueSection.getByText('Game of Thrones')).toBeVisible();
    await expect(continueSection.locator('.library-episode-badge')).toHaveCount(1);
    await expect(continueSection.locator('.library-episode-badge')).toHaveText('S2 E1');

    const watchlistSection = page.locator('section', { hasText: 'My Watchlist' });
    await expect(watchlistSection.getByText('Fight Club')).toBeVisible();
    await expect(watchlistSection.getByText('★ 5/5')).toBeVisible();

    const ratedSection = page.locator('section', { hasText: 'Rated & Watched' });
    await expect(ratedSection.getByText('Fight Club')).toBeVisible();
  });

  test('Live TV search/category/favorite toggle and Profiles creation/switching work cleanly', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/live');
    await expect(page.getByText('NDTV India')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    const channelSearch = page.getByLabel('Search channels');
    await channelSearch.fill('Star');
    await expect(page.getByText('Star Sports 1')).toBeVisible();
    await expect(page.getByText('NDTV India')).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear channel search' }).click();
    await expect(page.getByText('NDTV India')).toBeVisible();

    await page.getByRole('button', { name: 'Sports', exact: true }).click();
    await expect(page.getByText('Star Sports 1')).toBeVisible();
    await expect(page.getByText('NDTV India')).toHaveCount(0);
    await page.getByRole('button', { name: 'All', exact: true }).click();

    await page.getByRole('button', { name: 'Add NDTV India to favorites' }).click();
    const favTab = page.getByRole('button', { name: '★ Favorites' });
    await expect(favTab).toBeVisible();
    await favTab.click();
    await expect(page.getByText('NDTV India')).toBeVisible();

    // Profiles page: create & switch profile
    await page.goto('/profiles');
    await expect(page.getByRole('heading', { name: "Who's watching?" })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Add new profile' }).click();
    await page.getByLabel('New profile name').fill('Cinema');
    await page.getByRole('button', { name: 'Create' }).click();

    const switchCinema = page.getByRole('button', { name: 'Switch to Cinema profile' });
    await expect(switchCinema).toBeVisible();
    await switchCinema.click();

    await expect(page).toHaveURL(/\/$/);
    const activeProfileBtn = isMobile
      ? page.getByLabel(/Active profile: Cinema/i).last()
      : page.getByLabel(/Active profile: Cinema/i).first();
    await expect(activeProfileBtn).toBeVisible();
  });

  test('Best Favorites picker, top-bar Region menu, and 1-click fullscreen + TV Episodes drawer work end-to-end', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    const profileBtn = isMobile
      ? page.getByLabel(/Active profile: Personal/i).last()
      : page.getByLabel(/Active profile: Personal/i).first();
    await profileBtn.click();

    const regionSelect = page.getByLabel('Profile OTT region');
    await expect(regionSelect).toBeVisible();
    await regionSelect.selectOption('IN');
    await expect(regionSelect).toHaveValue('IN');

    await page.getByRole('link', { name: /Best Favorites & Taste/i }).click();
    await expect(page).toHaveURL(/\/favorites$/);
    await expect(page.getByRole('heading', { name: /Best Favorites & Taste/i })).toBeVisible();

    await page.getByRole('button', { name: 'Add Fight Club to Favorites' }).first().click();
    await page.getByRole('button', { name: 'Rate Fight Club 5 out of 5 stars' }).first().click();
    await expect(page.getByRole('heading', { name: /Your Best Favorites \(1\)/i })).toBeVisible();

    // 1-click launch from MovieCard enters immersive fullscreen, and TV drawer switches episodes
    await page.goto('/search');
    const searchInput = page.getByLabel('Search movies, TV shows, actors');
    await searchInput.fill('Game of Thrones');
    const tvCard = page.getByRole('link', { name: /Game of Thrones/i }).first();
    await expect(tvCard).toBeVisible();
    await tvCard.click();

    await expect(page.getByRole('button', { name: 'Exit fullscreen to details' })).toBeVisible();
    await page.getByRole('button', { name: 'Toggle episodes picker' }).click();
    const drawer = page.getByRole('complementary', { name: 'Fullscreen episode selector' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: /S1 E2/i }).click();
    await expect(page).toHaveURL(/\/play\/tv\/1399\?s=1&e=2$/);
    await expect(page.getByRole('button', { name: 'Exit fullscreen to details' })).toBeVisible();
  });

  test('shows TMDB error Retry UI on catalog failure and recovers on Retry', async ({ page }) => {
    allowSimulated500ConsoleError = true;
    networkState.failTmdb = true;
    await page.goto('/');

    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Unable to load catalog from TMDB');

    networkState.failTmdb = false;
    await alert.getByRole('button', { name: 'Retry' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Fight Club' })).toBeVisible();
  });

  test('Search fires single /search/multi request and clears ?q= on keyboard clear', async ({
    page,
  }) => {
    let searchMultiCalls = 0;
    page.on('request', (req) => {
      if (req.url().includes('api.themoviedb.org/3/search/multi')) {
        searchMultiCalls += 1;
      }
    });

    await page.goto('/search');
    const searchInput = page.getByLabel('Search movies, TV shows, actors');
    await searchInput.fill('Matrix');
    await expect(page.getByText('The Matrix').first()).toBeVisible();
    await expect(page).toHaveURL(/\/search\?q=Matrix$/);

    // Wait past a second 450ms debounce window to confirm no duplicate /search/multi request
    await page.waitForTimeout(600);
    expect(searchMultiCalls).toBe(1);

    await searchInput.selectText();
    await searchInput.press('Backspace');
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole('heading', { name: '🔥 Trending Today' })).toBeVisible();
  });

  test('Explore mobile filter sheet uses inert/aria-hidden when closed, locks body on open, and closes on Escape', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Mobile bottom-sheet regression');

    await page.goto('/explore/movie');
    await expect(page.getByRole('heading', { name: 'Explore Movies' })).toBeVisible();

    const sheet = page.locator('.bottom-sheet');
    await expect(sheet).toHaveAttribute('aria-hidden', 'true');
    await expect(sheet).toHaveAttribute('inert', '');

    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .toBe('hidden');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(sheet).toHaveAttribute('aria-hidden', 'true');
    await expect(sheet).toHaveAttribute('inert', '');
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .toBe('');
  });

  test('Player Escape closes TrailerModal without exiting Theater Mode and resets state across titles', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Theater mode button is desktop-only');

    await page.goto('/play/movie/550');
    await expect(page.getByRole('heading', { name: 'Fight Club' })).toBeVisible();

    const videoWrapper = page.locator('.video-container-wrapper');
    await page.getByRole('button', { name: 'Trailer', exact: true }).click();
    const trailerDialog = page.getByRole('dialog', { name: /Fight Club — Official Trailer/i });
    await expect(trailerDialog).toBeVisible();

    await page.keyboard.press('t');
    await expect(videoWrapper).toHaveClass(/theater-player/);

    await page.keyboard.press('Escape');
    await expect(trailerDialog).toHaveCount(0);
    await expect(videoWrapper).toHaveClass(/theater-player/);

    await page.keyboard.press('Escape');
    await expect(videoWrapper).not.toHaveClass(/theater-player/);

    // Activate sticky mini-player via scroll, then navigate via More Like This -> resets cleanly
    await page.evaluate(() => {
      window.scrollTo(0, 700);
      window.dispatchEvent(new Event('scroll'));
    });
    await expect(page.locator('.sticky-mini-player')).toBeVisible();

    const nextCard = page
      .locator('.recommendations-section')
      .getByRole('link', { name: /The Matrix/i });
    await nextCard.click();

    await expect(page).toHaveURL(/\/play\/movie\/603$/);
    await expect(page.getByRole('heading', { name: 'The Matrix' })).toBeVisible();
    await expect(page.locator('.sticky-mini-player')).toHaveCount(0);
    await expect(videoWrapper).toHaveClass(/immersive-fullscreen/);
    await expect(videoWrapper).not.toHaveClass(/theater-player/);
  });

  test('Live TV retries a failed 1-URL channel stream cleanly without hanging', async ({ page }) => {
    let streamRequests = 0;
    page.on('request', (req) => {
      if (req.url().includes('mock-hls.example.com/ndtv.m3u8')) {
        streamRequests += 1;
      }
    });

    await page.goto('/live');
    const ndtvBtn = page.getByRole('button', { name: 'NDTV India', exact: true });
    await expect(ndtvBtn).toBeVisible();
    await ndtvBtn.click();

    const retryBtn = page.getByRole('button', { name: 'Retry Stream' });
    await expect(retryBtn).toBeVisible();
    const requestsBeforeRetry = streamRequests;
    expect(requestsBeforeRetry).toBeGreaterThanOrEqual(1);

    await retryBtn.click();
    await expect.poll(() => streamRequests).toBeGreaterThan(requestsBeforeRetry);
    await expect(retryBtn).toBeVisible();
  });
});
