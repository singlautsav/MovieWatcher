import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RotateCcw, Bookmark, Radio, Compass } from 'lucide-react';
import Banner from '../components/Banner';
import Row from '../components/Row';
import { useUser } from '../context/userContext';
import {
  hasTMDBCredentials,
  getTrending,
  getTopRated,
  getActionMovies,
  getComedyMovies,
  getHorrorMovies,
  getNetworkContent,
  getBollywoodHits,
  getHollywoodBlockbusters,
  getRomanceMovies,
  getDocumentaries,
  getSciFiMovies,
  getCrimeMovies,
  getFamilyMovies,
  getAnimationMovies,
  getAnime,
  getKDramas,
  getSciFiTV,
  getRealityTV,
  getCrimeTV,
} from '../services/tmdb';
import { generateRecommendations } from '../services/recommendations';

// Module-level stable fetcher functions so Row/Banner never re-fetch on state updates
const fetchBannerMovie = () => getTrending('movie', 'day');
const fetchBannerTv = () => getTrending('tv', 'day');
const fetchBannerAll = () => getTrending('all', 'day');

const fetchTrendingMovies = () => getTrending('movie', 'week');
const fetchTopRatedMovies = () => getTopRated('movie');
const fetchTrendingTv = () => getTrending('tv', 'week');

const fetchNetflixOriginals = () => getNetworkContent(213, 'tv');
const fetchAmazonOriginals = () => getNetworkContent(1024, 'tv');
const fetchHboMax = () => getNetworkContent(49, 'tv');
const fetchAppleTv = () => getNetworkContent(3186, 'tv');
const fetchDisneyPlus = () => getNetworkContent(2739, 'tv');

const HUB_FILTER_LINKS = [
  { to: '/', label: 'All' },
  { to: '/movies', label: 'Movies' },
  { to: '/tv', label: 'TV Shows' },
  { to: '/explore/movie', label: 'Explore Movies' },
  { to: '/explore/tv', label: 'Explore TV' },
  { to: '/library', label: 'My List' },
];

const Home = () => {
  const location = useLocation();
  const { activeProfile, removeFromHistory, toggleWatchlist } = useUser();
  const [recommendations, setRecommendations] = useState({ movies: [], tv: [] });
  const [retryCount, setRetryCount] = useState(0);
  const [fetchStats, setFetchStats] = useState({ success: 0, error: 0 });
  const [bannerOk, setBannerOk] = useState(true);

  const historyList = useMemo(() => {
    if (!activeProfile?.history) return [];
    return Object.values(activeProfile.history).sort(
      (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
    );
  }, [activeProfile]);

  let mode = 'all';
  if (location.pathname === '/movies') mode = 'movie';
  if (location.pathname === '/tv') mode = 'tv';

  const credentialsPresent = hasTMDBCredentials();

  useEffect(() => {
    setFetchStats({ success: 0, error: 0 });
    setBannerOk(true);
  }, [mode, retryCount]);

  useEffect(() => {
    let cancelled = false;
    const fetchRecs = async () => {
      if (!credentialsPresent) {
        setRecommendations({ movies: [], tv: [] });
        return;
      }
      try {
        const recs = await generateRecommendations(activeProfile);
        if (!cancelled) {
          setRecommendations(recs || { movies: [], tv: [] });
        }
      } catch {
        if (!cancelled) {
          setRecommendations({ movies: [], tv: [] });
        }
      }
    };
    fetchRecs();
    return () => {
      cancelled = true;
    };
  }, [activeProfile, credentialsPresent, retryCount]);

  const handleRowStatusChange = useCallback((ok) => {
    setFetchStats((prev) => ({
      success: prev.success + (ok ? 1 : 0),
      error: prev.error + (ok ? 0 : 1),
    }));
  }, []);

  const handleBannerStatusChange = useCallback((ok) => {
    setBannerOk(ok);
    setFetchStats((prev) => ({
      success: prev.success + (ok ? 1 : 0),
      error: prev.error + (ok ? 0 : 1),
    }));
  }, []);

  const handleRetry = () => {
    setFetchStats({ success: 0, error: 0 });
    setBannerOk(true);
    setRetryCount((c) => c + 1);
  };

  const handleRemoveHistory = useCallback(
    (item) => removeFromHistory(item.id),
    [removeFromHistory]
  );

  const handleToggleWatchlist = useCallback(
    (item) => toggleWatchlist(item),
    [toggleWatchlist]
  );

  const bannerFetcher =
    mode === 'movie'
      ? fetchBannerMovie
      : mode === 'tv'
        ? fetchBannerTv
        : fetchBannerAll;

  const showTMDBError =
    !credentialsPresent || (fetchStats.error > 0 && fetchStats.success === 0);

  return (
    <div className="home-dashboard page-enter">
      {/* Banner */}
      <Banner
        fetchFunction={bannerFetcher}
        type={mode === 'tv' ? 'tv' : 'movie'}
        refreshToken={retryCount}
        suppressError
        onStatusChange={handleBannerStatusChange}
      />

      <div
        className={`home-rows-container ${!bannerOk || !credentialsPresent ? 'home-rows-no-banner' : ''}`}
      >
        {/* Quick Hub & Explore Filter Pill Strip */}
        <nav className="hub-filter-strip" aria-label="Browse hubs">
          {HUB_FILTER_LINKS.map((link) => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`hub-filter-pill ${active ? 'active' : ''}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Glassmorphic Error / Retry Banner on TMDB Failure or Missing Credentials */}
        {showTMDBError && (
          <div className="home-error-banner glass-panel" role="alert">
            <div className="home-error-content">
              <h2>
                {!credentialsPresent
                  ? 'TMDB API credentials not configured'
                  : 'Unable to load catalog from TMDB'}
              </h2>
              <p>
                {!credentialsPresent
                  ? 'Add VITE_TMDB_API_KEY or VITE_TMDB_READ_ACCESS_TOKEN to browse the movie and TV catalog, or open your local Library & Live TV.'
                  : 'Check your connection and retry loading trending movies and series.'}
              </p>
            </div>
            <div className="home-error-actions">
              <button type="button" className="btn" onClick={handleRetry}>
                <RotateCcw size={16} />
                <span>Retry</span>
              </button>
              <Link to="/library" className="home-error-secondary">
                <Bookmark size={16} />
                <span>My List</span>
              </Link>
              <Link to="/live" className="home-error-secondary">
                <Radio size={16} />
                <span>Live TV</span>
              </Link>
              <Link to="/explore/movie" className="home-error-secondary">
                <Compass size={16} />
                <span>Explore</span>
              </Link>
            </div>
          </div>
        )}

        {/* User Specific Rows (Only on 'all' hub) */}
        {mode === 'all' && historyList.length > 0 && (
          <Row
            title="Continue Watching"
            dataList={historyList}
            onRemove={handleRemoveHistory}
            showProgress
            headerAction={
              <Link to="/library" className="see-all-link manage-list-link">
                Manage in My List →
              </Link>
            }
          />
        )}
        {mode === 'all' && activeProfile?.watchlist?.length > 0 && (
          <Row
            title="My List"
            dataList={activeProfile.watchlist}
            onRemove={handleToggleWatchlist}
            headerAction={
              <Link to="/library" className="see-all-link manage-list-link">
                Manage in My List →
              </Link>
            }
          />
        )}

        {/* Movies Hub */}
        {(mode === 'all' || mode === 'movie') && (
          <>
            {recommendations.movies.length > 0 && (
              <Row title="Movies You'd Love" dataList={recommendations.movies} type="movie" />
            )}
            <Row
              title="Trending Movies"
              fetchFunction={fetchTrendingMovies}
              endpoint="/trending/movie/week"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Top Rated Movies"
              fetchFunction={fetchTopRatedMovies}
              endpoint="/movie/top_rated"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Bollywood Hits"
              fetchFunction={getBollywoodHits}
              endpoint="/discover/movie?with_original_language=hi&sort_by=popularity.desc"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Hollywood Blockbusters"
              fetchFunction={getHollywoodBlockbusters}
              endpoint="/discover/movie?with_original_language=en&sort_by=popularity.desc"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Action Thrillers"
              fetchFunction={getActionMovies}
              endpoint="/discover/movie?with_genres=28"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Sci-Fi & Fantasy"
              fetchFunction={getSciFiMovies}
              endpoint="/discover/movie?with_genres=878"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Comedies"
              fetchFunction={getComedyMovies}
              endpoint="/discover/movie?with_genres=35"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Romance"
              fetchFunction={getRomanceMovies}
              endpoint="/discover/movie?with_genres=10749"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Crime Thrillers"
              fetchFunction={getCrimeMovies}
              endpoint="/discover/movie?with_genres=80"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Horror Flicks"
              fetchFunction={getHorrorMovies}
              endpoint="/discover/movie?with_genres=27"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Family Friendly"
              fetchFunction={getFamilyMovies}
              endpoint="/discover/movie?with_genres=10751"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Animation"
              fetchFunction={getAnimationMovies}
              endpoint="/discover/movie?with_genres=16"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Documentaries"
              fetchFunction={getDocumentaries}
              endpoint="/discover/movie?with_genres=99"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
          </>
        )}

        {/* TV Shows Hub */}
        {(mode === 'all' || mode === 'tv') && (
          <>
            {recommendations.tv.length > 0 && (
              <Row title="TV Shows You'll Love" dataList={recommendations.tv} type="tv" />
            )}
            <Row
              title="Trending TV Shows"
              fetchFunction={fetchTrendingTv}
              endpoint="/trending/tv/week"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="NETFLIX ORIGINALS"
              fetchFunction={fetchNetflixOriginals}
              endpoint="/discover/tv?with_networks=213&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="AMAZON PRIME"
              fetchFunction={fetchAmazonOriginals}
              endpoint="/discover/tv?with_networks=1024&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="HBO MAX"
              fetchFunction={fetchHboMax}
              endpoint="/discover/tv?with_networks=49&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="APPLE TV+"
              fetchFunction={fetchAppleTv}
              endpoint="/discover/tv?with_networks=3186&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="DISNEY+"
              fetchFunction={fetchDisneyPlus}
              endpoint="/discover/tv?with_networks=2739&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Sci-Fi & Fantasy TV"
              fetchFunction={getSciFiTV}
              endpoint="/discover/tv?with_genres=10765"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Anime Collection"
              fetchFunction={getAnime}
              endpoint="/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="K-Dramas"
              fetchFunction={getKDramas}
              endpoint="/discover/tv?with_original_language=ko&sort_by=popularity.desc"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Crime TV"
              fetchFunction={getCrimeTV}
              endpoint="/discover/tv?with_genres=80"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
            <Row
              title="Reality TV"
              fetchFunction={getRealityTV}
              endpoint="/discover/tv?with_genres=10764"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleRowStatusChange}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Home;
