import { useState } from 'react';
import { AP_PER_CYCLE } from '../data/balance';
import { platform } from '../platform';
import { canClaimRewardedAd } from '../systems/ads';
import { playSound } from '../systems/audio';
import { calculateCapital } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, monthLabel } from '../utils/format';
import { Overlay } from './Overlay';

export function PauseMenu() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const villageScore = useGame((state) => state.villageScore);
  const lastSavedAt = useGame((state) => state.lastSavedAt);
  const closeOverlay = useGame((state) => state.closeOverlay);
  const openOverlay = useGame((state) => state.openOverlay);
  const saveNow = useGame((state) => state.saveNow);
  const leaveToMenu = useGame((state) => state.leaveToMenu);
  const notify = useGame((state) => state.notify);
  const adBusy = useGame((state) => state.adBusy);
  const requestRewardedAd = useGame((state) => state.requestRewardedAd);
  const sfxVolume = useGame((state) => state.settings.volume);
  const [leaveArmed, setLeaveArmed] = useState(false);
  const rewardedAvailable = platform.isRewardedAvailable();
  const rewardedReady = canClaimRewardedAd(player, cycle);

  const capital = calculateCapital(player.cash, plots);
  const owned = Object.values(plots).filter(
    (plot) => plot.ownerId === player.id,
  ).length;
  const businesses = Object.values(plots).filter(
    (plot) => plot.ownerId === player.id && plot.business,
  ).length;

  return (
    <Overlay
      title="Пауза"
      subtitle={`${monthLabel(cycle)} · ${player.name}`}
      footer={
        <button type="button" className="button button--primary" onClick={closeOverlay}>
          Продолжить игру <span className="key-cap">Esc</span>
        </button>
      }
    >
      <div className="pause-stats">
        <div>
          <span>Деньги на руках</span>
          <b>{formatMoney(player.cash)}</b>
        </div>
        <div>
          <span>Капитал</span>
          <b>{formatMoney(capital)}</b>
        </div>
        <div>
          <span>Участки / бизнесы</span>
          <b>{owned} / {businesses}</b>
        </div>
        <div>
          <span>Репутация деревни</span>
          <b>{villageScore}</b>
        </div>
        <div>
          <span>ОД (очки действия)</span>
          <b>{player.ap} / {AP_PER_CYCLE}</b>
        </div>
        <div>
          <span>Последнее сохранение</span>
          <b>
            {lastSavedAt
              ? new Date(lastSavedAt).toLocaleTimeString('ru-RU', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'ещё не было'}
          </b>
        </div>
      </div>

      <div className="pause-actions">
        <button type="button" className="button" onClick={closeOverlay}>
          Вернуться в деревню
        </button>
        <button type="button" className="button" onClick={() => openOverlay('settings')}>
          Настройки
        </button>
        <button type="button" className="button" onClick={() => openOverlay('controls')}>
          Управление
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            void saveNow();
            notify('Игра сохранена.', 'good');
            playSound('notify', sfxVolume);
          }}
        >
          Сохранить сейчас
        </button>
        <button type="button" className="button" onClick={() => openOverlay('journal')}>
          Журнал заданий
        </button>
        <button type="button" className="button" onClick={() => openOverlay('map')}>
          Карта деревни
        </button>
        {rewardedAvailable && (
          <button
            type="button"
            className="button button--ad"
            disabled={adBusy || !rewardedReady}
            onClick={() => void requestRewardedAd()}
          >
            {adBusy
              ? 'Реклама…'
              : rewardedReady
                ? 'Смотреть рекламу: +1 ОД'
                : 'Награда за рекламу уже получена'}
          </button>
        )}
      </div>

      {rewardedAvailable && (
        <p className="pause-ad-note muted">
          Реклама по желанию: +1 ОД один раз в игровой месяц. Награда приходит
          только после полного просмотра ролика.
        </p>
      )}

      <div className="pause-danger">
        <div>
          <strong>Выйти в главное меню</strong>
          <p className="muted">
            Прогресс сохранится. Вернуться можно через «Продолжить».
          </p>
        </div>
        <button
          type="button"
          className={`button button--danger ${leaveArmed ? 'is-armed' : ''}`}
          onClick={() => {
            if (!leaveArmed) {
              setLeaveArmed(true);
              return;
            }
            leaveToMenu();
          }}
          onBlur={() => setLeaveArmed(false)}
        >
          {leaveArmed ? 'Точно выйти?' : 'В меню'}
        </button>
      </div>
    </Overlay>
  );
}
