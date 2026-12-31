import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { BUSINESS_DEFS } from '../../data/balance';
import { BOARD_DEFS, BOARD_LIST } from '../../data/boards';
import type { BoardAd, BoardId, BoardsState, PlotState } from '../../data/types';
import { terrainHeightAt } from '../world/heightfield';
import { orientedBoxCollider, type Collider } from '../worldTypes';
import { createNoticeBoardModel } from './village';

interface BoardView {
  id: BoardId;
  poster: Mesh;
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  key: string;
}

function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function drawPoster(canvas: HTMLCanvasElement, ad: BoardAd, plots: Record<string, PlotState>): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const def = BUSINESS_DEFS[ad.type];
  const accent = cssColor(def.accent);
  const color = cssColor(def.color);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, 22);
  ctx.fillRect(0, canvas.height - 22, canvas.width, 22);
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  ctx.fillStyle = '#1c2a22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontSize = 92;
  ctx.font = `bold ${fontSize}px Rubik, Arial, sans-serif`;
  const maxWidth = canvas.width - 84;
  const measured = ctx.measureText(ad.name).width;
  if (measured > maxWidth) {
    fontSize = Math.max(36, Math.floor((fontSize * maxWidth) / measured));
    ctx.font = `bold ${fontSize}px Rubik, Arial, sans-serif`;
  }
  ctx.fillText(ad.name, canvas.width / 2, canvas.height / 2 - 24);
  ctx.font = 'bold 40px Rubik, Arial, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText('ЖДЁМ ВАС!', canvas.width / 2, canvas.height / 2 + 58);

  const plot = plots[ad.plotId];
  if (plot) {
    const number = Number(plot.id.replace(/^p/, ''));
    if (Number.isFinite(number)) {
      ctx.fillStyle = '#3b4a40';
      ctx.font = 'bold 26px Rubik, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`участок №${number + 1}`, canvas.width - 30, canvas.height - 44);
    }
  }
}

function disposeObject(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const material = mesh.material as Material | Material[] | undefined;
    if (!material) return;
    for (const item of Array.isArray(material) ? material : [material]) {
      const map = (item as Material & { map?: Texture | null }).map;
      if (map) map.dispose();
      item.dispose();
    }
  });
}

export class BoardsView {
  readonly group = new Group();
  readonly colliders: Collider[] = [];
  private readonly views: BoardView[] = [];

  constructor() {
    this.group.name = 'boards';
    for (const board of BOARD_LIST) {
      if (board.id !== 'square') {
        const model = createNoticeBoardModel();
        model.group.position.set(board.x, terrainHeightAt(board.x, board.z), board.z);
        model.group.rotation.y = board.yaw;
        this.group.add(model.group);
        // Коллайдер повторяет поворот доски, чтобы не перекрывать тротуар.
        this.colliders.push(orientedBoxCollider(board.x, board.z, 3.2, 1.4, board.yaw));
      }
      const anchor = new Group();
      anchor.position.set(board.x, terrainHeightAt(board.x, board.z), board.z);
      anchor.rotation.y = board.yaw;
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const poster = new Mesh(
        new PlaneGeometry(2.36, 1.12),
        new MeshBasicMaterial({ map: texture, toneMapped: false }),
      );
      poster.position.set(0, 1.75, 0.17);
      poster.visible = false;
      anchor.add(poster);
      this.group.add(anchor);
      this.views.push({ id: board.id, poster, canvas, texture, key: '' });
    }
  }

  update(boards: BoardsState, plots: Record<string, PlotState>): void {
    for (const view of this.views) {
      const ad = boards?.[view.id]?.current ?? null;
      const plot = ad ? plots?.[ad.plotId] : undefined;
      const business = plot?.business;
      const alive = Boolean(
        ad &&
          plot?.ownerId &&
          business &&
          business.type === ad.type &&
          business.constructionEndsCycle === null &&
          business.open,
      );
      if (!ad || !alive) {
        view.poster.visible = false;
        view.key = '';
        continue;
      }
      const key = `${ad.plotId}|${ad.type}|${ad.name}|${ad.bonus}`;
      if (view.key !== key) {
        drawPoster(view.canvas, ad, plots);
        view.texture.needsUpdate = true;
        view.key = key;
      }
      view.poster.visible = true;
    }
  }

  getStats(): { activePosters: number } {
    return { activePosters: this.views.filter((view) => view.poster.visible).length };
  }

  dispose(): void {
    for (const child of [...this.group.children]) {
      disposeObject(child);
    }
    this.views.length = 0;
    this.group.clear();
    this.group.removeFromParent();
  }
}
