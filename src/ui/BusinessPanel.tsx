import { useState } from 'react';
import {
  BUSINESS_DEFS,
  PROMOTER_CHANCE,
  PROMOTER_PITCHES,
  PROMOTER_SALARY,
  PROMOTER_SHARE_RATE,
} from '../data/balance';
import { BOARD_LIST, type BoardDef } from '../data/boards';
import {
  playerMealPrice,
  playerSleepPrice,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import type { BoardAd, PlayerState, PriceLevel } from '../data/types';
import { isAdAlive } from '../systems/boards';
import { capacityFor, plotTraffic, trafficCopy } from '../systems/demand';
import { activeBusinessTypes, forecastBusiness } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney } from '../utils/format';
import {
  PRICE_OPTIONS,
  businessStatus,
  businessStatusHeading,
  businessStatusLabel,
  businessStatusPhrase,
  conditionInfo,
  extraGuestsNote,
  guestsLabel,
  lastMonthSummary,
  lostGuestsWarning,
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

/** «Доска на площади» → «на площади»: чтобы не читалось «доска „Доска на площади“». */
function boardShortName(board: BoardDef): string {
  return board.name.replace(/^Доска\s+/, '');
}

function adLabel(board: BoardDef, ad: BoardAd): string {
  return `«${ad.name}» на доске «${boardShortName(board)}» (+${Math.round(ad.bonus * 100)}%)`;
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
  const hirePromoter = useGame((state) => state.hirePromoter);
  const dismissPromoter = useGame((state) => state.dismissPromoter);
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
  const traffic = plotTraffic(plotId);
  const trafficText = trafficCopy(traffic);

  const forecastCtx = { cycle, boards };
  const forecast = forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx);
  // Превью оплаты промоутера «за долю»: тот же прогноз, но с промоутером на 12% выручки.
  const shareForecast =
    business.open && !constructing
      ? forecastBusiness(def, business, plots, villageScore, player.id, forecastCtx, {
          promoter: 'share',
        })
      : null;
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

  const capacity = capacityFor(business.level, business.employee);
  const nextLevel = business.level < 3 ? ((business.level + 1) as 2 | 3) : null;
  const nextCapacity = nextLevel ? capacityFor(nextLevel, business.employee) : capacity;
  const staffCapacity = capacityFor(business.level, !business.employee);
  const currentAds = BOARD_LIST.flatMap((board) => {
    const ad = boards?.[board.id]?.current;
    return ad && ad.plotId === plotId ? [{ board, ad }] : [];
  });
  const activeAds = currentAds.filter(({ ad }) => isAdAlive(ad, plots));
  const removedAds = currentAds.filter(({ ad }) => !isAdAlive(ad, plots));
  const plannedAds = BOARD_LIST.flatMap((board) => {
    const ad = boards?.[board.id]?.next;
    return ad && ad.plotId === plotId ? [{ board, ad }] : [];
  });

  // Поправки к потоку показываем только у открытого бизнеса: у закрытого
  // гостей нет, и «реклама/цена/настроение» рядом с «0 из 8 мест» вводят в заблуждение.
  const multipliers: string[] = [];
  if (forecast && business.open) {
    const clients = forecast.clients;
    if (clients.adBoost > 0) {
      multipliers.push(`реклама +${Math.round(clients.adBoost * 100)}%`);
    }
    if (Math.abs(clients.villageBonus - 1) > 0.004) {
      const villageDelta = Math.round((clients.villageBonus - 1) * 100);
      if (villageDelta !== 0) {
        multipliers.push(
          `настроение деревни ${villageDelta > 0 ? '+' : '−'}${Math.abs(villageDelta)}%`,
        );
      }
    }
    if (clients.priceTraffic !== 1) {
      multipliers.push(`цена ×${clients.priceTraffic}`);
    }
  }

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
                <div className="biz-forecast__clients">
                  <div>
                    <span>Клиенты</span>
                    <b>
                      {forecast.clients.served} из {forecast.clients.capacity} мест
                    </b>
                  </div>
                  <small>
                    прохожие {forecast.clients.servedBase} · приглашения{' '}
                    {forecast.clients.servedInvited} · промоутер{' '}
                    {forecast.clients.servedPromoter}
                    {forecast.clients.servedExtra > 0 &&
                      ` · реклама/цена/репутация +${forecast.clients.servedExtra}`}
                  </small>
                </div>
                <div>
                  <span>Средний чек</span>
                  <b>{formatMoney(forecast.averageCheck)}</b>
                </div>
                <div>
                  <span>Выручка</span>
                  <b>{formatMoney(forecast.revenue)}</b>
                </div>
                <div className="biz-forecast__expenses">
                  <div className="biz-forecast__line">
                    <span>Расходы</span>
                    <b>−{formatMoney(forecast.expenses)}</b>
                  </div>
                  <div className="biz-forecast__sublines">
                    {(business.open || forecast.materials > 0) && (
                      <div>
                        <span>Сырьё</span>
                        <span>{formatMoney(forecast.materials)}</span>
                      </div>
                    )}
                    {forecast.salary > 0 && (
                      <div>
                        <span>Зарплата</span>
                        <span>{formatMoney(forecast.salary)}</span>
                      </div>
                    )}
                    {forecast.promoterPay > 0 && (
                      <div>
                        <span>Промоутер</span>
                        <span>{formatMoney(forecast.promoterPay)}</span>
                      </div>
                    )}
                    <div>
                      <span>Содержание и налоги</span>
                      <span>{formatMoney(forecast.upkeep)}</span>
                    </div>
                  </div>
                </div>
                {business.pendingRevenue > 0 && (
                  <div className="is-muted">
                    <span>Уже в копилке</span>
                    <b>+{formatMoney(business.pendingRevenue)}</b>
                  </div>
                )}
              </div>
              {multipliers.length > 0 && (
                <p className="biz-forecast__mods">
                  Поправки к потоку: {multipliers.join(' · ')}
                </p>
              )}
              {forecast.clients.extra > 0 && (
                <p className="biz-forecast__hint">{extraGuestsNote(forecast.clients.extra)}</p>
              )}
              {forecast.clients.lost > 0 && (
                <p className="biz-forecast__warning">
                  {lostGuestsWarning(forecast.clients.lost, business.employee, business.level)}
                </p>
              )}
              {!business.open ? (
                <p className="biz-forecast__warning">
                  Бизнес закрыт: гостей нет, доходов тоже. Содержание и налоги продолжают
                  начисляться.
                </p>
              ) : (
                forecast.net < 0 && (
                  <p className="biz-forecast__warning">
                    Гостей мало: расходы больше выручки. Пригласите жителей, наймите промоутера
                    или повесьте плакат на доске объявлений.
                  </p>
                )
              )}
              <p className="biz-forecast__note">
                Совпадёт с итогами месяца, если ничего не менять.
              </p>
            </>
          ) : (
            <p className="biz-forecast__note biz-forecast__note--big">
              Объект откроется в следующем месяце. Содержание и налоги начнутся с месяца
              открытия.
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
                ? 'Средний чек полный'
                : `Средний чек снижен на ${condition.lossPercent}%`}
            </small>
          </div>
          <div className="biz-fact">
            <span>Прошлый месяц</span>
            <b>
              {business.revenueLastCycle === 0 &&
              business.expensesLastCycle === 0 &&
              !business.lastClients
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
            <span>Оживлённость места</span>
            <b>{trafficText.title}</b>
            <small>{trafficText.detail}</small>
          </div>
          <div className="biz-fact">
            <span>Подработка</span>
            <b>
              {shiftDone ? 'Уже отработана' : shiftState.disabled ? 'Недоступна' : 'Доступна'}
            </b>
            <small>
              +$150 в карман и +10% к выручке месяца, стоит {apCostLabel(1)}
            </small>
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
                    : `Вместимость ${capacity} → ${guestsLabel(nextCapacity)} · ${delta(
                        forecast?.net,
                        nextForecast?.net,
                      )}`}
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
                    ? `Вместимость ${capacity} → ${guestsLabel(
                        staffCapacity,
                      )}, зарплата ${formatMoney(info.salary)} исчезнет (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )})`
                    : `Вместимость ${capacity} → ${guestsLabel(
                        staffCapacity,
                      )}, зарплата ${formatMoney(info.salary)}/мес (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )})`}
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
                    ? `Доход остановится; не будет зарплаты, сырья и промоутера, а содержание и налоги останутся. ${delta(
                        forecast?.net,
                        openForecast?.net,
                      )}`
                    : `Снова принимать гостей. ${delta(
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

        <section className="biz-group biz-promoter">
          <div className="biz-group__head">
            <h4 className="biz-group__title">Промоутер</h4>
            <span className="muted">0 ОД</span>
          </div>
          {constructing ? (
            <p className="hint-text">Промоутера можно нанять после открытия бизнеса.</p>
          ) : !business.open ? (
            <div className="biz-promoter__paused">
              {business.promoter ? (
                <>
                  <p className="muted">
                    Промоутер на паузе, пока бизнес закрыт: не получает оплату и не приводит
                    гостей.
                  </p>
                  <button
                    type="button"
                    className="button button--danger"
                    onClick={() => dismissPromoter(plotId)}
                  >
                    Уволить промоутера
                  </button>
                </>
              ) : (
                <p className="muted">
                  Бизнес закрыт — нанять промоутера можно после открытия.
                </p>
              )}
            </div>
          ) : !business.promoter ? (
            <div className="biz-actions">
              <button
                type="button"
                className="action-card"
                onClick={() => hirePromoter(plotId, 'salary')}
              >
                <span className="action-card__icon">₽</span>
                <span className="action-card__body">
                  <strong>Нанять за ЗП {formatMoney(PROMOTER_SALARY)}/мес</strong>
                  <small>
                    Платится каждый месяц, даже без гостей. Обойдёт {PROMOTER_PITCHES}{' '}
                    жителей, шанс согласия {Math.round(PROMOTER_CHANCE * 100)}%.
                  </small>
                </span>
              </button>
              <button
                type="button"
                className="action-card"
                onClick={() => hirePromoter(plotId, 'share')}
              >
                <span className="action-card__icon">%</span>
                <span className="action-card__body">
                  <strong>Нанять за {Math.round(PROMOTER_SHARE_RATE * 100)}% выручки</strong>
                  <small>
                    ≈ {formatMoney(shareForecast?.promoterPay ?? 0)} в этом месяце; при нуле
                    гостей — $0.
                  </small>
                </span>
              </button>
            </div>
          ) : (
            <div className="biz-promoter__active">
              <p>
                <strong>Промоутер работает:</strong>{' '}
                {business.promoter === 'salary'
                  ? `ЗП ${formatMoney(PROMOTER_SALARY)}/мес`
                  : `${Math.round(PROMOTER_SHARE_RATE * 100)}% выручки (≈ ${formatMoney(
                      forecast?.promoterPay ?? 0,
                    )})`}
              </p>
              <p className="muted">
                Обойдёт {PROMOTER_PITCHES} жителей, согласятся{' '}
                {forecast?.clients.promoter ?? 0} (шанс {Math.round(PROMOTER_CHANCE * 100)}%).
              </p>
              <div className="biz-promoter__controls">
                {business.promoter === 'salary' ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => hirePromoter(plotId, 'share')}
                  >
                    Перейти на {Math.round(PROMOTER_SHARE_RATE * 100)}%
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button"
                    onClick={() => hirePromoter(plotId, 'salary')}
                  >
                    Перейти на ЗП {formatMoney(PROMOTER_SALARY)}
                  </button>
                )}
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => dismissPromoter(plotId)}
                >
                  Уволить
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="biz-group biz-ads">
          <div className="biz-group__head">
            <h4 className="biz-group__title">Реклама</h4>
            <span className="muted">покупка — на досках объявлений · 0 ОД</span>
          </div>
          <p className="muted">
            Сейчас:{' '}
            {activeAds.length > 0 || removedAds.length > 0
              ? [
                  ...activeAds.map(({ board, ad }) => adLabel(board, ad)),
                  ...removedAds.map(
                    ({ board, ad }) =>
                      `«${ad.name}» на доске «${boardShortName(board)}» — плакат снят (бизнес закрыт)`,
                  ),
                ].join(' · ')
              : 'плакатов нет'}
          </p>
          <p className="muted">
            На следующий месяц:{' '}
            {plannedAds.length > 0
              ? plannedAds.map(({ board, ad }) => adLabel(board, ad)).join(' · ')
              : 'не заказано'}
          </p>
          <p className="hint-text">
            Заказать плакат можно на досках объявлений:{' '}
            {BOARD_LIST.map((board) => `«${boardShortName(board)}»`).join(', ')}.
          </p>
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
