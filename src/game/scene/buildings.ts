import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Texture,
} from 'three';
import { BUSINESS_DEFS } from '../../data/balance';
import { PLOT_BY_ID, PLOT_DEFS, plotLocalToWorld } from '../../data/plots';
import type { BusinessState, BusinessType, PlotDef, PlotState } from '../../data/types';
import { terrainHeightAt } from '../world/heightfield';
import { boxCollider, type Collider } from '../worldTypes';
import { makeFacadeSign } from './text';
import { WindowGlow } from './windows';

function makeMaterial(color: number, emissive = 0, roughness = 0.9): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: emissive ? 0.35 : 0,
    roughness,
    flatShading: true,
  });
}

function box(
  group: Group,
  width: number,
  height: number,
  depth: number,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function gableRoof(
  group: Group,
  width: number,
  depth: number,
  baseY: number,
  height: number,
  material: MeshStandardMaterial,
): void {
  const angle = Math.atan2(height, width / 2);
  const slopeLength = Math.hypot(width / 2, height) + 0.4;
  const left = box(group, slopeLength, 0.22, depth + 0.5, material, -width / 4, baseY + height / 2, 0);
  left.rotation.z = angle;
  const right = box(group, slopeLength, 0.22, depth + 0.5, material, width / 4, baseY + height / 2, 0);
  right.rotation.z = -angle;
}

function windowRow(
  group: Group,
  xs: number[],
  y: number,
  z: number,
  glow: boolean,
): void {
  for (const x of xs) {
    const glass = box(
      group,
      0.85,
      1.05,
      0.1,
      makeMaterial(0x3d5664),
      x,
      y,
      z,
    );
    // Окна светятся ночью только у открытых бизнесов.
    glass.userData.windowLit = glow;
    box(group, 1.05, 0.09, 0.14, makeMaterial(0xeee0c7), x, y - 0.6, z + 0.02);
  }
}

function door(
  group: Group,
  x: number,
  z: number,
  color: number,
  width = 1.15,
  height = 2.1,
): void {
  box(group, width, height, 0.14, makeMaterial(color), x, height / 2, z);
  const knob = new Mesh(new SphereGeometry(0.05, 5, 4), makeMaterial(0xe0bf74));
  knob.position.set(x + width * 0.3, height * 0.48, z + 0.08);
  group.add(knob);
}

function facadeSign(
  group: Group,
  text: string,
  width: number,
  height: number,
  y: number,
  z: number,
): void {
  const sign = makeFacadeSign(text, width, height);
  sign.position.set(0, y, z);
  group.add(sign);
}

function awning(
  group: Group,
  width: number,
  z: number,
  y: number,
  colorA: number,
  colorB: number,
): void {
  const stripes = 7;
  const stripeWidth = width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    const stripe = box(
      group,
      stripeWidth + 0.02,
      0.09,
      1.4,
      makeMaterial(i % 2 === 0 ? colorA : colorB),
      -width / 2 + stripeWidth / 2 + i * stripeWidth,
      y,
      z,
    );
    stripe.rotation.x = -0.22;
  }
}

function conditionTint(hex: number, condition: number): number {
  return new Color(hex)
    .lerp(new Color(0x7a7269), Math.max(0, (100 - condition) / 170))
    .getHex();
}

function cafeModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(conditionTint(BUSINESS_DEFS.cafe.color, business.condition));
  const accent = makeMaterial(BUSINESS_DEFS.cafe.accent);
  const roof = makeMaterial(0x8e4e3c);
  const trim = makeMaterial(0x5e4635);
  box(group, 7.2, 3.8, 4.8, wall, 0, 1.9, 0);
  gableRoof(group, 7.8, 5.4, 3.85, 1.5, roof);
  box(group, 7.4, 0.25, 5, trim, 0, 3.8, 0);
  door(group, 0, 2.46, 0x4d3325);
  windowRow(group, [-2.2, 2.2], 2.1, 2.46, business.open);
  awning(group, 5.6, 3.1, 3.15, 0xc4714e, 0xf0dfbf);
  facadeSign(group, 'КОФЕЙНЯ', 4.1, 1, 3.9, 3);
  box(group, 0.6, 1.6, 0.6, makeMaterial(0x8f7460), 2.3, 4.8, -0.9);
  if (business.level >= 2) {
    box(group, 7.6, 0.18, 5.1, accent, 0, 4.5, 0);
    facadeSign(group, 'ЛУЧШЕЕ КОФЕ', 4.4, 0.7, 4.9, 3);
  }
  if (business.level >= 3) {
    const flagPole = new Mesh(
      new CylinderGeometry(0.04, 0.04, 2, 5),
      makeMaterial(0xd9b86b),
    );
    flagPole.position.set(-3.1, 5.7, -1.2);
    group.add(flagPole);
    const flag = box(group, 1.1, 0.6, 0.04, makeMaterial(0xe6c56f), -2.55, 6.4, -1.2);
    flag.rotation.y = 0.2;
  }
  return group;
}

function shopModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(conditionTint(BUSINESS_DEFS.shop.color, business.condition));
  const roof = makeMaterial(0x56523d);
  const trim = makeMaterial(0x4f4a35);
  box(group, 8.6, 4.1, 5.6, wall, 0, 2.05, 0);
  box(group, 9, 0.3, 6, trim, 0, 4.2, 0);
  gableRoof(group, 9, 6.2, 4.25, 1.3, roof);
  door(group, 0, 2.86, 0x4c3728, 1.3, 2.3);
  windowRow(group, [-2.9, 2.9], 2.2, 2.86, business.open);
  windowRow(group, [-2.9, 2.9], 3.45, 2.87, business.open);
  awning(group, 6.8, 3.4, 3.35, 0x6b8355, 0xeee1c6);
  facadeSign(group, 'МАГАЗИН', 4.2, 1.1, 4.35, 3.42);
  if (business.level >= 2) {
    box(group, 2.4, 1.8, 2.2, makeMaterial(0x8f8b66), -2.9, 5.6, -1.2);
    box(group, 2.5, 0.2, 2.3, trim, -2.9, 6.55, -1.2);
  }
  if (business.level >= 3) {
    facadeSign(group, 'УНИВЕРМАГ', 4.5, 0.75, 5.35, 3.42);
    box(group, 8.7, 0.14, 5.7, makeMaterial(0xd7b768), 0, 4.4, 0);
  }
  return group;
}

function hotelModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(conditionTint(BUSINESS_DEFS.hotel.color, business.condition));
  const roof = makeMaterial(0x435563);
  const trim = makeMaterial(0xd6e0e2);
  box(group, 11, 6.4, 7, wall, 0, 3.2, 0);
  box(group, 11.6, 0.35, 7.6, roof, 0, 6.55, 0);
  box(group, 9.4, 0.6, 5.8, trim, 0, 6.9, 0);
  windowRow(group, [-4, -1.35, 1.35, 4], 2.1, 3.56, business.open);
  windowRow(group, [-4, -1.35, 1.35, 4], 4.7, 3.56, business.open);
  door(group, 0, 3.56, 0x3d2f26, 1.5, 2.5);
  box(group, 3.4, 0.2, 2.2, trim, 0, 3.1, 4.2);
  for (const x of [-1.5, 1.5]) {
    const pole = new Mesh(new CylinderGeometry(0.07, 0.09, 3, 5), trim);
    pole.position.set(x, 1.55, 5);
    group.add(pole);
  }
  facadeSign(group, 'ОТЕЛЬ', 4.4, 1.3, 5.75, 3.58);
  if (business.level >= 2) {
    box(group, 11.2, 0.18, 1.4, trim, 0, 3.8, 3.9);
    for (const x of [-3.9, -1.3, 1.3, 3.9]) {
      box(group, 0.1, 1.1, 0.1, trim, x, 4.4, 4.55);
    }
    box(group, 11.2, 0.1, 0.1, trim, 0, 4.95, 4.55);
  }
  if (business.level >= 3) {
    facadeSign(group, 'ГРАНД-ОТЕЛЬ', 5.4, 0.8, 7.55, 3.6);
    const star = new Mesh(
      new SphereGeometry(0.25, 7, 5),
      makeMaterial(0xe5c46e, 0x6b4d16),
    );
    star.position.set(0, 7.75, 3.5);
    group.add(star);
  }
  return group;
}

function businessModel(type: BusinessType, business: BusinessState): Group {
  if (type === 'cafe') return cafeModel(business);
  if (type === 'shop') return shopModel(business);
  return hotelModel(business);
}

function constructionModel(): Group {
  const group = new Group();
  const dirt = new Mesh(
    new PlaneGeometry(13, 13),
    makeMaterial(0x8d7657, 0, 1),
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.05;
  dirt.receiveShadow = true;
  group.add(dirt);
  const wood = makeMaterial(0x9b7748);
  for (const x of [-4.5, 4.5]) {
    for (const z of [-4.5, 4.5]) {
      const post = new Mesh(new BoxGeometry(0.24, 4.4, 0.24), wood);
      post.position.set(x, 2.2, z);
      post.castShadow = true;
      group.add(post);
    }
  }
  for (const y of [1.6, 3.4]) {
    box(group, 9.4, 0.16, 0.16, wood, 0, y, -4.5);
    box(group, 9.4, 0.16, 0.16, wood, 0, y, 4.5);
    box(group, 0.16, 0.16, 9.4, wood, -4.5, y, 0);
    box(group, 0.16, 0.16, 9.4, wood, 4.5, y, 0);
  }
  box(group, 5, 0.22, 5, wood, 0, 0.35, 0);
  const cranePost = new Mesh(new CylinderGeometry(0.18, 0.22, 7, 6), makeMaterial(0xb28a4e));
  cranePost.position.set(5.8, 3.5, 5.8);
  cranePost.castShadow = true;
  group.add(cranePost);
  const arm = box(group, 7.5, 0.2, 0.2, makeMaterial(0xb28a4e), 2.2, 7, 5.8);
  arm.castShadow = true;
  const sign = makeFacadeSign('СТРОЙКА', 4.2, 1.2, '#4a3b2a', '#f2dfb1');
  sign.position.set(0, 2.7, 4.75);
  group.add(sign);
  return group;
}

function rotatedCollider(
  plot: PlotDef,
  width: number,
  depth: number,
): Collider {
  const cos = Math.abs(Math.cos(plot.rotation));
  const sin = Math.abs(Math.sin(plot.rotation));
  const halfX = (width / 2) * cos + (depth / 2) * sin;
  const halfZ = (width / 2) * sin + (depth / 2) * cos;
  return boxCollider(plot.x, plot.z, halfX * 2, halfZ * 2);
}

function addOwnedStakes(group: Group, plot: PlotDef): void {
  const material = makeMaterial(0xb4714f);
  const y = terrainHeightAt(plot.x, plot.z) + 0.02;
  const half = plot.width / 2 - 0.8;
  for (const [localX, localZ] of [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ]) {
    const point = plotLocalToWorld(plot, localX, localZ);
    const stake = new Mesh(new BoxGeometry(0.16, 1.2, 0.16), material);
    stake.position.set(point.x, y + 0.6, point.z);
    stake.castShadow = true;
    group.add(stake);
    const cap = new Mesh(new SphereGeometry(0.14, 5, 4), material);
    cap.position.set(point.x, y + 1.24, point.z);
    group.add(cap);
  }
}

function disposeGroup(group: Group): void {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const map = (material as Material & { map?: Texture }).map;
      if (map) map.dispose();
      material.dispose();
    }
  });
  group.clear();
}

export class PlotBuildings {
  readonly root = new Group();
  private readonly dynamic = new Group();
  private readonly pads = new Group();
  private readonly windows = new WindowGlow();
  private colliders: Collider[] = [];
  private night = 0;

  constructor() {
    this.root.name = 'plot-buildings';
    this.dynamic.name = 'plot-dynamic';
    this.root.add(this.pads, this.dynamic);

    for (const plot of PLOT_DEFS) {
      const ground = terrainHeightAt(plot.x, plot.z) + 0.02;
      const plotGroup = new Group();
      plotGroup.position.set(plot.x, ground, plot.z);
      plotGroup.rotation.y = plot.rotation;

      const pad = new Mesh(
        new PlaneGeometry(plot.width - 0.7, plot.depth - 0.7),
        makeMaterial(plot.index % 2 === 0 ? 0x94ab6d : 0x8ba466, 0, 1),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.025;
      pad.receiveShadow = true;
      plotGroup.add(pad);

      const edgeMaterial = makeMaterial(0x7b805c, 0, 1);
      const edgeX = plot.width / 2 - 0.1;
      const edgeZ = plot.depth / 2 - 0.1;
      for (const [x, z, w, d] of [
        [0, -edgeZ, plot.width - 0.1, 0.22],
        [0, edgeZ, plot.width - 0.1, 0.22],
        [-edgeX, 0, 0.22, plot.depth - 0.1],
        [edgeX, 0, 0.22, plot.depth - 0.1],
      ] as Array<[number, number, number, number]>) {
        const edge = new Mesh(new BoxGeometry(w, 0.06, d), edgeMaterial);
        edge.position.set(x, 0.03, z);
        plotGroup.add(edge);
      }
      this.pads.add(plotGroup);
    }
  }

  getColliders(): Collider[] {
    return this.colliders;
  }

  update(plots: Record<string, PlotState>): void {
    disposeGroup(this.dynamic);
    this.colliders = [];

    for (const plot of PLOT_DEFS) {
      const state = plots[plot.id];
      if (!state || state.ownerId === null) continue;
      if (state.business) {
        const group = state.business.constructionEndsCycle !== null
          ? constructionModel()
          : businessModel(state.business.type, state.business);
        group.position.set(
          plot.x,
          terrainHeightAt(plot.x, plot.z) + 0.02,
          plot.z,
        );
        group.rotation.y = plot.rotation;
        this.dynamic.add(group);
        const w = state.business.type === 'hotel' ? 11 : state.business.type === 'shop' ? 8.6 : 7.2;
        const d = state.business.type === 'hotel' ? 7 : state.business.type === 'shop' ? 5.6 : 4.8;
        this.colliders.push(
          rotatedCollider(
            plot,
            state.business.constructionEndsCycle !== null ? 11 : w,
            state.business.constructionEndsCycle !== null ? 11 : d,
          ),
        );
      } else {
        addOwnedStakes(this.dynamic, plot);
      }
    }

    this.windows.collect(this.dynamic);
    this.windows.update(this.night);
  }

  setNight(night: number): void {
    this.night = night;
    this.windows.update(night);
  }

  dispose(): void {
    disposeGroup(this.dynamic);
    disposeGroup(this.pads);
  }
}

export function plotOwnerColor(ownerId: string | null): string {
  if (!ownerId) return '#70825f';
  return ownerId === 'player' ? '#b4714f' : '#577d8c';
}

export function businessLabel(plot: PlotState): string {
  if (!plot.business) return 'Свободный участок';
  return BUSINESS_DEFS[plot.business.type].name;
}

export function businessPlotDef(plotId: string): PlotDef | undefined {
  return PLOT_BY_ID[plotId];
}
