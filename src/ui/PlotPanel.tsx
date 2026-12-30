import { useState } from 'react';
import { BUSINESS_DEFS, BUSINESS_LIST } from '../data/balance';
import { canBuildOnPlot } from '../data/businesses';
import { DISTRICT_LABELS, PLOT_BY_ID } from '../data/plots';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { ApPill } from './ApBadge';
import { BuildPanel } from './BuildPanel';
import { BusinessPanel } from './BusinessPanel';
import { Overlay } from './Overlay';
import { apCostLabel, apReason } from './apCopy';
import { businessStatus, businessStatusLabel } from './businessCopy';

export function PlotPanel() {
  const selectedPlotId = useGame((state) => state.selectedPlotId);
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const buyPlot = useGame((state) => state.buyPlot);
  const [buyArmed, setBuyArmed] = useState(false);

  if (!selectedPlotId) return null;
  const def = PLOT_BY_ID[selectedPlotId];
  const plot = plots[selectedPlotId];
  if (!def || !plot) return null;

  const own = plot.ownerId === player.id;
  const apBlocked = apReason(player);
  const moneyShort = player.cash < def.price;
  const availableTypes = BUSINESS_LIST.filter((business) =>
    canBuildOnPlot(business.type, def),
  ).map((business) => business.name);

  if (own && plot.business) {
    const info = BUSINESS_DEFS[plot.business.type];
    return (
      <Overlay
        title={`${info.name} · участок №${def.index + 1}`}
        subtitle={`${DISTRICT_LABELS[def.district]} · уровень ${plot.business.level} из 3 · ${businessStatusLabel(
          businessStatus(plot.business),
        )}`}
        wide
      >
        <BusinessPanel plotId={plot.id} />
      </Overlay>
    );
  }

  const footer = !own ? (
    <div className="panel-footer-row">
      <div>
        <span className="muted">Цена участка</span>
        <strong className="price">{formatMoney(def.price)}</strong>
      </div>
      <div className="panel-footer-actions">
        {apBlocked && <span className="footer-reason footer-reason--ap">{apBlocked}</span>}
        {!apBlocked && moneyShort && (
          <span className="footer-reason">
            Не хватает {formatMoney(def.price - player.cash)}
          </span>
        )}
        <ApPill ap={player.ap} />
        <button
          type="button"
          className="button button--primary"
          disabled={moneyShort || apBlocked !== null}
          onClick={() => {
            if (!buyArmed) {
              setBuyArmed(true);
              return;
            }
            buyPlot(def.id);
          }}
          onBlur={() => setBuyArmed(false)}
        >
          {buyArmed ? 'Подтвердить покупку' : `Купить участок · ${apCostLabel(1)}`}
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <Overlay
      title={`Участок №${def.index + 1}`}
      subtitle={`Размер ${def.size} · ${DISTRICT_LABELS[def.district]} · ${formatMoney(def.price)}`}
      wide
      footer={footer}
    >
      {!own && (
        <div className="buy-layout">
          <div className="plot-preview">
            <div className="plot-preview__grid">
              {Array.from({ length: 9 }).map((_, index) => (
                <span key={index} className={index === 4 ? 'is-center' : ''} />
              ))}
            </div>
            <div className="plot-preview__label">
              <span>{def.size}</span>
              <small>
                {def.width} × {def.depth} м
              </small>
            </div>
          </div>
          <div className="buy-copy">
            <p className="eyebrow">Свободная земля · {DISTRICT_LABELS[def.district]}</p>
            <h3>Ваш будущий бизнес</h3>
            <p>
              Купите участок — он станет вашим. На нём можно построить заведение, а если
              передумаете, банк выкупит участок с постройкой за 70% стоимости.
            </p>
            <ul className="check-list">
              <li>Можно построить: {availableTypes.join(', ')}</li>
              <li>Налог на имущество: 1% стоимости в месяц</li>
              <li>Покупка занимает {apCostLabel(1)}</li>
              <li>Лицензия на бизнес — у Марины на площади</li>
            </ul>
            {player.questStage === 2 && (
              <div className="callout callout--gold">
                Это закроет квест «Первая сделка»: {formatMoney(700)} и бесплатная
                лицензия у Марины на площади.
              </div>
            )}
          </div>
        </div>
      )}

      {own && !plot.business && <BuildPanel plotId={plot.id} />}
    </Overlay>
  );
}
