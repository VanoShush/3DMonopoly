import { useEffect, useState } from 'react';
import { cutsceneCopy } from '../data/cutscenes';
import type { CutsceneState } from '../data/types';
import { useGame } from '../store/gameStore';

type CutscenePhase = 'fade-in' | 'scene' | 'fade-out';

export function CutsceneOverlay({ cutscene }: { cutscene: CutsceneState }) {
  const finishCutscene = useGame((state) => state.finishCutscene);
  const copy = cutsceneCopy(cutscene);
  const [shaded, setShaded] = useState(true);

  useEffect(() => {
    setShaded(true);
    const onPhase = (event: Event) => {
      const detail = (
        event as CustomEvent<{ id: number; phase: CutscenePhase }>
      ).detail;
      if (!detail || detail.id !== cutscene.id) return;
      if (detail.phase === 'scene') setShaded(false);
      else if (detail.phase === 'fade-out') setShaded(true);
    };
    window.addEventListener('valley:cutscene-phase', onPhase);
    return () => {
      window.removeEventListener('valley:cutscene-phase', onPhase);
    };
  }, [cutscene.id]);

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
        }}
        onClick={(event) => {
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
