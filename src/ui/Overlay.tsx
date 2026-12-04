import type { ReactNode } from 'react';
import { useGame } from '../store/gameStore';

interface OverlayProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  dismissable?: boolean;
  className?: string;
}

export function Overlay({
  title,
  subtitle,
  children,
  footer,
  wide = false,
  dismissable = true,
  className = '',
}: OverlayProps) {
  const closeOverlay = useGame((state) => state.closeOverlay);
  return (
    <div
      className="overlay-backdrop"
      onMouseDown={(event) => {
        if (dismissable && event.target === event.currentTarget) closeOverlay();
      }}
    >
      <section
        className={`overlay-panel ${wide ? 'overlay-panel--wide' : ''} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="overlay-header">
          <div>
            <p className="eyebrow">Тихие Ключи</p>
            <h2>{title}</h2>
            {subtitle && <p className="overlay-subtitle">{subtitle}</p>}
          </div>
          {dismissable && (
            <button
              type="button"
              className="icon-button"
              onClick={closeOverlay}
              aria-label="Закрыть"
            >
              ×
            </button>
          )}
        </header>
        <div className="overlay-body">{children}</div>
        {footer && <footer className="overlay-footer">{footer}</footer>}
      </section>
    </div>
  );
}
