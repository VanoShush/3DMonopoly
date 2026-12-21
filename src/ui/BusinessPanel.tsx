import { useState } from 'react';
import {
  BUSINESS_DEFS,
  PRICE_MULTIPLIERS,
} from '../data/balance';
import {
  playerMealPrice,
  playerSleepPrice,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import type { PriceLevel } from '../data/types';
import { activeBusinessTypes } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney } from '../utils/format';
import { synergyCopy } from './synergyText';

interface BusinessPanelProps {
  plotId: string;
}

const PRICE_OPTIONS: Array<{ level: PriceLevel; label: string; note: string }> = [
  { level: 'low', label: 'Низкая', note: '−6% выручки · +1 деревне' },
  { level: 'normal', label: 'Обычная', note: 'без бонусов' },
  { level: 'high', label: 'Высокая', note: '+8% выручки · −1 деревне' },
];

export function BusinessPanel({ plotId }: BusinessPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plot = useGame((state) => state.plots[plotId]);
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const upgradeBusiness = useGame((state) => state.upgradeBusiness);
  const repairBusiness = useGame((state) => state.repairBusiness);
  const toggleEmployee = useGame((state) => state.toggleEmployee);
  const toggleOpen = useGame((state) => state.toggleOpen);
  const changePrice = useGame((state) => state.changePrice);
  const workAtBusiness = useGame((state) => state.workAtBusiness);
  const eatAtCafe = useGame((state) => state.eatAtCafe);
  const sleepAtHotel = useGame((state) => state.sleepAtHotel);
  const sellToBank = useGame((state) => state.sellToBank);
  const [sellArmed, setSellArmed] = useState(false);

  if (!def || !plot?.business) return null;
  const business = plot.business;
  const info = BUSINESS_DEFS[business.type];
  const constructing = business.constructionEndsCycle !== null;
  const conditionTone =
    business.condition <= 25 ? 'bar--danger' : business.condition <= 50 ? 'bar--warn' : '';
  const upgrade = business.level < 3 ? upgradeCost(business.type, business.level) : 0;
  const repair = repairCost(
    business.type,
    business.condition,
    player.repairDiscount,
  );
  const saleValue = Math.round(propertyValue(def, business) * 0.7);
  const priceChanged = business.priceChangedCycle === cycle;
  const mealPrice = playerMealPrice(business.priceLevel);
  const snackPrice = Math.max(5, Math.round(mealPrice / 2));
  const sleepPrice = playerSleepPrice(business.priceLevel);
  const canEat = business.open && !constructing && player.hunger < 100;
  const canSleep = business.open && !constructing;
  const synergy = synergyCopy(
    business.type,
    activeBusinessTypes(plots, player.id),
  );

  return (
    <div className="business-panel">
      <div className="business-hero">
        <div>
          <p className="eyebrow">{info.name} · уровень {business.level}</p>
          <h3>
            {constructing
              ? 'Стройка идёт'
              : business.open
                ? 'Бизнес открыт'
                : 'Бизнес закрыт'}
          </h3>
          <p className="muted">
            {constructing
              ? `Объект откроется в следующем месяце. Налог на имущество уже начисляется.`
              : business.employee
                ? 'Сотрудник работает: полная выручка.'
                : 'Без сотрудника бизнес работает на 50% выручки.'}
          </p>
        </div>
        <div className="business-hero__status">
          <span className={business.open && !constructing ? 'status-dot status-dot--on' : 'status-dot'} />
          {constructing ? 'Стройка' : business.open ? 'Открыто' : 'Закрыто'}
        </div>
      </div>

      <div className="business-metrics">
        <div>
          <span>Состояние</span>
          <b>{Math.round(business.condition)}%</b>
          <div className="bar">
            <i
              className={`bar__fill ${conditionTone}`}
              style={{ width: `${business.condition}%` }}
            />
          </div>
        </div>
        <div>
          <span>Прошлый месяц</span>
          <b>{formatSignedMoney(business.revenueLastCycle - business.expensesLastCycle)}</b>
          <small>
            {formatMoney(business.revenueLastCycle)} доход ·{' '}
            {formatMoney(business.expensesLastCycle)} расход
          </small>
        </div>
        <div>
          <span>Цена</span>
          <b>{PRICE_MULTIPLIERS[business.priceLevel].label}</b>
          <small>{PRICE_OPTIONS.find((item) => item.level === business.priceLevel)?.note}</small>
        </div>
        <div>
          <span>Смена</span>
          <b>{player.workedCycle === cycle ? 'отработана' : 'доступна'}</b>
          <small>+$150 и +10% к выручке месяца</small>
        </div>
      </div>

      {constructing && (
        <div className="callout">
          Стройка завершится с концом текущего месяца. Первую выручку вы
          получите через месяц.
        </div>
      )}

      {synergy && (
        <div
          className={`business-synergy ${
            synergy.active ? 'is-active' : ''
          }`}
        >
          <div>
            <p className="eyebrow">Синергия</p>
            <h4>{synergy.title}</h4>
            <p className="muted">{synergy.detail}</p>
          </div>
          <span
            className={`business-synergy__state ${
              synergy.active ? 'is-active' : ''
            }`}
          >
            {synergy.active ? 'активна' : 'не активна'}
          </span>
        </div>
      )}

      <div className="business-actions">
        <button
          type="button"
          className="action-card"
          disabled={constructing || business.level >= 3 || player.ap < 1 || player.cash < upgrade}
          onClick={() => upgradeBusiness(plotId)}
        >
          <span className="action-card__icon">↑</span>
          <span>
            <strong>{business.level >= 3 ? 'Максимальный уровень' : 'Улучшить бизнес'}</strong>
            <small>
              {business.level >= 3
                ? 'Уровень 3 из 3'
                : `До ур. ${business.level + 1} · ${formatMoney(upgrade)} · 1 AP`}
            </small>
          </span>
        </button>

        <button
          type="button"
          className="action-card"
          disabled={constructing || business.condition >= 100 || player.ap < 1 || player.cash < repair}
          onClick={() => repairBusiness(plotId)}
        >
          <span className="action-card__icon">✚</span>
          <span>
            <strong>Ремонт</strong>
            <small>
              {business.condition >= 100
                ? 'Состояние 100%'
                : `${formatMoney(repair)} · 1 AP · состояние 100%`}
              {player.repairDiscount ? ' · скидка 10%' : ''}
            </small>
          </span>
        </button>

        <button
          type="button"
          className="action-card"
          disabled={constructing}
          onClick={() => toggleEmployee(plotId)}
        >
          <span className="action-card__icon">☺</span>
          <span>
            <strong>{business.employee ? 'Уволить сотрудника' : 'Нанять сотрудника'}</strong>
            <small>
              {business.employee
                ? `Зарплата ${formatMoney(info.salary)}/мес`
                : `0 AP · зарплата ${formatMoney(info.salary)}/мес`}
            </small>
          </span>
        </button>

        <button
          type="button"
          className="action-card"
          disabled={constructing || (!business.open && business.condition <= 25)}
          onClick={() => toggleOpen(plotId)}
        >
          <span className="action-card__icon">{business.open ? '×' : '▶'}</span>
          <span>
            <strong>{business.open ? 'Закрыть бизнес' : 'Открыть бизнес'}</strong>
            <small>
              {business.open
                ? '0 AP · не платим зарплату и закупки'
                : business.condition <= 25
                  ? 'Сначала нужен ремонт'
                  : '0 AP · снова принимать покупателей'}
            </small>
          </span>
        </button>

        <button
          type="button"
          className="action-card"
          disabled={
            constructing ||
            !business.open ||
            player.ap < 1 ||
            player.workedCycle === cycle
          }
          onClick={() => workAtBusiness(plotId)}
        >
          <span className="action-card__icon">₽</span>
          <span>
            <strong>Отработать смену</strong>
            <small>
              {player.workedCycle === cycle
                ? 'Смена уже была в этом месяце'
                : '+$150 · +10% к выручке · 1 AP'}
            </small>
          </span>
        </button>
      </div>

      <div className="business-price">
        <div className="section-heading section-heading--tight">
          <div>
            <p className="eyebrow">Политика цен</p>
            <h4>Сколько брать с покупателей?</h4>
          </div>
          <span className="muted">Менять можно раз в месяц · 0 AP</span>
        </div>
        <div className="price-grid">
          {PRICE_OPTIONS.map((option) => (
            <button
              type="button"
              key={option.level}
              className={`price-option ${business.priceLevel === option.level ? 'is-active' : ''}`}
              disabled={constructing || priceChanged}
              onClick={() => changePrice(plotId, option.level)}
            >
              <strong>{option.label}</strong>
              <span>{option.note}</span>
            </button>
          ))}
        </div>
        {priceChanged && (
          <p className="hint-text">
            Цена уже менялась в этом месяце. Следующее изменение — после итогов.
          </p>
        )}
      </div>

      {business.type === 'cafe' && (
        <div className="business-service">
          <div>
            <p className="eyebrow">Своя кухня</p>
            <h4>Перекусить в кофейне</h4>
            <p className="muted">
              Платите сами себе: сумма зачтётся в выручку, закупки спишутся в
              конце месяца.
            </p>
          </div>
          <div className="service-buttons">
            <button
              type="button"
              className="button"
              disabled={!canEat}
              onClick={() => eatAtCafe(plotId, 'snack')}
            >
              Перекус · {formatMoney(snackPrice)} · +50
            </button>
            <button
              type="button"
              className="button"
              disabled={!canEat}
              onClick={() => eatAtCafe(plotId, 'meal')}
            >
              Обед · {formatMoney(mealPrice)} · +100
            </button>
          </div>
        </div>
      )}

      {business.type === 'hotel' && (
        <div className="business-service">
          <div>
            <p className="eyebrow">Своя кровать</p>
            <h4>Переночевать в отеле</h4>
            <p className="muted">
              Ночь за {formatMoney(sleepPrice)} зачтётся в выручку. Сон сразу
              завершит месяц.
            </p>
          </div>
          <button
            type="button"
            className="button button--primary"
            disabled={!canSleep}
            onClick={() => sleepAtHotel(plotId)}
          >
            Переночевать · завершить месяц
          </button>
        </div>
      )}

      <div className="sell-row">
        <div>
          <span className="muted">Продажа банку</span>
          <strong>{formatMoney(saleValue)} · 70% стоимости · 0 AP</strong>
        </div>
        <button
          type="button"
          className={`button button--danger ${sellArmed ? 'is-armed' : ''}`}
          onClick={() => {
            if (!sellArmed) {
              setSellArmed(true);
              return;
            }
            sellToBank(plotId);
          }}
          onBlur={() => setSellArmed(false)}
        >
          {sellArmed ? 'Точно продать?' : 'Продать банку'}
        </button>
      </div>
    </div>
  );
}
