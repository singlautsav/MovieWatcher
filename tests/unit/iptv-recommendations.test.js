import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseM3U, getIndianChannels } from '../../src/services/iptv';
import {
  generateRecommendations,
  clearRecommendationCache,
} from '../../src/services/recommendations';

describe('iptv service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('parses M3U entries, infers categories, deduplicates by tvg-id/name, and sorts alphabetically', () => {
    const sampleM3U = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-id="NDTV.in@HD" tvg-logo="https://img/ndtv.png" group-title="Undefined",NDTV India (1080p) [Geo-blocked]',
      'https://stream.example.com/ndtv-hd.m3u8',
      '#EXTINF:-1 tvg-id="NDTV.in@SD" tvg-logo="" group-title="Undefined",NDTV India (480p)',
      'http://stream.example.com/ndtv-sd.m3u8',
      '#EXTINF:-1 tvg-id="StarSports.in" group-title="Sports",Star Sports 1',
      'https://stream.example.com/sports.m3u8',
      '#EXTINF:-1 tvg-id="AajTak.in",Aaj Tak Live',
      'https://stream.example.com/aajtak.m3u8',
      '#EXTINF:-1 tvg-id="HTTPOnly.in",HTTP Only Channel',
      'http://insecure.example.com/live.m3u8',
    ].join('\n');

    const allChannels = parseM3U(sampleM3U);
    expect(allChannels.map((c) => c.name)).toEqual([
      'Aaj Tak Live',
      'HTTP Only Channel',
      'NDTV India',
      'Star Sports 1',
    ]);

    const ndtv = allChannels.find((c) => c.id === 'ndtv.in');
    expect(ndtv).toEqual({
      id: 'ndtv.in',
      name: 'NDTV India',
      logo: 'https://img/ndtv.png',
      category: 'News',
      urls: [
        'https://stream.example.com/ndtv-hd.m3u8',
        'http://stream.example.com/ndtv-sd.m3u8',
      ],
    });
    expect(allChannels.find((c) => c.name === 'Aaj Tak Live')?.category).toBe('News');

    const httpsChannels = parseM3U(sampleM3U, { httpsOnly: true });
    expect(httpsChannels.find((c) => c.name === 'HTTP Only Channel')).toBeUndefined();
    const httpsNdtv = httpsChannels.find((c) => c.id === 'ndtv.in');
    expect(httpsNdtv?.urls).toEqual(['https://stream.example.com/ndtv-hd.m3u8']);
  });

  it('returns empty array for empty or non-string M3U input', () => {
    expect(parseM3U('')).toEqual([]);
    expect(parseM3U('   \n  ')).toEqual([]);
    expect(parseM3U(null)).toEqual([]);
  });

  it('falls back across mirrors in getIndianChannels and throws if all mirrors fail', async () => {
    const validM3U = '#EXTM3U\n#EXTINF:-1 tvg-id="DDNews.in",DD News\nhttps://dd.example.com/live.m3u8\n';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => validM3U });
    vi.stubGlobal('fetch', fetchMock);

    const channels = await getIndianChannels();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(channels).toHaveLength(1);
    expect(channels[0].name).toBe('DD News');

    const failingFetch = vi.fn().mockRejectedValue(new Error('Network offline'));
    vi.stubGlobal('fetch', failingFetch);
    await expect(getIndianChannels()).rejects.toThrow('Network offline');
    expect(failingFetch).toHaveBeenCalledTimes(3);
  });
});

describe('recommendations service', () => {
  beforeEach(() => {
    clearRecommendationCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    clearRecommendationCache();
    vi.unstubAllEnvs();
  });

  it('returns empty movies and tv arrays without fetching when history and watchlist are empty', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await generateRecommendations(null)).toEqual({ movies: [], tv: [] });
    expect(
      await generateRecommendations({ id: 'default', watchlist: [], history: {}, ratings: {} })
    ).toEqual({ movies: [], tv: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('weights history/watchlist, maps movie genres to TV genres, excludes existing IDs, and caches results', async () => {
    const now = Date.now();
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550/recommendations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 550, // already watched -> must be excluded
                title: 'Fight Club',
                poster_path: '/fc.jpg',
                genre_ids: [18],
                vote_average: 8.4,
                vote_count: 25000,
              },
              {
                id: 680,
                title: 'Pulp Fiction',
                poster_path: '/pf.jpg',
                genre_ids: [53, 80],
                original_language: 'en',
                vote_average: 8.5,
                vote_count: 22000,
                popularity: 80,
              },
              {
                id: 999, // adult -> must be excluded
                title: 'Excluded Adult',
                adult: true,
                poster_path: '/adult.jpg',
                vote_average: 8.0,
                vote_count: 500,
              },
            ],
          }),
        };
      }

      if (url.includes('/discover/tv')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 1396,
                name: 'Breaking Bad',
                poster_path: '/bb.jpg',
                genre_ids: [18, 80],
                original_language: 'en',
                vote_average: 8.9,
                vote_count: 13000,
                popularity: 120,
              },
              {
                id: 2001,
                name: 'Dark Sci-Fi Series',
                poster_path: '/dark.jpg',
                genre_ids: [10765], // Sci-Fi & Fantasy mapped from Movie 878
                original_language: 'ko',
                vote_average: 8.2,
                vote_count: 900,
                popularity: 65,
              },
              {
                id: 2002, // too few votes for discover source (< 25) -> excluded
                name: 'Low Vote Item',
                poster_path: '/low.jpg',
                genre_ids: [10765],
                vote_average: 9.0,
                vote_count: 10,
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: 27205,
              title: 'Inception',
              poster_path: '/inc.jpg',
              genre_ids: [878, 28],
              original_language: 'en',
              vote_average: 8.4,
              vote_count: 34000,
              popularity: 110,
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const profile = {
      id: 'default',
      watchlist: [
        {
          id: 155,
          title: 'The Dark Knight',
          media_type: 'movie',
          genre_ids: [28], // Action (28 -> TV 10759)
          original_language: 'ko',
          vote_average: 8.5,
        },
      ],
      history: {
        550: {
          id: 550,
          title: 'Fight Club',
          media_type: 'movie',
          genre_ids: [878, 28], // Sci-Fi & Action (878 -> TV 10765, 28 -> TV 10759)
          original_language: 'ko',
          vote_average: 8.4,
          watchProgress: 0.65,
          timestamp: now - 86400000,
        },
      },
      ratings: {},
    };

    const result = await generateRecommendations(profile);
    const requestedUrls = fetchMock.mock.calls.map(([u]) => u);

    // Cross-type genre mapping: Movie 878 (Sci-Fi) & 28 (Action) -> TV 10765 & 10759
    const tvDiscoverUrls = requestedUrls.filter((u) => u.includes('/discover/tv'));
    expect(tvDiscoverUrls.length).toBeGreaterThan(0);
    expect(tvDiscoverUrls.some((u) => u.includes('10765') && u.includes('10759'))).toBe(true);
    // Language affinity (ko >= 25%) triggers with_original_language=ko
    expect(requestedUrls.some((u) => u.includes('with_original_language=ko'))).toBe(true);

    expect(result.movies.map((m) => m.id)).toContain(680);
    expect(result.movies.map((m) => m.id)).not.toContain(550);
    expect(result.movies.map((m) => m.id)).not.toContain(999);
    expect(result.tv.map((t) => t.id)).toContain(1396);
    expect(result.tv.map((t) => t.id)).toContain(2001);
    expect(result.tv.map((t) => t.id)).not.toContain(2002);

    // Second call with identical profile hits recommendationCache
    const callsBeforeCache = fetchMock.mock.calls.length;
    const cached = await generateRecommendations(profile);
    expect(cached).toEqual(result);
    expect(fetchMock).toHaveBeenCalledTimes(callsBeforeCache);
  });
});
