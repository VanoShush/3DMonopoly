import { useEffect, useRef, useState } from 'react';
import { loadWorldAssets } from './assets/worldAssets';
import { Game } from './Game';

export function GameCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let game: Game | null = null;
    setLoading(true);
    void loadWorldAssets().then((assets) => {
      if (cancelled) return;
      game = new Game(container, assets);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      game?.dispose();
    };
  }, []);

  return (
    <div className="game-canvas" ref={containerRef}>
      {loading && (
        <div className="game-loading" role="status">
          <div className="game-loading__card">
            <span className="game-loading__spinner" aria-hidden="true" />
            <b>Загрузка долины…</b>
            <span>Собираем траву, деревья и крыши</span>
          </div>
        </div>
      )}
    </div>
  );
}
