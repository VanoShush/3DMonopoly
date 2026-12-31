import { BUSINESS_LIST } from '../data/balance';
import { canBuildOnPlot } from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import { plotTraffic, trafficCopy } from '../systems/demand';
import { activeBusinessTypes, projectBusinessAtFullLoad } from '../systems/economy';
import { nextLicenseCost } from '../systems/licenses';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney, plural } from '../utils/format';
import { ApPill } from './ApBadge';
import { apReason } from './apCopy';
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

  const licenseCount = Math.max(0, player.licenses);
  const hasLicense = licenseCount >= 1;
  const nextLicense = nextLicenseCost(plots, player);
  const apBlocked = apReason(player);
  const trafficText = trafficCopy(plotTraffic(plotId));

  return (
    <div className="build-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Свободный участок</p>
          <h3>Что здесь построить?</h3>
          <p className="muted build-lead">
            Стройка занимает текущий месяц, а доход пойдёт со следующего. Доход зависит
            от гостей: их приводят прохожие, приглашения жителей, промоутер и плакаты на
            досках объявлений. Лицензию на бизнес продаёт Марина на площади — одна
            лицензия нужна на один бизнес. Цифры ниже — при полной загрузке: уровень 1,
            сотрудник, обычная цена.
          </p>
          <p className="muted build-lead">
            Оживлённость места: <strong>{trafficText.title}</strong> — {trafficText.detail}.
            У площади и на улицах гостей больше, чем в тихих уголках.
          </p>
        </div>
        <div className="resource-pills">
          <ApPill ap={player.ap} />
          <span>
            Лицензии <b>{licenseCount}</b>
          </span>
        </div>
      </div>

      <div className="build-grid">
        {BUSINESS_LIST.map((business) => {
          const sizeOk = canBuildOnPlot(business.type, def);
          const total = business.buildCost;
          const affordable = player.cash >= total;
          const disabled = !sizeOk || !hasLicense || apBlocked !== null || !affordable;
          const reason = !sizeOk
            ? `Нужен участок ${business.size} или больше`
            : !hasLicense
              ? 'Нужна лицензия — купите у Марины на площади'
              : apBlocked !== null
                ? apBlocked
                : !affordable
                  ? `Не хватает ${formatMoney(total - player.cash)}`
                  : null;
          const apTone = apBlocked !== null && reason === apBlocked ? 'disabled-reason--ap' : '';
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
                  <p className={`build-card__synergy ${lead.active ? 'is-active' : ''}`}>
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
                    <dd>{hasLicense ? `есть (в запасе ${licenseCount})` : 'нет — у Марины'}</dd>
                  </div>
                  <div>
                    <dt>Зарплата</dt>
                    <dd>{formatMoney(business.salary)}/мес</dd>
                  </div>
                  <div>
                    <dt>Содержание и налог</dt>
                    <dd>{formatMoney(projection.upkeep)}/мес</dd>
                  </div>
                </dl>
                <div className="build-card__projection">
                  <span>
                    При полной загрузке ({projection.clients}{' '}
                    {plural(projection.clients, 'гость', 'гостя', 'гостей')}, сотрудник)
                  </span>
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
                {reason && <p className={`disabled-reason ${apTone}`}>{reason}</p>}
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
        <span>
          Одна лицензия тратится на один бизнес. Следующая лицензия у Марины —{' '}
          {formatMoney(nextLicense)}.
        </span>
      </div>
    </div>
  );
}
