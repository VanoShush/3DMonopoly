import { useEffect, useState } from 'react';
import { FINAL_CAPITAL_TARGET } from '../data/balance';
import { platform } from '../platform';
import type { LeaderboardResult } from '../platform/types';
import { calculateCapital } from '../systems/economy';
import { getCachedLeaderboard, loadLeaderboard } from '../systems/leaderboardCache';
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

const ONLINE_TONES = ['wheat', 'blue', 'forest'];

export function Leaderboard() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const villageScore = useGame((state) => state.villageScore);
  const closeOverlay = useGame((state) => state.closeOverlay);

  const [online, setOnline] = useState<LeaderboardResult | null>(() => {
    if (!platform.isLeaderboardSupported()) return null;
    return getCachedLeaderboard(platform.kind) ?? null;
  });

  useEffect(() => {
    if (!platform.isLeaderboardSupported()) return;
    const cached = getCachedLeaderboard(platform.kind);
    if (cached !== undefined) {
      setOnline(cached);
      return;
    }
    let cancelled = false;
    void loadLeaderboard(platform).then((result) => {
      if (!cancelled) setOnline(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onlineView = online && online.entries.length > 0 ? online : null;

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

  const offlinePlace = entries.findIndex((entry) => entry.isPlayer) + 1;
  const above = offlinePlace > 1 ? entries[offlinePlace - 2] : null;
  const gap = above ? Math.max(0, above.capital - capital) : 0;

  const onlinePlayer = onlineView
    ? onlineView.entries.find((entry) => entry.isPlayer) ?? null
    : null;
  const onlinePlace = onlineView
    ? (onlineView.playerRank ?? onlinePlayer?.rank ?? null)
    : null;
  const onlineAbove =
    onlineView && onlinePlayer
      ? onlineView.entries.find((entry) => entry.rank === onlinePlayer.rank - 1) ?? null
      : null;
  const onlineMaxScore = onlineView
    ? Math.max(1, ...onlineView.entries.map((entry) => entry.score))
    : 1;

  const targetProgress = Math.min(100, (capital / FINAL_CAPITAL_TARGET) * 100);

  const placeLabel = onlineView ? onlinePlace : offlinePlace;
  const totalLabel = onlineView ? onlineView.entries.length : entries.length;

  let headline: string;
  if (onlineView) {
    if (onlinePlace === 1) {
      headline = 'Вы — главный магнат Тихого Ключа';
    } else if (onlineAbove && onlinePlayer) {
      headline = `До следующего места: ${formatMoney(
        Math.max(0, onlineAbove.score - onlinePlayer.score),
      )}`;
    } else if (onlinePlace === null) {
      headline = 'Ваш результат появится в таблице после входа в рейтинг';
    } else {
      headline = `В рейтинге ${onlineView.entries.length} игроков`;
    }
  } else if (offlinePlace === 1) {
    headline = 'Вы — главный магнат Тихого Ключа';
  } else if (above) {
    headline = `До следующего места: ${formatMoney(gap)}`;
  } else {
    headline = 'Долина ждёт первого капитала';
  }

  return (
    <Overlay
      title="Лидеры долины"
      subtitle={
        onlineView
          ? 'Онлайн-рейтинг Яндекс.Игр по капиталу.'
          : 'Условный рейтинг Phase 1: вы и трое соседей-магнатов. Без сети и других игроков.'
      }
      wide
      footer={
        <div className="journal-footer">
          <span className="muted">
            Ваше место: {placeLabel !== null ? placeLabel : '—'} из {totalLabel}
          </span>
          <button type="button" className="button button--primary" onClick={closeOverlay}>
            Закрыть
          </button>
        </div>
      }
    >
      <div className="leader-hero">
        <div className="leader-hero__place">
          <span>Ваше место</span>
          <strong>{placeLabel !== null ? `#${placeLabel}` : '—'}</strong>
          <small>из {totalLabel}</small>
        </div>
        <div className="leader-hero__copy">
          <p className="eyebrow">Капитал · {formatMoney(capital)}</p>
          <h3>{headline}</h3>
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

      {onlineView ? (
        <div className="leader-table">
          {onlineView.entries.map((entry, index) => {
            const tone = entry.isPlayer
              ? 'player'
              : ONLINE_TONES[index % ONLINE_TONES.length];
            return (
              <div
                className={`leader-row ${entry.isPlayer ? 'is-player' : ''}`}
                key={`${entry.rank}-${entry.name}-${index}`}
              >
                <span className="leader-row__place">{entry.rank}</span>
                <span className={`leader-avatar leader-avatar--${tone}`}>
                  {entry.avatarUrl ? (
                    <img
                      src={entry.avatarUrl}
                      alt=""
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '50%',
                        objectFit: 'cover',
                      }}
                    />
                  ) : (
                    entry.name.slice(0, 1)
                  )}
                </span>
                <div className="leader-row__who">
                  <strong>
                    {entry.name}
                    {entry.isPlayer ? ' · вы' : ''}
                  </strong>
                  <small>{entry.isPlayer ? 'Ваша долина' : 'Участник рейтинга'}</small>
                </div>
                <div className="leader-row__bar">
                  <i
                    style={{
                      width: `${Math.max(4, Math.min(100, (entry.score / onlineMaxScore) * 100))}%`,
                    }}
                  />
                </div>
                <b className="leader-row__value">{formatMoney(entry.score)}</b>
              </div>
            );
          })}
        </div>
      ) : (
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
      )}

      <p className="hint-text">
        {onlineView
          ? 'Капитал = деньги на руках + стоимость участков + стоимость построек с учётом состояния. Результат отправляется в таблицу после каждого завершённого месяца.'
          : 'Капитал = деньги на руках + стоимость участков + стоимость построек с учётом состояния. Соседи растут каждый месяц, поэтому стоять на месте нельзя.'}
      </p>
    </Overlay>
  );
}
