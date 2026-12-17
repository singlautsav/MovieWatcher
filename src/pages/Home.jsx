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
  getFreshOTTReleases,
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
import { enrichAndFilterWatchable } from '../services/availability';
import {
  generateMoodRecommendations,
  generateRecommendations,
} from '../services/recommendations';

const fetchTopRatedMovies = () => getTopRated('movie');
const fetchNetflixOriginals = () => getNetworkContent(213, 'tv');
const fetchAmazonOriginals = () => getNetworkContent(1024, 'tv');
const fetchHboMax = () => getNetworkContent(49, 'tv');
const fetchAppleTv = () => getNetworkContent(3186, 'tv');
const fetchDisneyPlus = () => getNetworkContent(2739, 'tv');

const filterRowPayload = async (data, { fallbackType, region }) => {
  if (!data) return null;
  const raw = Array.isArray(data.results) ? data.results : [];
  const verified = await enrichAndFilterWatchable(raw, {
    fallbackType,
    region,
    ottOnly: true,
  });
  return { ...data, results: verified };
};

const Home = () => {
  const location = useLocation();
  const {
    activeProfile,
    removeFromHistory,
    toggleWatchlist,
    dismissRecommendation,
    watchRegion,
  } = useUser();

  const [recommendations, setRecommendations] = useState({ movies: [], tv: [] });
  const [starterPicks, setStarterPicks] = useState([]);
  const [retryCount, setRetryCount] = useState(0);
  const [movieStats, setMovieStats] = useState({ success: 0, error: 0 });
  const [tvStats, setTvStats] = useState({ success: 0, error: 0 });
  const [bannerStatus, setBannerStatus] = useState(null);
  const [bannerOk, setBannerOk] = useState(true);
  const [bannerVisible, setBannerVisible] = useState(true);

  const historyList = useMemo(() => {
    if (!activeProfile?.history) return [];
    return Object.values(activeProfile.history)
      .filter(
        (item) =>
          item &&
          item.id &&
          !item.completed &&
          !(item.media_type === 'movie' && item.watchProgress >= 0.9)
      )
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [activeProfile]);

  let mode = 'all';
  if (location.pathname === '/movies') mode = 'movie';
  if (location.pathname === '/tv') mode = 'tv';

  const credentialsPresent = hasTMDBCredentials();

  useEffect(() => {
    setMovieStats({ success: 0, error: 0 });
    setTvStats({ success: 0, error: 0 });
  }, [retryCount, watchRegion]);

  useEffect(() => {
    if (mode === 'tv') {
      setMovieStats({ success: 0, error: 0 });
    } else if (mode === 'movie') {
      setTvStats({ success: 0, error: 0 });
    }
  }, [mode]);

  useEffect(() => {
    setBannerStatus(null);
    setBannerOk(true);
    setBannerVisible(true);
  }, [mode, retryCount, watchRegion]);

  useEffect(() => {
    let cancelled = false;
    const fetchRecs = async () => {
      if (!credentialsPresent) {
        setRecommendations({ movies: [], tv: [] });
        setStarterPicks([]);
        return;
      }
      try {
        const recs = await generateRecommendations(activeProfile, {
          ottOnly: true,
          region: watchRegion,
        });
        if (cancelled) return;
        const nextRecs = recs || { movies: [], tv: [] };
        setRecommendations(nextRecs);

        if (nextRecs.movies.length === 0 && nextRecs.tv.length === 0) {
          const picks = await generateMoodRecommendations('tonight', activeProfile, {
            mediaType: mode === 'tv' ? 'tv' : 'movie',
            region: watchRegion,
            ottOnly: true,
          });
          if (!cancelled) {
            setStarterPicks(Array.isArray(picks) ? picks : []);
          }
        } else {
          setStarterPicks([]);
        }
      } catch {
        if (!cancelled) {
          setRecommendations({ movies: [], tv: [] });
          setStarterPicks([]);
        }
      }
    };
    fetchRecs();
    return () => {
      cancelled = true;
    };
  }, [activeProfile, credentialsPresent, retryCount, watchRegion, mode]);

  const fetchBanner = useCallback(async () => {
    const target = mode === 'movie' ? 'movie' : mode === 'tv' ? 'tv' : 'all';
    const data = await getTrending(target, 'day');
    return filterRowPayload(data, {
      fallbackType: mode === 'tv' ? 'tv' : 'movie',
      region: watchRegion,
    });
  }, [mode, watchRegion]);

  const fetchTrendingMovies = useCallback(async () => {
    const data = await getTrending('movie', 'week');
    return filterRowPayload(data, {
      fallbackType: 'movie',
      region: watchRegion,
    });
  }, [watchRegion]);

  const fetchTrendingTv = useCallback(async () => {
    const data = await getTrending('tv', 'week');
    return filterRowPayload(data, {
      fallbackType: 'tv',
      region: watchRegion,
    });
  }, [watchRegion]);

  const fetchFreshOttMovies = useCallback(
    () => getFreshOTTReleases('movie', 1, watchRegion),
    [watchRegion]
  );

  const fetchBollywoodOtt = useCallback(async () => {
    const data = await getBollywoodHits();
    return filterRowPayload(data, {
      fallbackType: 'movie',
      region: watchRegion,
    });
  }, [watchRegion]);

  const fetchHollywoodOtt = useCallback(
    () => getHollywoodBlockbusters(watchRegion),
    [watchRegion]
  );

  const handleMovieRowStatusChange = useCallback((ok) => {
    setMovieStats((prev) => ({
      success: prev.success + (ok ? 1 : 0),
      error: prev.error + (ok ? 0 : 1),
    }));
  }, []);

  const handleTvRowStatusChange = useCallback((ok) => {
    setTvStats((prev) => ({
      success: prev.success + (ok ? 1 : 0),
      error: prev.error + (ok ? 0 : 1),
    }));
  }, []);

  const handleBannerStatusChange = useCallback((ok) => {
    setBannerOk(ok);
    setBannerStatus(ok ? 'ok' : 'error');
  }, []);

  const handleBannerVisibilityChange = useCallback((visible) => {
    setBannerVisible(visible);
  }, []);

  const handleRetry = () => {
    setMovieStats({ success: 0, error: 0 });
    setTvStats({ success: 0, error: 0 });
    setBannerStatus(null);
    setBannerOk(true);
    setBannerVisible(true);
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

  const handleDismissRecommendation = useCallback(
    (item) => dismissRecommendation(item),
    [dismissRecommendation]
  );

  const visibleSuccess =
    (bannerStatus === 'ok' ? 1 : 0) +
    (mode !== 'tv' ? movieStats.success : 0) +
    (mode !== 'movie' ? tvStats.success : 0);
  const visibleError =
    (bannerStatus === 'error' ? 1 : 0) +
    (mode !== 'tv' ? movieStats.error : 0) +
    (mode !== 'movie' ? tvStats.error : 0);
  const showTMDBError =
    !credentialsPresent || (visibleError > 0 && visibleSuccess === 0);

  return (
    <div className="home-dashboard page-enter">
      {/* Banner */}
      <Banner
        fetchFunction={fetchBanner}
        type={mode === 'tv' ? 'tv' : 'movie'}
        refreshToken={retryCount}
        suppressError
        onStatusChange={handleBannerStatusChange}
        onVisibilityChange={handleBannerVisibilityChange}
      />

      <div
        className={`home-rows-container ${!bannerOk || !bannerVisible || !credentialsPresent ? 'home-rows-no-banner' : ''}`}
      >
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

        {/* Personalized Recommendations (or Cold-Start Watchable Picks) */}
        {(mode === 'all' || mode === 'movie') && recommendations.movies.length > 0 && (
          <Row
            title="Movies You'd Love"
            dataList={recommendations.movies}
            type="movie"
            onRemove={handleDismissRecommendation}
          />
        )}
        {(mode === 'all' || mode === 'tv') && recommendations.tv.length > 0 && (
          <Row
            title="TV Shows You'll Love"
            dataList={recommendations.tv}
            type="tv"
            onRemove={handleDismissRecommendation}
          />
        )}
        {recommendations.movies.length === 0 &&
          recommendations.tv.length === 0 &&
          starterPicks.length > 0 && (
            <Row
              title="Top Picks to Watch Now"
              dataList={starterPicks}
              type={mode === 'tv' ? 'tv' : 'movie'}
            />
          )}

        {/* Movies Hub */}
        {(mode === 'all' || mode === 'movie') && (
          <>
            <Row
              title="Fresh on OTT"
              fetchFunction={fetchFreshOttMovies}
              endpoint="/discover/movie?with_release_type=4|5&sort_by=primary_release_date.desc&vote_count.gte=20"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Trending Movies"
              fetchFunction={fetchTrendingMovies}
              endpoint="/trending/movie/week"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Top Rated Movies"
              fetchFunction={fetchTopRatedMovies}
              endpoint="/movie/top_rated"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Bollywood Hits"
              fetchFunction={fetchBollywoodOtt}
              endpoint="/discover/movie?with_original_language=hi&sort_by=popularity.desc"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Hollywood Blockbusters"
              fetchFunction={fetchHollywoodOtt}
              endpoint="/discover/movie?with_original_language=en&with_release_type=4|5&sort_by=popularity.desc"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Action Thrillers"
              fetchFunction={getActionMovies}
              endpoint="/discover/movie?with_genres=28&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Sci-Fi & Fantasy"
              fetchFunction={getSciFiMovies}
              endpoint="/discover/movie?with_genres=878&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Comedies"
              fetchFunction={getComedyMovies}
              endpoint="/discover/movie?with_genres=35&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Romance"
              fetchFunction={getRomanceMovies}
              endpoint="/discover/movie?with_genres=10749&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Crime Thrillers"
              fetchFunction={getCrimeMovies}
              endpoint="/discover/movie?with_genres=80&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Horror Flicks"
              fetchFunction={getHorrorMovies}
              endpoint="/discover/movie?with_genres=27&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Family Friendly"
              fetchFunction={getFamilyMovies}
              endpoint="/discover/movie?with_genres=10751&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Animation"
              fetchFunction={getAnimationMovies}
              endpoint="/discover/movie?with_genres=16&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
            <Row
              title="Documentaries"
              fetchFunction={getDocumentaries}
              endpoint="/discover/movie?with_genres=99&with_release_type=4|5"
              type="movie"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleMovieRowStatusChange}
            />
          </>
        )}

        {/* TV Shows Hub */}
        {(mode === 'all' || mode === 'tv') && (
          <>
            <Row
              title="Trending TV Shows"
              fetchFunction={fetchTrendingTv}
              endpoint="/trending/tv/week"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="NETFLIX ORIGINALS"
              fetchFunction={fetchNetflixOriginals}
              endpoint="/discover/tv?with_networks=213&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="AMAZON PRIME"
              fetchFunction={fetchAmazonOriginals}
              endpoint="/discover/tv?with_networks=1024&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="HBO MAX"
              fetchFunction={fetchHboMax}
              endpoint="/discover/tv?with_networks=49&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="APPLE TV+"
              fetchFunction={fetchAppleTv}
              endpoint="/discover/tv?with_networks=3186&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="DISNEY+"
              fetchFunction={fetchDisneyPlus}
              endpoint="/discover/tv?with_networks=2739&sort_by=popularity.desc"
              isLargeRow
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="Sci-Fi & Fantasy TV"
              fetchFunction={getSciFiTV}
              endpoint="/discover/tv?with_genres=10765"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="Anime Collection"
              fetchFunction={getAnime}
              endpoint="/discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="K-Dramas"
              fetchFunction={getKDramas}
              endpoint="/discover/tv?with_original_language=ko&sort_by=popularity.desc"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="Crime TV"
              fetchFunction={getCrimeTV}
              endpoint="/discover/tv?with_genres=80"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
            <Row
              title="Reality TV"
              fetchFunction={getRealityTV}
              endpoint="/discover/tv?with_genres=10764"
              type="tv"
              refreshToken={retryCount}
              suppressError
              onStatusChange={handleTvRowStatusChange}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Home;
