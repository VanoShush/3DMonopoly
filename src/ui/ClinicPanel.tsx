import { CLINIC_HEAL, CLINIC_PRICE } from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function ClinicPanel() {
  const player = useGame((state) => state.player);
  const healAtClinic = useGame((state) => state.healAtClinic);
  const disabled = player.health >= 100 || player.cash < CLINIC_PRICE;

  return (
    <Overlay
      title="Клиника"
      subtitle="Фельдшер осмотрит вас и выдаст бинты. Без очередей."
      className="service-panel"
    >
      <div className="clinic-hero">
        <div className="clinic-cross" aria-hidden="true">
          ✚
        </div>
        <div>
          <p className="eyebrow">Здоровье · {Math.round(player.health)} / 100</p>
          <h3>Поставить на ноги</h3>
          <p className="muted">
            Лечение стоит {formatMoney(CLINIC_PRICE)} и восстанавливает{' '}
            {CLINIC_HEAL} единиц здоровья. Не требует AP.
          </p>
        </div>
      </div>

      <div className="bar bar--large">
        <i
          className={`bar__fill ${player.health <= 25 ? 'bar--danger' : player.health <= 50 ? 'bar--warn' : ''}`}
          style={{ width: `${Math.max(0, Math.min(100, player.health))}%` }}
        />
      </div>

      <div className="service-grid service-grid--single">
        <button
          type="button"
          className="service-card"
          disabled={disabled}
          onClick={healAtClinic}
        >
          <span className="service-card__icon">✚</span>
          <span>
            <strong>
              {player.health >= 100 ? 'Здоровье в порядке' : 'Пройти лечение'}
            </strong>
            <small>
              {player.health >= 100
                ? 'Вы полностью здоровы'
                : `Здоровье +${Math.min(CLINIC_HEAL, 100 - player.health)}`}
            </small>
          </span>
          <b>{formatMoney(CLINIC_PRICE)}</b>
        </button>
      </div>

      {player.cash < CLINIC_PRICE && (
        <p className="hint-text hint-text--danger">
          Не хватает {formatMoney(CLINIC_PRICE - player.cash)}. Постарайтесь не
          доводить голод и энергию до нуля.
        </p>
      )}
    </Overlay>
  );
}
