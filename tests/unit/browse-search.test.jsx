import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import App from '../../src/App';
import Banner from '../../src/components/Banner';
import MovieCard from '../../src/components/MovieCard';
import Navbar from '../../src/components/Navbar';
import Explore from '../../src/pages/Explore';
import Search from '../../src/pages/Search';
import Library from '../../src/pages/Library';
import { UserProvider } from '../../src/context/UserContext.jsx';
import { loadUserData, saveUserData } from '../../src/services/storage';
import { clearTMDBCache } from '../../src/services/tmdb';

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
};

describe('Browse, Search, Explore, MovieCard, and Library workflows', () => {
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    localStorage.clear();
    clearTMDBCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
    document.body.style.overflow = '';
    vi.useRealTimers();
    vi.unstubAllEnvs();
    localStorage.clear();
    clearTMDBCache();
  });

  it('renders Home directly without blocking on Profiles wall when localStorage is empty', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            id: 550,
            title: 'Fight Club',
            media_type: 'movie',
            backdrop_path: '/fc-bg.jpg',
            poster_path: '/fc.jpg',
            vote_average: 8.4,
            overview: 'A rule-breaking club.',
          },
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Fight Club' })).toBeInTheDocument();
    expect(screen.queryByText("Who's watching?")).not.toBeInTheDocument();
    expect(screen.getAllByLabelText(/Active profile: Personal/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
  });

  it('MovieCard never renders S1 E1 on movies and renders S# E# only on TV items', () => {
    render(
      <UserProvider>
        <MemoryRouter>
          <MovieCard
            item={{
              id: 550,
              title: 'Fight Club',
              media_type: 'movie',
              season: 1,
              episode: 1,
              vote_average: 8.4,
            }}
            type="movie"
          />
          <MovieCard
            item={{
              id: 1399,
              name: 'Game of Thrones',
              media_type: 'tv',
              season: 2,
              episode: 5,
              vote_average: 8.8,
            }}
            type="tv"
          />
        </MemoryRouter>
      </UserProvider>
    );

    expect(screen.queryByText('S1 E1')).not.toBeInTheDocument();
    expect(screen.getByText('S2 E5')).toBeInTheDocument();

    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', '/play/movie/550');
    expect(links[1]).toHaveAttribute('href', '/play/tv/1399?s=2&e=5');
  });

  it('Explore resets selectedGenre when switching movie -> tv, supports Reset Filters, and shows Retry on failure', async () => {
    let failFirstDiscover = true;
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/genre/movie/list')) {
        return { ok: true, status: 200, json: async () => ({ genres: [{ id: 28, name: 'Action' }] }) };
      }
      if (url.includes('/genre/tv/list')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ genres: [{ id: 10765, name: 'Sci-Fi & Fantasy' }] }),
        };
      }
      if (url.includes('/discover/movie')) {
        if (failFirstDiscover) {
          failFirstDiscover = false;
          return { ok: false, status: 500 };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [{ id: 10, title: 'Action Hero', poster_path: '/a.jpg', vote_average: 7.5 }],
          }),
        };
      }
      if (url.includes('/discover/tv')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [{ id: 20, name: 'Galaxy Quest TV', poster_path: '/b.jpg', vote_average: 8.1 }],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/explore/movie']}>
          <Routes>
            <Route path="/explore/:type" element={<Explore />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    // Error state & Retry recovery
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load titles');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Action Hero')).toBeInTheDocument();

    // Select genre & verify Reset Filters
    const genreSelect = await screen.findByLabelText('Genre');
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Action' })).toBeInTheDocument();
    });
    fireEvent.change(genreSelect, { target: { value: '28' } });
    expect(genreSelect).toHaveValue('28');

    const resetBtns = await screen.findAllByRole('button', { name: 'Reset Filters' });
    fireEvent.click(resetBtns[0]);
    expect(genreSelect).toHaveValue('');

    // Re-select genre then switch to TV Shows -> selectedGenre resets
    fireEvent.change(genreSelect, { target: { value: '28' } });
    expect(genreSelect).toHaveValue('28');

    fireEvent.click(screen.getByRole('link', { name: 'TV Shows' }));
    expect(await screen.findByText('Galaxy Quest TV')).toBeInTheDocument();
    expect(screen.getByLabelText('Genre')).toHaveValue('');
  });

  it('Search renders sentinelRef for discovery chips infinite scroll, filters media types, and clears query', async () => {
    let observerCallback = null;
    const observeMock = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb) {
          observerCallback = cb;
        }
        observe(el) {
          observeMock(el);
        }
        unobserve() {}
        disconnect() {}
      }
    );

    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/trending/all/day') && url.includes('page=1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 3,
            results: [
              { id: 1, title: 'Trend Movie', media_type: 'movie', poster_path: '/m1.jpg', vote_average: 7.8 },
              { id: 2, name: 'Trend Show', media_type: 'tv', poster_path: '/t1.jpg', vote_average: 8.2 },
            ],
          }),
        };
      }
      if (url.includes('/trending/all/day') && url.includes('page=2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 3,
            results: [
              { id: 3, title: 'Page Two Movie', media_type: 'movie', poster_path: '/m2.jpg', vote_average: 7.4 },
            ],
          }),
        };
      }
      if (url.includes('/search/multi')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [
              { id: 603, title: 'The Matrix', media_type: 'movie', poster_path: '/matrix.jpg', vote_average: 8.7 },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/search']}>
          <Routes>
            <Route path="/search" element={<Search />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByText('Trend Movie')).toBeInTheDocument();
    expect(screen.getByText('Trend Show')).toBeInTheDocument();
    expect(observeMock).toHaveBeenCalled();

    // Trigger IntersectionObserver for page 2 of active discovery chip
    await act(async () => {
      observerCallback([{ isIntersecting: true }]);
    });
    expect(await screen.findByText('Page Two Movie')).toBeInTheDocument();

    // Media filter pills
    fireEvent.click(screen.getByRole('button', { name: 'TV Shows' }));
    expect(screen.queryByText('Trend Movie')).not.toBeInTheDocument();
    expect(screen.getByText('Trend Show')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Trend Movie')).toBeInTheDocument();

    // Text search + clear button
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const input = screen.getByLabelText('Search movies, TV shows, actors');
    fireEvent.change(input, { target: { value: 'Matrix' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(await screen.findByText('The Matrix')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(await screen.findByText('Trend Movie')).toBeInTheDocument();
  });

  it('Library manages Continue Watching removal/clear, Watchlist filter/sort/empty state, and Rated & Watched', () => {
    saveUserData({
      profiles: [
        {
          id: 'default',
          name: 'Personal',
          color: '#e50914',
          watchlist: [
            { id: 101, title: 'Zebra Film', media_type: 'movie', vote_average: 6.5 },
            { id: 102, title: 'Alpha Film', media_type: 'movie', vote_average: 9.1 },
            { id: 103, name: 'Beta Series', media_type: 'tv', vote_average: 8.3 },
          ],
          history: {
            201: {
              id: 201,
              title: 'Watched Movie',
              media_type: 'movie',
              season: null,
              episode: null,
              timestamp: Date.now() - 1000,
            },
            202: {
              id: 202,
              title: 'Watched Series',
              media_type: 'tv',
              season: 2,
              episode: 4,
              timestamp: Date.now(),
            },
          },
          ratings: {
            301: {
              id: 301,
              title: 'Rated Classic',
              media_type: 'movie',
              rating: 5,
              timestamp: Date.now(),
            },
          },
        },
      ],
    });

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/library']}>
          <Routes>
            <Route path="/library" element={<Library />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    // Continue Watching: movie has no S1 E1, TV has S2 E4
    expect(screen.getByText('Watched Movie')).toBeInTheDocument();
    expect(screen.getByText('Watched Series')).toBeInTheDocument();
    expect(screen.getByText('S2 E4')).toBeInTheDocument();
    expect(screen.queryByText('S1 E1')).not.toBeInTheDocument();

    // Remove single history item
    fireEvent.click(screen.getByRole('button', { name: 'Remove Watched Movie from Continue Watching' }));
    expect(screen.queryByText('Watched Movie')).not.toBeInTheDocument();

    // Clear History inline confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Clear History' }));
    expect(screen.getByText('Clear all history?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('No watch history yet')).toBeInTheDocument();

    // Watchlist filter & sort
    fireEvent.click(screen.getByRole('button', { name: 'TV Shows' }));
    expect(screen.getByText('Beta Series')).toBeInTheDocument();
    expect(screen.queryByText('Alpha Film')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Movies' }));
    const sortSelect = screen.getByLabelText('Sort watchlist');
    fireEvent.change(sortSelect, { target: { value: 'title' } });
    const movieTitles = screen
      .getAllByRole('link')
      .filter((el) => el.className.includes('library-card-title'))
      .map((el) => el.textContent);
    expect(movieTitles.slice(0, 2)).toEqual(['Alpha Film', 'Zebra Film']);

    // Remove all watchlist items -> empty state
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Alpha Film from My Watchlist' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Zebra Film from My Watchlist' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Beta Series from My Watchlist' }));
    expect(screen.getByText('Your watchlist is empty')).toBeInTheDocument();

    // Rated & Watched section
    expect(screen.getByText('Rated Classic')).toBeInTheDocument();
    expect(screen.getByText('★ 5/5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove rating for Rated Classic' }));
    expect(screen.getByText('No personal ratings yet')).toBeInTheDocument();
  });

  it('BUG-08: Home applies .home-rows-no-banner when Banner returns empty results and preserves loaded rows on hub switch', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/trending/all/day')) {
        return { ok: true, status: 200, json: async () => ({ results: [] }) };
      }
      if (url.includes('/trending/movie/day')) {
        return { ok: false, status: 500 };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: 550,
              title: 'Fight Club',
              media_type: 'movie',
              poster_path: '/fc.jpg',
              backdrop_path: '/fc-bg.jpg',
              vote_average: 8.4,
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findAllByText('Fight Club')).not.toHaveLength(0);
    await waitFor(() => {
      expect(container.querySelector('.home-rows-container')).toHaveClass('home-rows-no-banner');
    });
    expect(screen.queryByText('Unable to load catalog from TMDB')).not.toBeInTheDocument();

    // Switch to Movies hub where only Banner fails -> must NOT falsely show catalog failure alert
    fireEvent.click(screen.getByRole('link', { name: 'Movies' }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/trending/movie/day'))).toBe(true);
    });
    expect(screen.queryByText('Unable to load catalog from TMDB')).not.toBeInTheDocument();
    expect(screen.getAllByText('Fight Club').length).toBeGreaterThan(0);
  });

  it('BUG-08: switching from loaded /movies hub to /tv while TMDB is offline shows Unable to load catalog from TMDB alert and Retry button', async () => {
    let failAllRequests = false;
    const fetchMock = vi.fn(async () => {
      if (failAllRequests) {
        return { ok: false, status: 500 };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: 550,
              title: 'Fight Club',
              media_type: 'movie',
              poster_path: '/fc.jpg',
              backdrop_path: '/fc-bg.jpg',
              vote_average: 8.4,
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/movies']}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Fight Club' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    failAllRequests = true;
    clearTMDBCache();
    fireEvent.click(screen.getByRole('link', { name: 'TV Shows' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unable to load catalog from TMDB');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('BUG-08: Banner pairs trailer modal title with the clicked slide even if carousel advances before getVideos resolves', async () => {
    let resolveVideos;
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/videos')) {
        return new Promise((resolve) => {
          resolveVideos = () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => ({
                results: [{ site: 'YouTube', type: 'Trailer', key: 'slide1-key' }],
              }),
            });
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ results: [] }) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const slides = [
      { id: 101, title: 'Slide One Movie', backdrop_path: '/s1.jpg', media_type: 'movie', vote_average: 8.0 },
      { id: 102, title: 'Slide Two Movie', backdrop_path: '/s2.jpg', media_type: 'movie', vote_average: 7.9 },
    ];

    render(
      <UserProvider>
        <MemoryRouter>
          <Banner fetchFunction={async () => ({ results: slides })} type="movie" />
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Slide One Movie' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Watch trailer for Slide One Movie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next Slide' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Slide Two Movie' })).toBeInTheDocument();

    await act(async () => {
      resolveVideos();
    });

    expect(await screen.findByText('Slide One Movie — Official Trailer')).toBeInTheDocument();
  });

  it('BUG-09: Explore debounces/defers search until submit and locks body scroll + hides closed mobile bottom sheet', async () => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 390,
    });

    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/genre/movie/list')) {
        return { ok: true, status: 200, json: async () => ({ genres: [{ id: 28, name: 'Action' }] }) };
      }
      if (url.includes('/search/multi')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [{ id: 268, title: 'Batman', media_type: 'movie', poster_path: '/bat.jpg', vote_average: 7.8 }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total_pages: 1,
          results: [{ id: 10, title: 'Discover Movie', poster_path: '/d.jpg', vote_average: 7.5 }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/explore/movie']}>
          <Routes>
            <Route path="/explore/:type" element={<Explore />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByText('Discover Movie')).toBeInTheDocument();

    // Closed mobile bottom sheet is portaled to body, inert, and aria-hidden
    const closedSheet = document.body.querySelector('.bottom-sheet');
    expect(closedSheet).toBeInTheDocument();
    expect(closedSheet).toHaveAttribute('aria-hidden', 'true');
    expect(closedSheet).toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('');

    // Opening mobile Filters locks body scroll and exposes dialog; Escape closes and restores
    fireEvent.click(screen.getByRole('button', { name: /Filters/i }));
    expect(closedSheet).toHaveAttribute('aria-hidden', 'false');
    expect(closedSheet).not.toHaveAttribute('inert');
    expect(closedSheet).toHaveAttribute('role', 'dialog');
    expect(closedSheet).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closedSheet).toHaveAttribute('aria-hidden', 'true');
    expect(closedSheet).toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('');

    // Typing into search input does NOT trigger extra TMDB calls until submit
    const callsBeforeTyping = fetchMock.mock.calls.length;
    const searchInput = screen.getByLabelText('Search movies');
    fireEvent.change(searchInput, { target: { value: 'b' } });
    fireEvent.change(searchInput, { target: { value: 'ba' } });
    fireEvent.change(searchInput, { target: { value: 'bat' } });
    expect(fetchMock.mock.calls.length).toBe(callsBeforeTyping);

    fireEvent.submit(searchInput.closest('form'));
    expect(await screen.findByText('Batman')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('/search/multi'))).toHaveLength(1);

    // Backspacing to empty while in search mode does not trigger extra requests or leave search mode
    const callsAfterSubmit = fetchMock.mock.calls.length;
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(fetchMock.mock.calls.length).toBe(callsAfterSubmit);
    expect(screen.getByRole('heading', { level: 1, name: 'Search Results' })).toBeInTheDocument();
  });

  it('BUG-10: Search fetches once per typed query, once per chip click, and clears ?q= when input is emptied', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/search/multi')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [{ id: 603, title: 'The Matrix', media_type: 'movie', poster_path: '/m.jpg', vote_average: 8.7 }],
          }),
        };
      }
      if (url.includes('vote_average.gte=8')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            total_pages: 1,
            results: [{ id: 278, title: 'Shawshank', media_type: 'movie', poster_path: '/s.jpg', vote_average: 8.7 }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          total_pages: 1,
          results: [{ id: 1, title: 'Trend Movie', media_type: 'movie', poster_path: '/t.jpg', vote_average: 7.5 }],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/search']}>
          <Routes>
            <Route
              path="/search"
              element={
                <>
                  <Search />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByText('Trend Movie')).toBeInTheDocument();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    const input = screen.getByLabelText('Search movies, TV shows, actors');
    fireEvent.change(input, { target: { value: 'Matrix' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });

    expect(await screen.findByText('The Matrix')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('/search/multi'))).toHaveLength(1);
    expect(screen.getByTestId('location-search')).toHaveTextContent('?q=Matrix');

    // Backspace input to empty -> clears ?q=Matrix in URL
    fireEvent.change(input, { target: { value: '' } });
    expect(await screen.findByText('Trend Movie')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('');

    // Click discovery chip -> fetches once (not twice)
    const callsBeforeChip = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('vote_average.gte=8')
    ).length;
    fireEvent.click(screen.getByRole('button', { name: /Top Rated 8\+/i }));
    expect(await screen.findByText('Shawshank')).toBeInTheDocument();
    const callsAfterChip = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('vote_average.gte=8')
    ).length;
    expect(callsAfterChip - callsBeforeChip).toBe(1);
  });

  it('BUG-11 (Navbar): shows Searching... immediately during debounce instead of No quick matches found', () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ results: [] }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter>
          <Navbar />
        </MemoryRouter>
      </UserProvider>
    );

    const input = screen.getByLabelText('Search movies and TV shows');
    fireEvent.change(input, { target: { value: 'Matrix' } });

    expect(screen.getByText('Searching...')).toBeInTheDocument();
    expect(screen.queryByText(/No quick matches found/i)).not.toBeInTheDocument();
  });

  it('BUG-12: MovieCard preserves inferred media_type on toggleWatchlist and resets imgFailed when imageUrl changes', () => {
    const { rerender } = render(
      <UserProvider>
        <MemoryRouter>
          <MovieCard
            item={{ id: 4001, name: 'Test Show', poster_path: '/broken.jpg', vote_average: 8.2 }}
            type="tv"
          />
        </MemoryRouter>
      </UserProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add Test Show to My List' }));
    const stored = loadUserData();
    expect(stored.profiles[0].watchlist).toHaveLength(1);
    expect(stored.profiles[0].watchlist[0]).toMatchObject({
      id: 4001,
      media_type: 'tv',
    });

    // Trigger image failure, then rerender with updated poster_path -> img renders again
    const img = screen.getByAltText('Test Show');
    fireEvent.error(img);
    expect(screen.queryByAltText('Test Show')).not.toBeInTheDocument();

    rerender(
      <UserProvider>
        <MemoryRouter>
          <MovieCard
            item={{ id: 4001, name: 'Test Show', poster_path: '/fixed.jpg', vote_average: 8.2 }}
            type="tv"
          />
        </MemoryRouter>
      </UserProvider>
    );
    expect(screen.getByAltText('Test Show')).toHaveAttribute(
      'src',
      'https://image.tmdb.org/t/p/w500/fixed.jpg'
    );
  });
});
