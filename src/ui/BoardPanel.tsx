import { useState } from 'react';
import { BUSINESS_DEFS } from '../data/balance';
import { BOARD_BY_ID, BOARD_LIST } from '../data/boards';
import { PLOT_BY_ID } from '../data/plots';
import { boardBuyCheck, boardBuyErrorText, isAdAlive } from '../systems/boards';
import { openBusinessesOf } from '../systems/invites';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function BoardPanel() {
  const boardId = useGame((state) => state.activeBoardId);
  const boards = useGame((state) => state.boards);
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const buyBoardAd = useGame((state) => state.buyBoardAd);
  const closeOverlay = useGame((state) => state.closeOverlay);
  const [selected, setSelected] = useState<string | null>(null);

  const def = boardId ? BOARD_BY_ID[boardId] : undefined;
  if (!def || !boardId) return null;

  const businesses = openBusinessesOf(plots, player.id);
  const slot = boards?.[boardId] ?? { current: null, next: null };
  const pick = selected ?? businesses[0]?.plotId ?? null;
  const check = pick
    ? boardBuyCheck(boards, boardId, pick, plots, player.id, player.cash)
    : { ok: false, reason: 'no-business' as const, ad: null, price: def.price, bonus: def.bonus };
  const missing = Math.max(0, def.price - player.cash);
  const currentAlive = slot.current ? isAdAlive(slot.current, plots) : false;
  const currentPlot = slot.current ? PLOT_BY_ID[slot.current.plotId] : undefined;
  const nextPlot = slot.next ? PLOT_BY_ID[slot.next.plotId] : undefined;
  const bonusPercent = Math.round(def.bonus * 100);

  return (
    <Overlay
      title={def.name}
      subtitle={`${def.blurb} Цена плаката: ${formatMoney(def.price)} · +${bonusPercent}% к потоку на следующий месяц.`}
      footer={
        <div className="board-footer">
          <div className="board-footer__row">
            <button type="button" className="button" onClick={closeOverlay}>
              Закрыть
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!check.ok || !pick}
              onClick={() => {
                if (pick) buyBoardAd(pick);
              }}
            >
              Заказать плакат · {formatMoney(def.price)} (+{bonusPercent}%)
            </button>
          </div>
          {slot.next && (
            <p className="action-card__reason board-footer__reason">
              {boardBuyErrorText('already-ordered')}
            </p>
          )}
        </div>
      }
      className="board-panel"
    >
      <section className="board-current">
        <p className="eyebrow">Сейчас на доске</p>
        {slot.current && currentAlive ? (
          <p>
            <strong>«{slot.current.name}»</strong> · участок №{(currentPlot?.index ?? 0) + 1} ·{' '}
            {`+${Math.round(slot.current.bonus * 100)}% к потоку в этом месяце`}
          </p>
        ) : slot.current ? (
          <p className="muted">
            Плакат «{slot.current.name}» не действует: бизнес закрыт, продан или заменён другим
            бизнесом.
          </p>
        ) : (
          <p className="muted">Обычные объявления жителей. Плаката пока нет.</p>
        )}
      </section>
      <section className="board-next">
        <p className="eyebrow">На следующий месяц</p>
        {slot.next ? (
          <p>
            <strong>Заказано:</strong> «{slot.next.name}» · участок №{(nextPlot?.index ?? 0) + 1} ·{' '}
            {`+${Math.round(slot.next.bonus * 100)}% к потоку`}
          </p>
        ) : businesses.length === 0 ? (
          <p className="callout">{boardBuyErrorText('no-business')}</p>
        ) : (
          <>
            <p className="muted">
              Плакат провисит месяц и добавит процент к потоку гостей в следующем месяце. На
              следующий месяц на этой доске можно заказать один плакат.
            </p>
            <div className="board-businesses">
              {businesses.map((ref) => (
                <label
                  key={ref.plotId}
                  className={`board-business ${pick === ref.plotId ? 'is-active' : ''}`}
                >
                  <input
                    type="radio"
                    name="board-business"
                    value={ref.plotId}
                    checked={pick === ref.plotId}
                    onChange={() => setSelected(ref.plotId)}
                  />
                  <span>
                    <strong>{BUSINESS_DEFS[ref.type].name}</strong>
                    <small>участок №{(PLOT_BY_ID[ref.plotId]?.index ?? 0) + 1}</small>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        {!slot.next && businesses.length > 0 && check.reason && check.reason !== 'already-ordered' && (
          <p className="action-card__reason">{boardBuyErrorText(check.reason, missing)}</p>
        )}
      </section>
      <p className="hint-text">
        Покупка плаката стоит 0 ОД. Доски объявлений:{' '}
        {BOARD_LIST.map((board) => board.name.replace(/^Доска\s+/, '')).join(', ')}.
      </p>
    </Overlay>
  );
}
