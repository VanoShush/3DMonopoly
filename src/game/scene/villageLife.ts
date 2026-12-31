import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  type MeshToonMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CYCLE_SECONDS } from '../../data/balance';
import { BOARD_DEFS } from '../../data/boards';
import { PLOT_BY_ID } from '../../data/plots';
import {
  DISTRICTS,
  DISTRICT_DEFS,
  RESIDENTS,
  type ResidentDef,
  type ResidentLook,
} from '../../data/residents';
import type { BoardId, DistrictId } from '../../data/types';
import { seededUnit } from '../../systems/demand';
import {
  buildBoardEvents,
  buildExtraEvents,
  buildPassEvents,
  compareLifeEvents,
  isOpenBusiness,
  scheduleSignature,
  type LifeEvent,
} from '../../systems/lifeSchedule';
import {
  buildWalkGraph,
  plotEntrance,
  routeBetween,
  type WalkGraph,
  type WalkNode,
} from '../../systems/walkGraph';
import type { GameStore } from '../../store/gameStore';
import { terrainHeightAt } from '../world/heightfield';
import { toonMaterial } from './materials';

export interface VillageLifeStats {
  residents: number;
  byDistrict: Record<DistrictId, number>;
  walking: number;
  readingBoard: number;
  thinking: number;
  inside: number;
  trips: number;
}

export type LifeTripKind = 'pass' | 'extra' | 'board' | 'invite' | 'promoter';
type ResidentState = 'wander' | 'pause' | 'think' | 'shrug' | 'trip';
type TripPhase = 'toBoard' | 'reading' | 'toEntrance' | 'atEntrance' | 'inside' | 'return';
type ThinkKind = 'invite' | 'promoter';

interface ActiveTrip {
  kind: LifeTripKind;
  plotId: string | null;
  boardId: BoardId | null;
  enter: boolean;
  phase: TripPhase;
  path: WalkNode[];
  pathIndex: number;
  timer: number;
  /** Направление взгляда у входа в бизнес или у доски. */
  lookYaw: number;
}

interface ResidentRuntime {
  index: number;
  def: ResidentDef;
  root: Group;
  body: Mesh;
  legs: Mesh;
  x: number;
  z: number;
  yaw: number;
  state: ResidentState;
  timer: number;
  phase: number;
  wanderStep: number;
  lastWander: number;
  targetX: number;
  targetZ: number;
  pauseYaw: number;
  thinkWillGo: boolean;
  thinkFlash: boolean;
  thinkKind: ThinkKind | null;
  thinkPlotId: string | null;
  markSlot: number;
  trip: ActiveTrip | null;
  pendingInvite: string | null;
}

interface PlotScheduleEntry {
  signature: string;
  passDispatched: number;
  enteredCount: number;
  extraDispatched: number;
}

const HIP_Y = 0.74;
const MARK_POOL = 4;
const MARK_HEIGHT = 2.35;
const THINK_INVITE = 1.6;
const EXCLAIM_TIME = 0.4;
const SHRUG_TIME = 0.45;
const BOARD_READ_TIME = 2.5;
const ENTRANCE_PAUSE = 0.8;
const TRIP_SPEED_MULTIPLIER = 1.9;
const BUSY_RETRY_DELAY = 10;
const MAX_EVENT_ATTEMPTS = 3;
const SHADOW_DISTANCE = 42;

function lookWidth(look: ResidentLook): number {
  return look.build === 'stout' ? 1.14 : look.build === 'slim' ? 0.9 : 1;
}

function lookScale(look: ResidentLook): number {
  return look.build === 'tall' ? 1.06 : look.build === 'stout' ? 0.98 : 0.95;
}

function coloredPart(
  geometry: BufferGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  const matrix = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(sx, sy, sz),
  );
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const c = new Color(color);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = c.r;
    data[i * 3 + 1] = c.g;
    data[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(data, 3));
  return g;
}

function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) {
    throw new Error('VillageLife: failed to merge resident geometry');
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Объединённая геометрия «корпус + голова + шляпа + руки» (начало координат у ног). */
function makeBodyGeometry(look: ResidentLook): BufferGeometry {
  const width = lookWidth(look);
  const parts: BufferGeometry[] = [];
  const add = (
    geometry: BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    parts.push(coloredPart(geometry, color, x, y, z, sx, sy, sz, rx, ry, rz));
  };

  add(new RoundedBoxGeometry(0.6 * width, 0.68, 0.34, 2, 0.12), look.shirt, 0, 1.2, 0);
  if (look.skirt) {
    add(new CylinderGeometry(0.27 * width, 0.42 * width, 0.42, 8), look.pants, 0, 0.72, 0);
  }
  if (look.apron !== null) {
    add(new BoxGeometry(0.42 * width, 0.52, 0.06), look.apron, 0, 1.08, 0.19);
  }
  for (const side of [-1, 1]) {
    const armX = side * (0.3 * width + 0.06);
    add(new RoundedBoxGeometry(0.14, 0.46, 0.15, 2, 0.05), look.shirt, armX, 1.22, 0);
    add(new SphereGeometry(0.085, 6, 5), look.skin, armX, 0.95, 0);
  }
  add(new CylinderGeometry(0.085, 0.1, 0.14, 8), look.skin, 0, 1.58, 0);
  add(new SphereGeometry(0.26, 10, 8), look.skin, 0, 1.84, 0);
  add(
    new SphereGeometry(0.275, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
    look.hair,
    0,
    1.86,
    -0.01,
  );
  for (const side of [-1, 1]) {
    add(new SphereGeometry(0.028, 6, 4), 0x2b2420, side * 0.085, 1.86, 0.235);
  }
  if (look.hat === 'straw') {
    add(new CylinderGeometry(0.42, 0.44, 0.05, 10), look.hatColor, 0, 2.08, 0);
    add(new CylinderGeometry(0.21, 0.24, 0.22, 10), look.hatColor, 0, 2.2, 0);
    add(new CylinderGeometry(0.245, 0.245, 0.05, 10), look.shirt, 0, 2.1, 0);
  } else if (look.hat === 'kerchief') {
    add(
      new SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
      look.hatColor,
      0,
      1.88,
      -0.01,
    );
    add(
      new CylinderGeometry(0.09, 0.04, 0.28, 6),
      look.hatColor,
      0,
      1.7,
      -0.27,
      1,
      1,
      1,
      0.45,
      0,
      0,
    );
  } else if (look.hat === 'cap') {
    add(new CylinderGeometry(0.265, 0.28, 0.14, 10), look.hatColor, 0, 2.04, 0);
    add(new BoxGeometry(0.34, 0.045, 0.26), look.hatColor, 0, 2.0, 0.24);
  }
  return mergeColored(parts);
}

/** Объединённая геометрия двух ног; начало координат — на оси бедра. */
function makeLegsGeometry(look: ResidentLook): BufferGeometry {
  const width = lookWidth(look);
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * 0.14 * width;
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.18, 0.6, 0.2, 2, 0.06), look.pants, x, -0.3, 0),
    );
    parts.push(
      coloredPart(
        new RoundedBoxGeometry(0.2, 0.12, 0.3, 2, 0.04),
        0x4c3a2b,
        x,
        -0.62,
        0.06,
      ),
    );
  }
  return mergeColored(parts);
}

function makeMarkTexture(glyph: '?' | '!'): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.fillStyle = glyph === '!' ? 'rgba(240, 201, 104, 0.97)' : 'rgba(255, 250, 236, 0.95)';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(38, 62, 50, 0.92)';
    ctx.stroke();
    ctx.fillStyle = '#263e32';
    ctx.font = '700 78px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 64, glyph === '?' ? 70 : 68);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function boardApproachPoint(boardId: BoardId): WalkNode {
  for (const district of DISTRICTS) {
    if (DISTRICT_DEFS[district].boardId === boardId) {
      return DISTRICT_DEFS[district].boardApproach;
    }
  }
  const board = BOARD_DEFS[boardId];
  return { x: board.x, z: board.z };
}

/**
 * Живая деревня: 27 фоновых жителей, которые гуляют по своим районам,
 * читают доски, проходят мимо бизнесов и заходят внутрь по плану месяца,
 * а также по приглашению игрока или после агитации промоутера (Task 12).
 */
export class VillageLife {
  readonly group = new Group();
  private readonly residents: ResidentRuntime[] = [];
  private readonly byId = new Map<string, ResidentRuntime>();
  private readonly material: MeshToonMaterial;
  private readonly graph: WalkGraph;
  private readonly questionTexture: CanvasTexture;
  private readonly exclaimTexture: CanvasTexture;
  private readonly marks: Sprite[] = [];
  private readonly markOwner: number[] = [];
  private readonly events: LifeEvent[] = [];
  private eventsDirty = false;
  private readonly plotSchedules: Record<string, PlotScheduleEntry> = {};
  private cycle = -1;
  private lastPlots: GameStore['plots'] | null = null;
  private lastBoards: GameStore['boards'] | null = null;
  private lastVillageScore = Number.NaN;
  private lastInviteTripId: number | null = null;
  private inviteTracked = false;
  private latestState: GameStore | null = null;
  private time = 0;

  constructor() {
    this.group.name = 'village-life';
    this.material = toonMaterial(0xffffff);
    this.material.vertexColors = true;
    this.questionTexture = makeMarkTexture('?');
    this.exclaimTexture = makeMarkTexture('!');
    this.graph = buildWalkGraph();
    this.buildResidents();
    this.buildMarks();
  }

  /** Опорные точки для контактных теней. */
  getContactAnchors(): Array<{ object: Group; radius: number }> {
    return this.residents.map((res) => ({ object: res.root, radius: 0.42 }));
  }

  getResidentPositions(): Array<{ id: string; x: number; z: number }> {
    const positions: Array<{ id: string; x: number; z: number }> = [];
    for (const res of this.residents) {
      if (!res.root.visible) continue;
      if (res.trip && res.trip.phase === 'inside') continue;
      positions.push({ id: res.def.id, x: res.x, z: res.z });
    }
    return positions;
  }

  getStats(): VillageLifeStats {
    const byDistrict = Object.fromEntries(DISTRICTS.map((district) => [district, 0])) as Record<
      DistrictId,
      number
    >;
    let walking = 0;
    let readingBoard = 0;
    let thinking = 0;
    let inside = 0;
    let trips = 0;
    for (const res of this.residents) {
      byDistrict[res.def.district] += 1;
      if (res.state === 'think' || res.state === 'shrug') thinking += 1;
      if (res.state === 'wander') walking += 1;
      if (res.state === 'trip' && res.trip) {
        trips += 1;
        if (res.trip.phase === 'inside') inside += 1;
        else if (res.trip.phase === 'reading') readingBoard += 1;
        else if (
          res.trip.phase === 'toBoard' ||
          res.trip.phase === 'toEntrance' ||
          res.trip.phase === 'return'
        ) {
          walking += 1;
        }
      }
    }
    return {
      residents: this.residents.length,
      byDistrict,
      walking,
      readingBoard,
      thinking,
      inside,
      trips,
    };
  }

  update(dt: number, active: boolean, state: GameStore): void {
    this.latestState = state;
    this.syncMonthAndSchedules(state);
    if (!active) return;
    this.time += dt;
    this.dispatchDueEvents(state);
    const px = state.player.x;
    const pz = state.player.z;
    for (const res of this.residents) {
      this.handlePendingInvite(res, state);
      this.updateResident(res, dt, state);
      this.updateResidentVisual(res, dt, px, pz);
    }
    this.updateMarks();
  }

  /**
   * Полный сброс сцены для новой партии (переход меню → игра), даже если
   * номер цикла совпал со старым: жители возвращаются домой видимыми,
   * походы, очередь приглашений, события и спрайты очищаются.
   */
  resetSession(state: GameStore): void {
    this.time = 0;
    this.latestState = state;
    this.resetMonth(state);
  }

  /**
   * Запустить «раздумье» жителя после агитации промоутера (Task 12).
   * Вызывать после того, как update(dt, active, state) уже выполнился хотя бы раз:
   * открытость бизнеса и его владелец проверяются по последнему состоянию из update.
   * Возвращает false, если житель занят/отсутствует или (при willGo) бизнес не открыт
   * либо принадлежит не игроку.
   */
  pitchResident(npcId: string, plotId: string, willGo: boolean): boolean {
    const res = this.byId.get(npcId);
    if (!res) return false;
    if (!this.isFree(res) || res.pendingInvite !== null) return false;
    const state = this.latestState;
    if (!state) return false;
    if (!PLOT_BY_ID[plotId]) return false;
    if (willGo && !this.isPlayerOpenPlot(state, plotId)) return false;
    const duration = 1.8 + seededUnit('think', state.cycle, plotId, npcId) * 0.2;
    this.startThink(res, 'promoter', plotId, willGo, duration);
    return true;
  }

  dispose(): void {
    for (const res of this.residents) {
      res.body.geometry.dispose();
      res.legs.geometry.dispose();
    }
    this.residents.length = 0;
    this.byId.clear();
    for (const sprite of this.marks) {
      (sprite.material as SpriteMaterial).dispose();
      this.group.remove(sprite);
    }
    this.marks.length = 0;
    this.markOwner.length = 0;
    this.questionTexture.dispose();
    this.exclaimTexture.dispose();
    this.material.dispose();
    this.events.length = 0;
    this.group.clear();
    this.group.removeFromParent();
  }

  // ---------------------------------------------------------------------------
  // Построение моделей и спрайтов

  private buildResidents(): void {
    for (let index = 0; index < RESIDENTS.length; index += 1) {
      const def = RESIDENTS[index];
      const root = new Group();
      root.name = `resident-${def.id}`;
      const body = new Mesh(makeBodyGeometry(def.look), this.material);
      body.castShadow = true;
      body.receiveShadow = true;
      const legs = new Mesh(makeLegsGeometry(def.look), this.material);
      legs.position.y = HIP_Y;
      legs.castShadow = false;
      legs.receiveShadow = true;
      root.add(body, legs);
      root.scale.setScalar(lookScale(def.look));
      this.group.add(root);
      const res: ResidentRuntime = {
        index,
        def,
        root,
        body,
        legs,
        x: def.home.x,
        z: def.home.z,
        yaw: 0,
        state: 'wander',
        timer: 0,
        phase: index * 1.7,
        wanderStep: 0,
        lastWander: -1,
        targetX: def.home.x,
        targetZ: def.home.z,
        pauseYaw: 0,
        thinkWillGo: false,
        thinkFlash: false,
        thinkKind: null,
        thinkPlotId: null,
        markSlot: -1,
        trip: null,
        pendingInvite: null,
      };
      this.residents.push(res);
      this.byId.set(def.id, res);
      this.resetResident(res);
    }
  }

  private buildMarks(): void {
    for (let i = 0; i < MARK_POOL; i += 1) {
      const material = new SpriteMaterial({
        map: this.questionTexture,
        transparent: true,
        depthWrite: false,
      });
      material.toneMapped = false;
      const sprite = new Sprite(material);
      sprite.scale.set(0.62, 0.62, 1);
      sprite.visible = false;
      sprite.renderOrder = 6;
      this.group.add(sprite);
      this.marks.push(sprite);
      this.markOwner.push(-1);
    }
  }

  // ---------------------------------------------------------------------------
  // Сброс месяца и синхронизация расписания

  private syncMonthAndSchedules(state: GameStore): void {
    if (state.cycle !== this.cycle) {
      this.resetMonth(state);
    }
    if (!this.inviteTracked) {
      this.inviteTracked = true;
      this.lastInviteTripId = state.inviteTrip?.id ?? null;
    } else {
      const trip = state.inviteTrip;
      if (!trip) {
        this.lastInviteTripId = null;
      } else if (trip.id !== this.lastInviteTripId) {
        this.lastInviteTripId = trip.id;
        this.queueInvite(trip.npcId, trip.plotId);
      }
    }
    this.syncSchedules(state);
  }

  private resetMonth(state: GameStore): void {
    this.cycle = state.cycle;
    this.events.length = 0;
    this.eventsDirty = false;
    for (const key of Object.keys(this.plotSchedules)) delete this.plotSchedules[key];
    this.lastPlots = null;
    this.lastBoards = null;
    this.lastVillageScore = Number.NaN;
    this.lastInviteTripId = state.inviteTrip?.id ?? null;
    this.inviteTracked = true;
    for (const res of this.residents) this.resetResident(res);
    this.events.push(...buildBoardEvents({ cycle: state.cycle, cycleTime: state.cycleTime }));
    this.eventsDirty = true;
  }

  private resetResident(res: ResidentRuntime): void {
    this.releaseMark(res);
    res.trip = null;
    res.pendingInvite = null;
    res.x = res.def.home.x;
    res.z = res.def.home.z;
    res.state = 'wander';
    res.timer = 0;
    res.wanderStep = 0;
    res.lastWander = -1;
    res.yaw = 0;
    res.pauseYaw = 0;
    res.phase = res.index * 1.7;
    res.thinkKind = null;
    res.thinkPlotId = null;
    res.thinkWillGo = false;
    res.thinkFlash = false;
    res.body.position.y = 0;
    res.body.rotation.set(0, 0, 0);
    res.legs.rotation.x = 0;
    res.root.visible = true;
    this.pickWanderTarget(res);
    this.syncRoot(res);
  }

  private queueInvite(npcId: string, plotId: string): void {
    const res = this.byId.get(npcId);
    if (!res) return;
    res.pendingInvite = plotId;
  }

  private handlePendingInvite(res: ResidentRuntime, state: GameStore): void {
    if (!res.pendingInvite) return;
    if (!this.isFree(res)) return;
    const plotId = res.pendingInvite;
    res.pendingInvite = null;
    if (!this.isOpenPlot(state, plotId)) return;
    this.startThink(res, 'invite', plotId, true, THINK_INVITE);
  }

  private syncSchedules(state: GameStore): void {
    const plots = state.plots;
    const boards = state.boards;
    const score = state.villageScore;
    if (
      plots === this.lastPlots &&
      boards === this.lastBoards &&
      score === this.lastVillageScore
    ) {
      return;
    }
    this.lastPlots = plots;
    this.lastBoards = boards;
    this.lastVillageScore = score;
    const playerId = state.player.id;

    for (const plotId of Object.keys(this.plotSchedules)) {
      const entry = this.plotSchedules[plotId];
      const plotState = plots[plotId];
      const active = Boolean(
        plotState && plotState.ownerId === playerId && isOpenBusiness(plotState.business),
      );
      if (!active && entry.signature !== '') {
        // Бизнес закрыли/продали: снимаем будущие события, но счётчики уже
        // показанных визитов сохраняем — при повторном открытии не догоняем их.
        this.removePlotEvents(plotId);
        entry.signature = '';
        this.eventsDirty = true;
      }
    }

    for (const [plotId, plotState] of Object.entries(plots)) {
      if (plotState.ownerId !== playerId) continue;
      const business = plotState.business;
      if (!isOpenBusiness(business)) continue;
      const signature = scheduleSignature({
        cycle: state.cycle,
        plotId,
        business,
        boards,
        villageScore: score,
      });
      let entry = this.plotSchedules[plotId];
      if (!entry) {
        entry = { signature: '', passDispatched: 0, enteredCount: 0, extraDispatched: 0 };
        this.plotSchedules[plotId] = entry;
      }
      if (entry.signature === signature) continue;
      this.removePlotEvents(plotId);
      const common = {
        cycle: state.cycle,
        plotId,
        business,
        boards,
        villageScore: score,
        cycleTime: state.cycleTime,
      };
      this.events.push(
        ...buildPassEvents({
          ...common,
          alreadyDispatched: entry.passDispatched,
          alreadyEntered: entry.enteredCount,
        }),
        ...buildExtraEvents({ ...common, alreadyDispatched: entry.extraDispatched }),
      );
      entry.signature = signature;
      this.eventsDirty = true;
    }
  }

  private removePlotEvents(plotId: string): void {
    for (let i = this.events.length - 1; i >= 0; i -= 1) {
      if (this.events[i].plotId === plotId) this.events.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // События месяца

  private dispatchDueEvents(state: GameStore): void {
    if (this.events.length === 0) return;
    if (this.eventsDirty) {
      this.events.sort(compareLifeEvents);
      this.eventsDirty = false;
    }
    const now = state.cycleTime;
    let guard = 0;
    while (this.events.length > 0 && this.events[0].due <= now && guard < 128) {
      guard += 1;
      const event = this.events.shift() as LifeEvent;
      this.dispatchEvent(event, state);
      if (this.eventsDirty) {
        this.events.sort(compareLifeEvents);
        this.eventsDirty = false;
      }
    }
  }

  private dispatchEvent(event: LifeEvent, state: GameStore): void {
    const now = state.cycleTime;
    const res = this.byId.get(event.npcId);
    if (!res) {
      this.resolveEvent(event, false);
      return;
    }
    if (event.kind !== 'board' && (!event.plotId || !this.isOpenPlot(state, event.plotId))) {
      this.resolveEvent(event, false);
      return;
    }
    if (!this.isFree(res)) {
      if (event.attempts >= MAX_EVENT_ATTEMPTS) {
        this.resolveEvent(event, false);
        return;
      }
      event.attempts += 1;
      event.due = now + BUSY_RETRY_DELAY;
      if (event.due >= CYCLE_SECONDS - 1) {
        this.resolveEvent(event, false);
        return;
      }
      this.events.push(event);
      this.eventsDirty = true;
      return;
    }
    let started = false;
    if (event.kind === 'pass') {
      started =
        event.plotId !== null && this.startTrip(res, 'pass', event.plotId, { enter: event.enter });
    } else if (event.kind === 'extra') {
      started =
        event.plotId !== null &&
        this.startTrip(res, 'extra', event.plotId, {
          enter: true,
          readBoard: event.readBoard && event.boardId !== null,
          boardId: event.boardId,
        });
    } else if (event.kind === 'board' && event.boardId) {
      started = this.startTrip(res, 'board', null, { enter: false, boardId: event.boardId });
    }
    this.resolveEvent(event, started);
  }

  private resolveEvent(event: LifeEvent, started: boolean): void {
    if (event.kind === 'pass' && event.plotId) {
      const entry = this.plotSchedules[event.plotId];
      if (entry) {
        entry.passDispatched += 1;
        if (event.enter && started) entry.enteredCount += 1;
      }
    } else if (event.kind === 'extra' && event.plotId) {
      const entry = this.plotSchedules[event.plotId];
      if (entry) entry.extraDispatched += 1;
    }
  }

  // ---------------------------------------------------------------------------
  // Состояния жителя

  private isFree(res: ResidentRuntime): boolean {
    return res.state === 'wander' || res.state === 'pause';
  }

  private isOpenPlot(state: GameStore, plotId: string): boolean {
    const plot = state.plots[plotId];
    return Boolean(plot && isOpenBusiness(plot.business));
  }

  private isPlayerOpenPlot(state: GameStore, plotId: string): boolean {
    const plot = state.plots[plotId];
    return Boolean(
      plot &&
        plot.ownerId === state.player.id &&
        isOpenBusiness(plot.business),
    );
  }

  private insideDuration(res: ResidentRuntime, plotId: string): number {
    const cycle = this.cycle;
    return 2.2 + seededUnit('inside', res.index, cycle, plotId) * 0.6;
  }

  private pickWanderTarget(res: ResidentRuntime): void {
    const points = res.def.wander;
    if (points.length === 0) {
      res.targetX = res.def.home.x;
      res.targetZ = res.def.home.z;
      return;
    }
    res.wanderStep += 1;
    let index = Math.floor(seededUnit('wander', res.index, res.wanderStep) * points.length);
    if (index >= points.length) index = points.length - 1;
    if (points.length > 1 && index === res.lastWander) index = (index + 1) % points.length;
    res.lastWander = index;
    res.targetX = points[index].x;
    res.targetZ = points[index].z;
  }

  private updateResident(res: ResidentRuntime, dt: number, state: GameStore): void {
    switch (res.state) {
      case 'wander':
        this.updateWanderMove(res, dt);
        break;
      case 'pause':
        res.timer -= dt;
        if (res.timer <= 0) {
          this.pickWanderTarget(res);
          res.state = 'wander';
        }
        break;
      case 'think':
        this.updateThink(res, dt, state);
        break;
      case 'shrug':
        res.timer -= dt;
        if (res.timer <= 0) {
          res.state = 'pause';
          res.timer = 0.2 + seededUnit('after-shrug', res.index, res.wanderStep) * 0.3;
          res.pauseYaw = res.yaw;
        }
        break;
      case 'trip':
        this.updateTrip(res, dt, state);
        break;
    }
  }

  private updateWanderMove(res: ResidentRuntime, dt: number): void {
    const dx = res.targetX - res.x;
    const dz = res.targetZ - res.z;
    const dist = Math.hypot(dx, dz);
    const speed = res.def.speed;
    const step = speed * dt;
    if (dist <= Math.max(step, 0.06)) {
      res.x = res.targetX;
      res.z = res.targetZ;
      res.state = 'pause';
      res.timer = 1.5 + seededUnit('pause', res.index, res.wanderStep) * 2.5;
      res.pauseYaw = res.yaw;
      return;
    }
    res.x += (dx / dist) * step;
    res.z += (dz / dist) * step;
    res.yaw = Math.atan2(dx, dz);
    res.phase += dt * speed * 5.4;
  }

  private startThink(
    res: ResidentRuntime,
    kind: ThinkKind,
    plotId: string,
    willGo: boolean,
    duration: number,
  ): void {
    res.trip = null;
    res.state = 'think';
    res.thinkKind = kind;
    res.thinkPlotId = plotId;
    res.thinkWillGo = willGo;
    res.thinkFlash = false;
    res.timer = duration;
    res.pauseYaw = res.yaw;
    this.attachMark(res, false);
  }

  private updateThink(res: ResidentRuntime, dt: number, state: GameStore): void {
    res.timer -= dt;
    if (res.thinkWillGo && !res.thinkFlash && res.timer <= EXCLAIM_TIME) {
      res.thinkFlash = true;
      this.setMarkGlyph(res, true);
    }
    if (res.timer > 0) return;
    const kind = res.thinkKind ?? 'invite';
    const plotId = res.thinkPlotId;
    const willGo = res.thinkWillGo;
    res.thinkKind = null;
    res.thinkPlotId = null;
    res.thinkWillGo = false;
    this.releaseMark(res);
    if (willGo && plotId && this.isOpenPlot(state, plotId)) {
      if (this.startTrip(res, kind, plotId, { enter: true })) return;
    }
    if (willGo) {
      // Бизнес закрылся, пока житель думал: просто возвращаемся к прогулке.
      res.state = 'pause';
      res.timer = 0.3;
      res.pauseYaw = res.yaw;
      return;
    }
    res.state = 'shrug';
    res.timer = SHRUG_TIME;
    res.pauseYaw = res.yaw;
  }

  // ---------------------------------------------------------------------------
  // Походы

  private startTrip(
    res: ResidentRuntime,
    kind: LifeTripKind,
    plotId: string | null,
    options: { enter: boolean; readBoard?: boolean; boardId?: BoardId | null },
  ): boolean {
    const state = this.latestState;
    if (!state) return false;
    const trip: ActiveTrip = {
      kind,
      plotId,
      boardId: options.boardId ?? null,
      enter: options.enter,
      phase: 'toEntrance',
      path: [],
      pathIndex: 0,
      timer: 0,
      lookYaw: res.yaw,
    };
    if (kind === 'board' || (kind === 'extra' && options.readBoard && options.boardId)) {
      const boardId = options.boardId;
      if (!boardId) return false;
      const approach = boardApproachPoint(boardId);
      const board = BOARD_DEFS[boardId];
      trip.boardId = boardId;
      trip.phase = 'toBoard';
      trip.lookYaw = Math.atan2(board.x - approach.x, board.z - approach.z);
      trip.path = routeBetween(this.graph, { x: res.x, z: res.z }, approach);
      trip.pathIndex = 1;
    } else {
      if (!plotId) return false;
      const plotState = state.plots[plotId];
      const business = plotState?.business;
      if (!plotState || !isOpenBusiness(business)) return false;
      const destination = plotEntrance(plotId, business.type);
      trip.lookYaw = this.entranceYaw(plotId);
      trip.path = routeBetween(this.graph, { x: res.x, z: res.z }, destination);
      trip.pathIndex = 1;
    }
    res.trip = trip;
    res.state = 'trip';
    res.timer = 0;
    return true;
  }

  private entranceYaw(plotId: string): number {
    const plot = PLOT_BY_ID[plotId];
    if (!plot) return 0;
    // Фасад смотрит в локальную +Z; вход в бизнес — взгляд в сторону здания (−Z).
    let yaw = plot.rotation + Math.PI;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    return yaw;
  }

  private updateTrip(res: ResidentRuntime, dt: number, state: GameStore): void {
    const trip = res.trip;
    if (!trip) {
      res.state = 'wander';
      return;
    }
    switch (trip.phase) {
      case 'toBoard':
      case 'toEntrance':
      case 'return': {
        if (this.moveAlongPath(res, dt, trip)) {
          this.onTripPathArrived(res, trip, state);
        }
        break;
      }
      case 'reading': {
        trip.timer -= dt;
        if (trip.timer <= 0) {
          if (trip.kind === 'board') {
            this.beginReturn(res, trip);
          } else if (trip.enter && trip.plotId && this.isOpenPlot(state, trip.plotId)) {
            this.sendTripToEntrance(res, trip);
          } else {
            this.beginReturn(res, trip);
          }
        }
        break;
      }
      case 'atEntrance': {
        trip.timer -= dt;
        if (trip.timer <= 0) {
          if (trip.enter && trip.plotId && this.isOpenPlot(state, trip.plotId)) {
            trip.phase = 'inside';
            trip.timer = this.insideDuration(res, trip.plotId);
            trip.path = [];
            trip.pathIndex = 0;
            res.root.visible = false;
          } else {
            this.beginReturn(res, trip);
          }
        }
        break;
      }
      case 'inside': {
        trip.timer -= dt;
        if (trip.timer <= 0) {
          res.root.visible = true;
          this.syncRoot(res);
          this.beginReturn(res, trip);
        }
        break;
      }
    }
  }

  private moveAlongPath(res: ResidentRuntime, dt: number, trip: ActiveTrip): boolean {
    let remaining = res.def.speed * TRIP_SPEED_MULTIPLIER * dt;
    while (remaining > 0 && trip.pathIndex < trip.path.length) {
      const target = trip.path[trip.pathIndex];
      const dx = target.x - res.x;
      const dz = target.z - res.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= remaining || dist < 0.05) {
        res.x = target.x;
        res.z = target.z;
        trip.pathIndex += 1;
        remaining -= dist;
        if (dist > 0.0001) {
          res.yaw = Math.atan2(dx, dz);
          res.phase += dist * 5.4;
        }
      } else {
        res.x += (dx / dist) * remaining;
        res.z += (dz / dist) * remaining;
        res.yaw = Math.atan2(dx, dz);
        res.phase += remaining * 5.4;
        remaining = 0;
      }
    }
    return trip.pathIndex >= trip.path.length;
  }

  private onTripPathArrived(res: ResidentRuntime, trip: ActiveTrip, state: GameStore): void {
    if (trip.phase === 'return') {
      this.finishTrip(res);
      return;
    }
    if (trip.phase === 'toBoard') {
      trip.phase = 'reading';
      trip.timer = BOARD_READ_TIME;
      res.yaw = trip.lookYaw;
      this.syncRoot(res);
      return;
    }
    if (trip.phase !== 'toEntrance') return;
    if (trip.enter && trip.plotId && !this.isOpenPlot(state, trip.plotId)) {
      this.beginReturn(res, trip);
      return;
    }
    trip.phase = 'atEntrance';
    trip.timer = ENTRANCE_PAUSE;
    res.yaw = trip.lookYaw;
    this.syncRoot(res);
  }

  private sendTripToEntrance(res: ResidentRuntime, trip: ActiveTrip): void {
    const plotId = trip.plotId;
    const state = this.latestState;
    const business = plotId && state ? state.plots[plotId]?.business : null;
    if (!plotId || !state || !isOpenBusiness(business)) {
      this.beginReturn(res, trip);
      return;
    }
    const destination = plotEntrance(plotId, business.type);
    trip.phase = 'toEntrance';
    trip.lookYaw = this.entranceYaw(plotId);
    trip.path = routeBetween(this.graph, { x: res.x, z: res.z }, destination);
    trip.pathIndex = 1;
  }

  private beginReturn(res: ResidentRuntime, trip: ActiveTrip): void {
    trip.phase = 'return';
    trip.enter = false;
    trip.path = routeBetween(this.graph, { x: res.x, z: res.z }, res.def.home);
    trip.pathIndex = 1;
    if (trip.path.length <= 1) {
      this.finishTrip(res);
    }
  }

  private finishTrip(res: ResidentRuntime): void {
    res.trip = null;
    res.state = 'pause';
    res.timer = 0.3 + seededUnit('trip-end', res.index, res.wanderStep) * 0.5;
    res.pauseYaw = res.yaw;
  }

  // ---------------------------------------------------------------------------
  // Спрайты «?» / «!»

  private attachMark(res: ResidentRuntime, exclaim: boolean): void {
    if (res.markSlot >= 0) {
      this.setMarkGlyph(res, exclaim);
      return;
    }
    const slot = this.markOwner.indexOf(-1);
    if (slot < 0) return;
    this.markOwner[slot] = res.index;
    res.markSlot = slot;
    const sprite = this.marks[slot];
    const material = sprite.material as SpriteMaterial;
    material.map = exclaim ? this.exclaimTexture : this.questionTexture;
    sprite.visible = true;
    this.positionMark(res);
  }

  private setMarkGlyph(res: ResidentRuntime, exclaim: boolean): void {
    if (res.markSlot < 0) return;
    const sprite = this.marks[res.markSlot];
    const material = sprite.material as SpriteMaterial;
    material.map = exclaim ? this.exclaimTexture : this.questionTexture;
  }

  private releaseMark(res: ResidentRuntime): void {
    if (res.markSlot < 0) return;
    const slot = res.markSlot;
    this.marks[slot].visible = false;
    this.markOwner[slot] = -1;
    res.markSlot = -1;
  }

  private positionMark(res: ResidentRuntime): void {
    if (res.markSlot < 0) return;
    const sprite = this.marks[res.markSlot];
    const bob = Math.sin(this.time * 4 + res.index) * 0.05;
    sprite.position.set(
      res.x,
      res.root.position.y + MARK_HEIGHT * res.root.scale.y + 0.45 + bob,
      res.z,
    );
  }

  private updateMarks(): void {
    for (let slot = 0; slot < this.marks.length; slot += 1) {
      const owner = this.markOwner[slot];
      const sprite = this.marks[slot];
      if (owner < 0) {
        sprite.visible = false;
        continue;
      }
      const res = this.residents[owner];
      if (!res || !res.root.visible) {
        sprite.visible = false;
        continue;
      }
      sprite.visible = true;
      this.positionMark(res);
    }
  }

  // ---------------------------------------------------------------------------
  // Позиция и анимация

  private syncRoot(res: ResidentRuntime): void {
    if (!res.root.visible) return;
    res.root.position.set(res.x, terrainHeightAt(res.x, res.z), res.z);
    res.root.rotation.y = res.yaw;
  }

  private updateResidentVisual(
    res: ResidentRuntime,
    dt: number,
    viewerX: number,
    viewerZ: number,
  ): void {
    const body = res.body;
    const legs = res.legs;
    const trip = res.trip;
    const walking =
      res.root.visible &&
      (res.state === 'wander' ||
        (res.state === 'trip' &&
          trip !== null &&
          (trip.phase === 'toBoard' ||
            trip.phase === 'toEntrance' ||
            trip.phase === 'return')));

    if (walking) {
      const swing = Math.sin(res.phase);
      legs.rotation.x = swing * 0.35;
      body.position.y = Math.abs(Math.sin(res.phase)) * 0.045;
      body.rotation.x = 0.03;
      body.rotation.y = MathUtils.damp(body.rotation.y, 0, 8, dt);
      body.rotation.z = MathUtils.damp(body.rotation.z, 0, 8, dt);
    } else {
      legs.rotation.x = MathUtils.damp(legs.rotation.x, 0, 8, dt);
      if (res.state === 'think') {
        body.position.y = MathUtils.damp(body.position.y, 0, 8, dt);
        body.rotation.x = MathUtils.damp(body.rotation.x, 0, 8, dt);
        body.rotation.z = MathUtils.damp(body.rotation.z, 0, 6, dt);
        body.rotation.y = Math.sin(this.time * 2.4 + res.index * 0.7) * 0.16;
      } else if (res.state === 'shrug') {
        const progress = Math.min(1, Math.max(0, 1 - Math.max(0, res.timer) / SHRUG_TIME));
        const bend = Math.sin(progress * Math.PI);
        body.position.y = MathUtils.damp(body.position.y, 0, 8, dt);
        body.rotation.x = -bend * 0.12;
        body.rotation.z = bend * 0.16;
        body.rotation.y = MathUtils.damp(body.rotation.y, 0, 10, dt);
      } else {
        body.position.y =
          MathUtils.damp(body.position.y, 0, 8, dt) +
          (res.root.visible ? Math.sin(this.time * 2.1 + res.index * 1.3) * 0.008 : 0);
        body.rotation.x = MathUtils.damp(body.rotation.x, 0, 6, dt);
        body.rotation.z = MathUtils.damp(body.rotation.z, 0, 6, dt);
        body.rotation.y = MathUtils.damp(body.rotation.y, 0, 8, dt);
      }
    }

    if (res.state === 'pause') {
      res.yaw = res.pauseYaw + Math.sin(this.time * 0.9 + res.index * 1.7) * 0.35;
    } else if (res.state === 'think' || res.state === 'shrug') {
      res.yaw = res.pauseYaw;
    }

    if (res.root.visible) {
      this.syncRoot(res);
      const dx = res.x - viewerX;
      const dz = res.z - viewerZ;
      res.body.castShadow = dx * dx + dz * dz <= SHADOW_DISTANCE * SHADOW_DISTANCE;
    } else {
      res.body.castShadow = false;
    }
  }
}
