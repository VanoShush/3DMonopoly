import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AMBIENT_NPCS,
  type AmbientLook,
  type AmbientNpcDef,
} from '../../data/ambientNpcs';
import { terrainHeightAt } from '../world/heightfield';
import { toonMaterial } from './materials';
import { PALETTE } from './palette';
import { makeNameTag, type CanvasSprite } from './text';

function coloredPart(
  geometry: BufferGeometry,
  color: number,
  x = 0, y = 0, z = 0,
  sx = 1, sy = 1, sz = 1,
  rx = 0, ry = 0, rz = 0,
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
  if (!merged) return new BufferGeometry();
  merged.computeBoundingSphere();
  return merged;
}

function lookWidth(look: AmbientLook): number {
  return look.build === 'stout' ? 1.14 : look.build === 'slim' ? 0.9 : 1;
}

function lookHeight(look: AmbientLook): number {
  return look.build === 'tall' ? 1.05 : 1;
}

function bodyGeometry(look: AmbientLook): BufferGeometry {
  const width = lookWidth(look);
  const parts: BufferGeometry[] = [
    coloredPart(new RoundedBoxGeometry(0.6 * width, 0.68, 0.34, 2, 0.12), look.shirt, 0, 1.2, 0),
    coloredPart(new RoundedBoxGeometry(0.64 * width, 0.1, 0.38, 2, 0.03), 0x4c3a2b, 0, 0.93, 0),
    coloredPart(new CylinderGeometry(0.085, 0.1, 0.14, 8), look.skin, 0, 1.58, 0),
  ];
  if (look.accessory === 'kerchief' || look.accessory === 'strawHat') {
    parts.push(
      coloredPart(new CylinderGeometry(0.27 * width, 0.44 * width, 0.44, 10), look.pants, 0, 0.71, 0),
    );
  }
  if (look.accessory === 'apron') {
    parts.push(coloredPart(new BoxGeometry(0.42 * width, 0.56, 0.06), PALETTE.wallWhite, 0, 1.06, 0.19));
  }
  for (const side of [-1, 1]) {
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.19, 0.66, 0.21, 2, 0.06), look.pants, side * 0.15, 0.5, 0),
    );
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.21, 0.13, 0.32, 2, 0.05), 0x4c3a2b, side * 0.15, 0.08, 0.05),
    );
  }
  if (look.accessory === 'rod') {
    // Ведро рыбака у ног.
    parts.push(coloredPart(new CylinderGeometry(0.15, 0.12, 0.3, 8), PALETTE.woodDark, 0.5, 0.15, 0.12));
    parts.push(coloredPart(new CylinderGeometry(0.125, 0.125, 0.03, 8), PALETTE.water, 0.5, 0.31, 0.12));
    parts.push(
      coloredPart(new TorusGeometry(0.15, 0.018, 4, 8, Math.PI), PALETTE.stoneDark, 0.5, 0.3, 0.12),
    );
  }
  return mergeColored(parts);
}

function headGeometry(look: AmbientLook): BufferGeometry {
  const parts: BufferGeometry[] = [
    coloredPart(new SphereGeometry(0.27, 12, 9), look.skin, 0, 0, 0, 1, 1.03, 0.94),
    coloredPart(new SphereGeometry(0.035, 6, 5), look.skin, 0, -0.04, 0.25),
    coloredPart(new SphereGeometry(0.285, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), look.hair, 0, 0.02, -0.01),
    coloredPart(new RoundedBoxGeometry(0.46, 0.36, 0.22, 2, 0.08), look.hair, 0, -0.04, -0.16),
  ];
  for (const side of [-1, 1]) {
    parts.push(coloredPart(new SphereGeometry(0.032, 6, 5), 0x2b2420, side * 0.095, 0.04, 0.235, 1, 1, 0.6));
    parts.push(
      coloredPart(new BoxGeometry(0.095, 0.024, 0.025), look.hair, side * 0.098, 0.125, 0.225, 1, 1, 1, 0, 0, -side * 0.12),
    );
  }
  if (look.accessory === 'kerchief') {
    parts.push(
      coloredPart(new SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), PALETTE.teal, 0, 0.03, -0.01),
    );
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.11, 0.28, 0.13, 2, 0.05), PALETTE.teal, 0, -0.14, -0.28, 1, 1, 1, 0.45, 0, 0),
    );
  } else if (look.accessory === 'beard') {
    parts.push(coloredPart(new RoundedBoxGeometry(0.34, 0.26, 0.16, 2, 0.08), look.hair, 0, -0.21, 0.17));
    for (const side of [-1, 1]) {
      parts.push(
        coloredPart(new BoxGeometry(0.14, 0.05, 0.06), look.hair, side * 0.07, -0.085, 0.235, 1, 1, 1, 0, 0, side * 0.18),
      );
    }
  } else if (look.accessory === 'strawHat') {
    parts.push(coloredPart(new CylinderGeometry(0.45, 0.48, 0.055, 12), PALETTE.mustard, 0, 0.2, 0));
    parts.push(coloredPart(new CylinderGeometry(0.21, 0.25, 0.22, 10), PALETTE.mustard, 0, 0.33, 0));
    parts.push(coloredPart(new CylinderGeometry(0.257, 0.257, 0.055, 10), look.shirt, 0, 0.255, 0));
  }
  return mergeColored(parts);
}

function armWithItemGeometry(
  look: AmbientLook,
  side: 'left' | 'right',
): BufferGeometry {
  const parts: BufferGeometry[] = [
    coloredPart(new SphereGeometry(0.095, 8, 6), look.shirt, 0, -0.02, 0),
    coloredPart(new RoundedBoxGeometry(0.15, 0.5, 0.16, 2, 0.06), look.shirt, 0, -0.29, 0),
    coloredPart(new SphereGeometry(0.09, 8, 6), look.skin, 0, -0.58, 0),
  ];
  const item = side === 'left' ? leftHandItem(look) : rightHandItem(look);
  if (item) {
    item.translate(0, -0.58, 0.04);
    parts.push(item);
  }
  return mergeColored(parts);
}

// Предметы в руках: координаты относительно кисти (0 — кисть, +Y вверх, +Z вперёд).
function rightHandItem(look: AmbientLook): BufferGeometry | null {
  if (look.accessory === 'beard') {
    // Трость.
    return mergeColored([
      coloredPart(new CylinderGeometry(0.028, 0.036, 0.8, 6), PALETTE.woodDark, 0, -0.4, 0),
      coloredPart(new SphereGeometry(0.058, 7, 5), PALETTE.wood, 0, 0.03, 0),
    ]);
  }
  if (look.accessory === 'rod') {
    // Удочка с леской.
    return mergeColored([
      coloredPart(new CylinderGeometry(0.016, 0.03, 1.8, 5), PALETTE.wood, 0, 0.9, 0, 1, 1, 1, 1.05, 0, 0),
      coloredPart(new BoxGeometry(0.012, 0.62, 0.012), PALETTE.wallWhite, 0, 0.56, 1.56),
      coloredPart(new SphereGeometry(0.035, 6, 4), PALETTE.coral, 0, 0.24, 1.56),
    ]);
  }
  if (look.accessory === 'staff') {
    // Пастуший посох с крюком.
    return mergeColored([
      coloredPart(new CylinderGeometry(0.035, 0.045, 2.15, 6), PALETTE.wood, 0, 0.28, 0),
      coloredPart(new TorusGeometry(0.13, 0.035, 5, 8, Math.PI * 1.15), PALETTE.woodDark, 0, 1.4, 0, 1, 1, 1, 0, 0, -0.4),
    ]);
  }
  if (look.accessory === 'strawHat') {
    // Лейка.
    return mergeColored([
      coloredPart(new CylinderGeometry(0.14, 0.16, 0.26, 8), PALETTE.teal, 0.05, -0.07, 0.04),
      coloredPart(new CylinderGeometry(0.035, 0.05, 0.38, 6), PALETTE.teal, 0.26, 0.03, 0.04, 1, 1, 1, 0, 0, -0.85),
      coloredPart(new SphereGeometry(0.075, 7, 5), PALETTE.mustard, 0.42, 0.14, 0.04, 1, 0.45, 1),
      coloredPart(new TorusGeometry(0.12, 0.022, 5, 8, Math.PI), PALETTE.teal, -0.08, 0.06, 0.04),
    ]);
  }
  if (look.accessory === 'apron') {
    // Молоток.
    return mergeColored([
      coloredPart(new BoxGeometry(0.05, 0.44, 0.06), PALETTE.wood, 0, 0.06, 0),
      coloredPart(new BoxGeometry(0.22, 0.1, 0.11), PALETTE.stoneDark, 0, 0.3, 0),
    ]);
  }
  return null;
}

function leftHandItem(look: AmbientLook): BufferGeometry | null {
  if (look.accessory === 'kerchief') {
    // Корзина с зеленью.
    return mergeColored([
      coloredPart(new CylinderGeometry(0.24, 0.18, 0.26, 8), PALETTE.wood, 0, -0.2, 0.02),
      coloredPart(new TorusGeometry(0.22, 0.025, 5, 10, Math.PI), PALETTE.woodDark, 0, -0.07, 0.02),
      coloredPart(new SphereGeometry(0.13, 7, 5), PALETTE.grass, -0.06, -0.06, 0.02),
      coloredPart(new SphereGeometry(0.12, 7, 5), PALETTE.grassDark, 0.08, -0.05, 0.04),
      coloredPart(new SphereGeometry(0.1, 7, 5), PALETTE.coral, 0.01, -0.03, -0.08),
    ]);
  }
  return null;
}

export function npcIdlePose(
  time: number,
  phase: number,
): { bob: number; headYaw: number; gesture: number } {
  const bob = Math.sin(time * 1.6 + phase) * 0.5 + 0.5;
  const headYaw =
    Math.sin(time * 0.45 + phase * 1.7) * 0.28 + Math.sin(time * 0.21 + phase) * 0.1;
  const cycle = (time * 0.11 + phase * 0.37) % 1;
  const gesture = cycle < 0.14 ? Math.sin((cycle / 0.14) * Math.PI) : 0;
  return { bob, headYaw, gesture: Math.max(0, gesture) };
}

interface NpcRig {
  root: Group;
  pose: Group;
  head: Group;
  armLeft: Group;
  armRight: Group;
}

export interface AmbientNpcAnchor {
  object: Group;
  radius: number;
}

function makeMesh(
  geometry: BufferGeometry,
  material: MeshToonMaterial,
  castShadow = true,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  return mesh;
}

function buildRig(
  def: AmbientNpcDef,
  material: MeshToonMaterial,
  phase: number,
): NpcRig {
  const look = def.look;
  const width = lookWidth(look);
  const root = new Group();
  root.name = `ambient-npc-${def.id}`;
  const pose = new Group();
  pose.scale.y = lookHeight(look);
  root.add(pose);

  pose.add(makeMesh(bodyGeometry(look), material));

  const head = new Group();
  head.position.set(0, 1.82, 0);
  head.add(makeMesh(headGeometry(look), material, false));
  pose.add(head);

  const armLeft = new Group();
  armLeft.position.set(-0.37 * width, 1.38, 0);
  armLeft.add(makeMesh(armWithItemGeometry(look, 'left'), material, false));
  const armRight = new Group();
  armRight.position.set(0.37 * width, 1.38, 0);
  armRight.add(makeMesh(armWithItemGeometry(look, 'right'), material, false));
  pose.add(armLeft, armRight);

  const { headYaw, gesture, bob } = npcIdlePose(phase, phase);
  head.rotation.y = headYaw * 0.2;
  armRight.rotation.x = -0.06 - gesture * 0.2;
  pose.position.y = bob * 0.004;
  return { root, pose, head, armLeft, armRight };
}

export function createAmbientNpcModel(def: AmbientNpcDef): Group {
  const material = toonMaterial(0xffffff);
  material.vertexColors = true;
  const phase = def.x * 0.13 + def.z * 0.07;
  return buildRig(def, material, phase).root;
}

interface AmbientNpcView {
  def: AmbientNpcDef;
  root: Group;
  pose: Group;
  head: Group;
  armLeft: Group;
  armRight: Group;
  phase: number;
  tag: CanvasSprite;
}

export class AmbientNpcs {
  readonly group = new Group();
  private readonly views: AmbientNpcView[] = [];
  private readonly material: MeshToonMaterial;

  constructor() {
    this.group.name = 'ambient-npcs';
    this.material = toonMaterial(0xffffff);
    this.material.vertexColors = true;
    AMBIENT_NPCS.forEach((def, index) => {
      const phase = 0.9 + index * 1.37;
      const rig = buildRig(def, this.material, phase);
      const baseY = terrainHeightAt(def.x, def.z);
      rig.root.position.set(def.x, baseY, def.z);
      rig.root.rotation.y = def.yaw;
      const tag = makeNameTag(def.name);
      tag.sprite.position.set(def.x, baseY + 2.62 * lookHeight(def.look), def.z);
      this.group.add(rig.root, tag.sprite);
      this.views.push({
        def,
        root: rig.root,
        pose: rig.pose,
        head: rig.head,
        armLeft: rig.armLeft,
        armRight: rig.armRight,
        phase,
        tag,
      });
    });
  }

  /** Опорные точки для контактных теней под ногами NPC. */
  getContactAnchors(): AmbientNpcAnchor[] {
    return this.views.map((view) => ({
      object: view.root,
      radius: 0.58 * lookWidth(view.def.look),
    }));
  }

  update(_dt: number, time: number): void {
    for (const view of this.views) {
      const { bob, headYaw, gesture } = npcIdlePose(time, view.phase);
      view.pose.position.y = bob * 0.014;
      view.pose.rotation.y = Math.sin(time * 0.28 + view.phase) * 0.045;
      view.head.rotation.y = headYaw;
      view.head.rotation.x = -0.03 + bob * 0.03;
      view.armRight.rotation.x = -0.06 - gesture * 0.72;
      view.armRight.rotation.z = -0.05 - gesture * 0.08;
      view.armLeft.rotation.x = 0.04 + gesture * 0.14;
      view.armLeft.rotation.z = 0.05;
    }
  }

  getStats(): { count: number } {
    return { count: this.views.length };
  }

  dispose(): void {
    for (const view of this.views) {
      view.tag.dispose();
      view.tag.sprite.removeFromParent();
    }
    this.group.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.material.dispose();
    this.views.length = 0;
    this.group.clear();
  }
}
