import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';

function part(
  geometry: CylinderGeometry | BoxGeometry | SphereGeometry | ConeGeometry | TorusGeometry,
  material: MeshToonMaterial,
  x = 0,
  y = 0,
  z = 0,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Освобождает геометрии и материалы временного реквизита. */
export function disposeObject3D(root: Object3D): void {
  const geometries = new Set<{ dispose: () => void }>();
  const materials = new Set<{ dispose: () => void }>();
  const textures = new Set<{ dispose: () => void }>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const material = (mesh as Mesh).material as
      | MeshToonMaterial
      | MeshBasicMaterial
      | SpriteMaterial
      | undefined;
    if (material) {
      materials.add(material);
      const map = (material as { map?: { dispose: () => void } | null }).map;
      if (map) textures.add(map);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  root.clear();
}

/** Круглый столик: столешница на высоте topY, ножка и основание. */
export function createBistroTable(radius = 0.5, topY = 0.76): Group {
  const group = new Group();
  const wood = toonMaterial(PALETTE.wood);
  const dark = toonMaterial(PALETTE.woodDark);
  group.add(part(new CylinderGeometry(radius, radius, 0.07, 20), wood, 0, topY - 0.035, 0));
  group.add(part(new CylinderGeometry(0.05, 0.07, topY - 0.1, 10), dark, 0, (topY - 0.1) / 2 + 0.03, 0));
  group.add(part(new CylinderGeometry(radius * 0.55, radius * 0.62, 0.06, 14), dark, 0, 0.03, 0));
  return group;
}

/** Стул: сиденье 0.42 м, спинка со стороны -Z (герой сидит лицом в +Z). */
export function createChair(): Group {
  const group = new Group();
  const wood = toonMaterial(PALETTE.wood);
  const dark = toonMaterial(PALETTE.woodDark);
  group.add(part(new BoxGeometry(0.5, 0.07, 0.48), wood, 0, 0.42, 0));
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.19, 0.19]) {
      group.add(part(new BoxGeometry(0.055, 0.4, 0.055), dark, x, 0.2, z));
    }
  }
  for (const x of [-0.2, 0.2]) {
    group.add(part(new BoxGeometry(0.055, 0.55, 0.055), dark, x, 0.72, -0.21));
  }
  group.add(part(new BoxGeometry(0.46, 0.17, 0.05), wood, 0, 0.9, -0.21));
  return group;
}

/** Складной зонт от солнца для террасы. */
export function createParasol(): Group {
  const group = new Group();
  const dark = toonMaterial(PALETTE.woodDark);
  const coral = toonMaterial(PALETTE.coral);
  const white = toonMaterial(PALETTE.wallWhite);
  const tip = toonMaterial(PALETTE.mustard);
  group.add(part(new CylinderGeometry(0.035, 0.045, 2.35, 8), dark, 0, 1.17, 0));
  group.add(part(new ConeGeometry(1.25, 0.42, 8), coral, 0, 2.32, 0));
  group.add(part(new ConeGeometry(1.05, 0.3, 8), white, 0, 2.2, 0));
  group.add(part(new SphereGeometry(0.07, 8, 6), tip, 0, 2.58, 0));
  return group;
}

/** Чашка с напитком; начало координат — на уровне стола (дно чашки). */
export function createMug(kind: 'coffee' | 'tea'): Group {
  const group = new Group();
  const body = toonMaterial(kind === 'coffee' ? PALETTE.wallWhite : PALETTE.coral);
  const drink = toonMaterial(kind === 'coffee' ? 0x4a2c1a : 0xb9772f);
  group.add(part(new CylinderGeometry(0.055, 0.046, 0.1, 14), body, 0, 0.05, 0));
  group.add(part(new CylinderGeometry(0.043, 0.043, 0.012, 14), drink, 0, 0.096, 0));
  const handle = part(new TorusGeometry(0.034, 0.012, 6, 12), body, 0.068, 0.055, 0);
  handle.rotation.y = Math.PI / 2;
  group.add(handle);
  return group;
}

/** Вилка/ложка для обеда; держится в руке. */
export function createFork(): Group {
  const group = new Group();
  const metal = toonMaterial(0xd9d2bf);
  group.add(part(new CylinderGeometry(0.011, 0.011, 0.2, 6), metal, 0, 0, 0));
  group.add(part(new BoxGeometry(0.05, 0.07, 0.014), metal, 0, 0.115, 0));
  return group;
}

/** Тарелка с едой; начало координат — на уровне стола. */
export function createPlate(kind: 'meal' | 'snack' | 'tea'): Group {
  const group = new Group();
  const plate = toonMaterial(PALETTE.wallWhite);
  group.add(part(new CylinderGeometry(0.16, 0.115, 0.022, 16), plate, 0, 0.011, 0));
  if (kind === 'meal') {
    const food = toonMaterial(0xc27a3e);
    const greens = toonMaterial(0x7fae5a);
    group.add(part(new SphereGeometry(0.09, 10, 8), food, 0, 0.045, 0));
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2;
      group.add(
        part(new SphereGeometry(0.03, 6, 5), greens, Math.cos(angle) * 0.06, 0.1, Math.sin(angle) * 0.06),
      );
    }
  } else if (kind === 'snack') {
    const bun = toonMaterial(0xd99a4e);
    group.add(part(new SphereGeometry(0.075, 10, 8), bun, 0, 0.07, 0));
  } else {
    const bread = toonMaterial(0xd8b077);
    const cheese = toonMaterial(PALETTE.mustard);
    const lettuce = toonMaterial(0x7fae5a);
    group.add(part(new BoxGeometry(0.15, 0.03, 0.1), bread, 0, 0.04, 0));
    group.add(part(new BoxGeometry(0.15, 0.022, 0.1), lettuce, 0.004, 0.066, 0.002));
    group.add(part(new BoxGeometry(0.13, 0.024, 0.09), cheese, 0, 0.088, 0));
    group.add(part(new BoxGeometry(0.15, 0.03, 0.1), bread, 0, 0.114, 0));
  }
  return group;
}

function puffTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** Лёгкий пар над едой: три мягких спрайта, всплывающих по кругу. */
export function createSteam(): { group: Group; update: (t: number) => void } {
  const group = new Group();
  const texture = puffTexture();
  const sprites: Array<{ sprite: Sprite; material: SpriteMaterial; phase: number; dx: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const material = new SpriteMaterial({
      map: texture,
      color: 0xfff4e0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    });
    const sprite = new Sprite(material);
    sprite.scale.setScalar(0.16);
    group.add(sprite);
    sprites.push({ sprite, material, phase: i / 3, dx: (i - 1) * 0.035 });
  }
  return {
    group,
    update: (t: number) => {
      for (const item of sprites) {
        const cycle = (t * 0.55 + item.phase) % 1;
        item.sprite.position.set(item.dx + Math.sin(cycle * 6.3) * 0.02, 0.05 + cycle * 0.34, 0);
        item.sprite.scale.setScalar(0.1 + cycle * 0.14);
        item.material.opacity = Math.sin(cycle * Math.PI) * 0.55;
      }
    },
  };
}
