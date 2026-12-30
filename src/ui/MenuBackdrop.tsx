import { useEffect, useRef, useState } from 'react';

interface MenuSceneHandle {
  dispose: () => void;
}

export function MenuBackdrop() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let cancelled = false;
    let scene: MenuSceneHandle | null = null;
    void (async () => {
      try {
        const [{ loadWorldAssets }, { MenuScene }] = await Promise.all([
          import('../game/assets/worldAssets'),
          import('../game/menu/MenuScene'),
        ]);
        const assets = await loadWorldAssets();
        if (cancelled) return;
        scene = new MenuScene(container, assets);
        requestAnimationFrame(() => {
          if (!cancelled) setLive(true);
        });
      } catch {
        // Нет WebGL или сцена не собралась — остаётся CSS-арт подложки.
        scene?.dispose();
        scene = null;
      }
    })();

    return () => {
      cancelled = true;
      scene?.dispose();
      scene = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`menu-backdrop ${live ? 'is-live' : ''}`}
      aria-hidden="true"
    />
  );
}
