import { useGame } from '../store/gameStore';

export function Toasts() {
  const toasts = useGame((state) => state.toasts);
  const cutscene = useGame((state) => state.cutscene);
  if (cutscene) return null;
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div className={`toast toast--${toast.tone}`} key={toast.id}>
          <span className="toast__dot" />
          <span>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
