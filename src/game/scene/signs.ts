import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Sprite,
} from 'three';
import { BUSINESS_DEFS } from '../../data/balance';
import { DISTRICT_LABELS, PLOT_DEFS, plotLocalToWorld } from '../../data/plots';
import type { PlotState } from '../../data/types';
import { terrainHeightAt } from '../world/heightfield';
import { formatMoney } from '../../utils/format';
import { batchStaticGroup } from './batch';
import { CanvasSprite, roundedRect } from './text';

export class PlotSigns {
  readonly group = new Group();
  private readonly sprites = new Map<string, CanvasSprite>();
  private readonly spritePositions = new Map<string, { x: number; z: number }>();

  constructor() {
    this.group.name = 'plot-signs';
    const poleMaterial = new MeshStandardMaterial({
      color: 0x57422f,
      roughness: 1,
    });

    for (const plot of PLOT_DEFS) {
      const point = plotLocalToWorld(
        plot,
        plot.width / 2 + 0.9,
        plot.depth / 2 - 1.1,
      );
      const ground = terrainHeightAt(point.x, point.z);
      const x = point.x;
      const z = point.z;
      const pole = new Mesh(
        new CylinderGeometry(0.075, 0.1, 2.2, 6),
        poleMaterial,
      );
      pole.position.set(x, ground + 1.1, z);
      pole.castShadow = true;
      this.group.add(pole);

      const sign = new CanvasSprite(512, 256, 5.6, 2.8, (ctx, width, height) => {
        roundedRect(ctx, 16, 16, width - 32, height - 32, 32);
        ctx.fillStyle = 'rgba(24, 48, 38, 0.93)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(232, 208, 156, 0.8)';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#eadfc6';
        ctx.font = '600 30px Rubik, sans-serif';
        ctx.fillText(
          `№${plot.index + 1} · ${plot.size} · ${DISTRICT_LABELS[plot.district]}`,
          width / 2,
          70,
        );
        ctx.fillStyle = '#d7b97c';
        ctx.font = '700 52px Rubik, sans-serif';
        ctx.fillText('СВОБОДНО', width / 2, 140);
        ctx.fillStyle = '#f4ead1';
        ctx.font = '700 50px Rubik, sans-serif';
        ctx.fillText(formatMoney(plot.price), width / 2, 205);
      });
      sign.sprite.position.set(x, ground + 2.8, z);
      this.group.add(sign.sprite);
      this.sprites.set(plot.id, sign);
      this.spritePositions.set(plot.id, { x, z });
    }
    batchStaticGroup(this.group, { name: 'plot-signs' });
  }

  /** Прячет таблички дальше радиуса, чтобы не тратить draw calls на мелочь вдали. */
  cullByViewer(x: number, z: number, radius = 52): void {
    for (const plot of PLOT_DEFS) {
      const sign = this.sprites.get(plot.id);
      const position = this.spritePositions.get(plot.id);
      if (!sign || !position) continue;
      sign.sprite.visible = Math.hypot(position.x - x, position.z - z) <= radius;
    }
  }

  update(plots: Record<string, PlotState>): void {
    for (const plot of PLOT_DEFS) {
      const state = plots[plot.id];
      const sign = this.sprites.get(plot.id);
      if (!state || !sign) continue;
      const own = state.ownerId !== null;
      const business = state.business;
      sign.redraw((ctx, width, height) => {
        roundedRect(ctx, 16, 16, width - 32, height - 32, 32);
        ctx.fillStyle = own ? 'rgba(96, 52, 36, 0.94)' : 'rgba(27, 52, 41, 0.93)';
        ctx.fill();
        ctx.strokeStyle = own ? 'rgba(240, 201, 138, 0.9)' : 'rgba(232, 208, 156, 0.78)';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#eadfc6';
        ctx.font = '600 28px Rubik, sans-serif';
        ctx.fillText(
          `№${plot.index + 1} · ${plot.size} · ${DISTRICT_LABELS[plot.district]}`,
          width / 2,
          66,
        );

        ctx.fillStyle = '#f4ead1';
        ctx.font = '700 48px Rubik, sans-serif';
        if (business) {
          ctx.fillText(BUSINESS_DEFS[business.type].name.toUpperCase(), width / 2, 134);
          ctx.fillStyle = '#d7b97c';
          ctx.font = '600 36px Rubik, sans-serif';
          const status = business.constructionEndsCycle !== null
            ? 'СТРОИТСЯ'
            : business.open
              ? `УР. ${business.level} · ${Math.round(business.condition)}%`
              : 'ЗАКРЫТ';
          ctx.fillText(status, width / 2, 184);
          ctx.fillStyle = '#eadfc6';
          ctx.font = '600 30px Rubik, sans-serif';
          ctx.fillText('ВЫ', width / 2, 224);
        } else if (own) {
          ctx.fillText('ЗЕМЛЯ КУПЛЕНА', width / 2, 136);
          ctx.fillStyle = '#d7b97c';
          ctx.font = '600 36px Rubik, sans-serif';
          ctx.fillText('ВЫ', width / 2, 190);
          ctx.fillStyle = '#eadfc6';
          ctx.font = '600 28px Rubik, sans-serif';
          ctx.fillText(formatMoney(plot.price), width / 2, 228);
        } else {
          ctx.fillStyle = '#d7b97c';
          ctx.font = '700 52px Rubik, sans-serif';
          ctx.fillText('СВОБОДНО', width / 2, 142);
          ctx.fillStyle = '#f4ead1';
          ctx.font = '700 48px Rubik, sans-serif';
          ctx.fillText(formatMoney(plot.price), width / 2, 214);
        }
      });
    }
  }

  dispose(): void {
    for (const sign of this.sprites.values()) sign.dispose();
    this.sprites.clear();
    this.group.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
      if (object instanceof Sprite) {
        object.material.dispose();
      }
    });
  }
}
