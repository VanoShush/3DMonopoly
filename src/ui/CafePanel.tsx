import {
  NPC_MEAL_HUNGER,
  NPC_MEAL_PRICE,
  NPC_SNACK_HUNGER,
  NPC_SNACK_PRICE,
} from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

function HungerBar({ value }: { value: number }) {
  return (
    <div className="bar bar--large">
      <i
        className={`bar__fill ${value <= 20 ? 'bar--danger' : value <= 45 ? 'bar--warn' : ''}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function CafePanel() {
  const player = useGame((state) => state.player);
  const eatNpc = useGame((state) => state.eatNpc);

  return (
    <Overlay
      title="Кафе «Ключ»"
      subtitle="Ольга за стойкой. Пахнет свежими булочками и крепким кофе."
      className="service-panel"
    >
      <div className="npc-service-hero">
        <div className="npc-avatar npc-avatar--olga" aria-hidden="true">
          <span />
        </div>
        <div>
          <p className="eyebrow">Деревенская кухня</p>
          <h3>Голод — не тётка</h3>
          <p className="muted">
            Еда в NPC-кафе тратит деньги, но не Action Points. Перекус
            восстанавливает половину шкалы, обед — полностью.
          </p>
        </div>
      </div>

      <div className="need-summary">
        <div className="need-summary__row">
          <span>Голод</span>
          <b>{Math.round(player.hunger)} / 100</b>
        </div>
        <HungerBar value={player.hunger} />
        <div className="need-summary__foot">
          <span>В кармане</span>
          <b>{formatMoney(player.cash)}</b>
        </div>
      </div>

      <div className="service-grid">
        <button
          type="button"
          className="service-card"
          disabled={player.hunger >= 100 || player.cash < NPC_SNACK_PRICE}
          onClick={() => eatNpc('snack')}
        >
          <span className="service-card__icon">🍞</span>
          <span>
            <strong>Перекус</strong>
            <small>Голод +{NPC_SNACK_HUNGER}</small>
          </span>
          <b>{formatMoney(NPC_SNACK_PRICE)}</b>
        </button>
        <button
          type="button"
          className="service-card"
          disabled={player.hunger >= 100 || player.cash < NPC_MEAL_PRICE}
          onClick={() => eatNpc('meal')}
        >
          <span className="service-card__icon">🍲</span>
          <span>
            <strong>Обед</strong>
            <small>Голод +{NPC_MEAL_HUNGER}</small>
          </span>
          <b>{formatMoney(NPC_MEAL_PRICE)}</b>
        </button>
      </div>

      {player.hunger >= 100 && (
        <p className="hint-text">Вы сыты. Возвращайтесь, когда проголодаетесь.</p>
      )}
      {player.cash < NPC_SNACK_PRICE && (
        <p className="hint-text hint-text--danger">
          Денег не хватает даже на перекус. Возьмите подработку или продайте
          имущество банку.
        </p>
      )}
    </Overlay>
  );
}
