import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Sprite,
} from 'three';
import { BUSINESS_DEFS } from '../../data/balance';
import { PLOT_DEFS } from '../../data/plots';
import type { PlotState } from '../../data/types';
import { formatMoney } from '../../utils/format';
import { CanvasSprite, roundedRect } from './text';

export class PlotSigns {
  readonly group = new Group();
  private readonly sprites = new Map<string, CanvasSprite>();

  constructor() {
    this.group.name = 'plot-signs';
    const poleMaterial = new MeshStandardMaterial({
      color: 0x57422f,
      roughness: 1,
    });

    for (const plot of PLOT_DEFS) {
      const x = plot.x + 9.8;
      const z = plot.z + 7.1;
      const pole = new Mesh(
        new CylinderGeometry(0.075, 0.1, 2.2, 6),
        poleMaterial,
      );
      pole.position.set(x, 1.1, z);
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
        ctx.font = '600 34px Rubik, sans-serif';
        ctx.fillText(`УЧАСТОК №${plot.index + 1} · ${plot.size}`, width / 2, 72);
        ctx.fillStyle = '#d7b97c';
        ctx.font = '700 52px Rubik, sans-serif';
        ctx.fillText('СВОБОДНО', width / 2, 140);
        ctx.fillStyle = '#f4ead1';
        ctx.font = '700 50px Rubik, sans-serif';
        ctx.fillText(formatMoney(plot.price), width / 2, 205);
      });
      sign.sprite.position.set(x, 2.8, z);
      this.group.add(sign.sprite);
      this.sprites.set(plot.id, sign);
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
        ctx.font = '600 32px Rubik, sans-serif';
        ctx.fillText(`УЧАСТОК №${plot.index + 1} · ${plot.size}`, width / 2, 68);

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
        } else {
          ctx.fillText('ЗЕМЛЯ КУПЛЕНА', width / 2, 136);
          ctx.fillStyle = '#d7b97c';
          ctx.font = '600 36px Rubik, sans-serif';
          ctx.fillText('ВЫ', width / 2, 190);
          ctx.fillStyle = '#eadfc6';
          ctx.font = '600 28px Rubik, sans-serif';
          ctx.fillText(formatMoney(plot.price), width / 2, 228);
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
