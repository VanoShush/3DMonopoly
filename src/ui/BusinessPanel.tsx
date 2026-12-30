import { useState } from 'react';
import { BUSINESS_DEFS } from '../data/balance';
import {
  playerMealPrice,
  playerSleepPrice,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import type { PlayerState, PriceLevel } from '../data/types';
import {
  activeBusinessTypes,
  forecastBusiness,
  levelMultiplier,
} from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney } from '../utils/format';
import {
  PRICE_OPTIONS,
  businessStatus,
  businessStatusHeading,
  businessStatusLabel,
  businessStatusPhrase,
  conditionInfo,
  lastMonthSummary,
  lowNeedsWarning,
  priceOption,
} from './businessCopy';
import { ApPill } from './ApBadge';
import { apCostLabel, apReason } from './apCopy';
import { synergyCopy } from './synergyText';

interface BusinessPanelProps {
  plotId: string;
}

interface ActionState {
  disabled: boolean;
  reason: string | null;
}

function moneyReason(player: PlayerState, cost: number): string | null {
  if (player.cash >= cost) return null;
  return `Не хватает ${formatMoney(cost - player.cash)}`;
}

function actionState(reasons: Array<string | null>): ActionState {
  const reason = reasons.find((item): item is string => item !== null) ?? null;
  return { disabled: reason !== null, reason };
}

export function BusinessPanel({ plotId }: BusinessPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plot = useGame((state) => state.plots[plotId]);
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const boards = useGame((state) => state.boards);
  const villageScore = useGame((state) => state.villageScore);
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
  const status = businessStatus(business);
  const constructing = status === 'construction';
  const condition = conditionInfo(business.condition);
  const activeTypes = activeBusinessTypes(plots, player.id);
  const synergy = synergyCopy(business.type, activeTypes);

  const forecastCtx = { cycle, boards };
  const forecast = forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx);
  const nextForecast =
    business.level < 3
      ? forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
          level: (business.level + 1) as 2 | 3,
        })
      : null;
  const repairedForecast =
    business.condition < 100
      ? forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
          condition: 100,
        })
      : null;
  const staffForecast = forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
    employee: !business.employee,
  });
  const openForecast = forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
    open: !business.open,
  });
  const shiftForecast = forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
    shiftBonus: true,
  });
  const priceForecasts = Object.fromEntries(
    PRICE_OPTIONS.map((option) => [
      option.level,
      forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
        priceLevel: option.level,
      }),
    ]),
  ) as Record<PriceLevel, ReturnType<typeof forecastBusiness>>;

  const upgrade =
    business.level < 3 ? upgradeCost(business.type, business.level) : 0;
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
  const shiftDone = player.workedCycle === cycle;
  const lowWarning = lowNeedsWarning(player.hunger, player.energy);

  const buildBlock = constructing ? 'Объект ещё строится' : null;
  const apBlocked = apReason(player);
  const upgradeState = actionState([
    buildBlock,
    business.level >= 3 ? 'Уровень 3 из 3 — максимальный' : null,
    apReason(player),
    business.level < 3 ? moneyReason(player, upgrade) : null,
  ]);
  const repairState = actionState([
    buildBlock,
    business.condition >= 100 ? 'Состояние 100% — ремонт не нужен' : null,
    apReason(player),
    business.condition < 100 ? moneyReason(player, repair) : null,
  ]);
  const staffState = actionState([buildBlock]);
  const openState = actionState([
    buildBlock,
    !business.open && business.condition <= 25
      ? 'Сначала нужен ремонт: состояние ниже 25%'
      : null,
  ]);
  const shiftState = actionState([
    buildBlock,
    !business.open ? 'Сначала откройте бизнес' : null,
    shiftDone ? 'Смена уже отработана в этом месяце' : null,
    apReason(player),
  ]);
  const eatReason =
    buildBlock ??
    (!business.open
      ? 'Кофейня закрыта'
      : player.hunger >= 100
        ? 'Вы сыты — приходите, когда проголодаетесь'
        : null);
  const sleepReason = buildBlock ?? (!business.open ? 'Отель закрыт' : null);

  const delta = (
    from: number | null | undefined,
    to: number | null | undefined,
  ): string => {
    if (from === null || from === undefined || to === null || to === undefined) {
      return 'прогноз появится после открытия';
    }
    if (from === to) return `прогноз без изменений: ${formatSignedMoney(to)}`;
    return `прогноз ${formatSignedMoney(from)} → ${formatSignedMoney(to)}`;
  };

  return (
    <div className="business-panel">
      <div className="biz-col biz-col--overview">
        <section className="biz-hero">
          <div className="biz-hero__top">
            <div>
              <p className="eyebrow">{info.name}</p>
              <h3>{businessStatusHeading(status)}</h3>
              <div className="biz-level" aria-label={`Уровень ${business.level} из 3`}>
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`biz-level__pip ${step <= business.level ? 'is-on' : ''}`}
                  />
                ))}
                <small>уровень {business.level} из 3</small>
              </div>
            </div>
            <span className={`biz-status biz-status--${status}`}>
              {businessStatusLabel(status)}
            </span>
          </div>
          <p className="biz-hero__phrase">{businessStatusPhrase(business)}</p>
        </section>

        <section
          className={`biz-forecast ${
            forecast ? (forecast.net < 0 ? 'is-negative' : 'is-positive') : 'is-building'
          }`}
        >
          <p className="eyebrow">Прогноз на конец месяца</p>
          {forecast ? (
            <>
              <strong className="biz-forecast__value">
                {formatSignedMoney(forecast.net)}
              </strong>
              <div className="biz-forecast__rows">
                <div>
                  <span>Выручка</span>
                  <b>{formatMoney(forecast.revenue)}</b>
                </div>
                <div>
                  <span>
                    Расходы <small>закупки, налоги, зарплата</small>
                  </span>
                  <b>−{formatMoney(forecast.expenses)}</b>
                </div>
                {business.pendingRevenue > 0 && (
                  <div className="is-muted">
                    <span>Уже в копилке</span>
                    <b>+{formatMoney(business.pendingRevenue)}</b>
                  </div>
                )}
              </div>
              <p className="biz-forecast__note">
                Совпадёт с итогами месяца, если ничего не менять.
              </p>
            </>
          ) : (
            <p className="biz-forecast__note biz-forecast__note--big">
              Объект откроется в следующем месяце. Налог на имущество уже начисляется.
            </p>
          )}
          {lowWarning && <p className="biz-forecast__warning">{lowWarning}</p>}
        </section>

        <div className="biz-facts">
          <div className="biz-fact">
            <span>Состояние</span>
            <b>
              {Math.round(business.condition)}% · {condition.label}
            </b>
            <div className="bar">
              <i
                className={`bar__fill ${
                  condition.tone === 'critical'
                    ? 'bar--danger'
                    : condition.tone === 'worn'
                      ? 'bar--warn'
                      : ''
                }`}
                style={{ width: `${Math.max(0, Math.min(100, business.condition))}%` }}
              />
            </div>
            <small>
              {condition.lossPercent <= 0
                ? 'Выручка полная'
                : `Выручка снижена на ${condition.lossPercent}%`}
            </small>
          </div>
          <div className="biz-fact">
            <span>Прошлый месяц</span>
            <b>
              {business.revenueLastCycle === 0 && business.expensesLastCycle === 0
                ? 'Пока нет данных'
                : formatSignedMoney(
                    business.revenueLastCycle - business.expensesLastCycle,
                  )}
            </b>
            <small>{lastMonthSummary(business)}</small>
          </div>
          <div className="biz-fact">
            <span>Цена для гостей</span>
            <b>{priceOption(business.priceLevel).label}</b>
            <small>{priceOption(business.priceLevel).short}</small>
          </div>
          <div className="biz-fact">
            <span>Подработка</span>
            <b>{shiftDone ? 'Уже отработана' : 'Доступна'}</b>
            <small>+$150 в карман и +10% к выручке месяца, стоит {apCostLabel(1)}</small>
          </div>
        </div>

        {synergy && (
          <section className={`biz-partner ${synergy.active ? 'is-active' : ''}`}>
            <div>
              <p className="eyebrow">Бонус от партнёра</p>
              <h4>{synergy.title}</h4>
              <p className="muted">{synergy.detail}</p>
            </div>
            <span
              className={`biz-partner__state ${synergy.active ? 'is-active' : ''}`}
            >
              {synergy.active ? 'Активен' : 'Не активен'}
            </span>
          </section>
        )}
      </div>

      <div className="biz-col biz-col--actions">
        <div className="biz-actions-head">
          <span className="eyebrow">Действия</span>
          <ApPill ap={player.ap} />
        </div>
        <section className="biz-group">
          <h4 className="biz-group__title">Развитие</h4>
          <div className="biz-actions">
            <button
              type="button"
              className="action-card"
              disabled={upgradeState.disabled}
              onClick={() => upgradeBusiness(plotId)}
            >
              <span className="action-card__icon">↑</span>
              <span className="action-card__body">
                <strong>
                  {business.level >= 3
                    ? 'Максимальный уровень 3 из 3'
                    : `Улучшить до уровня ${business.level + 1}`}
                </strong>
                <small>
                  {business.level >= 3
                    ? 'Выше уже некуда — бизнес на пике.'
                    : `${delta(forecast?.net, nextForecast?.net)} · выручка +${
                        Math.round(
                          (levelMultiplier((business.level + 1) as 2 | 3) /
                            levelMultiplier(business.level) -
                            1) *
                            100,
                        )
                      }%`}
                </small>
                <span className="action-card__meta">
                  {business.level >= 3
                    ? '—'
                    : `${formatMoney(upgrade)} · ${apCostLabel(1)}`}
                </span>
                {upgradeState.reason && (
                  <span
                    className={`action-card__reason ${upgradeState.reason === apBlocked ? 'action-card__reason--ap' : ''}`}
                  >
                    {upgradeState.reason}
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={repairState.disabled}
              onClick={() => repairBusiness(plotId)}
            >
              <span className="action-card__icon">✚</span>
              <span className="action-card__body">
                <strong>Ремонт</strong>
                <small>
                  {business.condition >= 100
                    ? 'Состояние 100% — здание в порядке.'
                    : `${delta(forecast?.net, repairedForecast?.net)} · состояние ${Math.round(
                        business.condition,
                      )}% → 100%`}
                </small>
                <span className="action-card__meta">
                  {business.condition >= 100
                    ? '—'
                    : `${formatMoney(repair)} · ${apCostLabel(1)}${
                        player.repairDiscount ? ' · скидка 10% за мастерскую' : ''
                      }`}
                </span>
                {repairState.reason && (
                  <span
                    className={`action-card__reason ${repairState.reason === apBlocked ? 'action-card__reason--ap' : ''}`}
                  >
                    {repairState.reason}
                  </span>
                )}
              </span>
            </button>
          </div>
        </section>

        <section className="biz-group">
          <h4 className="biz-group__title">Команда и режим</h4>
          <div className="biz-actions">
            <button
              type="button"
              className="action-card"
              disabled={staffState.disabled}
              onClick={() => toggleEmployee(plotId)}
            >
              <span className="action-card__icon">☺</span>
              <span className="action-card__body">
                <strong>
                  {business.employee ? 'Уволить сотрудника' : 'Нанять сотрудника'}
                </strong>
                <small>
                  {business.employee
                    ? `Выручка упадёт вдвое (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )}), зато исчезнет зарплата ${formatMoney(info.salary)}`
                    : `Выручка вырастет вдвое (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )}), зарплата ${formatMoney(info.salary)} в месяц`}
                </small>
                <span className="action-card__meta">{apCostLabel(0)}</span>
                {staffState.reason && (
                  <span className="action-card__reason">{staffState.reason}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={openState.disabled}
              onClick={() => toggleOpen(plotId)}
            >
              <span className="action-card__icon">{business.open ? '×' : '▶'}</span>
              <span className="action-card__body">
                <strong>{business.open ? 'Закрыть бизнес' : 'Открыть бизнес'}</strong>
                <small>
                  {business.open
                    ? `Доход остановится, зато не будет закупок и зарплаты. ${delta(
                        forecast?.net,
                        openForecast?.net,
                      )}`
                    : `Снова принимать покупателей. ${delta(
                        forecast?.net,
                        openForecast?.net,
                      )}`}
                </small>
                <span className="action-card__meta">{apCostLabel(0)}</span>
                {openState.reason && (
                  <span className="action-card__reason">{openState.reason}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={shiftState.disabled}
              onClick={() => workAtBusiness(plotId)}
            >
              <span className="action-card__icon">₽</span>
              <span className="action-card__body">
                <strong>Отработать смену</strong>
                <small>
                  +$150 в карман и +10% к выручке месяца ({delta(forecast?.net, shiftForecast?.net)})
                </small>
                <span className="action-card__meta">{apCostLabel(1)} · раз в месяц</span>
                {shiftState.reason && (
                  <span
                    className={`action-card__reason ${shiftState.reason === apBlocked ? 'action-card__reason--ap' : ''}`}
                  >
                    {shiftState.reason}
                  </span>
                )}
              </span>
            </button>
          </div>
        </section>

        <section className="biz-prices">
          <div className="biz-group__head">
            <h4 className="biz-group__title">Цены для гостей</h4>
            <span className="muted">Менять можно раз в месяц · {apCostLabel(0)}</span>
          </div>
          <div className="price-grid">
            {PRICE_OPTIONS.map((option) => {
              const active = business.priceLevel === option.level;
              const optionForecast = priceForecasts[option.level];
              return (
                <button
                  key={option.level}
                  type="button"
                  className={`price-option ${active ? 'is-active' : ''}`}
                  disabled={constructing || active || priceChanged}
                  aria-pressed={active}
                  onClick={() => changePrice(plotId, option.level)}
                >
                  <strong>{option.label}</strong>
                  <span>{option.short}</span>
                  <small>
                    {optionForecast
                      ? `прибыль ≈ ${formatSignedMoney(optionForecast.net)}`
                      : 'объект ещё строится'}
                  </small>
                </button>
              );
            })}
          </div>
          {priceChanged && (
            <p className="hint-text">
              Цены уже меняли в этом месяце. Следующее изменение — после итогов.
            </p>
          )}
        </section>

        {business.type === 'cafe' && (
          <section className="biz-service">
            <div>
              <p className="eyebrow">Для себя</p>
              <h4>Перекусить в кофейне</h4>
              <p className="muted">
                Оплата вернётся вам в выручку: сумма попадёт в доход месяца, а продукты
                спишутся в расходах.
              </p>
            </div>
            <div className="service-buttons">
              <button
                type="button"
                className="button"
                disabled={eatReason !== null}
                onClick={() => eatAtCafe(plotId, 'snack')}
              >
                Перекус · +50 к сытости · {formatMoney(snackPrice)}
              </button>
              <button
                type="button"
                className="button"
                disabled={eatReason !== null}
                onClick={() => eatAtCafe(plotId, 'meal')}
              >
                Обед · +100 к сытости · {formatMoney(mealPrice)}
              </button>
            </div>
            {eatReason && (
              <p className="action-card__reason action-card__reason--inline">
                {eatReason}
              </p>
            )}
          </section>
        )}

        {business.type === 'hotel' && (
          <section className="biz-service">
            <div>
              <p className="eyebrow">Для себя</p>
              <h4>Переночевать в своём отеле</h4>
              <p className="muted">
                Ночь за {formatMoney(sleepPrice)} вернётся в выручку. Сон полностью
                восстановит энергию и завершит месяц.
              </p>
            </div>
            <button
              type="button"
              className="button button--primary"
              disabled={sleepReason !== null}
              onClick={() => sleepAtHotel(plotId)}
            >
              Переночевать · энергия 100 · {formatMoney(sleepPrice)}
            </button>
            {sleepReason && (
              <p className="action-card__reason action-card__reason--inline">
                {sleepReason}
              </p>
            )}
          </section>
        )}

        <section className="biz-sell">
          <div>
            <p className="eyebrow">Продажа банку</p>
            <strong>{formatMoney(saleValue)}</strong>
            <p className="muted">
              Банк выкупит участок и постройку за 70% стоимости. Участок снова станет
              свободным.
            </p>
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
        </section>
      </div>
    </div>
  );
}
