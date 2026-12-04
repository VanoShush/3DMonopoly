import { AP_PER_CYCLE, NPC_HOTEL_PRICE } from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function HotelPanel() {
  const player = useGame((state) => state.player);
  const cycle = useGame((state) => state.cycle);
  const sleepNpcHotel = useGame((state) => state.sleepNpcHotel);

  return (
    <Overlay
      title="Отель «Тихий»"
      subtitle="Пётр выдаст ключ от комнаты на втором этаже."
      className="service-panel"
    >
      <div className="npc-service-hero">
        <div className="npc-avatar npc-avatar--petr" aria-hidden="true">
          <span />
        </div>
        <div>
          <p className="eyebrow">Ночлег в деревне</p>
          <h3>Выспаться перед новым месяцем</h3>
          <p className="muted">
            Ночь в NPC-отеле стоит {formatMoney(NPC_HOTEL_PRICE)} и полностью
            восстанавливает энергию. Сон сразу завершает текущий месяц.
          </p>
        </div>
      </div>

      <div className="need-summary">
        <div className="need-summary__row">
          <span>Энергия</span>
          <b>{Math.round(player.energy)} / 100</b>
        </div>
        <div className="bar bar--large">
          <i
            className={`bar__fill ${player.energy <= 20 ? 'bar--danger' : player.energy <= 45 ? 'bar--warn' : ''}`}
            style={{ width: `${Math.max(0, Math.min(100, player.energy))}%` }}
          />
        </div>
        <div className="need-summary__foot">
          <span>Сейчас</span>
          <b>месяц {cycle} · AP {player.ap}/{AP_PER_CYCLE}</b>
        </div>
      </div>

      <div className="callout callout--gold">
        <strong>Сон завершит месяц.</strong> Будет начислена выручка бизнесов,
        списаны налоги и зарплаты, а AP сбросятся до {AP_PER_CYCLE}.
      </div>

      <div className="service-grid service-grid--single">
        <button
          type="button"
          className="service-card"
          disabled={player.cash < NPC_HOTEL_PRICE}
          onClick={sleepNpcHotel}
        >
          <span className="service-card__icon">🛏</span>
          <span>
            <strong>Снять комнату и лечь спать</strong>
            <small>Энергия до 100 · месяц завершится</small>
          </span>
          <b>{formatMoney(NPC_HOTEL_PRICE)}</b>
        </button>
      </div>

      {player.cash < NPC_HOTEL_PRICE && (
        <p className="hint-text hint-text--danger">
          Не хватает {formatMoney(NPC_HOTEL_PRICE - player.cash)}. Можно
          переночевать бесплатно в мастерской, если она восстановлена.
        </p>
      )}
    </Overlay>
  );
}
