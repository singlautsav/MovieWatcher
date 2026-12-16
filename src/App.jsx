import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { UserProvider } from './context/UserContext.jsx';
import Navbar from './components/Navbar';
import Home from './pages/Home';

const Explore = lazy(() => import('./pages/Explore'));
const Player = lazy(() => import('./pages/Player'));
const LiveTV = lazy(() => import('./pages/LiveTV'));
const Search = lazy(() => import('./pages/Search'));
const Grid = lazy(() => import('./pages/Grid'));
const Library = lazy(() => import('./pages/Library'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Profiles = lazy(() => import('./pages/Profiles'));
const NotFound = lazy(() => import('./pages/NotFound'));

const AppContent = () => {
  return (
    <>
      <Navbar />
      <Suspense fallback={<div className="loading-spinner" style={{ margin: '6rem auto' }} />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/movies" element={<Home />} />
          <Route path="/tv" element={<Home />} />
          <Route path="/explore/:type" element={<Explore />} />
          <Route path="/search" element={<Search />} />
          <Route path="/grid" element={<Grid />} />
          <Route path="/library" element={<Library />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/play/:type/:id" element={<Player />} />
          <Route path="/live" element={<LiveTV />} />
          <Route path="/profiles" element={<Profiles />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <footer
        style={{
          textAlign: 'center',
          padding: '2rem 1rem',
          color: 'var(--text-muted)',
          fontSize: '0.85rem',
          letterSpacing: '1px',
        }}
      >
        Made with ❤️ for S
      </footer>
    </>
  );
};

function App() {
  return (
    <div className="app">
      <UserProvider>
        <AppContent />
      </UserProvider>
    </div>
  );
}

export default App;
