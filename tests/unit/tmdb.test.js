import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  hasTMDBCredentials,
  clearTMDBCache,
  fetchTMDBResult,
  fetchFromTMDB,
  getTrending,
  getDetails,
  getSeasonDetails,
  searchContent,
  discoverContent,
  getTopRated8Plus,
  getHiddenGems,
} from '../../src/services/tmdb';

describe('tmdb service', () => {
  beforeEach(() => {
    clearTMDBCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    clearTMDBCache();
  });

  it('detects missing and present TMDB credentials dynamically', () => {
    vi.stubEnv('VITE_TMDB_API_KEY', '');
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', '');
    expect(hasTMDBCredentials()).toBe(false);

    vi.stubEnv('VITE_TMDB_API_KEY', 'test-api-key');
    expect(hasTMDBCredentials()).toBe(true);

    vi.stubEnv('VITE_TMDB_API_KEY', '');
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-bearer-token');
    expect(hasTMDBCredentials()).toBe(true);
  });

  it('returns missing_credentials without calling fetch when env credentials are empty', async () => {
    vi.stubEnv('VITE_TMDB_API_KEY', '');
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchTMDBResult('/trending/all/day');
    expect(result).toEqual({
      ok: false,
      data: null,
      error: 'missing_credentials',
      status: null,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses Bearer header when read access token is configured and appends api_key when only api key is set', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ results: [{ id: 1 }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    vi.stubEnv('VITE_TMDB_API_KEY', '');
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'bearer-abc');
    await fetchTMDBResult('/movie/popular', { page: 2 });

    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://api.themoviedb.org/3/movie/popular?page=2',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          accept: 'application/json',
          Authorization: 'Bearer bearer-abc',
        }),
      })
    );

    clearTMDBCache();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', '');
    vi.stubEnv('VITE_TMDB_API_KEY', 'key-123');
    await fetchTMDBResult('/movie/popular', { page: 2 });

    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://api.themoviedb.org/3/movie/popular?page=2&api_key=key-123',
      expect.objectContaining({
        method: 'GET',
        headers: { accept: 'application/json' },
      })
    );
  });

  it('caches only successful responses and clears cache on clearTMDBCache()', async () => {
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'token-123');
    const payload = { results: [{ id: 550, title: 'Fight Club' }] };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => payload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchTMDBResult('/trending/movie/day');
    const second = await fetchTMDBResult('/trending/movie/day');
    expect(first).toEqual({ ok: true, data: payload, error: null, status: 200 });
    expect(second).toEqual({ ok: true, data: payload, error: null, status: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearTMDBCache();
    await fetchTMDBResult('/trending/movie/day');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns http_error and network_error without caching failed responses', async () => {
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'token-123');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: 550 }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const httpErr = await fetchTMDBResult('/movie/999999');
    expect(httpErr).toEqual({ ok: false, data: null, error: 'http_error', status: 404 });

    const netErr = await fetchTMDBResult('/movie/999999');
    expect(netErr).toEqual({ ok: false, data: null, error: 'network_error', status: null });

    const recovered = await fetchTMDBResult('/movie/999999');
    expect(recovered).toEqual({ ok: true, data: { id: 550 }, error: null, status: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('fetchFromTMDB returns data on success and null on error', async () => {
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'token-123');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: 1 }) })
      .mockResolvedValueOnce({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchFromTMDB('/genre/movie/list')).toEqual({ ok: 1 });
    expect(await fetchFromTMDB('/genre/tv/list')).toBeNull();
  });

  it('helper endpoints build expected URLs and forward AbortSignal', async () => {
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'token-123');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ results: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    await getTrending('tv', 'week');
    await getDetails('tv', 1399, { signal: controller.signal });
    await getSeasonDetails(1399, 2, { signal: controller.signal });
    await searchContent('inception', 3);
    await discoverContent('movie', { with_genres: 28, page: 2 });
    await getTopRated8Plus('tv', 1);
    await getHiddenGems('movie', 2);

    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls[0]).toBe('https://api.themoviedb.org/3/trending/tv/week');
    expect(urls[1]).toContain('/tv/1399?append_to_response=');
    expect(fetchMock.mock.calls[1][1].signal).toBe(controller.signal);
    expect(urls[2]).toBe('https://api.themoviedb.org/3/tv/1399/season/2');
    expect(fetchMock.mock.calls[2][1].signal).toBe(controller.signal);
    expect(urls[3]).toBe('https://api.themoviedb.org/3/search/multi?query=inception&page=3');
    expect(urls[4]).toBe('https://api.themoviedb.org/3/discover/movie?with_genres=28&page=2');
    expect(urls[5]).toContain('/discover/tv?');
    expect(urls[5]).toContain('vote_count.gte=150');
    expect(urls[6]).toContain('/discover/movie?');
    expect(urls[6]).toContain('vote_count.lte=3500');
  });
});
