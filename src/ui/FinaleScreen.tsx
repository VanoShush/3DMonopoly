import { useState } from 'react';
import { FINAL_CAPITAL_TARGET } from '../data/balance';
import { QUESTS } from '../data/quests';
import { calculateCapital } from '../systems/economy';
import { extensionOptions } from '../systems/party';
import { useGame } from '../store/gameStore';
import { formatMoney, monthLabel } from '../utils/format';
import { Overlay } from './Overlay';

function durationLabel(years: 2 | 5 | 10, endless: boolean): string {
  if (endless) return 'Бессрочная игра';
  if (years === 2) return '2 года';
  if (years === 5) return '5 лет';
  return '10 лет';
}

export function FinaleScreen() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const maxCycles = useGame((state) => state.maxCycles);
  const durationYears = useGame((state) => state.durationYears);
  const endless = useGame((state) => state.endless);
  const villageScore = useGame((state) => state.villageScore);
  const extendParty = useGame((state) => state.extendParty);
  const leaveToMenu = useGame((state) => state.leaveToMenu);
  const deleteCompletedParty = useGame((state) => state.deleteCompletedParty);
  const [deleteArmed, setDeleteArmed] = useState(false);

  const capital = calculateCapital(player.cash, plots);
  const property = Math.max(0, capital - player.cash);
  const businesses = Object.values(plots).filter(
    (plot) => plot.ownerId === player.id && plot.business,
  ).length;
  const questsDone = Math.min(QUESTS.length, player.questStage);
  const progress = Math.min(100, (capital / FINAL_CAPITAL_TARGET) * 100);
  const success = capital >= FINAL_CAPITAL_TARGET;
  const options = extensionOptions({ cycle, maxCycles, durationYears, endless });
  const monthsLabel = endless
    ? 'бессрочно'
    : `${maxCycles} ${maxCycles === 24 ? 'месяца' : 'месяцев'}`;

  return (
    <Overlay
      title="Партия завершена"
      subtitle={`${durationLabel(durationYears, endless)} · ${monthsLabel} · месяц ${cycle} (${monthLabel(cycle)})`}
      wide
      dismissable={false}
      className="finale-panel"
      footer={
        <div className="finale-footer">
          <button type="button" className="button" onClick={leaveToMenu}>
            Сохранить и выйти в меню
          </button>
          <button
            type="button"
            className={`button button--danger ${deleteArmed ? 'is-armed' : ''}`}
            onClick={() => {
              if (!deleteArmed) {
                setDeleteArmed(true);
                return;
              }
              void deleteCompletedParty();
            }}
            onBlur={() => setDeleteArmed(false)}
          >
            {deleteArmed ? 'Точно удалить?' : 'Удалить сохранение'}
          </button>
        </div>
      }
    >
      <div className="finale-hero">
        <div>
          <p className="eyebrow">Итоговый капитал</p>
          <strong className="finale-capital">{formatMoney(capital)}</strong>
        </div>
        <div className="finale-target">
          <span>Цель капитала</span>
          <b>{formatMoney(FINAL_CAPITAL_TARGET)}</b>
          <div className="target-track">
            <i style={{ width: `${progress}%` }} />
          </div>
          <small>{Math.round(progress)}% пути пройдено</small>
        </div>
      </div>

      <p className={`finale-verdict ${success ? 'is-success' : ''}`}>
        {success
          ? 'Вы превзошли цель и вошли в историю долины.'
          : 'Цель капитала не достигнута, но долина запомнит ваше имя.'}
      </p>

      <div className="finale-stats">
        <div>
          <span>Наличные</span>
          <b>{formatMoney(player.cash)}</b>
        </div>
        <div>
          <span>Недвижимость</span>
          <b>{formatMoney(property)}</b>
        </div>
        <div>
          <span>Бизнесов</span>
          <b>{businesses}</b>
        </div>
        <div>
          <span>Квестов выполнено</span>
          <b>
            {questsDone} из {QUESTS.length}
          </b>
        </div>
        <div>
          <span>Репутация деревни</span>
          <b>{villageScore}</b>
        </div>
      </div>

      {options.length > 0 && (
        <section className="finale-extend">
          <div>
            <p className="eyebrow">Продолжить в этом мире</p>
            <h4>Мир останется с вами — выберите новый срок</h4>
          </div>
          <div className="finale-options">
            {options.map((option) => (
              <button
                key={option.choice}
                type="button"
                className="finale-option"
                onClick={() => extendParty(option.choice)}
              >
                <strong>{option.label}</strong>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <p className="finale-note muted">
        «Сохранить и выйти в меню» оставит завершённый мир в сохранении — его можно
        продлить из главного меню. «Удалить сохранение» сотрёт партию без возможности
        вернуть.
      </p>
    </Overlay>
  );
}
