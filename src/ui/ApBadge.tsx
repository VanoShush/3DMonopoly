import { useEffect, useRef, useState } from 'react';
import { AP_PER_CYCLE } from '../data/balance';
import { AP_FULL, AP_SHORT, AP_TOOLTIP, apHaveLabel } from './apCopy';

export function ApPill({ ap }: { ap: number }) {
  const empty = ap <= 0;
  return (
    <span
      className={`ap-pill ${empty ? 'is-empty' : ''}`}
      title={AP_TOOLTIP}
      aria-label={`Очки действий: ${apHaveLabel(ap)}`}
    >
      <span>{AP_SHORT}</span>
      <b>{Math.max(0, ap)}</b>
      <small>/{AP_PER_CYCLE}</small>
    </span>
  );
}

export function ApBadge({ ap }: { ap: number }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const empty = ap <= 0;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={`ap-badge-wrap ${open ? 'is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className={`ap-badge ${empty ? 'is-empty' : ''}`}
        title={AP_TOOLTIP}
        aria-label={`Очки действий: ${apHaveLabel(ap)}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="ap-badge__top">
          <span className="ap-badge__label">{AP_SHORT}</span>
          <b>{Math.max(0, ap)}</b>
          <small>/{AP_PER_CYCLE}</small>
        </span>
        <em>{AP_FULL}</em>
      </button>
      {open && (
        <div className="ap-help" role="dialog" aria-label="Очки действий">
          <button
            type="button"
            className="ap-help__close"
            aria-label="Закрыть подсказку"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
          <strong>Очки действий (ОД)</strong>
          <p>{AP_TOOLTIP}</p>
        </div>
      )}
    </div>
  );
}
