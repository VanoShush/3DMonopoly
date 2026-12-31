import {
  ACESFilmicToneMapping,
  Clock,
  Fog,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
  type Mesh,
  type Points,
  type Texture,
} from 'three';
import { CYCLE_SECONDS } from '../data/balance';
import { NPCS } from '../data/npcs';
import { activeQuest } from '../data/quests';
import { questTarget } from '../data/questTargets';
import type { BoardsState, PlotState, QualityLevel } from '../data/types';
import { computeNearby } from '../systems/interaction';
import { playSound } from '../systems/audio';
import { useGame } from '../store/gameStore';
import { CutsceneDirector } from './cinematics/CutsceneDirector';
import { CharacterRig } from './player/CharacterRig';
import { PlayerController } from './player/PlayerController';
import { ThirdPersonCamera } from './player/ThirdPersonCamera';
import type { WorldAssetLibrary } from './assets/worldAssets';
import { AmbientLife, type AmbientLifeStats } from './scene/ambientLife';
import { AmbientNpcs } from './scene/ambientNpcs';
import { BoardsView } from './scene/boards';
import { PlotBuildings } from './scene/buildings';
import { createBridge } from './scene/bridge';
import { ContactShadows } from './scene/contactShadows';
import { SceneEnvironment } from './scene/environment';
import { Flora } from './scene/flora';
import { createDistrictHouses } from './scene/houses';
import { createLamps } from './scene/lamps';
import { Lighting } from './scene/lighting';
import { createMountains } from './scene/mountains';
import { createNature } from './scene/nature';
import { createPostFX, type PostFX } from './scene/postprocessing';
import { ParticleEffects } from './scene/particles';
import { createPaths } from './scene/paths';
import { createPuddles, type Puddles } from './scene/puddles';
import { Promoters } from './scene/promoters';
import { qualityPreset } from './scene/quality';
import { createRoads } from './scene/roads';
import { PlotSigns } from './scene/signs';
import { nightAmount, Sky } from './scene/sky';
import { CanvasSprite, makeMarker, makeNameTag } from './scene/text';
import { BOUNDS, createTerrain } from './scene/terrain';
import { HandTorch } from './scene/torch';
import { createVillage } from './scene/village';
import { VillageLife, type VillageLifeStats } from './scene/villageLife';
import { createWater } from './scene/water';
import {
  initialTorchState,
  toggleTorch,
  updateTorchForNight,
  type TorchState,
} from './torchLogic';
import { groundHeightAt } from './world/heightfield';
import type { ChunkStats } from './world/streaming';
import type { Collider, WorldPart } from './worldTypes';

interface NpcView {
  rig: CharacterRig;
  nameTag: CanvasSprite;
}

const FLORA_DENSITY: Record<QualityLevel, number> = {
  low: 0.4,
  medium: 1,
  high: 1.4,
};

export interface ValleySceneStats {
  drawCalls: number;
  triangles: number;
  chunks: ChunkStats;
  assetsLoaded: number;
  fallback: boolean;
  ambient: AmbientLifeStats & { npcs: number };
}

function countVisiblePointLights(root: Object3D): number {
  let count = 0;
  root.traverse((object) => {
    if (!(object as { isPointLight?: boolean }).isPointLight) return;
    let node: Object3D | null = object;
    while (node) {
      if (!node.visible) return;
      node = node.parent;
    }
    count += 1;
  });
  return count;
}

export class Game {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly clock = new Clock();
  private readonly sky: Sky;
  private readonly lighting: Lighting;
  private readonly environment: SceneEnvironment;
  private readonly assets: WorldAssetLibrary;
  private readonly terrain = createTerrain();
  private readonly roads = createRoads();
  private readonly paths = createPaths();
  private readonly puddles: Puddles = createPuddles();
  private readonly effects = new ParticleEffects(this.puddles.spots);
  private readonly water = createWater();
  private readonly bridge = createBridge();
  private readonly mountains = createMountains();
  private readonly nature: WorldPart;
  private readonly flora: Flora;
  private readonly lamps = createLamps();
  private readonly village: WorldPart;
  private readonly ambientLife: AmbientLife;
  private readonly ambientNpcs: AmbientNpcs;
  private readonly buildings = new PlotBuildings();
  private readonly signs = new PlotSigns();
  private readonly boardsView = new BoardsView();
  private readonly villageLife = new VillageLife();
  private readonly promoters = new Promoters();
  private readonly houses = createDistrictHouses();
  private readonly contactShadows: ContactShadows;
  private readonly playerRig: CharacterRig;
  private readonly cutsceneDirector: CutsceneDirector;
  private lastCutsceneId = 0;
  private readonly torch = new HandTorch();
  private torchState: TorchState = initialTorchState;
  private nightFactor = 0;
  private readonly controller: PlayerController;
  private readonly cameraController: ThirdPersonCamera;
  private readonly staticColliders: Collider[];
  private dynamicColliders: Collider[] = [];
  private readonly blockers: Object3D[] = [];
  private readonly npcViews: NpcView[] = [];
  private readonly questMarker: CanvasSprite;
  private readonly keys = new Set<string>();
  private unsubscribe: (() => void) | null = null;
  private raf = 0;
  private elapsed = 0;
  private nearbyTimer = 0;
  private lastPlots: Record<string, PlotState> | null = null;
  private lastBoards: BoardsState | null = null;
  private lastStage = -1;
  private lastScreen = 'game';
  private questMarkerBaseY = 0;
  private lockHint: HTMLDivElement | null = null;
  private autoLockTimer = 0;
  private postfx: PostFX | null = null;
  private lastQuality: QualityLevel = 'medium';
  private disposed = false;

  constructor(container: HTMLElement, assets: WorldAssetLibrary) {
    this.container = container;
    this.assets = assets;
    const state = useGame.getState();

    this.renderer = new WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.info.autoReset = false;
    this.renderer.domElement.className = 'game-canvas-element';
    container.appendChild(this.renderer.domElement);

    this.nature = createNature(assets);
    this.village = createVillage(assets);
    this.flora = new Flora(assets, {
      streamNear: qualityPreset('medium').streamNear,
      streamFar: qualityPreset('medium').streamFar,
    });
    this.ambientLife = new AmbientLife();
    this.ambientNpcs = new AmbientNpcs();

    this.camera = new PerspectiveCamera(
      55,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      460,
    );

    this.sky = new Sky(this.scene);
    this.lighting = new Lighting(this.scene);
    this.environment = new SceneEnvironment(this.renderer, this.scene);

    this.scene.add(this.terrain.group);
    this.scene.add(this.roads.group);
    this.scene.add(this.paths.group);
    this.scene.add(this.puddles.group);
    this.scene.add(this.effects.group);
    this.scene.add(this.water.group);
    this.scene.add(this.bridge.group);
    this.scene.add(this.mountains.group);
    this.scene.add(this.nature.group);
    this.scene.add(this.flora.group);
    this.scene.add(this.lamps.group);
    this.scene.add(this.village.group);
    this.scene.add(this.ambientLife.group);
    this.scene.add(this.ambientNpcs.group);
    this.scene.add(this.villageLife.group);
    this.scene.add(this.promoters.group);
    this.scene.add(this.buildings.root);
    this.scene.add(this.signs.group);
    this.scene.add(this.houses.group);
    this.scene.add(this.boardsView.group);

    this.staticColliders = [
      ...this.terrain.colliders,
      ...this.bridge.colliders,
      ...this.nature.colliders,
      ...this.village.colliders,
      ...this.lamps.colliders,
      ...this.houses.colliders,
      ...this.boardsView.colliders,
    ];
    this.blockers.push(
      this.village.group,
      this.buildings.root,
      this.houses.group,
      this.boardsView.group,
    );

    this.controller = new PlayerController(
      state.player.x,
      state.player.z,
      state.player.yaw,
      BOUNDS,
    );
    this.flora.prefetch(state.player.x, state.player.z);
    this.cameraController = new ThirdPersonCamera(
      this.camera,
      this.renderer.domElement,
      state.player.yaw - Math.PI,
    );
    this.cameraController.setLockChangeHandler((locked) => {
      const current = useGame.getState();
      if (
        !locked &&
        current.screen === 'game' &&
        current.overlay === null &&
        current.cutscene === null
      ) {
        current.togglePause();
      }
      this.updateLockHint();
    });

    this.lockHint = document.createElement('div');
    this.lockHint.className = 'lock-hint';
    this.lockHint.innerHTML =
      '<b>Кликните, чтобы играть</b><span>Мышь — обзор · Space — прыжок · Esc — пауза</span>';
    this.container.appendChild(this.lockHint);
    this.updateLockHint();

    if (import.meta.env.DEV) {
      (
        window as Window & {
          __VALLEY_SCENE__?: {
            getY: () => number;
            getPosition: () => { x: number; y: number; z: number };
            isLocked: () => boolean;
            teleport: (x: number, z: number, yaw?: number) => void;
            jump: () => void;
            isNight: () => boolean;
            isTorchOut: () => boolean;
            getPrograms: () => number;
            getPointLights: () => number;
            getStats: () => ValleySceneStats;
            getLifeStats: () => {
              residentPositions: Array<{ id: string; x: number; z: number }>;
              boards: ReturnType<BoardsView['getStats']>;
              promoters: { visible: number; total: number; pitching: number; walking: number };
            } & VillageLifeStats;
            getCutscene: () => ReturnType<CutsceneDirector['getState']>;
            skipCutscene: () => void;
          };
        }
      ).__VALLEY_SCENE__ = {
        getY: () => this.controller.position.y,
        getPosition: () => ({
          x: this.controller.position.x,
          y: this.controller.position.y,
          z: this.controller.position.z,
        }),
        isLocked: () => this.cameraController.isLocked(),
        teleport: (x, z, yaw) => {
          this.controller.teleport(x, z, yaw);
          this.cameraController.yaw = this.controller.yaw - Math.PI;
          this.playerRig.root.position.copy(this.controller.position);
        },
        jump: () => this.controller.jump(),
        isNight: () => this.nightFactor > 0.5,
        isTorchOut: () => this.torchState.out,
        getPrograms: () => this.renderer.info.programs?.length ?? 0,
        getPointLights: () => countVisiblePointLights(this.scene),
        getStats: () => this.getStats(),
        getLifeStats: () => this.getLifeStats(),
        getCutscene: () => this.cutsceneDirector.getState(),
        skipCutscene: () => this.cutsceneDirector.completeNow(),
      };
    }

    this.playerRig = new CharacterRig({
      character: state.player.character,
      shirt: state.player.character === 'female' ? 0xa95442 : 0x3f6d74,
      hair: state.player.character === 'female' ? 0x4a2e20 : 0x33251c,
    });
    this.playerRig.root.position.copy(this.controller.position);
    this.playerRig.root.rotation.y = this.controller.yaw;
    this.playerRig.torchAnchor.add(this.torch.group);
    this.scene.add(this.playerRig.root);

    this.cutsceneDirector = new CutsceneDirector(
      this.scene,
      this.camera,
      this.playerRig,
      () => useGame.getState().finishCutscene(),
    );
    this.lastCutsceneId = state.cutscene?.id ?? 0;

    for (const npc of NPCS) {
      const rig = new CharacterRig({
        character: npc.character,
        shirt: npc.shirt,
        hair: npc.hair,
      });
      const npcY = groundHeightAt(npc.x, npc.z);
      rig.root.position.set(npc.x, npcY, npc.z);
      rig.root.rotation.y = npc.yaw;
      this.scene.add(rig.root);
      const nameTag = makeNameTag(npc.name);
      nameTag.sprite.position.set(npc.x, npcY + 2.35, npc.z);
      this.scene.add(nameTag.sprite);
      this.npcViews.push({ rig, nameTag });
    }

    this.questMarker = makeMarker();
    this.questMarker.sprite.visible = false;
    this.scene.add(this.questMarker.sprite);

    // Контактные тени: один инстанс на игрока, NPC, жителей и животных.
    this.contactShadows = new ContactShadows([
      { object: this.playerRig.root, radius: 0.5 },
      ...this.npcViews.map((npc) => ({ object: npc.rig.root, radius: 0.55 })),
      ...this.ambientNpcs.getContactAnchors(),
      ...this.villageLife.getContactAnchors(),
      ...this.ambientLife.getContactAnchors(),
    ]);
    this.scene.add(this.contactShadows.group);

    this.buildings.update(state.plots);
    this.signs.update(state.plots);
    this.boardsView.update(state.boards, state.plots);
    this.lastBoards = state.boards;
    this.ambientLife.syncBusinesses(state.plots);
    this.dynamicColliders = this.buildings.getColliders();
    this.lastPlots = state.plots;
    this.lastStage = state.player.questStage;
    this.lastScreen = state.screen;

    this.updateMarkers(state.player.questStage);
    this.updateSky(state.cycleTime / CYCLE_SECONDS, 0);
    this.cameraController.update(0.016, this.controller.position, this.blockers);
    this.applyQuality(state.settings.quality, true);

    if (state.cutscene && !this.cutsceneDirector.play(state.cutscene)) {
      useGame.getState().finishCutscene();
    }

    this.unsubscribe = useGame.subscribe((next, previous) => {
      const nextCutsceneId = next.cutscene?.id ?? 0;
      if (nextCutsceneId !== this.lastCutsceneId) {
        this.lastCutsceneId = nextCutsceneId;
        this.keys.clear();
        if (next.cutscene) {
          if (!this.cutsceneDirector.play(next.cutscene)) {
            useGame.getState().finishCutscene();
          }
        } else {
          this.cutsceneDirector.cancel();
        }
      }
      const boardsChanged = next.boards !== this.lastBoards;
      const plotsChanged = next.plots !== this.lastPlots;
      if (plotsChanged) {
        this.lastPlots = next.plots;
        this.buildings.update(next.plots);
        this.signs.update(next.plots);
        this.ambientLife.syncBusinesses(next.plots);
        this.dynamicColliders = this.buildings.getColliders();
      }
      if (boardsChanged || plotsChanged) {
        this.lastBoards = next.boards;
        this.boardsView.update(next.boards, next.plots);
      }
      if (next.player.questStage !== this.lastStage) {
        this.lastStage = next.player.questStage;
        this.updateMarkers(next.player.questStage);
      }
      if (next.overlay !== previous.overlay || next.screen !== previous.screen) {
        this.keys.clear();
      }
      if (next.screen === 'death' && previous.screen !== 'death') {
        this.playerRig.setLie(true);
      }
      if (next.screen === 'game' && previous.screen !== 'game') {
        // Новая партия или продолжение из меню: сцена не перемонтируется,
        // поэтому сбрасываем жизнь жителей и промоутеров под состояние next,
        // даже если номер цикла остался прежним.
        this.villageLife.resetSession(next);
        this.promoters.resetSession(next);
      }
      if (next.screen === 'game' && previous.screen === 'death') {
        this.playerRig.setLie(false);
        this.snapToStore();
      }
      if (next.screen !== this.lastScreen) {
        this.lastScreen = next.screen;
      }
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('valley:request-lock', this.onRequestLock);
    document.addEventListener('valley:release-lock', this.onReleaseLock);
    this.playerRig.setLie(state.screen === 'death');
    this.autoLockTimer = window.setTimeout(this.onRequestLock, 220);

    this.clock.start();
    this.loop();
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.info.reset();
    if (this.postfx) this.postfx.render();
    else this.renderer.render(this.scene, this.camera);
  };

  private getStats(): ValleySceneStats {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      chunks: this.flora.getStats(),
      assetsLoaded: this.assets.assetsLoaded,
      fallback: this.assets.fallback,
      ambient: {
        ...this.ambientLife.getStats(),
        residents: this.villageLife.getStats().residents,
        npcs: this.ambientNpcs.getStats().count,
      },
    };
  }

  private getLifeStats(): {
    residentPositions: Array<{ id: string; x: number; z: number }>;
    boards: ReturnType<BoardsView['getStats']>;
    promoters: ReturnType<Promoters['getStats']>;
  } & VillageLifeStats {
    return {
      ...this.villageLife.getStats(),
      residentPositions: this.villageLife.getResidentPositions(),
      boards: this.boardsView.getStats(),
      promoters: this.promoters.getStats(),
    };
  }

  private update(dt: number): void {
    this.elapsed += dt;
    const state = useGame.getState();
    const cutsceneActive = state.cutscene !== null;
    const active = state.screen === 'game' && state.overlay === null && !cutsceneActive;
    this.cameraController.setEnabled(active);
    this.cameraController.setSensitivity(state.settings.sensitivity);
    this.updateLockHint();

    const forward =
      (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const wantsRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const input = active
      ? { forward, strafe, run: wantsRun }
      : { forward: 0, strafe: 0, run: false };

    const colliders = [...this.staticColliders, ...this.dynamicColliders];
    const result = this.controller.update(
      dt,
      input,
      this.cameraController.yaw,
      colliders,
      { hunger: state.player.hunger, energy: state.player.energy },
    );

    if (active) {
      useGame.getState().advance(dt, {
        moving: result.moving,
        running: result.running,
        x: this.controller.position.x,
        z: this.controller.position.z,
        yaw: this.controller.yaw,
      });
      if (result.stepped) {
        playSound('step', state.settings.volume * 0.55);
        this.effects.footstep(
          this.controller.position.x,
          this.controller.position.z,
          result.running,
        );
      }
      if (result.jumped) {
        playSound('jump', state.settings.volume * 0.7);
      }
      if (result.landed) {
        playSound('land', state.settings.volume * 0.8);
      }
    }

    const after = useGame.getState();
    this.applyQuality(after.settings.quality);
    const afterCutscene = after.cutscene !== null;
    if (after.screen === 'death') {
      this.playerRig.setLie(true);
    } else {
      this.playerRig.setLie(false);
    }

    if (afterCutscene) {
      this.cutsceneDirector.update(dt);
    } else {
      this.playerRig.root.position.copy(this.controller.position);
      this.playerRig.root.rotation.y = this.controller.yaw;
    }
    this.playerRig.update(
      dt,
      after.screen === 'game' && !afterCutscene ? result.speed : 0,
      after.screen === 'game' && !afterCutscene && result.running,
    );

    for (const npc of this.npcViews) {
      npc.rig.update(dt, 0, false);
    }

    if (!afterCutscene) {
      this.cameraController.update(dt, this.controller.position, this.blockers);
    }
    this.water.update?.(dt);
    this.puddles.update?.(dt);
    this.nature.update?.(dt);
    this.updateSky(after.cycleTime / CYCLE_SECONDS, dt);

    const px = this.controller.position.x;
    const pz = this.controller.position.z;
    this.flora.update(px, pz, dt);
    this.signs.cullByViewer(px, pz);
    this.ambientNpcs.update(dt, this.elapsed);
    this.ambientLife.setViewer(px, pz);
    this.ambientLife.update(dt, this.elapsed, this.nightFactor);
    const afterActive =
      after.screen === 'game' && after.overlay === null && after.cutscene === null;
    this.villageLife.update(dt, afterActive, after);
    this.promoters.update(dt, afterActive, after, this.villageLife);
    this.effects.setViewport(this.renderer.domElement.height, this.camera.fov);
    this.effects.update(dt, this.elapsed);
    this.contactShadows.update();

    const bob = Math.sin(this.elapsed * 2.4) * 0.13;
    this.questMarker.sprite.position.y = this.questMarkerBaseY + bob;

    this.nearbyTimer += dt;
    if (this.nearbyTimer >= 0.18) {
      this.nearbyTimer = 0;
      if (after.screen === 'game' && after.overlay === null && !afterCutscene) {
        useGame.getState().setNearby(
          computeNearby({
            x: this.controller.position.x,
            z: this.controller.position.z,
            plots: after.plots,
            questStage: after.player.questStage,
            workshopChoice: after.player.questFlags.workshop,
            playerId: after.player.id,
            residents: this.villageLife.getResidentPositions(),
          }),
        );
      }
    }
  }

  private updateSky(t: number, dt: number): void {
    this.sky.update(t, this.scene, dt);
    this.lighting.update(
      t,
      this.controller.position.x,
      this.controller.position.z,
      this.cutsceneDirector.isSleeping(),
    );
    this.environment.update(t);

    const night = nightAmount(t);
    this.nightFactor = night;
    this.postfx?.setTime(t);
    this.lamps.update(night, this.elapsed);
    this.village.setNight?.(night);
    this.buildings.setNight(night);

    this.torchState = updateTorchForNight(this.torchState, night > 0.5);
    const current = useGame.getState();
    const torchActive =
      this.torchState.out &&
      current.screen === 'game' &&
      current.cutscene === null;
    this.torch.setActive(torchActive);
    this.playerRig.setHoldTorch(torchActive);
    this.torch.update(dt, night);
  }

  private applyQuality(level: QualityLevel, force = false): void {
    if (!force && level === this.lastQuality) return;
    this.lastQuality = level;
    const preset = qualityPreset(level);
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, preset.pixelRatio),
    );
    this.renderer.shadowMap.enabled = preset.shadows;
    this.lighting.setShadowMapSize(preset.shadowMapSize);
    this.scene.traverse((object) => {
      const material = (object as Mesh).material as
        | Material
        | Material[]
        | undefined;
      if (!material) return;
      for (const item of Array.isArray(material) ? material : [material]) {
        item.needsUpdate = true;
      }
    });
    this.flora.setStreamThresholds({
      streamNear: preset.streamNear,
      streamFar: preset.streamFar,
    });
    this.flora.setDensity(FLORA_DENSITY[level]);
    this.ambientLife.setRatio(preset.ambientRatio);
    this.sky.setCloudCount(preset.cloudCount);

    const fog = this.scene.fog;
    if (fog instanceof Fog) {
      fog.near = preset.fogNear;
      fog.far = preset.fogFar;
    }

    this.postfx?.dispose();
    this.postfx = preset.bloom
      ? createPostFX(this.renderer, this.scene, this.camera)
      : null;
    if (this.postfx) {
      this.postfx.setPixelRatio(this.renderer.getPixelRatio());
    }
    this.renderer.setSize(width, height);
    this.onResize();
    document.documentElement.dataset.quality = level;
    this.warmupScene();
  }

  private warmupScene(): void {
    const toggled: Object3D[] = [];
    const torchWasActive = this.torch.isActive;
    this.torch.setActive(true);
    this.scene.traverse((object) => {
      if (object.visible) return;
      const candidate = object as Object3D & {
        isSprite?: boolean;
        isPoints?: boolean;
      };
      if (candidate.isSprite || candidate.isPoints) {
        object.visible = true;
        toggled.push(object);
      }
    });
    // С постобработкой сцена рендерится в линейный промежуточный таргет
    // (RenderPass), поэтому compile без таргета собрал бы программы для
    // экранного вывода (sRGB + tone mapping), которые в игре не используются.
    if (this.postfx) {
      const previous = this.renderer.getRenderTarget();
      const target = new WebGLRenderTarget(1, 1);
      this.renderer.setRenderTarget(target);
      this.renderer.compile(this.scene, this.camera);
      this.renderer.setRenderTarget(previous);
      target.dispose();
    } else {
      this.renderer.compile(this.scene, this.camera);
    }
    for (const object of toggled) object.visible = false;
    this.torch.setActive(torchWasActive);
  }

  private updateMarkers(stage: number): void {
    const target = questTarget(activeQuest(stage)?.id);
    const visible = Boolean(
      target &&
        (target.kind === 'npc' ||
          target.kind === 'ambientNpc' ||
          target.kind === 'landmark' ||
          target.kind === 'workshop') &&
        target.x !== undefined &&
        target.z !== undefined,
    );
    this.questMarker.sprite.visible = visible;
    if (!visible || !target || target.x === undefined || target.z === undefined) {
      return;
    }
    this.questMarkerBaseY =
      groundHeightAt(target.x, target.z) + (target.markerHeight ?? 4.5);
    this.questMarker.sprite.position.set(target.x, this.questMarkerBaseY, target.z);
  }

  private snapToStore(): void {
    const player = useGame.getState().player;
    this.controller.teleport(player.x, player.z, player.yaw);
    this.cameraController.yaw = player.yaw - Math.PI;
    this.playerRig.root.position.copy(this.controller.position);
    this.playerRig.root.rotation.y = this.controller.yaw;
  }

  private onResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postfx?.setSize(width, height);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (useGame.getState().cutscene) return;
    if (event.code === 'Space') {
      const state = useGame.getState();
      if (state.screen === 'game' && state.overlay === null) {
        event.preventDefault();
        if (!event.repeat) this.controller.jump();
      }
      return;
    }
    if (event.code === 'KeyF') {
      const state = useGame.getState();
      if (state.screen === 'game' && state.overlay === null) {
        event.preventDefault();
        if (!event.repeat) {
          this.torchState = toggleTorch(this.torchState);
          const active = this.torchState.out;
          this.torch.setActive(active);
          this.playerRig.setHoldTorch(active);
          playSound('click', state.settings.volume * 0.6);
        }
      }
      return;
    }
    this.keys.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  private onRequestLock = (): void => {
    const state = useGame.getState();
    if (state.screen === 'game' && state.overlay === null && state.cutscene === null) {
      this.cameraController.requestLock();
    }
  };

  private onReleaseLock = (): void => {
    const state = useGame.getState();
    if (state.screen !== 'game' || state.overlay !== null || state.cutscene !== null) return;
    if (this.cameraController.isLocked()) {
      this.cameraController.releaseLock();
      return;
    }
    state.togglePause();
  };

  private updateLockHint(): void {
    if (!this.lockHint) return;
    const state = useGame.getState();
    const active =
      state.screen === 'game' && state.overlay === null && state.cutscene === null;
    this.lockHint.classList.toggle(
      'lock-hint--visible',
      active &&
        this.cameraController.canLock() &&
        !this.cameraController.isLocked(),
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.autoLockTimer);
    this.unsubscribe?.();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('valley:request-lock', this.onRequestLock);
    document.removeEventListener('valley:release-lock', this.onReleaseLock);
    this.cameraController.releaseLock();
    this.cameraController.dispose();
    this.lockHint?.remove();
    this.lockHint = null;
    this.buildings.dispose();
    this.signs.dispose();
    this.boardsView.dispose();
    this.villageLife.dispose();
    this.promoters.dispose();
    this.lamps.dispose();
    this.torch.dispose();
    this.cutsceneDirector.dispose();
    this.playerRig.dispose();
    this.contactShadows.dispose();
    this.effects.dispose();
    for (const npc of this.npcViews) {
      npc.rig.dispose();
      npc.nameTag.dispose();
      this.scene.remove(npc.nameTag.sprite);
    }
    this.questMarker.dispose();
    this.scene.remove(this.questMarker.sprite);
    this.sky.dispose();
    this.lighting.dispose();
    this.environment.dispose();
    this.flora.dispose();
    this.ambientLife.dispose();
    this.ambientNpcs.dispose();
    this.postfx?.dispose();
    this.postfx = null;
    this.disposeSceneResources();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private disposeSceneResources(): void {
    this.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = (object as Mesh).material as
        | Material
        | Material[]
        | undefined;
      if (!material) return;
      const materials = Array.isArray(material) ? material : [material];
      for (const item of materials) {
        const shared = Boolean(
          (item as Material & { userData?: { shared?: boolean } }).userData
            ?.shared,
        );
        if (shared) continue;
        const map = (item as Material & { map?: Texture }).map;
        if (map) map.dispose();
        item.dispose();
      }
    });
    const stars = this.scene.children.find(
      (child) => (child as Points).isPoints,
    ) as Points | undefined;
    if (stars) {
      stars.geometry.dispose();
      const material = stars.material as Material;
      material.dispose();
    }
  }
}
