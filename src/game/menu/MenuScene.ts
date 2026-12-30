import {
  ACESFilmicToneMapping,
  Clock,
  Fog,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Material,
  type Mesh,
  type Points,
  type Texture,
} from 'three';
import type { QualityLevel } from '../../data/types';
import { useGame } from '../../store/gameStore';
import type { WorldAssetLibrary } from '../assets/worldAssets';
import { AmbientLife } from '../scene/ambientLife';
import { AmbientNpcs } from '../scene/ambientNpcs';
import { PlotBuildings } from '../scene/buildings';
import { createBridge } from '../scene/bridge';
import { ContactShadows } from '../scene/contactShadows';
import { SceneEnvironment } from '../scene/environment';
import { Flora } from '../scene/flora';
import { createLamps } from '../scene/lamps';
import { Lighting } from '../scene/lighting';
import { createMountains } from '../scene/mountains';
import { createNature } from '../scene/nature';
import { ParticleEffects } from '../scene/particles';
import { createPaths } from '../scene/paths';
import { createPostFX, type PostFX } from '../scene/postprocessing';
import { createPuddles, type Puddles } from '../scene/puddles';
import { qualityPreset } from '../scene/quality';
import { createRoads } from '../scene/roads';
import { nightAmount, Sky } from '../scene/sky';
import { createTerrain } from '../scene/terrain';
import { createVillage } from '../scene/village';
import { createWater } from '../scene/water';
import type { WorldPart } from '../worldTypes';
import { FLYOVER_LOOP_SECONDS, flyoverAt } from './flyover';

const FLORA_DENSITY: Record<QualityLevel, number> = {
  low: 0.4,
  medium: 1,
  high: 1.4,
};

export interface MenuSceneDebugState {
  elapsed: number;
  dayPhase: number;
  waypointId: string;
  waypointTitle: string;
  live: boolean;
}

export class MenuScene {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly clock = new Clock();
  private readonly sky: Sky;
  private readonly lighting: Lighting;
  private readonly environment: SceneEnvironment;
  private readonly terrain: WorldPart;
  private readonly roads: WorldPart;
  private readonly paths: WorldPart;
  private readonly puddles: Puddles = createPuddles();
  private readonly effects: ParticleEffects;
  private readonly water: WorldPart;
  private readonly bridge: WorldPart;
  private readonly mountains: WorldPart;
  private readonly nature: WorldPart;
  private readonly flora: Flora;
  private readonly lamps: ReturnType<typeof createLamps>;
  private readonly village: WorldPart;
  private readonly ambientLife: AmbientLife;
  private readonly ambientNpcs: AmbientNpcs;
  private readonly buildings = new PlotBuildings();
  private readonly contactShadows: ContactShadows;
  private readonly unsubscribe: () => void;
  private readonly resizeObserver: ResizeObserver | null;
  private postfx: PostFX | null = null;
  private lastQuality: QualityLevel = 'medium';
  private elapsed = 0;
  private raf = 0;
  private disposed = false;
  private live = false;

  constructor(container: HTMLElement, assets: WorldAssetLibrary) {
    this.container = container;
    const state = useGame.getState();
    this.renderer = new WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.domElement.className = 'menu-canvas-element';
    container.appendChild(this.renderer.domElement);

    this.camera = new PerspectiveCamera(
      55,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      460,
    );

    const preset = qualityPreset(state.settings.quality);
    this.terrain = createTerrain();
    this.roads = createRoads();
    this.paths = createPaths();
    this.water = createWater();
    this.bridge = createBridge();
    this.mountains = createMountains();
    this.nature = createNature(assets);
    this.flora = new Flora(assets, {
      streamNear: preset.streamNear,
      streamFar: preset.streamFar,
    });
    this.lamps = createLamps();
    this.village = createVillage(assets);
    this.ambientLife = new AmbientLife();
    this.ambientNpcs = new AmbientNpcs();
    this.effects = new ParticleEffects(this.puddles.spots);

    this.sky = new Sky(this.scene);
    this.lighting = new Lighting(this.scene);
    this.environment = new SceneEnvironment(this.renderer, this.scene);

    this.scene.add(
      this.terrain.group,
      this.roads.group,
      this.paths.group,
      this.puddles.group,
      this.effects.group,
      this.water.group,
      this.bridge.group,
      this.mountains.group,
      this.nature.group,
      this.flora.group,
      this.lamps.group,
      this.village.group,
      this.ambientLife.group,
      this.ambientNpcs.group,
      this.buildings.root,
    );
    this.buildings.update(state.plots);
    this.ambientLife.syncBusinesses(state.plots);
    this.contactShadows = new ContactShadows([
      ...this.ambientNpcs.getContactAnchors(),
      ...this.ambientLife.getContactAnchors(),
    ]);
    this.scene.add(this.contactShadows.group);

    this.applyQuality(state.settings.quality, true);

    this.unsubscribe = useGame.subscribe((next, previous) => {
      if (next.settings.quality !== previous.settings.quality) {
        this.applyQuality(next.settings.quality);
      }
    });

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.onResize())
        : null;
    this.resizeObserver?.observe(container);
    window.addEventListener('resize', this.onResize);

    if (import.meta.env.DEV) {
      (
        window as Window & {
          __VALLEY_MENU__?: {
            ready: boolean;
            seek: (seconds: number) => void;
            getState: () => MenuSceneDebugState;
          };
        }
      ).__VALLEY_MENU__ = {
        ready: false,
        seek: (seconds) => this.seek(seconds),
        getState: () => this.getDebugState(),
      };
    }

    this.clock.start();
    this.loop();
  }

  seek(seconds: number): void {
    if (this.disposed) return;
    this.elapsed =
      ((seconds % FLYOVER_LOOP_SECONDS) + FLYOVER_LOOP_SECONDS) %
      FLYOVER_LOOP_SECONDS;
    this.update(0);
    this.renderFrame();
  }

  getDebugState(): MenuSceneDebugState {
    const sample = flyoverAt(this.elapsed);
    return {
      elapsed: this.elapsed,
      dayPhase: sample.dayPhase,
      waypointId: sample.waypointId,
      waypointTitle: sample.waypointTitle,
      live: this.live,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.live = false;
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
    const debug = (
      window as Window & { __VALLEY_MENU__?: { ready?: boolean } }
    ).__VALLEY_MENU__;
    if (debug) debug.ready = false;
    this.postfx?.dispose();
    this.postfx = null;
    this.buildings.dispose();
    this.lamps.dispose();
    this.contactShadows.dispose();
    this.effects.dispose();
    this.sky.dispose();
    this.lighting.dispose();
    this.environment.dispose();
    this.flora.dispose();
    this.ambientLife.dispose();
    this.ambientNpcs.dispose();
    this.disposeSceneResources();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (document.visibilityState === 'hidden') return;
    this.update(dt);
    this.renderFrame();
    if (!this.live) {
      this.live = true;
      const debug = (
        window as Window & { __VALLEY_MENU__?: { ready: boolean } }
      ).__VALLEY_MENU__;
      if (debug) debug.ready = true;
    }
  };

  private renderFrame(): void {
    this.renderer.info.reset();
    if (this.postfx) this.postfx.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private update(dt: number): void {
    this.elapsed = (this.elapsed + dt) % FLYOVER_LOOP_SECONDS;
    const sample = flyoverAt(this.elapsed);
    this.camera.position.copy(sample.position);
    this.camera.lookAt(sample.target);
    if (Math.abs(this.camera.fov - sample.fov) > 0.001) {
      this.camera.fov = sample.fov;
      this.camera.updateProjectionMatrix();
    }
    const phase = sample.dayPhase;
    this.postfx?.setTime(phase);
    this.sky.update(phase, this.scene, dt);
    this.lighting.update(phase, sample.target.x, sample.target.z);
    this.environment.update(phase);
    const night = nightAmount(phase);
    this.lamps.update(night, this.elapsed);
    this.village.setNight?.(night);
    this.buildings.setNight(night);
    this.flora.update(sample.position.x, sample.position.z, dt);
    this.ambientNpcs.update(dt, this.elapsed);
    this.ambientLife.setViewer(sample.target.x, sample.target.z);
    this.ambientLife.update(dt, this.elapsed, night);
    this.water.update?.(dt);
    this.puddles.update?.(dt);
    this.nature.update?.(dt);
    this.effects.setViewport(this.renderer.domElement.height, this.camera.fov);
    this.effects.update(dt, this.elapsed);
    this.contactShadows.update();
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
    if (this.postfx) this.postfx.setPixelRatio(this.renderer.getPixelRatio());
    this.renderer.setSize(width, height);
    this.onResize();
  }

  private onResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postfx?.setSize(width, height);
  };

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
      (stars.material as Material).dispose();
    }
  }
}
