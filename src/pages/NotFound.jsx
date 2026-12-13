import { Link } from 'react-router-dom';
import { Home, Compass, Search, Film } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="not-found-page page-enter">
      <div className="not-found-card glass-panel">
        <div className="not-found-icon">
          <Film size={44} />
        </div>
        <span className="not-found-code">404</span>
        <h1>Page Not Found</h1>
        <p>
          The page or title you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="not-found-actions">
          <Link to="/" className="btn">
            <Home size={17} />
            <span>Back to Home</span>
          </Link>
          <Link to="/explore/movie" className="not-found-secondary-btn">
            <Compass size={17} />
            <span>Explore Catalog</span>
          </Link>
          <Link to="/search" className="not-found-secondary-btn">
            <Search size={17} />
            <span>Search</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
