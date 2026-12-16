export const requestAppFullscreen = () => {
  try {
    if (
      typeof document !== 'undefined' &&
      !document.fullscreenElement &&
      typeof document.documentElement?.requestFullscreen === 'function'
    ) {
      const promise = document.documentElement.requestFullscreen();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    }
  } catch {
    // Ignore fullscreen permission errors
  }
};

export const exitAppFullscreen = () => {
  try {
    if (
      typeof document !== 'undefined' &&
      document.fullscreenElement &&
      typeof document.exitFullscreen === 'function'
    ) {
      const promise = document.exitFullscreen();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    }
  } catch {
    // Ignore fullscreen exit errors
  }
};
