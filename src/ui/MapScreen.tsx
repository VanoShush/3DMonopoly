import { BUSINESS_DEFS } from '../data/balance';
import { NPCS } from '../data/npcs';
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
} from '../data/plots';
import { calculateCapital } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, plural } from '../utils/format';
import { Overlay } from './Overlay';

const MAP_MIN_X = -112;
const MAP_MAX_X = 112;
const MAP_MIN_Z = -132;
const MAP_MAX_Z = 92;
const MAP_PAD = 24;
const MAP_SIZE = 700;
const SCALE_X = (MAP_SIZE - MAP_PAD * 2) / (MAP_MAX_X - MAP_MIN_X);
const SCALE_Z = (MAP_SIZE - MAP_PAD * 2) / (MAP_MAX_Z - MAP_MIN_Z);

const mapX = (x: number) => MAP_PAD + (x - MAP_MIN_X) * SCALE_X;
const mapY = (z: number) => MAP_PAD + (z - MAP_MIN_Z) * SCALE_Z;

const BUSINESS_LETTER = { cafe: 'К', shop: 'М', hotel: 'О' } as const;

function BuildingBox({
  x,
  z,
  width,
  depth,
  label,
  tone,
}: {
  x: number;
  z: number;
  width: number;
  depth: number;
  label: string;
  tone: string;
}) {
  const px = mapX(x - width / 2);
  const py = mapY(z - depth / 2);
  return (
    <g>
      <rect
        x={px}
        y={py}
        width={width * SCALE_X}
        height={depth * SCALE_Z}
        rx={5}
        fill={tone}
        stroke="rgba(244, 232, 202, 0.5)"
        strokeWidth={1}
      />
      <text
        x={px + (width * SCALE_X) / 2}
        y={py + (depth * SCALE_Z) / 2 + 4}
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
        fill="#f6ead0"
      >
        {label}
      </text>
    </g>
  );
}

export function MapScreen() {
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const villageScore = useGame((state) => state.villageScore);
  const cycle = useGame((state) => state.cycle);
  const closeOverlay = useGame((state) => state.closeOverlay);
  const inspectPlot = useGame((state) => state.inspectPlot);
  const openOverlay = useGame((state) => state.openOverlay);

  const capital = calculateCapital(player.cash, plots);
  const owned = Object.values(plots).filter((plot) => plot.ownerId === player.id);
  const built = owned.filter((plot) => plot.business);
  const nikita = NPCS.find((npc) => npc.id === 'nikita');
  const marina = NPCS.find((npc) => npc.id === 'marina');
  const questStage = player.questStage;

  const px = mapX(player.x);
  const py = mapY(player.z);
  const rotation = (player.yaw * 180) / Math.PI;

  return (
    <Overlay
      title="Карта деревни"
      subtitle={`Тихие Ключи · ${formatMoney(capital)} капитала · ${owned.length} ${plural(owned.length, 'участок', 'участка', 'участков')}`}
      wide
      footer={
        <div className="journal-footer">
          <span className="muted">
            Нажмите на участок, чтобы открыть карточку и построить бизнес.
          </span>
          <button type="button" className="button button--primary" onClick={closeOverlay}>
            Вернуться в деревню <span className="key-cap">Tab</span>
          </button>
        </div>
      }
    >
      <div className="map-layout">
        <div className="map-board">
          <svg
            viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
            className="village-map"
            role="img"
            aria-label="Карта участков, площади и зданий деревни Тихие Ключи"
          >
            <defs>
              <pattern id="map-grass" width="16" height="16" patternUnits="userSpaceOnUse">
                <rect width="16" height="16" fill="#6f8a5c" />
                <circle cx="4" cy="5" r="1" fill="rgba(255,255,255,0.06)" />
                <circle cx="12" cy="11" r="1" fill="rgba(0,0,0,0.08)" />
              </pattern>
            </defs>

            <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} rx="18" fill="#172e25" />
            <rect
              x={mapX(-108)}
              y={mapY(-128)}
              width={216 * SCALE_X}
              height={216 * SCALE_Z}
              rx="10"
              fill="url(#map-grass)"
              stroke="rgba(228, 205, 157, 0.35)"
              strokeWidth="2"
            />

            <circle cx={mapX(-153)} cy={mapY(17)} r={31 * SCALE_X} fill="#4d7f92" opacity="0.6" />
            <text x={mapX(-153)} y={mapY(20)} textAnchor="middle" fontSize={11} fill="#cfe6e3">
              озеро
            </text>

            <rect
              x={mapX(-100)}
              y={mapY(-69)}
              width={200 * SCALE_X}
              height={7 * SCALE_Z}
              fill="#9a9080"
            />
            <rect
              x={mapX(-4)}
              y={mapY(-70)}
              width={8 * SCALE_X}
              height={152 * SCALE_Z}
              fill="#9a9080"
            />
            {[50, 80].map((z) => (
              <rect
                key={z}
                x={mapX(-92)}
                y={mapY(z - 3)}
                width={184 * SCALE_X}
                height={6 * SCALE_Z}
                fill="rgba(154, 144, 128, 0.55)"
              />
            ))}
            <rect
              x={mapX(-22)}
              y={mapY(-112)}
              width={44 * SCALE_X}
              height={44 * SCALE_Z}
              rx="4"
              fill="#c2b394"
              stroke="rgba(120, 100, 70, 0.5)"
              strokeWidth="1"
            />
            <text x={mapX(0)} y={mapY(-82)} textAnchor="middle" fontSize={11} fontWeight={600} fill="#4c4334">
              площадь
            </text>

            {PLOT_DEFS.map((plotDef) => {
              const plot = plots[plotDef.id];
              if (!plot) return null;
              const isOwn = plot.ownerId === player.id;
              const business = plot.business;
              const fill = business
                ? isOwn
                  ? '#b97b53'
                  : '#7d8a6b'
                : plot.ownerId
                  ? '#a76546'
                  : '#7e9569';
              const isQuestTarget = questStage === 2 && !plot.ownerId;
              const x = mapX(plotDef.x - 9.6);
              const y = mapY(plotDef.z - 9.6);
              const width = 19.2 * SCALE_X;
              const height = 19.2 * SCALE_Z;
              return (
                <g
                  key={plotDef.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Участок ${plotDef.index + 1}, ${plotDef.size}, ${plot.ownerId ? 'куплен' : 'свободен'}`}
                  className="map-plot"
                  onClick={() => inspectPlot(plotDef.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      inspectPlot(plotDef.id);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx={5}
                    fill={fill}
                    stroke={
                      isQuestTarget
                        ? '#f1ca76'
                        : isOwn
                          ? 'rgba(246, 218, 160, 0.9)'
                          : 'rgba(235, 240, 215, 0.35)'
                    }
                    strokeWidth={isQuestTarget || isOwn ? 2 : 1}
                    strokeDasharray={isQuestTarget ? '5 4' : undefined}
                  />
                  <text
                    x={x + width / 2}
                    y={y + height / 2 - 4}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fill="#f7eed9"
                  >
                    {plotDef.index + 1}
                  </text>
                  <text
                    x={x + width / 2}
                    y={y + height / 2 + 10}
                    textAnchor="middle"
                    fontSize={9}
                    fill="rgba(247, 238, 217, 0.86)"
                  >
                    {business
                      ? `${BUSINESS_LETTER[business.type]} · ${business.level}`
                      : isOwn
                        ? 'ваше'
                        : `${plotDef.size} · ${Math.round(plotDef.price / 100) / 10}k`}
                  </text>
                </g>
              );
            })}

            <BuildingBox
              x={TOWN_HALL_POSITION.x}
              z={TOWN_HALL_POSITION.z}
              width={20}
              depth={8}
              label="РАТУША"
              tone="#5c7166"
            />
            <BuildingBox
              x={WORKSHOP_POSITION.x}
              z={WORKSHOP_POSITION.z}
              width={11}
              depth={6.6}
              label="МАСТЕРСКАЯ"
              tone="#7c5a3d"
            />
            <BuildingBox
              x={NPC_CAFE_POSITION.x}
              z={NPC_CAFE_POSITION.z}
              width={10}
              depth={6}
              label="КАФЕ"
              tone="#9a6344"
            />
            <BuildingBox
              x={NPC_HOTEL_POSITION.x}
              z={NPC_HOTEL_POSITION.z}
              width={13}
              depth={8}
              label="ОТЕЛЬ"
              tone="#5c7484"
            />
            <BuildingBox
              x={CLINIC_POSITION.x}
              z={CLINIC_POSITION.z}
              width={9}
              depth={6}
              label="КЛИНИКА"
              tone="#6f7a72"
            />

            {nikita && (
              <g>
                <circle cx={mapX(nikita.x)} cy={mapY(nikita.z)} r={5} fill="#e8c979" />
                <text
                  x={mapX(nikita.x) + 8}
                  y={mapY(nikita.z) + 3}
                  fontSize={10}
                  fill="#f4e6c8"
                >
                  Никита
                </text>
              </g>
            )}
            {marina && (
              <g>
                <circle cx={mapX(marina.x)} cy={mapY(marina.z)} r={5} fill="#d89478" />
                <text
                  x={mapX(marina.x) + 8}
                  y={mapY(marina.z) + 3}
                  fontSize={10}
                  fill="#f4e6c8"
                >
                  Марина
                </text>
              </g>
            )}

            {questStage === 0 && nikita && (
              <g className="map-quest-ping">
                <circle
                  cx={mapX(nikita.x)}
                  cy={mapY(nikita.z)}
                  r={13}
                  fill="none"
                  stroke="#f3cd76"
                  strokeWidth="2"
                />
              </g>
            )}
            {questStage === 1 && (
              <g className="map-quest-ping">
                <circle
                  cx={mapX(WORKSHOP_POSITION.x)}
                  cy={mapY(WORKSHOP_POSITION.z)}
                  r={18}
                  fill="none"
                  stroke="#f3cd76"
                  strokeWidth="2"
                />
              </g>
            )}

            <g transform={`translate(${px} ${py}) rotate(${rotation})`}>
              <path
                d="M 0 -9 L 7 7 L 0 3 L -7 7 Z"
                fill="#f5d47c"
                stroke="#2e2a20"
                strokeWidth="1.5"
              />
            </g>
            <text x={px + 11} y={py + 4} fontSize={10} fontWeight={700} fill="#f7e8bf">
              вы
            </text>

            <text x={MAP_PAD} y={MAP_SIZE - 10} fontSize={10} fill="rgba(244, 232, 202, 0.55)">
              Phase 1 · 30 участков · {cycle} месяц
            </text>
          </svg>

          <div className="map-legend">
            <span><i className="legend-swatch legend-swatch--free" /> свободно</span>
            <span><i className="legend-swatch legend-swatch--owned" /> ваш участок</span>
            <span><i className="legend-swatch legend-swatch--business" /> бизнес</span>
            <span><i className="legend-dot legend-dot--quest" /> квест</span>
            <span><i className="legend-dot legend-dot--you" /> вы</span>
          </div>
        </div>

        <aside className="map-side">
          <div className="map-stats">
            <div>
              <span>Капитал</span>
              <b>{formatMoney(capital)}</b>
            </div>
            <div>
              <span>Участки</span>
              <b>{owned.length} / 30</b>
            </div>
            <div>
              <span>Бизнесы</span>
              <b>{built.length} {plural(built.length, 'объект', 'объекта', 'объектов')}</b>
            </div>
            <div>
              <span>Репутация</span>
              <b>{villageScore}</b>
            </div>
          </div>

          <div className="map-side__section">
            <div className="section-heading section-heading--tight">
              <div>
                <p className="eyebrow">Ваши владения</p>
                <h4>{owned.length ? 'Управление объектами' : 'Пока пусто'}</h4>
              </div>
            </div>
            <div className="map-plot-list">
              {owned.length === 0 && (
                <p className="hint-text">
                  Купите первый участок на карте. Квест «Первая сделка» даст
                  скидку и бесплатную лицензию.
                </p>
              )}
              {owned.map((plot) => {
                const def = PLOT_DEFS.find((item) => item.id === plot.id);
                if (!def) return null;
                return (
                  <button
                    type="button"
                    key={plot.id}
                    className="map-plot-row"
                    onClick={() => inspectPlot(plot.id)}
                  >
                    <span className="map-plot-row__num">{def.index + 1}</span>
                    <span>
                      <strong>
                        {plot.business
                          ? BUSINESS_DEFS[plot.business.type].name
                          : 'Свободный участок'}
                      </strong>
                      <small>
                        {def.size} · {plot.business ? `ур. ${plot.business.level}` : 'можно строить'}
                      </small>
                    </span>
                    <b>→</b>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="map-side__section">
            <p className="eyebrow">Быстрые действия</p>
            <div className="map-actions">
              <button type="button" className="button" onClick={() => openOverlay('journal')}>
                Журнал заданий
              </button>
              <button type="button" className="button" onClick={() => openOverlay('leaders')}>
                Рейтинг долины
              </button>
            </div>
            <p className="hint-text">
              Карта работает как удалённый доступ к вашим участкам. Есть в
              деревне и другие места: кафе, отель, клиника и мастерская.
            </p>
          </div>
        </aside>
      </div>
    </Overlay>
  );
}
