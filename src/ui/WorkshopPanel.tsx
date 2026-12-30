import {
  WORKSHOP_SLEEPS_PER_YEAR,
  WORKSHOP_SNACK_HUNGER,
  WORKSHOP_SNACK_PRICE,
} from '../data/balance';
import { workshopFoodAvailable } from '../systems/quests';
import { workshopSleepsLeft } from '../systems/workshopSleep';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function WorkshopPanel() {
  const player = useGame((state) => state.player);
  const cycle = useGame((state) => state.cycle);
  const sleepWorkshop = useGame((state) => state.sleepWorkshop);
  const eatWorkshopSnack = useGame((state) => state.eatWorkshopSnack);

  if (player.questFlags.workshop !== 'restore') {
    return (
      <Overlay
        title="Мастерская деда"
        subtitle="Пустой сарай с проданными инструментами."
        className="service-panel"
      >
        <div className="workshop-empty">
          <span className="workshop-empty__icon">⚒</span>
          <h3>Здесь больше нечего делать</h3>
          <p className="muted">
            Вы продали материалы деда. Мастерская стоит пустая, но земля и бизнес в
            деревне остаются вашими. Возможно, когда-нибудь вы отстроите её заново.
          </p>
        </div>
      </Overlay>
    );
  }

  const foodAvailable = workshopFoodAvailable(player, cycle);
  const sleepsLeft = workshopSleepsLeft(player.workshopSleep, cycle);
  const sleepBlocked = sleepsLeft <= 0;
  const snackReason = !foodAvailable
    ? 'Чай с бутербродом уже был в этом месяце'
    : player.hunger >= 100
      ? 'Вы сыты'
      : player.cash < WORKSHOP_SNACK_PRICE
        ? `Не хватает ${formatMoney(WORKSHOP_SNACK_PRICE - player.cash)}`
        : null;

  return (
    <Overlay
      title="Мастерская деда"
      subtitle="Здесь пахнет стружкой, чаем и старыми чертежами."
      className="service-panel"
    >
      <div className="workshop-hero">
        <div className="workshop-hero__art" aria-hidden="true">
          <span className="workshop-hero__roof" />
          <span className="workshop-hero__wall" />
          <span className="workshop-hero__door" />
        </div>
        <div>
          <p className="eyebrow">Ваша мастерская</p>
          <h3>Тихая гавань</h3>
          <p className="muted">
            Мастерская даёт бесплатный ночлег {WORKSHOP_SLEEPS_PER_YEAR} раза в год, скидку 10% на ремонт
            бизнесов и чай с бутербродом раз в месяц за {formatMoney(WORKSHOP_SNACK_PRICE)}.
          </p>
        </div>
      </div>

      <div className="workshop-perks">
        <span>
          🛏 Бесплатный сон · осталось {sleepsLeft} из {WORKSHOP_SLEEPS_PER_YEAR} в этом году
        </span>
        <span>✚ Скидка на ремонт 10%</span>
        <span>🍞 Чай с бутербродом</span>
      </div>

      <div className="service-grid">
        <button
          type="button"
          className="service-card"
          disabled={sleepBlocked}
          onClick={sleepWorkshop}
        >
          <span className="service-card__icon">🌙</span>
          <span className="service-card__body">
            <strong>Переночевать в мастерской</strong>
            <small>
              Энергия +60 · месяц завершится · осталось {sleepsLeft} из{' '}
              {WORKSHOP_SLEEPS_PER_YEAR} в этом году
            </small>
            {sleepBlocked && (
              <em className="service-card__reason">
                Лимит {WORKSHOP_SLEEPS_PER_YEAR} ночёвки в этом году исчерпан — переночуйте в отеле или ждите
                следующий год
              </em>
            )}
          </span>
          <b>{sleepBlocked ? 'Лимит исчерпан' : 'Бесплатно'}</b>
        </button>
        <button
          type="button"
          className="service-card"
          disabled={snackReason !== null}
          onClick={eatWorkshopSnack}
        >
          <span className="service-card__icon">☕</span>
          <span className="service-card__body">
            <strong>Чай с бутербродом</strong>
            <small>
              {foodAvailable
                ? `Голод +${WORKSHOP_SNACK_HUNGER} · раз в месяц`
                : 'Уже было в этом месяце'}
            </small>
            {snackReason && <em className="service-card__reason">{snackReason}</em>}
          </span>
          <b>{formatMoney(WORKSHOP_SNACK_PRICE)}</b>
        </button>
      </div>

      <div className="callout">
        Сон в мастерской завершит текущий месяц. Бесплатно — не больше 2 раз в
        игровой год; в отличие от отеля, он восстанавливает только 60 энергии.
      </div>
    </Overlay>
  );
}
