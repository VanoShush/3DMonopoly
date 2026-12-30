import { useEffect, useState } from 'react';
import {
  CUTSCENE_FADE,
  cutsceneCopy,
  cutsceneDuration,
} from '../data/cutscenes';
import type { CutsceneState } from '../data/types';
import { useGame } from '../store/gameStore';

export function CutsceneOverlay({ cutscene }: { cutscene: CutsceneState }) {
  const finishCutscene = useGame((state) => state.finishCutscene);
  const copy = cutsceneCopy(cutscene);
  const duration = cutsceneDuration(cutscene.kind);
  const [shaded, setShaded] = useState(true);

  useEffect(() => {
    setShaded(true);
    const reveal = window.setTimeout(
      () => setShaded(false),
      CUTSCENE_FADE * 1000,
    );
    const cover = window.setTimeout(
      () => setShaded(true),
      Math.max(CUTSCENE_FADE, duration - CUTSCENE_FADE) * 1000,
    );
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(cover);
    };
  }, [cutscene.id, duration]);

  return (
    <div
      className={`cutscene-overlay cutscene-overlay--${cutscene.kind}`}
      data-cutscene={cutscene.kind}
      data-place={cutscene.place}
      onMouseDown={(event) => {
        event.preventDefault();
        finishCutscene();
      }}
    >
      <div className="cutscene-bars" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="cutscene-caption">
        <span className="eyebrow">
          {cutscene.kind === 'eat' ? 'Перерыв на еду' : 'Отдых'}
        </span>
        <strong>{copy.title}</strong>
        <span>{copy.reward}</span>
      </div>
      <button
        type="button"
        className="cutscene-skip"
        onMouseDown={(event) => {
          event.stopPropagation();
          event.preventDefault();
          finishCutscene();
        }}
      >
        Пропустить <kbd>Esc</kbd>
      </button>
      <div
        className={`cutscene-black ${shaded ? 'is-on' : ''}`}
        aria-hidden="true"
      />
    </div>
  );
}
