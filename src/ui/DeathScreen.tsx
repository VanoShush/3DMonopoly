import { useState } from 'react';
import { calculateCapital } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';

export function DeathScreen() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const deathMode = useGame((state) => state.deathMode);
  const wakeUp = useGame((state) => state.wakeUp);
  const restartAfterDeath = useGame((state) => state.restartAfterDeath);
  const [confirmText, setConfirmText] = useState('');
  const [wipeOpen, setWipeOpen] = useState(false);

  const capital = calculateCapital(player.cash, plots);
  const reason =
    player.hunger <= 1
      ? 'Истощение: голод достиг нуля, и тело не выдержало.'
      : player.energy <= 1
        ? 'Полное истощение: энергия закончилась, и вы потеряли сознание.'
        : 'Здоровье упало до нуля. Деревня не успела помочь.';

  const confirmOk = confirmText.trim().toUpperCase() === 'ПОТЕРЯТЬ';

  return (
    <div className="death-screen">
      <div className="death-sky" aria-hidden="true" />
      <section className="death-card" role="dialog" aria-modal="true" aria-label="Смерть персонажа">
        <div className="death-art" aria-hidden="true">
          <span className="death-moon" />
          <span className="death-hill" />
          <span className="death-cross" />
          <span className="death-cross death-cross--two" />
        </div>

        <header className="death-header">
          <p className="eyebrow">Тихие Ключи · {deathMode === 'hard' ? 'хардкор' : 'мягкая смерть'}</p>
          <h1>Вы не дожили до утра</h1>
          <p className="death-reason">{reason}</p>
        </header>

        <div className="death-stats">
          <div>
            <span>Деньги на руках</span>
            <b>{formatMoney(player.cash)}</b>
          </div>
          <div>
            <span>Капитал</span>
            <b>{formatMoney(capital)}</b>
          </div>
          <div>
            <span>Смертей</span>
            <b>{player.deaths + 1}</b>
          </div>
        </div>

        {deathMode === 'soft' ? (
          <div className="death-actions">
            <button
              type="button"
              className="death-choice death-choice--wake"
              onClick={wakeUp}
            >
              <span className="death-choice__icon">✚</span>
              <span>
                <strong>Очнуться в клинике</strong>
                <small>
                  Потерять все деньги на руках, сохранить участки и бизнесы.
                  Здоровье, голод и энергия станут 50.
                </small>
              </span>
            </button>
            <button
              type="button"
              className="death-choice death-choice--wipe"
              onClick={() => setWipeOpen((value) => !value)}
            >
              <span className="death-choice__icon">☠</span>
              <span>
                <strong>Начать заново</strong>
                <small>
                  Полный вайп: $1 500, пустая деревня, квесты с нуля.
                </small>
              </span>
            </button>
          </div>
        ) : (
          <div className="death-hardcore">
            <strong>Хардкорный режим: смерть окончательна.</strong>
            <p>
              Очнуться нельзя. Партию можно начать только с полного вайпа.
            </p>
            <button
              type="button"
              className="button button--danger button--large"
              onClick={() => setWipeOpen(true)}
            >
              Начать заново
            </button>
          </div>
        )}

        {(wipeOpen || deathMode === 'hard') && (
          <div className="death-wipe">
            <p className="eyebrow">Полный вайп необратим</p>
            <p className="muted">
              Деньги, участки, бизнесы и прогресс квестов будут удалены. Чтобы
              подтвердить, введите слово <b>ПОТЕРЯТЬ</b>.
            </p>
            <div className="death-wipe__row">
              <input
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                placeholder="ПОТЕРЯТЬ"
                aria-label="Слово подтверждения"
              />
              <button
                type="button"
                className="button button--danger"
                disabled={!confirmOk}
                onClick={() => restartAfterDeath(confirmText)}
              >
                Стереть партию
              </button>
            </div>
          </div>
        )}

        <footer className="death-footer">
          <span>Партия: {player.name} · 2 года · {deathMode === 'hard' ? 'хардкор' : 'мягкий режим'}</span>
          <span>Совет: следите за голодом и энергией до конца месяца.</span>
        </footer>
      </section>
    </div>
  );
}
