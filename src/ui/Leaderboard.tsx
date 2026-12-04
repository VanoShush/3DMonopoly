import { FINAL_CAPITAL_TARGET } from '../data/balance';
import { calculateCapital } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

interface Rival {
  name: string;
  business: string;
  base: number;
  growth: number;
  tone: string;
}

const RIVALS: Rival[] = [
  {
    name: 'Аристарх Громов',
    business: 'Мельница и поля',
    base: 4200,
    growth: 45,
    tone: 'wheat',
  },
  {
    name: 'Лидия Ковалёва',
    business: 'Гостевые дома',
    base: 7600,
    growth: 85,
    tone: 'blue',
  },
  {
    name: 'Захар Пеньков',
    business: 'Лесопилка',
    base: 11200,
    growth: 120,
    tone: 'forest',
  },
];

export function Leaderboard() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const villageScore = useGame((state) => state.villageScore);
  const closeOverlay = useGame((state) => state.closeOverlay);

  const capital = calculateCapital(player.cash, plots);
  const entries = [
    ...RIVALS.map((rival) => ({
      id: rival.name,
      name: rival.name,
      business: rival.business,
      capital: Math.round(rival.base + rival.growth * cycle),
      tone: rival.tone,
      isPlayer: false,
    })),
    {
      id: 'player',
      name: player.name,
      business: 'Ваша долина',
      capital,
      tone: 'player',
      isPlayer: true,
    },
  ].sort((a, b) => b.capital - a.capital);

  const place = entries.findIndex((entry) => entry.isPlayer) + 1;
  const above = place > 1 ? entries[place - 2] : null;
  const gap = above ? Math.max(0, above.capital - capital) : 0;
  const targetProgress = Math.min(100, (capital / FINAL_CAPITAL_TARGET) * 100);

  return (
    <Overlay
      title="Лидеры долины"
      subtitle="Условный рейтинг Phase 1: вы и трое соседей-магнатов. Без сети и других игроков."
      wide
      footer={
        <div className="journal-footer">
          <span className="muted">Ваше место: {place} из {entries.length}</span>
          <button type="button" className="button button--primary" onClick={closeOverlay}>
            Закрыть
          </button>
        </div>
      }
    >
      <div className="leader-hero">
        <div className="leader-hero__place">
          <span>Ваше место</span>
          <strong>#{place}</strong>
          <small>из {entries.length}</small>
        </div>
        <div className="leader-hero__copy">
          <p className="eyebrow">Капитал · {formatMoney(capital)}</p>
          <h3>
            {place === 1
              ? 'Вы — главный магнат Тихого Ключа'
              : above
                ? `До следующего места: ${formatMoney(gap)}`
                : 'Долина ждёт первого капитала'}
          </h3>
          <div className="target-track">
            <i style={{ width: `${targetProgress}%` }} />
          </div>
          <div className="target-labels">
            <span>Цель партии: {formatMoney(FINAL_CAPITAL_TARGET)}</span>
            <span>{Math.round(targetProgress)}%</span>
          </div>
        </div>
        <div className="leader-hero__score">
          <span>Репутация</span>
          <strong>{villageScore}</strong>
          <small>очков деревни</small>
        </div>
      </div>

      <div className="leader-table">
        {entries.map((entry, index) => (
          <div
            className={`leader-row ${entry.isPlayer ? 'is-player' : ''}`}
            key={entry.id}
          >
            <span className="leader-row__place">{index + 1}</span>
            <span className={`leader-avatar leader-avatar--${entry.tone}`}>
              {entry.name.slice(0, 1)}
            </span>
            <div className="leader-row__who">
              <strong>{entry.name}{entry.isPlayer ? ' · вы' : ''}</strong>
              <small>{entry.business}</small>
            </div>
            <div className="leader-row__bar">
              <i
                style={{
                  width: `${Math.max(4, Math.min(100, (entry.capital / Math.max(1, entries[0].capital)) * 100))}%`,
                }}
              />
            </div>
            <b className="leader-row__value">{formatMoney(entry.capital)}</b>
          </div>
        ))}
      </div>

      <p className="hint-text">
        Капитал = деньги на руках + стоимость участков + стоимость построек с
        учётом состояния. Соседи растут каждый месяц, поэтому стоять на месте
        нельзя.
      </p>
    </Overlay>
  );
}
