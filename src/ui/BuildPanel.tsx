import {
  BUSINESS_LIST,
  PLOT_PRICES,
} from '../data/balance';
import {
  canBuildOnPlot,
  licenseCost,
} from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import { activeBusinessTypes } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { synergyCopy } from './synergyText';

interface BuildPanelProps {
  plotId: string;
}

export function BuildPanel({ plotId }: BuildPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const buildBusiness = useGame((state) => state.buildBusiness);
  const plot = plots[plotId];
  const activeTypes = activeBusinessTypes(plots, player.id);

  if (!def || !plot) return null;

  const count = Object.values(plots).filter(
    (item) => item.ownerId === player.id && item.business,
  ).length;
  const license = licenseCost(count, player.freeLicense);

  return (
    <div className="build-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Свободный участок</p>
          <h3>Что здесь построить?</h3>
        </div>
        <div className="resource-pills">
          <span>AP <b>{player.ap}</b></span>
          <span>Лицензия <b>{license === 0 ? 'бесплатно' : formatMoney(license)}</b></span>
        </div>
      </div>

      <div className="build-grid">
        {BUSINESS_LIST.map((business) => {
          const sizeOk = canBuildOnPlot(business.type, def);
          const total = business.buildCost + license;
          const affordable = player.cash >= total;
          const hasAp = player.ap >= 1;
          const disabled = !sizeOk || !affordable || !hasAp;
          const reason = !sizeOk
            ? `Нужен участок ${business.size} или больше`
            : !hasAp
              ? 'Нужен 1 AP'
              : !affordable
                ? `Не хватает ${formatMoney(total - player.cash)}`
                : null;
          const synergy = synergyCopy(business.type, activeTypes);

          return (
            <article className={`build-card ${disabled ? 'is-disabled' : ''}`} key={business.type}>
              <div
                className="build-card__scene"
                style={{
                  background: `linear-gradient(145deg, #${business.accent
                    .toString(16)
                    .padStart(6, '0')}33, #${business.color
                    .toString(16)
                    .padStart(6, '0')}66)`,
                }}
              >
                <span className={`build-card__model build-card__model--${business.type}`} />
                <span className="build-card__size">{business.size}</span>
              </div>
              <div className="build-card__body">
                <h4>{business.name}</h4>
                <p>
                  Базовая выручка {formatMoney(business.baseRevenue)} в месяц.
                  {business.size === 'S'
                    ? ' Компактный формат.'
                    : business.size === 'M'
                      ? ' Средний формат.'
                      : ' Крупный объект.'}
                </p>
                {synergy && (
                  <p
                    className={`build-card__synergy ${
                      synergy.active ? 'is-active' : ''
                    }`}
                  >
                    <strong>{synergy.title}</strong> {synergy.detail}
                  </p>
                )}
                <dl className="mini-stats">
                  <div>
                    <dt>Стройка</dt>
                    <dd>{formatMoney(business.buildCost)}</dd>
                  </div>
                  <div>
                    <dt>Лицензия</dt>
                    <dd>{license === 0 ? '0' : formatMoney(license)}</dd>
                  </div>
                  <div>
                    <dt>Зарплата</dt>
                    <dd>{formatMoney(business.salary)}/мес</dd>
                  </div>
                </dl>
                {reason && <p className="disabled-reason">{reason}</p>}
                <button
                  type="button"
                  className="button button--primary button--block"
                  disabled={disabled}
                  onClick={() => buildBusiness(plotId, business.type)}
                >
                  Строить · {formatMoney(total)}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="build-footnote">
        <span>Участок {def.size} · куплен за {formatMoney(PLOT_PRICES[def.size])}</span>
        <span>Стройка занимает текущий месяц. Доход начнётся со следующего.</span>
      </div>
    </div>
  );
}
