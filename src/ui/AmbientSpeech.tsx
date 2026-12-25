import { useEffect } from 'react';
import { useGame } from '../store/gameStore';

const SPEECH_MS = 4500;

export function AmbientSpeech() {
  const speech = useGame((state) => state.ambientSpeech);
  const screen = useGame((state) => state.screen);
  const overlay = useGame((state) => state.overlay);
  const dismiss = useGame((state) => state.dismissAmbientSpeech);

  useEffect(() => {
    if (!speech) return;
    const timer = window.setTimeout(() => dismiss(), SPEECH_MS);
    return () => window.clearTimeout(timer);
  }, [speech, dismiss]);

  if (!speech || screen !== 'game' || overlay !== null) return null;

  return (
    <div className="ambient-speech" role="status" aria-live="polite">
      <span className="ambient-speech__avatar" aria-hidden="true">
        {speech.speaker.slice(0, 1)}
      </span>
      <div className="ambient-speech__body">
        <span className="ambient-speech__name">{speech.speaker}</span>
        <p className="ambient-speech__text">{speech.text}</p>
      </div>
      <span className="ambient-speech__hint">
        <span className="key-cap">E</span>
        ещё
      </span>
    </div>
  );
}
