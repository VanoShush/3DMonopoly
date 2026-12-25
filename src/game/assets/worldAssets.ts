import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LoadingManager,
  Mesh,
  MeshToonMaterial,
  Object3D,
  SRGBColorSpace,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector3,
  BoxGeometry,
  ConeGeometry,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  MODEL_ASSETS,
  MODEL_BY_ID,
  SPRITE_ASSETS,
  assetUrl,
  type AssetCategory,
  type ModelAssetDef,
} from './manifest';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';

export interface WorldTemplate {
  id: string;
  category: AssetCategory;
  geometry: BufferGeometry;
  size: Vector3;
  materialKind: 'kaykit' | 'kenney';
}

export interface WorldSpriteTemplate {
  id: string;
  texture: Texture;
  material: MeshToonMaterial;
}

export interface WorldAssetLibrary {
  templates: Map<string, WorldTemplate>;
  sprites: WorldSpriteTemplate[];
  kaykitMaterial: MeshToonMaterial;
  kenneyMaterial: MeshToonMaterial;
  farMaterial: MeshToonMaterial;
  assetsLoaded: number;
  fallback: boolean;
}

export const windTimeUniform: { value: number } = { value: 0 };

const SPRITE_SCALE = 0.9;

const KENNEY_PALETTE: Record<string, number> = {
  wood: PALETTE.wood,
  woodDark: PALETTE.woodDark,
  woodBark: PALETTE.wood,
  woodBarkDark: PALETTE.woodDark,
  woodInner: PALETTE.wall,
  woodBirch: PALETTE.wallWhite,
  stone: PALETTE.stone,
  stoneDark: PALETTE.stoneDark,
  grass: PALETTE.grass,
  leafsGreen: PALETTE.grassDark,
  leafsDark: PALETTE.grassDark,
  leafsFall: PALETTE.mustard,
  dirt: PALETTE.dirtDark,
  _defaultMat: PALETTE.wallWhite,
  colorRed: PALETTE.coral,
  colorWhite: PALETTE.wallWhite,
  colorYellow: PALETTE.mustard,
  colorPurple: 0x9b7fe0,
  colorTan: PALETTE.dirt,
};

const FALLBACK_COLORS: Record<AssetCategory, number> = {
  tree: PALETTE.grassDark,
  pine: 0x3f6f4a,
  dryTree: PALETTE.woodDark,
  bush: PALETTE.grass,
  rock: PALETTE.stoneDark,
  grass: PALETTE.grassLight,
  flower: PALETTE.coral,
  mushroom: PALETTE.coral,
  log: PALETTE.wood,
  stump: PALETTE.wood,
  fence: PALETTE.wood,
  crop: PALETTE.mustard,
  prop: PALETTE.woodDark,
};

function applyWindShader(material: MeshToonMaterial, strength = 1): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        attribute float aSway;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float windX = instanceMatrix[3].x;
          float windZ = instanceMatrix[3].z;
        #else
          float windX = modelMatrix[3].x;
          float windZ = modelMatrix[3].z;
        #endif
        float windPhase = uWindTime * 1.7 + windX * 0.31 + windZ * 0.23;
        float windAmp = ${strength.toFixed(2)};
        transformed.x += aSway * sin(windPhase) * 0.11 * windAmp;
        transformed.z += aSway * cos(windPhase * 0.77 + 1.3) * 0.07 * windAmp;`,
      );
  };
  material.customProgramCacheKey = () => `valley-wind-${strength}`;
  material.userData.shared = true;
}

function nonIndexed(geometry: BufferGeometry): BufferGeometry {
  return geometry.index ? geometry.toNonIndexed() : geometry.clone();
}

function fillColor(geometry: BufferGeometry, color: Color): void {
  const count = geometry.getAttribute('position').count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = color.r;
    data[i * 3 + 1] = color.g;
    data[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(data, 3));
}

function fillUv(geometry: BufferGeometry): void {
  const count = geometry.getAttribute('position').count;
  if (!geometry.getAttribute('uv')) {
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
}

function swayFactor(category: AssetCategory): number {
  if (category === 'tree' || category === 'pine' || category === 'dryTree' || category === 'grass') {
    return 1;
  }
  if (category === 'bush') return 0.75;
  if (category === 'flower' || category === 'crop' || category === 'mushroom') return 0.35;
  return 0;
}

function addSway(geometry: BufferGeometry, category: AssetCategory): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const height = Math.max(0.001, box.max.y - box.min.y);
  const position = geometry.getAttribute('position');
  const factor = swayFactor(category);
  const data = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const t = Math.min(1, Math.max(0, (position.getY(i) - box.min.y) / height));
    data[i] = factor * t * t;
  }
  geometry.setAttribute('aSway', new Float32BufferAttribute(data, 1));
}

function stripAttributes(
  geometry: BufferGeometry,
  keepUv: boolean,
): BufferGeometry {
  const g = nonIndexed(geometry);
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (keepUv && name === 'uv') continue;
    g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (keepUv) fillUv(g);
  return g;
}

function normalize(
  geometry: BufferGeometry,
  def: ModelAssetDef,
  category: AssetCategory,
): { geometry: BufferGeometry; size: Vector3 } {
  geometry.computeBoundingBox();
  const raw = geometry.boundingBox!;
  const centerX = (raw.min.x + raw.max.x) / 2;
  const centerZ = (raw.min.z + raw.max.z) / 2;
  geometry.translate(-centerX, -raw.min.y, -centerZ);
  geometry.scale(def.scale, def.scale, def.scale);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  addSway(geometry, category);
  return {
    geometry,
    size: new Vector3(
      box.max.x - box.min.x,
      box.max.y - box.min.y,
      box.max.z - box.min.z,
    ),
  };
}

function materialColor(mesh: Mesh): Color {
  const raw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const record = raw as { name?: string; color?: Color };
  const mapped = record.name ? KENNEY_PALETTE[record.name] : undefined;
  if (mapped !== undefined) return new Color(mapped);
  return record.color ? record.color.clone() : new Color(PALETTE.wallWhite);
}

function flattenGltf(
  root: Object3D,
  keepUv: boolean,
  colorFor: (mesh: Mesh) => Color,
): BufferGeometry {
  root.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const base = stripAttributes(mesh.geometry, keepUv);
    base.applyMatrix4(mesh.matrixWorld);
    fillColor(base, colorFor(mesh));
    parts.push(base);
  });
  if (parts.length === 0) throw new Error('В модели нет мешей');
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Не удалось объединить геометрию модели');
  return merged;
}

async function loadKaykit(
  def: ModelAssetDef,
  loader: GLTFLoader,
): Promise<BufferGeometry> {
  const url = assetUrl(def.path);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} для ${def.path}`);
  const json = (await response.json()) as Record<string, any>;
  delete json.images;
  delete json.textures;
  delete json.samplers;
  if (Array.isArray(json.materials)) {
    for (const material of json.materials) {
      if (material.pbrMetallicRoughness) {
        delete material.pbrMetallicRoughness.baseColorTexture;
      }
    }
  }
  if (Array.isArray(json.buffers)) {
    for (const buffer of json.buffers) {
      if (typeof buffer.uri === 'string') {
        buffer.uri = buffer.uri.replace(/_Color1\.bin$/, '.bin');
      }
    }
  }
  const basePath = url.slice(0, url.lastIndexOf('/') + 1);
  const gltf = await new Promise<{ scene: Group }>((resolve, reject) => {
    loader.parse(JSON.stringify(json), basePath, resolve, reject);
  });
  return flattenGltf(gltf.scene, true, () => new Color(0xffffff));
}

async function loadKenney(
  def: ModelAssetDef,
  loader: GLTFLoader,
): Promise<BufferGeometry> {
  const gltf = await loader.loadAsync(assetUrl(def.path));
  return flattenGltf(gltf.scene, false, materialColor);
}

function fallbackGeometry(category: AssetCategory): BufferGeometry {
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
  ): void => {
    const g = stripAttributes(geometry, false);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    fillColor(g, new Color(color));
    parts.push(g);
    geometry.dispose();
  };
  const green = FALLBACK_COLORS[category];
  if (category === 'tree') {
    add(new CylinderGeometry(0.14, 0.22, 1.7, 5), PALETTE.woodDark, 0, 0.85, 0);
    add(new IcosahedronGeometry(1, 0), green, 0, 2.5, 0, 1, 1.1, 1);
  } else if (category === 'pine') {
    add(new CylinderGeometry(0.12, 0.18, 1.4, 5), PALETTE.woodDark, 0, 0.7, 0);
    add(new ConeGeometry(0.95, 1.8, 6), 0x3f6f4a, 0, 2.1, 0);
    add(new ConeGeometry(0.65, 1.4, 6), 0x4a7d55, 0, 3.1, 0);
  } else if (category === 'dryTree') {
    add(new CylinderGeometry(0.1, 0.18, 2.2, 5), PALETTE.woodDark, 0, 1.1, 0);
    add(new BoxGeometry(0.9, 0.09, 0.09), PALETTE.woodDark, 0.3, 1.9, 0);
    add(new BoxGeometry(0.08, 0.08, 0.8), PALETTE.woodDark, 0, 2.1, 0.25);
  } else if (category === 'bush') {
    add(new IcosahedronGeometry(0.65, 0), green, 0, 0.5, 0, 1, 0.85, 1);
  } else if (category === 'rock') {
    add(new DodecahedronGeometry(0.6, 0), green, 0, 0.4, 0, 1, 0.8, 1);
  } else if (category === 'grass' || category === 'flower' || category === 'crop') {
    add(new ConeGeometry(0.24, 0.6, 4), green, 0, 0.3, 0);
    if (category === 'flower') add(new SphereGeometry(0.1, 5, 4), PALETTE.coral, 0, 0.66, 0);
    if (category === 'crop') add(new SphereGeometry(0.2, 6, 4), PALETTE.mustard, 0, 0.35, 0);
  } else if (category === 'mushroom') {
    add(new CylinderGeometry(0.08, 0.1, 0.3, 5), PALETTE.wallWhite, 0, 0.15, 0);
    add(new SphereGeometry(0.2, 6, 4), PALETTE.coral, 0, 0.34, 0, 1, 0.6, 1);
  } else if (category === 'log' || category === 'stump') {
    add(new CylinderGeometry(0.25, 0.25, category === 'log' ? 1.1 : 0.5, 6), green, 0, 0.25, 0, 1, 1, 1);
  } else if (category === 'fence') {
    add(new BoxGeometry(1.0, 0.35, 0.1), green, 0, 0.2, 0);
  } else {
    add(new BoxGeometry(0.5, 0.6, 0.5), green, 0, 0.3, 0);
  }
  const merged = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  return merged;
}

function fallbackTemplate(def: ModelAssetDef): WorldTemplate {
  const raw = fallbackGeometry(def.category);
  const { geometry, size } = normalize(raw, { ...def, scale: 1 }, def.category);
  return { id: def.id, category: def.category, geometry, size, materialKind: 'kenney' };
}

let libraryPromise: Promise<WorldAssetLibrary> | null = null;

async function buildLibrary(): Promise<WorldAssetLibrary> {
  const manager = new LoadingManager();
  const gltfLoader = new GLTFLoader(manager);
  const textureLoader = new TextureLoader(manager);
  const templates = new Map<string, WorldTemplate>();
  const sprites: WorldSpriteTemplate[] = [];
  let assetsLoaded = 0;
  let fallback = false;

  const atlas = await textureLoader.loadAsync(
    assetUrl('world/models/kaykit/forest_texture.png'),
  ).catch((error: unknown) => {
    console.warn('[worldAssets] не загружен атлас KayKit:', error);
    fallback = true;
    return null as Texture | null;
  });
  if (atlas) {
    atlas.colorSpace = SRGBColorSpace;
    atlas.name = 'kaykit-forest-atlas';
    // UV-развёртка KayKit следует glTF-конвенции (v=0 — верх атласа),
    // поэтому текстуру нельзя переворачивать, иначе трава попадает в тёмный градиент.
    atlas.flipY = false;
  }

  const kaykitMaterial = toonMaterial(0xffffff, { map: atlas });
  kaykitMaterial.vertexColors = true;
  if (atlas) applyWindShader(kaykitMaterial);
  else kaykitMaterial.userData.shared = true;

  const kenneyMaterial = toonMaterial(0xffffff);
  kenneyMaterial.vertexColors = true;
  applyWindShader(kenneyMaterial);

  const farMaterial = toonMaterial(0xffffff);
  farMaterial.vertexColors = true;
  farMaterial.userData.shared = true;

  for (const def of MODEL_ASSETS) {
    const isKaykit = def.path.includes('/kaykit/');
    if (isKaykit && !atlas) {
      templates.set(def.id, fallbackTemplate(def));
      fallback = true;
      continue;
    }
    try {
      const raw = isKaykit
        ? await loadKaykit(def, gltfLoader)
        : await loadKenney(def, gltfLoader);
      const { geometry, size } = normalize(raw, def, def.category);
      templates.set(def.id, {
        id: def.id,
        category: def.category,
        geometry,
        size,
        materialKind: isKaykit ? 'kaykit' : 'kenney',
      });
      assetsLoaded += 1;
    } catch (error) {
      console.warn(`[worldAssets] модель ${def.id} не загружена, используется fallback:`, error);
      templates.set(def.id, fallbackTemplate(def));
      fallback = true;
    }
  }

  const spriteTints = [
    0x86c15c, 0x7ab552, 0x9acb62, 0x6faa4f, 0xa7c95a, 0x79b357,
    0x8fc25e, 0x67a04b, 0xb8cc5f, 0x84bf5b, 0x74ae55, 0x9cc45c,
  ];
  for (const def of SPRITE_ASSETS) {
    try {
      const texture = await textureLoader.loadAsync(assetUrl(def.path));
      texture.colorSpace = SRGBColorSpace;
      const spriteIndex = Math.max(0, Number(def.id.slice(-4)) - 1);
      // Спрайты — белые силуэты с альфа-маской; тонируем их в травяную палитру.
      const material = toonMaterial(spriteTints[spriteIndex % spriteTints.length], {
        map: texture,
        side: DoubleSide,
      });
      material.alphaTest = 0.5;
      material.transparent = false;
      applyWindShader(material, 1.25);
      sprites.push({ id: def.id, texture, material });
      assetsLoaded += 1;
    } catch (error) {
      console.warn(`[worldAssets] спрайт ${def.id} не загружен:`, error);
      fallback = true;
    }
  }

  return {
    templates,
    sprites,
    kaykitMaterial,
    kenneyMaterial,
    farMaterial,
    assetsLoaded,
    fallback,
  };
}

export function loadWorldAssets(): Promise<WorldAssetLibrary> {
  if (!libraryPromise) {
    libraryPromise = buildLibrary().catch((error: unknown) => {
      console.warn('[worldAssets] загрузка ассетов не удалась, полный fallback:', error);
      const templates = new Map<string, WorldTemplate>();
      for (const def of MODEL_ASSETS) templates.set(def.id, fallbackTemplate(def));
      const kenneyMaterial = toonMaterial(0xffffff);
      kenneyMaterial.vertexColors = true;
      kenneyMaterial.userData.shared = true;
      const farMaterial = toonMaterial(0xffffff);
      farMaterial.vertexColors = true;
      farMaterial.userData.shared = true;
      const kaykitMaterial = toonMaterial(0xffffff);
      kaykitMaterial.vertexColors = true;
      kaykitMaterial.userData.shared = true;
      return {
        templates,
        sprites: [],
        kaykitMaterial,
        kenneyMaterial,
        farMaterial,
        assetsLoaded: 0,
        fallback: true,
      };
    });
  }
  return libraryPromise;
}

export { SPRITE_SCALE, MODEL_BY_ID };
