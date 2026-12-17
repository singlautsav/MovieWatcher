import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Share2, Copy, Check, Smartphone } from 'lucide-react';

const ShareModal = ({ isOpen, onClose, title, currentUrl }) => {
  const [copied, setCopied] = useState(false);
  const closeBtnRef = useRef(null);
  const copyTimerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const shareUrl = currentUrl || (typeof window !== 'undefined' ? window.location.href : '');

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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      markCopied();
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      markCopied();
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: title ? `Watch ${title} on MovieWatcher` : 'MovieWatcher',
          text: `Stream ${title || 'movies and TV shows'} in HD for free on MovieWatcher!`,
          url: shareUrl,
        });
      } catch {
        // User cancelled or share failed
      }
    } else {
      handleCopy();
    }
  };

  // Free, high-speed, zero-cost QR code image
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
    shareUrl
  )}&bgcolor=0e1320&color=ffffff&qzone=2`;

  return createPortal(
    <div
      className="trailer-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="share-modal-card glass-panel" onClick={(e) => e.stopPropagation()}>
        <div className="share-modal-header">
          <div className="share-modal-title-group">
            <Share2 size={18} className="share-modal-icon" />
            <h3 id="share-modal-title" className="share-modal-title">
              Share &amp; Play on Mobile
            </h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="trailer-modal-close-btn"
            onClick={onClose}
            aria-label="Close Share Modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="share-modal-body">
          {/* QR Code Section */}
          <div className="share-qr-container">
            <div className="share-qr-frame">
              <img
                src={qrCodeUrl}
                alt="Scan QR code to watch on mobile"
                className="share-qr-image"
                loading="eager"
              />
            </div>
            <div className="share-qr-caption">
              <Smartphone size={16} />
              <span>Scan with your phone camera to watch instantly</span>
            </div>
          </div>

          {/* Copy Link Section */}
          <div className="share-link-section">
            <label htmlFor="share-link-input" className="share-link-label">
              Direct Stream Link
            </label>
            <div className="share-link-box">
              <input
                id="share-link-input"
                type="text"
                readOnly
                value={shareUrl}
                className="share-link-input"
                onClick={(e) => e.target.select()}
              />
              <button
                type="button"
                className={`share-copy-btn ${copied ? 'copied' : ''}`}
                onClick={handleCopy}
                aria-label={copied ? 'Link copied' : 'Copy direct stream link'}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Native Web Share API if supported */}
          {typeof navigator !== 'undefined' && navigator.share && (
            <button type="button" className="share-native-btn" onClick={handleNativeShare}>
              <Share2 size={16} />
              <span>Share via Apps...</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ShareModal;
