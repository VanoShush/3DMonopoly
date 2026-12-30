import {
  CatmullRomCurve3,
  Group,
  MathUtils,
  Vector3,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import {
  CUTSCENE_FADE,
  EAT_SCENE_SECONDS,
  SLEEP_SCENE_SECONDS,
  cutsceneDuration,
} from '../../data/cutscenes';
import type { CutsceneKind, CutscenePlace, CutsceneState } from '../../data/types';
import type { CharacterRig } from '../player/CharacterRig';
import {
  createBistroTable,
  createChair,
  createFork,
  createMug,
  createParasol,
  createPlate,
  createSteam,
  disposeObject3D,
} from './props';
import { createSleepStage, type SleepStage } from './sleepStage';
import {
  EAT_LIFT_WINDOWS,
  eatStageFor,
  stageToWorld,
  type CameraKey,
  type EatStage,
} from './staging';

const BASE_FOV = 55;

interface Anchor {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface EatRuntime {
  stage: EatStage;
  root: Group;
  held: Object3D;
  steam: { group: Group; update: (t: number) => void };
  keys: CameraKey[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
  variant: CutsceneState['variant'];
}

interface SleepRuntime {
  stage: SleepStage;
  keys: CameraKey[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
}

function buildCurve(
  keys: CameraKey[],
  pick: (key: CameraKey) => [number, number, number],
  origin: Anchor,
): CatmullRomCurve3 {
  return new CatmullRomCurve3(
    keys.map((key) => stageToWorld(origin, pick(key))),
    false,
    'centripetal',
  );
}

export interface CutsceneDebugState {
  kind: CutsceneKind;
  place: CutscenePlace;
  elapsed: number;
  duration: number;
  phase: 'fade-in' | 'scene' | 'fade-out';
}

export class CutsceneDirector {
  private active: CutsceneState | null = null;
  private elapsed = 0;
  private lastPhase: CutsceneDebugState['phase'] | null = null;
  private eat: EatRuntime | null = null;
  private sleep: SleepRuntime | null = null;
  private readonly savedPos = new Vector3();
  private savedYaw = 0;
  private savedFov = BASE_FOV;

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly rig: CharacterRig,
    private readonly onComplete: () => void,
  ) {}

  isActive(): boolean {
    return this.active !== null;
  }

  isSleeping(): boolean {
    return this.sleep !== null;
  }

  play(cutscene: CutsceneState): boolean {
    this.cancel();
    this.savedPos.copy(this.rig.root.position);
    this.savedYaw = this.rig.root.rotation.y;
    this.savedFov = this.camera.fov;

    if (cutscene.kind === 'eat') {
      const place =
        cutscene.place === 'own-cafe'
          ? 'own-cafe'
          : cutscene.place === 'npc-cafe'
            ? 'npc-cafe'
            : 'workshop';
      const stage = eatStageFor(place, cutscene.plotId);
      if (!stage) return false;
      this.eat = this.buildEat(cutscene, stage);
      this.rig.root.position.set(stage.seat.x, stage.seat.y, stage.seat.z);
      this.rig.root.rotation.y = stage.seat.yaw;
      this.rig.setStagePose({ kind: 'sit', high: stage.highTable });
      this.active = cutscene;
      this.elapsed = 0;
      this.lastPhase = 'fade-in';
      this.applyCamera(this.eat.keys, this.eat.camCurve, this.eat.lookCurve, 0);
      return true;
    }

    const stage = createSleepStage(cutscene.variant === 'bunk' ? 'bunk' : 'bed');
    this.scene.add(stage.group);
    const origin: Anchor = { ...stage.origin, yaw: 0 };
    this.sleep = {
      stage,
      keys: stage.keys,
      camCurve: buildCurve(stage.keys, (key) => key.cam, origin),
      lookCurve: buildCurve(stage.keys, (key) => key.look, origin),
    };
    this.rig.root.position.set(
      stage.origin.x + stage.rig.x,
      stage.origin.y + stage.rig.y,
      stage.origin.z + stage.rig.z,
    );
    this.rig.root.rotation.y = 0;
    this.rig.setStagePose({ kind: 'lie' });
    this.active = cutscene;
    this.elapsed = 0;
    this.lastPhase = 'fade-in';
    this.applyCamera(this.sleep.keys, this.sleep.camCurve, this.sleep.lookCurve, 0);
    return true;
  }

  update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;
    this.syncPhase();

    if (this.eat) {
      const eat = this.eat;
      this.applyCamera(eat.keys, eat.camCurve, eat.lookCurve, t);
      const lifting = EAT_LIFT_WINDOWS.some(([from, to]) => t >= from && t <= to);
      const action = eat.variant === 'meal' ? 'eat' : 'drink';
      this.rig.setStagePose({
        kind: lifting ? action : 'sit',
        high: eat.stage.highTable,
      });
      eat.steam.update(t);
      if (t >= EAT_SCENE_SECONDS) this.completeNow();
      return;
    }

    if (this.sleep) {
      const sleep = this.sleep;
      this.applyCamera(sleep.keys, sleep.camCurve, sleep.lookCurve, t);
      sleep.stage.update(Math.min(t, SLEEP_SCENE_SECONDS), t);
      if (t >= SLEEP_SCENE_SECONDS) this.completeNow();
    }
  }

  /** Досрочно завершить сценку как по таймауту (пропуск из UI и отладки). */
  completeNow(): void {
    if (!this.active) return;
    this.cleanup();
    this.onComplete();
  }

  /** Отменить сценку без вызова onComplete (стор уже очистил cutscene). */
  cancel(): void {
    if (!this.active) return;
    this.cleanup();
  }

  getState(): CutsceneDebugState | null {
    if (!this.active) return null;
    return {
      kind: this.active.kind,
      place: this.active.place,
      elapsed: this.elapsed,
      duration: cutsceneDuration(this.active.kind),
      phase: this.currentPhase(),
    };
  }

  dispose(): void {
    this.cancel();
  }

  private currentPhase(): CutsceneDebugState['phase'] {
    if (!this.active) return 'fade-in';
    const duration = cutsceneDuration(this.active.kind);
    if (this.elapsed < CUTSCENE_FADE) return 'fade-in';
    if (this.elapsed >= duration - CUTSCENE_FADE) return 'fade-out';
    return 'scene';
  }

  private syncPhase(): void {
    if (!this.active) return;
    const phase = this.currentPhase();
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    if (
      typeof window !== 'undefined' &&
      typeof window.dispatchEvent === 'function'
    ) {
      window.dispatchEvent(
        new CustomEvent('valley:cutscene-phase', {
          detail: { id: this.active.id, phase },
        }),
      );
    }
  }

  private applyCamera(
    keys: CameraKey[],
    camCurve: CatmullRomCurve3,
    lookCurve: CatmullRomCurve3,
    t: number,
  ): void {
    let index = 0;
    while (index < keys.length - 2 && t >= keys[index + 1].t) index += 1;
    const from = keys[index];
    const to = keys[index + 1] ?? from;
    const span = Math.max(0.0001, to.t - from.t);
    const raw = Math.min(1, Math.max(0, (t - from.t) / span));
    const eased = raw * raw * (3 - 2 * raw);
    const u = Math.min(1, Math.max(0, (index + eased) / (keys.length - 1)));
    const position = camCurve.getPoint(u);
    const target = lookCurve.getPoint(u);
    this.camera.position.copy(position);
    this.camera.lookAt(target);
    const fov = MathUtils.lerp(from.fov, to.fov, eased);
    if (Math.abs(this.camera.fov - fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private buildEat(cutscene: CutsceneState, stage: EatStage): EatRuntime {
    const root = new Group();
    root.position.set(stage.seat.x, stage.seat.y, stage.seat.z);
    root.rotation.y = stage.seat.yaw;
    const tableHeight = stage.table.topY;

    if (stage.spawnTable) {
      const table = createBistroTable(stage.table.radius, tableHeight);
      table.position.set(stage.table.x, 0, stage.table.z);
      root.add(table);
    }
    if (stage.spawnChair) {
      root.add(createChair());
    }
    if (stage.spawnParasol) {
      const parasol = createParasol();
      parasol.position.set(stage.table.x, 0, stage.table.z);
      root.add(parasol);
    }

    const plateKind =
      cutscene.variant === 'meal'
        ? 'meal'
        : cutscene.variant === 'tea'
          ? 'tea'
          : 'snack';
    const plate = createPlate(plateKind);
    plate.position.set(
      stage.table.x - 0.16,
      tableHeight,
      stage.table.z - 0.08,
    );
    root.add(plate);

    if (cutscene.variant === 'meal') {
      const tableMug = createMug('coffee');
      tableMug.position.set(
        stage.table.x + 0.2,
        tableHeight,
        stage.table.z - 0.12,
      );
      root.add(tableMug);
    }

    const steam = createSteam();
    steam.group.position.set(
      stage.table.x - 0.16,
      tableHeight + 0.06,
      stage.table.z - 0.08,
    );
    root.add(steam.group);

    const held =
      cutscene.variant === 'meal'
        ? createFork()
        : createMug(cutscene.variant === 'tea' ? 'tea' : 'coffee');
    if (cutscene.variant === 'meal') {
      held.rotation.x = Math.PI * 0.5;
      held.position.set(0, -0.03, 0.05);
    } else {
      held.position.set(0, -0.075, 0.03);
    }
    this.rig.handAnchor.add(held);
    this.scene.add(root);

    const origin: Anchor = {
      x: stage.seat.x,
      y: stage.seat.y,
      z: stage.seat.z,
      yaw: stage.seat.yaw,
    };
    return {
      stage,
      root,
      held,
      steam,
      keys: stage.keys,
      variant: cutscene.variant,
      camCurve: buildCurve(stage.keys, (key) => key.cam, origin),
      lookCurve: buildCurve(stage.keys, (key) => key.look, origin),
    };
  }

  private cleanup(): void {
    this.rig.setStagePose(null);
    if (this.eat) {
      this.rig.handAnchor.remove(this.eat.held);
      disposeObject3D(this.eat.held);
      this.scene.remove(this.eat.root);
      disposeObject3D(this.eat.root);
      this.eat = null;
    }
    if (this.sleep) {
      this.scene.remove(this.sleep.stage.group);
      this.sleep.stage.dispose();
      this.sleep = null;
    }
    this.rig.root.position.copy(this.savedPos);
    this.rig.root.rotation.y = this.savedYaw;
    this.camera.fov = this.savedFov;
    this.camera.updateProjectionMatrix();
    this.active = null;
    this.elapsed = 0;
    this.lastPhase = null;
  }
}
