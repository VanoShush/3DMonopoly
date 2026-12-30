import { BUSINESS_LIST } from '../data/balance';
import { canBuildOnPlot, licenseCost } from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import { activeBusinessTypes, projectBusinessAtFullLoad } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney, plural } from '../utils/format';
import { BUILD_LEAD } from './businessCopy';
import { supportBonusState, synergyCopy } from './synergyText';

interface BuildPanelProps {
  plotId: string;
}

export function BuildPanel({ plotId }: BuildPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const villageScore = useGame((state) => state.villageScore);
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
          <p className="muted build-lead">
            Стройка занимает текущий месяц, а доход пойдёт со следующего. Цифры ниже —
            при полной загрузке: уровень 1, сотрудник, обычная цена.
          </p>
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
              ? 'Нужно 1 AP'
              : !affordable
                ? `Не хватает ${formatMoney(total - player.cash)}`
                : null;
          const boosted = synergyCopy(business.type, activeTypes);
          const support = supportBonusState(business.type, activeTypes);
          const lead = support ?? boosted;
          const projection = projectBusinessAtFullLoad(
            def,
            business.type,
            villageScore,
            activeTypes,
            total,
          );

          return (
            <article
              className={`build-card ${disabled ? 'is-disabled' : ''}`}
              key={business.type}
            >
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
                <p>{BUILD_LEAD[business.type]}</p>
                {lead && (
                  <p
                    className={`build-card__synergy ${lead.active ? 'is-active' : ''}`}
                  >
                    <strong>{lead.title}</strong> {lead.detail}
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
                <div className="build-card__projection">
                  <span>При полной загрузке</span>
                  <b>{formatSignedMoney(projection.net)} в месяц</b>
                  <small>
                    {projection.paybackMonths !== null
                      ? `Окупится примерно за ${projection.paybackMonths} ${plural(
                          projection.paybackMonths,
                          'месяц',
                          'месяца',
                          'месяцев',
                        )}`
                      : 'Окупаемость зависит от загрузки и цены'}
                  </small>
                </div>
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
        <span>Участок {def.size} · куплен за {formatMoney(def.price)}</span>
        <span>Стройка занимает текущий месяц. Доход начнётся со следующего.</span>
      </div>
    </div>
  );
}
