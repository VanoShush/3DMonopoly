import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
  type MeshToonMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUSINESS_DEFS, MAX_VISIBLE_PROMOTERS } from '../../data/balance';
import { PLOT_BY_ID } from '../../data/plots';
import type { BusinessType } from '../../data/types';
import { seededUnit } from '../../systems/demand';
import { scheduleSignature } from '../../systems/lifeSchedule';
import {
  planPromoterTargets,
  selectVisiblePromoterPlots,
  type PlannedPromoterTarget,
} from '../../systems/promotionWorld';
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
import { makeNameTag, type CanvasSprite } from './text';
import type { VillageLife } from './villageLife';

export interface PromoterStats {
  visible: number;
  total: number;
  pitching: number;
  walking: number;
}

type PromoterState = 'idle' | 'walk' | 'pitch';

interface PromoterRuntime {
  plotId: string;
  type: BusinessType;
  root: Group;
  body: Mesh;
  legs: Mesh;
  tag: CanvasSprite;
  signature: string;
  /** Оставшиеся цели месяца в порядке плана; plan[0] — текущая/следующая. */
  plan: PlannedPromoterTarget[];
  /** Индекс следующей цели в полном списке promoterTargets (для пересборки плана). */
  nextIndex: number;
  attempts: number;
  state: PromoterState;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  x: number;
  z: number;
  yaw: number;
  idleYaw: number;
  phase: number;
  timer: number;
  waitUntil: number;
  path: WalkNode[];
  pathIndex: number;
  routeGoalX: number;
  routeGoalZ: number;
  repathCount: number;
  repathTimer: number;
}

const SKIN = 0xe7b98f;
const HAIR = 0x4a3527;
const EYE = 0x2b2420;
const PANTS = 0x2f3b46;
const SHOES = 0x2a2420;
const HIP_Y = 0.74;
const TAG_HEIGHT = 2.62;
const PROMOTER_SPEED = 2.4;
const PITCH_TIME = 2.0;
const PITCH_DISTANCE = 2.0;
const REPATH_DISTANCE = 3.0;
const REPATH_CHECK_INTERVAL = 0.6;
const MAX_ATTEMPTS = 3;
const BUSY_RETRY_DELAY = 5;
const RETRY_DIRECT_DISTANCE = 12;
const MISSING_RETRY_MIN = 4;
const MISSING_RETRY_SPAN = 2;
const SHADOW_DISTANCE = 42;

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
    throw new Error('Promoters: failed to merge promoter geometry');
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Объединённая геометрия фигуры промоутера: корпус, жилет, руки, голова, фуражка. */
function makePromoterBodyGeometry(colors: { color: number; accent: number }): BufferGeometry {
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

  // Костюм цвета бизнеса и жилет цвета акцента поверх.
  add(new RoundedBoxGeometry(0.58, 0.68, 0.34, 2, 0.12), colors.color, 0, 1.2, 0);
  add(new RoundedBoxGeometry(0.64, 0.5, 0.38, 2, 0.1), colors.accent, 0, 1.1, 0);
  add(new BoxGeometry(0.16, 0.16, 0.03), colors.color, 0.16, 1.24, 0.2);
  for (const side of [-1, 1]) {
    const armX = side * 0.36;
    add(new RoundedBoxGeometry(0.14, 0.44, 0.15, 2, 0.05), colors.color, armX, 1.24, 0);
    add(new RoundedBoxGeometry(0.15, 0.1, 0.16, 2, 0.04), colors.accent, armX, 1.06, 0);
    add(new SphereGeometry(0.085, 6, 5), SKIN, armX, 0.95, 0);
  }
  add(new CylinderGeometry(0.085, 0.1, 0.14, 8), SKIN, 0, 1.58, 0);
  add(new SphereGeometry(0.26, 10, 8), SKIN, 0, 1.84, 0);
  add(
    new SphereGeometry(0.275, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
    HAIR,
    0,
    1.86,
    -0.01,
  );
  for (const side of [-1, 1]) {
    add(new SphereGeometry(0.028, 6, 4), EYE, side * 0.085, 1.86, 0.235);
  }
  // Фуражка: тулья цвета бизнеса, лента и козырёк цвета акцента.
  add(new CylinderGeometry(0.265, 0.285, 0.15, 10), colors.color, 0, 2.03, 0);
  add(new CylinderGeometry(0.267, 0.267, 0.045, 10), colors.accent, 0, 2.0, 0);
  add(new BoxGeometry(0.34, 0.045, 0.26), colors.accent, 0, 1.98, 0.24);
  return mergeColored(parts);
}

/** Объединённая геометрия двух ног; начало координат — на оси бедра. */
function makePromoterLegsGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * 0.14;
    parts.push(coloredPart(new RoundedBoxGeometry(0.18, 0.6, 0.2, 2, 0.06), PANTS, x, -0.3, 0));
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.2, 0.12, 0.3, 2, 0.04), SHOES, x, -0.62, 0.06),
    );
  }
  return mergeColored(parts);
}

/**
 * Видимые промоутеры бизнесов игрока (не больше MAX_VISIBLE_PROMOTERS моделей).
 * Каждый промоутер по плану месяца идёт к жителю, агитирует его ~2 с и через
 * VillageLife.pitchResident запускает «раздумье» и поход в бизнес либо отказ.
 */
export class Promoters {
  readonly group = new Group();
  private readonly runtimes = new Map<string, PromoterRuntime>();
  private readonly material: MeshToonMaterial;
  private readonly graph: WalkGraph;
  private readonly residentPositions = new Map<string, { x: number; z: number }>();
  private cycle = -1;
  private total = 0;
  private time = 0;

  constructor() {
    this.group.name = 'promoters';
    this.material = toonMaterial(0xffffff);
    this.material.vertexColors = true;
    this.graph = buildWalkGraph();
  }

  getStats(): PromoterStats {
    let pitching = 0;
    let walking = 0;
    for (const rt of this.runtimes.values()) {
      if (rt.state === 'pitch') pitching += 1;
      else if (rt.state === 'walk') walking += 1;
    }
    return { visible: this.runtimes.size, total: this.total, pitching, walking };
  }

  update(dt: number, active: boolean, state: GameStore, life: VillageLife): void {
    this.sync(state);
    if (!active) return;
    this.time += dt;
    this.residentPositions.clear();
    for (const pos of life.getResidentPositions()) {
      this.residentPositions.set(pos.id, { x: pos.x, z: pos.z });
    }
    const viewerX = state.player.x;
    const viewerZ = state.player.z;
    for (const rt of this.runtimes.values()) {
      this.updateRuntime(rt, dt, state, life);
      this.updateVisual(rt, dt, viewerX, viewerZ);
    }
  }

  /**
   * Полный сброс сцены для новой партии (переход меню → игра), даже если
   * номер цикла совпал со старым: модели, планы и маршруты удаляются,
   * следующие кадры синхронизируют их заново по состоянию новой партии.
   */
  resetSession(state: GameStore): void {
    for (const plotId of [...this.runtimes.keys()]) this.removeRuntime(plotId);
    this.runtimes.clear();
    this.residentPositions.clear();
    this.total = 0;
    this.time = 0;
    this.cycle = state.cycle;
  }

  dispose(): void {
    for (const plotId of [...this.runtimes.keys()]) this.removeRuntime(plotId);
    this.runtimes.clear();
    this.residentPositions.clear();
    this.total = 0;
    this.material.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }

  // ---------------------------------------------------------------------------
  // Синхронизация видимых моделей и расписаний

  private sync(state: GameStore): void {
    if (state.cycle !== this.cycle) this.resetMonth(state);
    const selection = selectVisiblePromoterPlots(
      state.plots,
      state.player.id,
      MAX_VISIBLE_PROMOTERS,
    );
    this.total = selection.total;
    const visible = new Set(selection.visible);

    for (const [plotId, rt] of [...this.runtimes]) {
      const business = state.plots[plotId]?.business;
      if (!visible.has(plotId) || !business || business.type !== rt.type) {
        this.removeRuntime(plotId);
      }
    }

    for (const plotId of selection.visible) {
      const business = state.plots[plotId]?.business;
      if (!business) continue;
      let rt = this.runtimes.get(plotId);
      if (!rt) {
        rt = this.createRuntime(plotId, business.type);
        this.runtimes.set(plotId, rt);
      }
      const signature = scheduleSignature({
        cycle: state.cycle,
        plotId,
        business,
        boards: state.boards,
        villageScore: state.villageScore,
      });
      if (rt.signature === signature) continue;
      rt.signature = signature;
      this.reschedule(rt, state);
    }
  }

  private createRuntime(plotId: string, type: BusinessType): PromoterRuntime {
    const def = BUSINESS_DEFS[type];
    const home = plotEntrance(plotId, type);
    const plot = PLOT_BY_ID[plotId];
    const homeYaw = plot
      ? Math.atan2(plot.x - home.x, plot.z - home.z)
      : 0;
    const root = new Group();
    root.name = `promoter-${plotId}`;
    const body = new Mesh(makePromoterBodyGeometry(def), this.material);
    body.castShadow = true;
    body.receiveShadow = true;
    const legs = new Mesh(makePromoterLegsGeometry(), this.material);
    legs.position.y = HIP_Y;
    legs.receiveShadow = true;
    legs.castShadow = false;
    root.add(body, legs);
    this.group.add(root);

    const tag = makeNameTag(`Промоутер · ${def.name}`);
    tag.sprite.name = `promoter-tag-${plotId}`;
    tag.sprite.renderOrder = 5;
    this.group.add(tag.sprite);

    const phase = (plot?.index ?? 0) * 1.7;
    const rt: PromoterRuntime = {
      plotId,
      type,
      root,
      body,
      legs,
      tag,
      signature: '',
      plan: [],
      nextIndex: 0,
      attempts: 0,
      state: 'idle',
      homeX: home.x,
      homeZ: home.z,
      homeYaw,
      x: home.x,
      z: home.z,
      yaw: homeYaw,
      idleYaw: homeYaw,
      phase,
      timer: 0,
      waitUntil: 0,
      path: [],
      pathIndex: 0,
      routeGoalX: home.x,
      routeGoalZ: home.z,
      repathCount: 0,
      repathTimer: 0,
    };
    this.resetPose(rt);
    this.applyRootTransform(rt);
    return rt;
  }

  private removeRuntime(plotId: string): void {
    const rt = this.runtimes.get(plotId);
    if (!rt) return;
    this.runtimes.delete(plotId);
    rt.body.geometry.dispose();
    rt.legs.geometry.dispose();
    rt.tag.dispose();
    rt.root.removeFromParent();
    rt.tag.sprite.removeFromParent();
  }

  private resetMonth(state: GameStore): void {
    this.cycle = state.cycle;
    for (const rt of this.runtimes.values()) {
      rt.signature = '';
      rt.plan = [];
      rt.nextIndex = 0;
      rt.attempts = 0;
      rt.state = 'idle';
      rt.timer = 0;
      rt.waitUntil = 0;
      rt.path = [];
      rt.pathIndex = 0;
      rt.repathCount = 0;
      rt.repathTimer = 0;
      rt.x = rt.homeX;
      rt.z = rt.homeZ;
      rt.yaw = rt.homeYaw;
      rt.idleYaw = rt.homeYaw;
      this.resetPose(rt);
      this.applyRootTransform(rt);
    }
  }

  /**
   * Пересобирает оставшиеся цели с текущего момента (остаток месяца).
   * Уже отработанные цели не повторяются; активная цель отменяется и
   * возвращается в очередь с новым временем.
   */
  private reschedule(rt: PromoterRuntime, state: GameStore): void {
    const business = state.plots[rt.plotId]?.business;
    rt.attempts = 0;
    rt.state = 'idle';
    rt.timer = 0;
    rt.waitUntil = 0;
    rt.path = [];
    rt.pathIndex = 0;
    rt.repathCount = 0;
    rt.repathTimer = 0;
    rt.idleYaw = rt.yaw;
    if (!business) {
      rt.plan = [];
      return;
    }
    rt.plan = planPromoterTargets({
      cycle: state.cycle,
      cycleTime: state.cycleTime,
      plotId: rt.plotId,
      business,
      boards: state.boards,
      villageScore: state.villageScore,
      fromIndex: rt.nextIndex,
    });
    if (rt.plan.length > 0) rt.nextIndex = rt.plan[0].index;
  }

  // ---------------------------------------------------------------------------
  // Поведение промоутера

  private updateRuntime(rt: PromoterRuntime, dt: number, state: GameStore, life: VillageLife): void {
    switch (rt.state) {
      case 'idle': {
        if (rt.plan.length === 0) break;
        const next = rt.plan[0];
        if (state.cycleTime >= next.due && state.cycleTime >= rt.waitUntil) {
          this.tryStartTarget(rt, state);
        }
        break;
      }
      case 'walk':
        this.updateWalk(rt, dt, state);
        break;
      case 'pitch':
        this.updatePitch(rt, dt, state, life);
        break;
    }
  }

  private tryStartTarget(rt: PromoterRuntime, state: GameStore): void {
    const target = rt.plan[0];
    const pos = this.residentPositions.get(target.npcId);
    if (!pos) {
      // Житель внутри бизнеса или отсутствует — подождём 4–6 с.
      this.failAttempt(rt, state, true);
      return;
    }
    const dx = pos.x - rt.x;
    const dz = pos.z - rt.z;
    const straight = Math.hypot(dx, dz);
    if (straight <= PITCH_DISTANCE) {
      this.beginPitch(rt, dx, dz);
      return;
    }
    if (rt.attempts > 0 && straight <= RETRY_DIRECT_DISTANCE) {
      // Повторная попытка: промоутер уже рядом с жителем — не гоняем его
      // через весь граф дорог, а сближаемся напрямую.
      rt.path = [];
      rt.pathIndex = 0;
      rt.routeGoalX = pos.x;
      rt.routeGoalZ = pos.z;
    } else {
      this.startRoute(rt, pos);
    }
    rt.repathCount = 0;
    rt.repathTimer = REPATH_CHECK_INTERVAL;
    rt.state = 'walk';
    rt.timer = 0;
  }

  private updateWalk(rt: PromoterRuntime, dt: number, state: GameStore): void {
    const target = rt.plan[0];
    const pos = target ? this.residentPositions.get(target.npcId) : undefined;
    if (!target || !pos) {
      // Житель зашёл внутрь, пока промоутер шёл к нему.
      this.failAttempt(rt, state, true);
      return;
    }

    if (rt.pathIndex < rt.path.length) {
      const moved = this.moveAlongPath(rt, dt);
      rt.phase += moved * 5.2;
    } else {
      // Маршрут по графу исчерпан, а житель ещё дальше 2 м: сближаемся напрямую,
      // чтобы точно подойти на дистанцию агитации (житель может уходить).
      const dx = pos.x - rt.x;
      const dz = pos.z - rt.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.0001) {
        const step = Math.min(dist, PROMOTER_SPEED * dt);
        rt.x += (dx / dist) * step;
        rt.z += (dz / dist) * step;
        rt.yaw = Math.atan2(dx, dz);
        rt.idleYaw = rt.yaw;
        rt.phase += step * 5.2;
      }
    }

    const dx = pos.x - rt.x;
    const dz = pos.z - rt.z;
    if (dx * dx + dz * dz <= PITCH_DISTANCE * PITCH_DISTANCE) {
      this.beginPitch(rt, dx, dz);
      return;
    }

    if (rt.pathIndex < rt.path.length) {
      rt.repathTimer -= dt;
      if (rt.repathTimer <= 0) {
        rt.repathTimer = REPATH_CHECK_INTERVAL;
        const drift = Math.hypot(pos.x - rt.routeGoalX, pos.z - rt.routeGoalZ);
        if (drift > REPATH_DISTANCE && rt.repathCount < 1) {
          // Житель ушёл дальше 3 м — перестраиваем маршрут один раз.
          this.startRoute(rt, pos);
          rt.repathCount = 1;
        }
      }
    }
  }

  private beginPitch(rt: PromoterRuntime, dx: number, dz: number): void {
    rt.state = 'pitch';
    rt.timer = PITCH_TIME;
    rt.path = [];
    rt.pathIndex = 0;
    if (dx * dx + dz * dz > 0.0001) {
      rt.yaw = Math.atan2(dx, dz);
      rt.idleYaw = rt.yaw;
    }
  }

  private updatePitch(rt: PromoterRuntime, dt: number, state: GameStore, life: VillageLife): void {
    const target = rt.plan[0];
    rt.timer -= dt;
    const pos = target ? this.residentPositions.get(target.npcId) : undefined;
    if (target && pos) {
      const dx = pos.x - rt.x;
      const dz = pos.z - rt.z;
      if (dx * dx + dz * dz > 0.0001) {
        rt.yaw = Math.atan2(dx, dz);
        rt.idleYaw = rt.yaw;
      }
    }
    if (rt.timer > 0) return;
    if (!target) {
      rt.state = 'idle';
      return;
    }
    const accepted = life.pitchResident(target.npcId, rt.plotId, target.willGo);
    if (accepted) {
      this.resolveTarget(rt, target);
    } else {
      // Житель занят/закрыт бизнес — повторим попытку позже.
      this.failAttempt(rt, state, false);
    }
  }

  private updateVisual(rt: PromoterRuntime, dt: number, viewerX: number, viewerZ: number): void {
    const body = rt.body;
    const legs = rt.legs;
    if (rt.state === 'walk') {
      const swing = Math.sin(rt.phase);
      legs.rotation.x = swing * 0.35;
      body.position.y = Math.abs(Math.sin(rt.phase)) * 0.045;
      body.rotation.x = MathUtils.damp(body.rotation.x, 0.03, 8, dt);
      body.rotation.y = MathUtils.damp(body.rotation.y, 0, 8, dt);
      body.rotation.z = MathUtils.damp(body.rotation.z, 0, 8, dt);
    } else if (rt.state === 'pitch') {
      const progress = Math.min(1, Math.max(0, 1 - Math.max(0, rt.timer) / PITCH_TIME));
      const bend = Math.sin(progress * Math.PI);
      legs.rotation.x = MathUtils.damp(legs.rotation.x, 0, 10, dt);
      body.position.y = MathUtils.damp(body.position.y, 0, 8, dt);
      // Энергичный поклон-жест корпусом во время агитации.
      body.rotation.x = -bend * 0.16;
      body.rotation.z = Math.sin(progress * Math.PI * 2) * 0.09;
      body.rotation.y = Math.sin(progress * Math.PI * 3) * 0.18;
    } else {
      legs.rotation.x = MathUtils.damp(legs.rotation.x, 0, 8, dt);
      body.position.y =
        MathUtils.damp(body.position.y, 0, 8, dt) +
        Math.sin(this.time * 2.1 + rt.phase) * 0.008;
      body.rotation.x = MathUtils.damp(body.rotation.x, 0, 6, dt);
      body.rotation.z = MathUtils.damp(body.rotation.z, 0, 6, dt);
      body.rotation.y = MathUtils.damp(body.rotation.y, 0, 8, dt);
      rt.yaw = rt.idleYaw + Math.sin(this.time * 0.9 + rt.phase) * 0.22;
    }

    this.applyRootTransform(rt);
    const dx = rt.x - viewerX;
    const dz = rt.z - viewerZ;
    body.castShadow = dx * dx + dz * dz <= SHADOW_DISTANCE * SHADOW_DISTANCE;
  }

  private moveAlongPath(rt: PromoterRuntime, dt: number): number {
    let remaining = PROMOTER_SPEED * dt;
    let moved = 0;
    while (remaining > 0 && rt.pathIndex < rt.path.length) {
      const node = rt.path[rt.pathIndex];
      const dx = node.x - rt.x;
      const dz = node.z - rt.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= remaining || dist < 0.05) {
        rt.x = node.x;
        rt.z = node.z;
        rt.pathIndex += 1;
        moved += dist;
        remaining -= Math.min(remaining, dist);
        if (dist > 0.0001) {
          rt.yaw = Math.atan2(dx, dz);
          rt.idleYaw = rt.yaw;
        }
      } else {
        rt.x += (dx / dist) * remaining;
        rt.z += (dz / dist) * remaining;
        rt.yaw = Math.atan2(dx, dz);
        rt.idleYaw = rt.yaw;
        moved += remaining;
        remaining = 0;
      }
    }
    return moved;
  }

  private startRoute(rt: PromoterRuntime, pos: { x: number; z: number }): void {
    rt.path = routeBetween(this.graph, { x: rt.x, z: rt.z }, { x: pos.x, z: pos.z });
    rt.pathIndex = 1;
    rt.routeGoalX = pos.x;
    rt.routeGoalZ = pos.z;
  }

  private resolveTarget(rt: PromoterRuntime, target: PlannedPromoterTarget): void {
    rt.plan.shift();
    rt.nextIndex = target.index + 1;
    rt.attempts = 0;
    rt.waitUntil = 0;
    rt.timer = 0;
    rt.state = 'idle';
    rt.path = [];
    rt.pathIndex = 0;
    rt.idleYaw = rt.yaw;
  }

  private failAttempt(rt: PromoterRuntime, state: GameStore, missing: boolean): void {
    const target = rt.plan[0];
    rt.attempts += 1;
    rt.state = 'idle';
    rt.timer = 0;
    rt.path = [];
    rt.pathIndex = 0;
    rt.idleYaw = rt.yaw;
    if (rt.attempts >= MAX_ATTEMPTS) {
      if (target) {
        rt.plan.shift();
        rt.nextIndex = target.index + 1;
      }
      rt.attempts = 0;
      rt.waitUntil = 0;
      return;
    }
    const delay = missing
      ? MISSING_RETRY_MIN +
        seededUnit(state.cycle, rt.plotId, 'promoterRetry', rt.nextIndex) * MISSING_RETRY_SPAN
      : BUSY_RETRY_DELAY;
    rt.waitUntil = state.cycleTime + delay;
  }

  // ---------------------------------------------------------------------------
  // Позиция и поза

  private resetPose(rt: PromoterRuntime): void {
    rt.body.position.set(0, 0, 0);
    rt.body.rotation.set(0, 0, 0);
    rt.legs.rotation.set(0, 0, 0);
  }

  private applyRootTransform(rt: PromoterRuntime): void {
    const y = terrainHeightAt(rt.x, rt.z);
    rt.root.position.set(rt.x, y, rt.z);
    rt.root.rotation.y = rt.yaw;
    rt.tag.sprite.position.set(rt.x, y + TAG_HEIGHT, rt.z);
  }
}
