export const getFullscreenElement = () => {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
};

export const requestAppFullscreen = () => {
  try {
    if (typeof document === 'undefined' || getFullscreenElement()) return;
    const el = document.documentElement;
    if (!el) return;
    if (typeof el.requestFullscreen === 'function') {
      const promise = el.requestFullscreen();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      el.webkitRequestFullscreen();
    }
  } catch {
    // Ignore fullscreen permission errors
  }
};

export const exitAppFullscreen = () => {
  try {
    if (typeof document === 'undefined' || !getFullscreenElement()) return;
    if (typeof document.exitFullscreen === 'function') {
      const promise = document.exitFullscreen();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    } else if (typeof document.webkitExitFullscreen === 'function') {
      document.webkitExitFullscreen();
    }
  } catch {
    // Ignore fullscreen exit errors
  }
};
