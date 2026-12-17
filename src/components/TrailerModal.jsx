import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Film } from 'lucide-react';

const TrailerModal = ({ isOpen, onClose, title, videoKey }) => {
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown, true);
    closeBtnRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="trailer-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="trailer-modal-title"
    >
      <div className="trailer-modal-container glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="trailer-modal-header">
          <div className="trailer-modal-title-group">
            <Film size={18} className="trailer-modal-icon" />
            <h3 id="trailer-modal-title" className="trailer-modal-title">
              {title ? `${title} — Official Trailer` : 'Official Trailer'}
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="trailer-modal-close-btn"
            onClick={onClose}
            aria-label="Close Trailer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="trailer-video-wrapper">
          {videoKey ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&rel=0&modestbranding=1`}
              title={`${title || 'Title'} Official Trailer`}
              allow="accelerometer; autoplay; fullscreen; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="trailer-iframe"
            />
          ) : (
            <div className="trailer-empty-state">
              <Film size={48} className="trailer-empty-icon" />
              <p>No official trailer available for this title.</p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TrailerModal;
