import { BUSINESS_DEFS } from '../data/balance';
import { NPCS } from '../data/npcs';
import { PLOT_DEFS, SQUARE, plotCorners } from '../data/plots';
import { activeQuest } from '../data/quests';
import { questTarget } from '../data/questTargets';
import { BUILDINGS } from '../data/villageLayout';
import {
  BRIDGE,
  LAKE,
  RIVER,
  ROADS,
  WORLD_BOUNDS,
} from '../data/world';
import { calculateCapital } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, plural } from '../utils/format';
import { BUSINESS_LETTER } from './businessVisuals';
import { Overlay } from './Overlay';

const MAP_MIN_X = WORLD_BOUNDS.minX - 4;
const MAP_MAX_X = WORLD_BOUNDS.maxX + 4;
const MAP_MIN_Z = WORLD_BOUNDS.minZ - 4;
const MAP_MAX_Z = WORLD_BOUNDS.maxZ + 4;
const MAP_PAD = 24;
const MAP_SIZE = 700;
const SCALE_X = (MAP_SIZE - MAP_PAD * 2) / (MAP_MAX_X - MAP_MIN_X);
const SCALE_Z = (MAP_SIZE - MAP_PAD * 2) / (MAP_MAX_Z - MAP_MIN_Z);
const SCALE = (SCALE_X + SCALE_Z) / 2;

const mapX = (x: number) => MAP_PAD + (x - MAP_MIN_X) * SCALE_X;
const mapY = (z: number) => MAP_PAD + (z - MAP_MIN_Z) * SCALE_Z;

function pathFrom(points: Array<[number, number]>): string {
  return points
    .map(([x, z], index) => `${index === 0 ? 'M' : 'L'} ${mapX(x)} ${mapY(z)}`)
    .join(' ');
}

const ROAD_COLORS: Record<string, { casing: string; fill: string }> = {
  road: { casing: '#5e594b', fill: '#a9a088' },
  lane: { casing: '#5d5a4c', fill: '#9a947e' },
  dirt: { casing: '#5e5844', fill: '#8f8669' },
};

function BuildingBox({
  x,
  z,
  width,
  depth,
  label,
  tone,
  rotation = 0,
}: {
  x: number;
  z: number;
  width: number;
  depth: number;
  label: string;
  tone: string;
  rotation?: number;
}) {
  const cx = mapX(x);
  const cy = mapY(z);
  const cx0 = mapX(x - width / 2);
  const cy0 = mapY(z - depth / 2);
  const w = width * SCALE_X;
  const h = depth * SCALE_Z;
  const degrees = (rotation * 180) / Math.PI;
  return (
    <g transform={`rotate(${(-degrees).toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})`}>
      <rect
        x={cx0}
        y={cy0}
        width={w}
        height={h}
        rx={5}
        fill={tone}
        stroke="rgba(244, 232, 202, 0.5)"
        strokeWidth={1}
      />
      {/* Фасадная сторона модели — локальный +Z, на мини-карте это нижняя грань. */}
      <line
        x1={cx0 + 3}
        y1={cy0 + h}
        x2={cx0 + w - 3}
        y2={cy0 + h}
        stroke="#f2d584"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <text
        transform={`rotate(${degrees.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)})`}
        x={cx}
        y={cy + 4}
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
  const questId = activeQuest(questStage)?.id;
  const questPointRaw = questTarget(questId);
  const questPoint =
    questPointRaw &&
    (questPointRaw.kind === 'npc' ||
      questPointRaw.kind === 'ambientNpc' ||
      questPointRaw.kind === 'landmark' ||
      questPointRaw.kind === 'workshop') &&
    questPointRaw.x !== undefined &&
    questPointRaw.z !== undefined
      ? { x: questPointRaw.x, z: questPointRaw.z }
      : null;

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
              <clipPath id="map-land-clip">
                <rect
                  x={mapX(WORLD_BOUNDS.minX)}
                  y={mapY(WORLD_BOUNDS.minZ)}
                  width={(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) * SCALE_X}
                  height={(WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ) * SCALE_Z}
                  rx="10"
                />
              </clipPath>
            </defs>

            <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} rx="18" fill="#172e25" />
            <rect
              x={mapX(WORLD_BOUNDS.minX)}
              y={mapY(WORLD_BOUNDS.minZ)}
              width={(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) * SCALE_X}
              height={(WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ) * SCALE_Z}
              rx="10"
              fill="url(#map-grass)"
              stroke="rgba(228, 205, 157, 0.35)"
              strokeWidth="2"
            />

            <g clipPath="url(#map-land-clip)">
              <ellipse
                cx={mapX(LAKE.x)}
                cy={mapY(LAKE.z)}
                rx={LAKE.rx * SCALE_X}
                ry={LAKE.rz * SCALE_Z}
                fill="#4b7f92"
                stroke="#7aa3ad"
                strokeWidth="1.5"
              />
              <path
                d={pathFrom(RIVER.points)}
                fill="none"
                stroke="#7aa3ad"
                strokeWidth={RIVER.width * SCALE + 2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={pathFrom(RIVER.points)}
                fill="none"
                stroke="#4b7f92"
                strokeWidth={RIVER.width * SCALE}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {ROADS.map((road) => {
                const colors = ROAD_COLORS[road.kind];
                return (
                  <g key={road.id}>
                    <path
                      d={pathFrom(road.points)}
                      fill="none"
                      stroke={colors.casing}
                      strokeWidth={road.width * SCALE + 2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={pathFrom(road.points)}
                      fill="none"
                      stroke={colors.fill}
                      strokeWidth={road.width * SCALE}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}

              <g>
                <rect
                  x={mapX(BRIDGE.x - BRIDGE.width / 2)}
                  y={mapY(BRIDGE.z - BRIDGE.depth / 2)}
                  width={BRIDGE.width * SCALE_X}
                  height={BRIDGE.depth * SCALE_Z}
                  rx="2"
                  fill="#b7a47f"
                  stroke="#6f5d42"
                  strokeWidth="1.2"
                />
                {[-14, -7, 0, 7, 14].map((offset) => (
                  <line
                    key={offset}
                    x1={mapX(BRIDGE.x + offset)}
                    y1={mapY(BRIDGE.z - BRIDGE.depth / 2 + 0.6)}
                    x2={mapX(BRIDGE.x + offset)}
                    y2={mapY(BRIDGE.z + BRIDGE.depth / 2 - 0.6)}
                    stroke="rgba(95, 77, 52, 0.5)"
                    strokeWidth="1"
                  />
                ))}
              </g>

              <rect
                x={mapX(SQUARE.x - SQUARE.width / 2)}
                y={mapY(SQUARE.z - SQUARE.depth / 2)}
                width={SQUARE.width * SCALE_X}
                height={SQUARE.depth * SCALE_Z}
                rx="4"
                fill="#c2b394"
                stroke="rgba(120, 100, 70, 0.5)"
                strokeWidth="1"
              />
              <text
                x={mapX(SQUARE.x)}
                y={mapY(SQUARE.z) + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="#4c4334"
                pointerEvents="none"
              >
                площадь
              </text>
            </g>

            <g className="map-districts" pointerEvents="none">
              <text x={mapX(0)} y={mapY(-18)} textAnchor="middle">
                ЦЕНТР
              </text>
              <text
                x={mapX(74)}
                y={mapY(-36)}
                textAnchor="middle"
                transform={`rotate(72 ${mapX(74)} ${mapY(-36)})`}
              >
                РЕЧНАЯ УЛИЦА
              </text>
              <text x={mapX(-114)} y={mapY(-70)} textAnchor="middle">
                ХОЛМ
              </text>
              <text x={mapX(-6)} y={mapY(88)} textAnchor="middle">
                ЛУГА
              </text>
            </g>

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
              const isQuestTarget = questId === 'first_deal' && !plot.ownerId;
              const centerX = mapX(plotDef.x);
              const centerY = mapY(plotDef.z);
              const points = plotCorners(plotDef)
                .map((corner) => `${mapX(corner.x)},${mapY(corner.z)}`)
                .join(' ');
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
                  <polygon
                    points={points}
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
                    strokeLinejoin="round"
                  />
                  <text
                    x={centerX}
                    y={centerY - 2}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fill="#f7eed9"
                    pointerEvents="none"
                  >
                    {plotDef.index + 1}
                  </text>
                  <text
                    x={centerX}
                    y={centerY + 11}
                    textAnchor="middle"
                    fontSize={9}
                    fill="rgba(247, 238, 217, 0.86)"
                    pointerEvents="none"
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
              x={BUILDINGS['town-hall'].x}
              z={BUILDINGS['town-hall'].z}
              width={BUILDINGS['town-hall'].width}
              depth={BUILDINGS['town-hall'].depth}
              rotation={BUILDINGS['town-hall'].rotation}
              label="РАТУША"
              tone="#5c7166"
            />
            <BuildingBox
              x={BUILDINGS.workshop.x}
              z={BUILDINGS.workshop.z}
              width={BUILDINGS.workshop.width}
              depth={BUILDINGS.workshop.depth}
              rotation={BUILDINGS.workshop.rotation}
              label="МАСТЕРСКАЯ"
              tone="#7c5a3d"
            />
            <BuildingBox
              x={BUILDINGS['npc-cafe'].x}
              z={BUILDINGS['npc-cafe'].z}
              width={BUILDINGS['npc-cafe'].width}
              depth={BUILDINGS['npc-cafe'].depth}
              rotation={BUILDINGS['npc-cafe'].rotation}
              label="КАФЕ"
              tone="#9a6344"
            />
            <BuildingBox
              x={BUILDINGS['npc-hotel'].x}
              z={BUILDINGS['npc-hotel'].z}
              width={BUILDINGS['npc-hotel'].width}
              depth={BUILDINGS['npc-hotel'].depth}
              rotation={BUILDINGS['npc-hotel'].rotation}
              label="ОТЕЛЬ"
              tone="#5c7484"
            />
            <BuildingBox
              x={BUILDINGS.clinic.x}
              z={BUILDINGS.clinic.z}
              width={BUILDINGS.clinic.width}
              depth={BUILDINGS.clinic.depth}
              rotation={BUILDINGS.clinic.rotation}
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

            {questPoint && (
              <g className="map-quest-ping">
                <circle
                  cx={mapX(questPoint.x)}
                  cy={mapY(questPoint.z)}
                  r={14}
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
              Phase 1 · {PLOT_DEFS.length} участков · {cycle} месяц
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
              <b>{owned.length} / {PLOT_DEFS.length}</b>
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
