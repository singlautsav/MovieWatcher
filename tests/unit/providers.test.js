import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PROBE_CACHE_TTL_MS,
  STREAM_PROVIDERS,
  getAvailableProviders,
  clearProviderProbeCache,
  probeProviderClientSide,
  probeAllProvidersClientSide,
} from '../../src/services/providers';

describe('providers service', () => {
  beforeEach(() => {
    clearProviderProbeCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearProviderProbeCache();
  });

  it('exposes 21 unique embed providers with valid metadata and zero /api/ URLs', () => {
    expect(STREAM_PROVIDERS).toHaveLength(21);

    const ids = new Set(STREAM_PROVIDERS.map((p) => p.id));
    const names = new Set(STREAM_PROVIDERS.map((p) => p.name));
    expect(ids.size).toBe(21);
    expect(names.size).toBe(21);

    for (const provider of STREAM_PROVIDERS) {
      expect(['clean', 'low', 'ads']).toContain(provider.adLevel);
      expect(typeof provider.badge).toBe('string');
      expect(typeof provider.getUrl).toBe('function');
    }
  });

  it.each(STREAM_PROVIDERS.map((p) => [p.name, p]))(
    '%s generates valid https movie and tv URLs without /api/ paths',
    (_name, provider) => {
      const movieUrl = provider.getUrl('movie', 550, 'tt0137523');
      const tvUrl = provider.getUrl('tv', 1399, 'tt0944947', 2, 5);

      for (const url of [movieUrl, tvUrl]) {
        expect(url).toMatch(/^https:\/\//);
        expect(url).not.toContain('/api/');
        expect(url).not.toContain('undefined');
        expect(url).not.toContain('null');
      }

      expect(movieUrl).toContain('550');
      expect(tvUrl).toContain('1399');
      expect(tvUrl).toContain('2');
      expect(tvUrl).toContain('5');
    }
  );

  it('formats provider-specific URL patterns accurately', () => {
    const byId = Object.fromEntries(STREAM_PROVIDERS.map((p) => [p.id, p]));

    expect(byId.vidlink.getUrl('movie', 550)).toBe(
      'https://vidlink.pro/movie/550?primaryColor=e50914&autoplay=true&nextbutton=true'
    );
    expect(byId.vidlink.getUrl('tv', 1399, null, 3, 7)).toBe(
      'https://vidlink.pro/tv/1399/3/7?primaryColor=e50914&autoplay=true&nextbutton=true'
    );
    expect(byId['autoembed-wrapper'].getUrl('tv', 1399, null, 1, 4)).toBe(
      'https://autoembed.co/tv/tmdb/1399-1-4'
    );
    expect(byId.multiembed.getUrl('tv', 1399, null, 2, 8)).toBe(
      'https://multiembed.mov/?video_id=1399&tmdb=1&s=2&e=8'
    );
  });

  it('returns available providers based on IMDb requirement', () => {
    const withoutImdb = getAvailableProviders();
    const withImdb = getAvailableProviders('tt0137523');
    expect(withoutImdb).toHaveLength(STREAM_PROVIDERS.filter((p) => !p.reqImdb).length);
    expect(withImdb).toHaveLength(STREAM_PROVIDERS.length);
  });

  it('probes provider client-side with no-cors GET and caches success per origin within TTL', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({ type: 'opaque', status: 0 });
    vi.stubGlobal('fetch', fetchMock);

    const first = await probeProviderClientSide('https://vidlink.pro/movie/550');
    expect(first.ok).toBe(true);
    expect(typeof first.ms).toBe('number');
    expect(first.cached).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://vidlink.pro/movie/550',
      expect.objectContaining({
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        signal: expect.any(AbortSignal),
      })
    );

    const second = await probeProviderClientSide('https://vidlink.pro/tv/1399/1/1');
    expect(second).toMatchObject({ ok: true, cached: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(PROBE_CACHE_TTL_MS + 1);
    const afterExpiry = await probeProviderClientSide('https://vidlink.pro/movie/550');
    expect(afterExpiry.ok).toBe(true);
    expect(afterExpiry.cached).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns unreachable on network error and timeout when request exceeds timeoutMs', async () => {
    vi.useFakeTimers();
    const networkErrFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', networkErrFetch);

    const unreachable = await probeProviderClientSide('https://hexa.su/watch/movie/550');
    expect(unreachable).toMatchObject({ ok: false, reason: 'unreachable' });

    clearProviderProbeCache();

    const hangingFetch = vi.fn((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    });
    vi.stubGlobal('fetch', hangingFetch);

    const probePromise = probeProviderClientSide('https://vidprime.top/movie/550', {
      timeoutMs: 1200,
    });
    await vi.advanceTimersByTimeAsync(1200);
    const timedOut = await probePromise;
    expect(timedOut).toMatchObject({ ok: false, reason: 'timeout' });
  });

  it('distinguishes external abort from timeout and does not cache aborted probes', async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const immediate = await probeProviderClientSide('https://vidlink.pro/movie/550', {
      signal: preAborted.signal,
    });
    expect(immediate).toEqual({ ok: false, ms: 0, reason: 'aborted' });
    expect(fetchMock).not.toHaveBeenCalled();

    const midController = new AbortController();
    const abortableFetch = vi.fn((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    });
    vi.stubGlobal('fetch', abortableFetch);

    const pending = probeProviderClientSide('https://vidnest.pro/movie/550', {
      timeoutMs: 5000,
      signal: midController.signal,
    });
    midController.abort();
    const abortedResult = await pending;
    expect(abortedResult).toMatchObject({ ok: false, reason: 'aborted' });

    const recoveryFetch = vi.fn().mockResolvedValue({ type: 'opaque' });
    vi.stubGlobal('fetch', recoveryFetch);
    const nextProbe = await probeProviderClientSide('https://vidnest.pro/movie/550');
    expect(nextProbe.ok).toBe(true);
    expect(nextProbe.cached).toBeUndefined();
    expect(recoveryFetch).toHaveBeenCalledTimes(1);
  });

  it('handles invalid URLs gracefully without throwing', async () => {
    const result = await probeProviderClientSide('not-a-valid-url');
    expect(result).toEqual({ ok: false, ms: 0, reason: 'unreachable' });
  });

  it('probes all available providers and invokes onResult callback', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ type: 'opaque' });
    vi.stubGlobal('fetch', fetchMock);

    const seen = [];
    const statuses = await probeAllProvidersClientSide({
      type: 'movie',
      id: 550,
      onResult: (provider, result) => seen.push({ name: provider.name, ok: result.ok }),
    });

    expect(Object.keys(statuses)).toHaveLength(STREAM_PROVIDERS.length);
    expect(seen).toHaveLength(STREAM_PROVIDERS.length);
    expect(statuses['Server 1']?.ok).toBe(true);
    expect(statuses['Server 21']?.ok).toBe(true);
  });
});
