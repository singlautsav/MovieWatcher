import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Favorites from '../../src/pages/Favorites';
import LiveTV from '../../src/pages/LiveTV';
import Profiles from '../../src/pages/Profiles';
import { UserProvider } from '../../src/context/UserContext.jsx';
import { saveUserData } from '../../src/services/storage';
import { clearTMDBCache } from '../../src/services/tmdb';

const hlsMocks = vi.hoisted(() => {
  const instances = [];

  class MockHls {
    static Events = {
      MANIFEST_PARSED: 'hlsManifestParsed',
      ERROR: 'hlsError',
    };

    static isSupported = () => true;

    constructor() {
      this.handlers = {};
      this.loadSource = vi.fn();
      this.attachMedia = vi.fn();
      this.destroy = vi.fn();
      instances.push(this);
    }

    on(event, cb) {
      this.handlers[event] = cb;
    }

    emit(event, payload) {
      this.handlers[event]?.(event, payload);
    }
  }

  return { MockHls, instances };
});

vi.mock('hls.js', () => ({
  default: hlsMocks.MockHls,
}));

describe('LiveTV, Profiles, Favorites, and Service Worker regression tests', () => {
  beforeEach(() => {
    localStorage.clear();
    clearTMDBCache();
    hlsMocks.instances.length = 0;
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    localStorage.clear();
    clearTMDBCache();
  });

  it('BUG-11: Favorites picker shows loading immediately when typing a search query before debounce fires', async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('/movie/top_rated')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{ id: 101, title: 'The Godfather', vote_average: 8.7, release_date: '1972-03-14' }],
          }),
        };
      }
      if (urlStr.includes('/tv/top_rated')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{ id: 202, name: 'Breaking Bad', vote_average: 8.9, first_air_date: '2008-01-20' }],
          }),
        };
      }
      if (urlStr.includes('/search/multi')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              { id: 27205, title: 'Inception', media_type: 'movie', vote_average: 8.4, release_date: '2010-07-16' },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter>
          <Favorites />
        </MemoryRouter>
      </UserProvider>
    );

    // Flush initial top-rated Promise.all
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('The Godfather')).toBeInTheDocument();
    expect(screen.getByText('Breaking Bad')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search movies or TV series to add to favorites/i);
    fireEvent.change(searchInput, { target: { value: 'Inception' } });

    // Immediately after typing (before 300ms debounce), loading state must be active and stale items hidden
    expect(screen.getByText('Search Results for "Inception"')).toBeInTheDocument();
    expect(document.querySelector('.loading-spinner')).toBeInTheDocument();
    expect(screen.queryByText('The Godfather')).not.toBeInTheDocument();
    expect(screen.queryByText('No matching titles found')).not.toBeInTheDocument();

    // Advance past 300ms debounce and flush search response
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Inception')).toBeInTheDocument();
    expect(document.querySelector('.loading-spinner')).not.toBeInTheDocument();
  });

  it('BUG-13: LiveTV 1-URL channel Retry Stream and re-select trigger new playback attempts without hanging', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(() => '');

    const playlist = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-id="single.in" group-title="News",Single Stream News',
      'https://streams.example.com/single.m3u8',
    ].join('\n');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => playlist,
      }))
    );

    render(
      <MemoryRouter>
        <LiveTV />
      </MemoryRouter>
    );

    const channelBtn = await screen.findByRole('button', { name: /^Single Stream News$/i });
    fireEvent.click(channelBtn);

    await waitFor(() => {
      expect(hlsMocks.instances).toHaveLength(1);
    });
    expect(hlsMocks.instances[0].loadSource).toHaveBeenCalledWith('https://streams.example.com/single.m3u8');

    // Simulate fatal stream failure on attempt 1
    act(() => {
      hlsMocks.instances[0].emit(hlsMocks.MockHls.Events.ERROR, { fatal: true });
    });

    const retryBtn = await screen.findByRole('button', { name: /Retry Stream/i });
    expect(screen.getByText(/Stream offline or blocked by broadcaster/i)).toBeInTheDocument();

    // Click Retry Stream on the same 1-URL channel
    fireEvent.click(retryBtn);

    expect(screen.getByText(/Connecting to stream/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(hlsMocks.instances).toHaveLength(2);
    });
    expect(hlsMocks.instances[1].loadSource).toHaveBeenCalledWith('https://streams.example.com/single.m3u8');

    // Simulate fatal error again -> transitions cleanly back to error state (not stuck loading)
    act(() => {
      hlsMocks.instances[1].emit(hlsMocks.MockHls.Events.ERROR, { fatal: true });
    });

    await screen.findByRole('button', { name: /Retry Stream/i });

    // Re-selecting the same failed 1-URL channel in the list also starts attempt 3
    fireEvent.click(channelBtn);

    await waitFor(() => {
      expect(hlsMocks.instances).toHaveLength(3);
    });

    act(() => {
      hlsMocks.instances[2].emit(hlsMocks.MockHls.Events.MANIFEST_PARSED);
    });

    await waitFor(() => {
      expect(screen.queryByText(/Connecting to stream/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Retry Stream/i })).not.toBeInTheDocument();
    });
  });

  it('BUG-14: Profiles Export timer does not prematurely clear a subsequent Import message and clears editingId on delete', async () => {
    saveUserData({
      activeProfileId: 'p1',
      profiles: [
        { id: 'p1', name: 'Alice', color: '#e50914', watchlist: [], favorites: [], history: {}, ratings: {} },
        { id: 'p2', name: 'Bob', color: '#3b82f6', watchlist: [], favorites: [], history: {}, ratings: {} },
      ],
    });

    vi.useFakeTimers();

    const createObjectURL = vi.fn(() => 'blob:backup-url');
    const revokeObjectURL = vi.fn();
    const OriginalURL = globalThis.URL;
    class MockURL extends OriginalURL {}
    MockURL.createObjectURL = createObjectURL;
    MockURL.revokeObjectURL = revokeObjectURL;
    vi.stubGlobal('URL', MockURL);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { container } = render(
      <UserProvider>
        <MemoryRouter>
          <Profiles />
        </MemoryRouter>
      </UserProvider>
    );

    // Trigger Export Backup (schedules 3000ms clear timer)
    fireEvent.click(screen.getByRole('button', { name: /Export Backup/i }));
    expect(screen.getByText('Profiles exported.')).toBeInTheDocument();

    // Advance 2000ms (1000ms left on Export timer)
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Import a backup file
    const fileInput = container.querySelector('input[type="file"]');
    const mockFile = {
      text: vi.fn(async () =>
        JSON.stringify({
          profiles: [{ id: 'p3', name: 'Charlie', color: '#10b981' }],
        })
      ),
    };

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [mockFile] } });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Imported 1 profile.')).toBeInTheDocument();

    // Advance 1500ms (past the original Export 3000ms mark, only 1500ms since Import)
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText('Imported 1 profile.')).toBeInTheDocument();

    // Advance remaining 2100ms (past Import's 3500ms timer)
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.queryByText('Imported 1 profile.')).not.toBeInTheDocument();

    // Verify deleting a profile currently being renamed clears editingId
    fireEvent.click(screen.getByRole('button', { name: /Rename Alice profile/i }));
    expect(screen.getByLabelText(/^Rename Alice$/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delete Alice profile/i }));
    expect(screen.queryByLabelText(/^Rename Alice$/i)).not.toBeInTheDocument();
  });

  it('BUG-15: public/sw.js offline fetch returns a 503 Response (never undefined) on cache miss + network error', async () => {
    const swSource = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf-8');
    const listeners = {};

    const sandbox = {
      self: {
        location: { origin: 'https://moviewatcher.test' },
        addEventListener: (type, handler) => {
          listeners[type] = handler;
        },
        skipWaiting: vi.fn(async () => {}),
        clients: { claim: vi.fn(async () => {}) },
      },
      caches: {
        open: vi.fn(async () => ({
          addAll: vi.fn(async () => {}),
          put: vi.fn(async () => {}),
        })),
        keys: vi.fn(async () => []),
        delete: vi.fn(async () => true),
        match: vi.fn(async () => undefined),
      },
      fetch: vi.fn(async () => {
        throw new Error('Network offline');
      }),
      URL,
      Response,
      Promise,
    };

    vm.runInNewContext(swSource, sandbox);
    expect(typeof listeners.fetch).toBe('function');

    // Static asset cache miss + offline network failure -> must resolve to 503 Response, not undefined
    let staticResultPromise;
    listeners.fetch({
      request: {
        url: 'https://moviewatcher.test/favicon.svg',
        method: 'GET',
        mode: 'no-cors',
      },
      respondWith: (p) => {
        staticResultPromise = p;
      },
    });

    const staticResponse = await staticResultPromise;
    expect(staticResponse).toBeInstanceOf(Response);
    expect(staticResponse.status).toBe(503);

    // Navigation request offline failure -> also resolves to 503 Response
    let navResultPromise;
    listeners.fetch({
      request: {
        url: 'https://moviewatcher.test/explore/movie',
        method: 'GET',
        mode: 'navigate',
      },
      respondWith: (p) => {
        navResultPromise = p;
      },
    });

    const navResponse = await navResultPromise;
    expect(navResponse).toBeInstanceOf(Response);
    expect(navResponse.status).toBe(503);

    // Static asset cache hit + offline network failure -> resolves to cached Response cleanly
    const cachedAsset = new Response('<svg/>', { status: 200 });
    sandbox.caches.match = vi.fn(async () => cachedAsset);

    let cachedResultPromise;
    listeners.fetch({
      request: {
        url: 'https://moviewatcher.test/favicon.svg',
        method: 'GET',
        mode: 'no-cors',
      },
      respondWith: (p) => {
        cachedResultPromise = p;
      },
    });

    const resolvedCached = await cachedResultPromise;
    expect(resolvedCached).toBe(cachedAsset);
  });
});
