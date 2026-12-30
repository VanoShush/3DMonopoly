import { useEffect, useRef } from 'react';
import { CYCLE_SECONDS } from '../data/balance';
import { PLOT_DEFS, SQUARE, plotCorners } from '../data/plots';
import { QUESTS, activeQuest } from '../data/quests';
import { questTarget } from '../data/questTargets';
import {
  BRIDGE,
  LAKE,
  RIVER,
  ROADS,
  WORLD_BOUNDS,
} from '../data/world';
import { useGame } from '../store/gameStore';
import { BUSINESS_MAP_COLOR } from './businessVisuals';
import { ApBadge } from './ApBadge';
import { apCostLabel, apReason } from './apCopy';
import { TutorialCard } from './TutorialCard';
import {
  clockLabel,
  dayPart,
  formatMoney,
  monthLabel,
  monthProgress,
} from '../utils/format';

function barTone(value: number): string {
  if (value <= 20) return 'bar--danger';
  if (value <= 45) return 'bar--warn';
  return '';
}

function StatBar({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: string;
}) {
  return (
    <div className="stat-row">
      <span className="stat-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="stat-row__body">
        <div className="stat-row__label">
          <span>{label}</span>
          <b>{Math.round(value)}</b>
        </div>
        <div className="bar">
          <i
            className={`bar__fill ${barTone(value)}`}
            style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const draw = () => {
      const state = useGame.getState();
      const width = canvas.width;
      const height = canvas.height;
      context.clearRect(0, 0, width, height);

      context.fillStyle = '#172e25';
      context.fillRect(0, 0, width, height);

      const minX = WORLD_BOUNDS.minX;
      const maxX = WORLD_BOUNDS.maxX;
      const minZ = WORLD_BOUNDS.minZ;
      const maxZ = WORLD_BOUNDS.maxZ;
      const sx = (width - 28) / (maxX - minX);
      const sy = (height - 24) / (maxZ - minZ);
      const mapX = (x: number) => 14 + (x - minX) * sx;
      const mapY = (z: number) => 12 + (z - minZ) * sy;

      const trace = (points: Array<[number, number]>) => {
        context.beginPath();
        points.forEach(([x, z], index) => {
          if (index === 0) context.moveTo(mapX(x), mapY(z));
          else context.lineTo(mapX(x), mapY(z));
        });
      };

      context.save();
      context.beginPath();
      context.rect(
        mapX(WORLD_BOUNDS.minX),
        mapY(WORLD_BOUNDS.minZ),
        (maxX - minX) * sx,
        (maxZ - minZ) * sy,
      );
      context.clip();

      context.fillStyle = '#668158';
      context.fillRect(
        mapX(WORLD_BOUNDS.minX),
        mapY(WORLD_BOUNDS.minZ),
        (maxX - minX) * sx,
        (maxZ - minZ) * sy,
      );

      context.fillStyle = '#4b7f92';
      context.beginPath();
      context.ellipse(
        mapX(LAKE.x),
        mapY(LAKE.z),
        LAKE.rx * sx,
        LAKE.rz * sy,
        0,
        0,
        Math.PI * 2,
      );
      context.fill();

      context.strokeStyle = '#4b7f92';
      context.lineWidth = RIVER.width * ((sx + sy) / 2);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      trace(RIVER.points);
      context.stroke();

      for (const road of ROADS) {
        context.strokeStyle =
          road.kind === 'road'
            ? '#a9a088'
            : road.kind === 'lane'
              ? '#9a947e'
              : '#8f8669';
        context.lineWidth = road.width * ((sx + sy) / 2);
        trace(road.points);
        context.stroke();
      }

      context.fillStyle = '#b7a47f';
      context.fillRect(
        mapX(BRIDGE.x - BRIDGE.width / 2),
        mapY(BRIDGE.z - BRIDGE.depth / 2),
        BRIDGE.width * sx,
        BRIDGE.depth * sy,
      );

      context.fillStyle = '#c2b394';
      context.fillRect(
        mapX(SQUARE.x - SQUARE.width / 2),
        mapY(SQUARE.z - SQUARE.depth / 2),
        SQUARE.width * sx,
        SQUARE.depth * sy,
      );

      for (const plotDef of PLOT_DEFS) {
        const plot = state.plots[plotDef.id];
        if (!plot) continue;
        const corners = plotCorners(plotDef);
        context.beginPath();
        corners.forEach((corner, index) => {
          if (index === 0) context.moveTo(mapX(corner.x), mapY(corner.z));
          else context.lineTo(mapX(corner.x), mapY(corner.z));
        });
        context.closePath();
        context.fillStyle = plot.ownerId
          ? 'rgba(180, 113, 79, 0.9)'
          : 'rgba(126, 150, 105, 0.72)';
        context.fill();
        context.strokeStyle = plot.ownerId
          ? 'rgba(240, 208, 148, 0.72)'
          : 'rgba(220, 226, 200, 0.28)';
        context.lineWidth = 1;
        context.stroke();
        if (plot.business) {
          context.fillStyle = BUSINESS_MAP_COLOR[plot.business.type];
          context.beginPath();
          context.arc(
            mapX(plotDef.x),
            mapY(plotDef.z),
            2.6,
            0,
            Math.PI * 2,
          );
          context.fill();
        }
      }

      context.restore();

      const player = state.player;
      const px = mapX(player.x);
      const py = mapY(player.z);
      context.save();
      context.translate(px, py);
      context.rotate(-player.yaw + Math.PI);
      context.fillStyle = '#f4d27a';
      context.beginPath();
      context.moveTo(0, -7);
      context.lineTo(5, 5);
      context.lineTo(-5, 5);
      context.closePath();
      context.fill();
      context.restore();

      const target = questTarget(activeQuest(state.player.questStage)?.id);
      if (
        target &&
        (target.kind === 'npc' ||
          target.kind === 'ambientNpc' ||
          target.kind === 'landmark' ||
          target.kind === 'workshop') &&
        target.x !== undefined &&
        target.z !== undefined
      ) {
        context.fillStyle = '#f5cf74';
        context.beginPath();
        context.arc(mapX(target.x), mapY(target.z), 4, 0, Math.PI * 2);
        context.fill();
      }

      context.strokeStyle = 'rgba(233, 215, 174, 0.35)';
      context.lineWidth = 2;
      context.strokeRect(1, 1, width - 2, height - 2);
    };

    draw();
    const interval = window.setInterval(draw, 250);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="minimap-card">
      <div className="minimap-card__head">
        <span>Карта</span>
        <span>Tab</span>
      </div>
      <canvas ref={canvasRef} width={440} height={300} className="minimap-canvas" />
      <div className="minimap-legend">
        <span><i className="dot dot--you" /> вы</span>
        <span><i className="dot dot--business" /> бизнес</span>
        <span><i className="dot dot--quest" /> квест</span>
      </div>
    </div>
  );
}

export function Hud() {
  const player = useGame((state) => state.player);
  const cycle = useGame((state) => state.cycle);
  const cycleTime = useGame((state) => state.cycleTime);
  const villageScore = useGame((state) => state.villageScore);
  const openOverlay = useGame((state) => state.openOverlay);
  const togglePause = useGame((state) => state.togglePause);
  const takeNpcJob = useGame((state) => state.takeNpcJob);
  const questCardHidden = useGame((state) => state.questCardHidden);
  const setQuestCardHidden = useGame((state) => state.setQuestCardHidden);
  const hasBusiness = useGame((state) =>
    Object.values(state.plots).some(
      (plot) => plot.ownerId === state.player.id && plot.business !== null,
    ),
  );
  const quest = activeQuest(player.questStage);
  const questsDone = Math.min(QUESTS.length, player.questStage);
  const remainingMinutes = Math.max(
    0,
    Math.ceil((CYCLE_SECONDS - cycleTime) / 60),
  );
  const progress = monthProgress(cycleTime) * 100;
  const workApBlocked = player.ap < 1;
  const workApReason = apReason(player);

  return (
    <div className="hud">
      <div
        className="hud-vignette"
        style={{ opacity: Math.max(0, (45 - player.health) / 100) }}
      />

      <TutorialCard />

      <div className="hud-top-left">
        <div className="hud-player">
          <div className={`hud-portrait hud-portrait--${player.character}`}>
            <span />
          </div>
          <div className="hud-player__info">
            <p className="eyebrow">Владелец долины</p>
            <strong>{player.name}</strong>
            <span className="hud-cash">{formatMoney(player.cash)}</span>
          </div>
          <ApBadge ap={player.ap} />
        </div>

        <div className="hud-date">
          <div className="hud-date__row">
            <div>
              <strong>{monthLabel(cycle)}</strong>
              <span>{dayPart(cycleTime)} · {clockLabel(cycleTime)}</span>
            </div>
            <div className="hud-date__left">
              <b>{remainingMinutes}</b>
              <span>мин</span>
            </div>
          </div>
          <div className="month-progress">
            <i style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="hud-top-right">
        <div className="hud-buttons">
          <button type="button" onClick={() => openOverlay('map')} title="Карта (Tab)">
            <span>▦</span> Карта
          </button>
          <button type="button" onClick={() => openOverlay('journal')} title="Журнал (J)">
            <span>▤</span> Журнал
          </button>
          <button type="button" onClick={() => openOverlay('leaders')} title="Лидеры (L)">
            <span>♛</span> Лидеры
          </button>
          <button type="button" onClick={togglePause} title="Пауза (Esc)">
            <span>Ⅱ</span> Пауза
          </button>
        </div>

        {questCardHidden ? (
          <button
            type="button"
            className="quest-chip"
            aria-label={`Показать личный сюжет: выполнено ${questsDone} из ${QUESTS.length}`}
            onClick={() => setQuestCardHidden(false)}
          >
            <span>Личный сюжет</span>
            <b>
              {questsDone}/{QUESTS.length}
            </b>
          </button>
        ) : (
          <div className="quest-card">
            <div className="quest-card__head">
              <span className="eyebrow">Личный сюжет</span>
              <span className="quest-card__tools">
                <span className="quest-step">
                  {questsDone}/{QUESTS.length}
                </span>
                <button
                  type="button"
                  className="quest-card__close"
                  aria-label="Скрыть личный сюжет"
                  title="Скрыть"
                  onClick={() => setQuestCardHidden(true)}
                >
                  ×
                </button>
              </span>
            </div>
            <h3>{quest?.title ?? 'Свободная игра'}</h3>
            <p>{quest?.objective ?? 'Развивайте долину и наращивайте капитал.'}</p>
            <div className="quest-card__reward">
              <span>Награда</span>
              <b>{quest?.rewardText ?? 'капитал'}</b>
            </div>
          </div>
        )}
      </div>

      <div className="hud-bottom-left">
        <div className="stats-card">
          <div className="stats-card__head">
            <span>Состояние</span>
            <span className="village-score">Деревня · {villageScore}</span>
          </div>
          <StatBar label="Здоровье" value={player.health} icon="✚" />
          <StatBar label="Голод" value={player.hunger} icon="◒" />
          <StatBar label="Энергия" value={player.energy} icon="ϟ" />
        </div>

        {!hasBusiness && (
          <button
            type="button"
            className="hud-work-button"
            disabled={workApBlocked || player.workedCycle === cycle}
            title={workApBlocked ? workApReason ?? undefined : undefined}
            onClick={takeNpcJob}
          >
            <span>
              {player.workedCycle === cycle
                ? 'Смена уже отработана'
                : 'Подработка у NPC'}
            </span>
            <b>
              {player.workedCycle === cycle
                ? '—'
                : workApBlocked
                  ? `Нужно ${apCostLabel(1)}`
                  : `+$80 · ${apCostLabel(1)}`}
            </b>
          </button>
        )}
      </div>

      <div className="hud-bottom-right">
        <Minimap />
        <div className="hud-hint-line">
          <span>WASD</span> двигаться · <span>Shift</span> бежать · <span>Space</span>{' '}
          прыжок · <span>F</span> факел · <span>ЛКМ</span> мышь · <span>Esc</span>{' '}
          пауза
        </div>
      </div>
    </div>
  );
}
