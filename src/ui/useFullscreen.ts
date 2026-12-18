import { useCallback, useEffect, useState } from 'preact/hooks';
import { isNativePlatform } from '../engine/native/androidBridge';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen =
    !isNativePlatform() &&
    typeof document !== 'undefined' &&
    Boolean(document.documentElement?.requestFullscreen) &&
    document.fullscreenEnabled !== false;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!canFullscreen) return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {
        // Gracefully ignore blocked fullscreen prompts
      });
    } else {
      void document.exitFullscreen().catch(() => {
        // Ignore
      });
    }
  }, [canFullscreen]);

  return { isFullscreen, canFullscreen, toggleFullscreen };
}
