import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';

export type DrawCallback = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
) => void;

export class CanvasSprite {
  readonly sprite: Sprite;
  private canvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  private texture: CanvasTexture;

  constructor(
    width: number,
    height: number,
    scaleX: number,
    scaleY: number,
    private drawFn: DrawCallback,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.context = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearFilter;
    const material = new SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
    });
    this.sprite = new Sprite(material);
    this.sprite.scale.set(scaleX, scaleY, 1);
    this.redraw();
  }

  redraw(drawFn?: DrawCallback): void {
    if (drawFn) this.drawFn = drawFn;
    const { width, height } = this.canvas;
    this.context.clearRect(0, 0, width, height);
    this.drawFn(this.context, width, height);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    (this.sprite.material as SpriteMaterial).dispose();
  }
}

export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function makeNameTag(name: string): CanvasSprite {
  return new CanvasSprite(512, 128, 3.1, 0.78, (ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    roundedRect(ctx, 54, 18, width - 108, height - 36, 34);
    ctx.fillStyle = 'rgba(18, 37, 30, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 208, 156, 0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#f3e8cf';
    ctx.font = '600 46px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, width / 2, height / 2 + 2);
  });
}

export function makeMarker(): CanvasSprite {
  return new CanvasSprite(256, 256, 1.5, 1.5, (ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 88, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(25, 46, 36, 0.88)';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#e8c979';
    ctx.stroke();
    ctx.fillStyle = '#f6d98d';
    ctx.font = '700 136px Rubik, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', width / 2, height / 2 + 8);
  });
}

export function makeFacadeSign(
  text: string,
  width: number,
  height: number,
  background = '#20372d',
  foreground = '#f1dfb8',
): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  roundedRect(ctx, 6, 6, 500, 148, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 208, 156, 0.8)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = foreground;
  // Длинные вывески («ЛУЧШЕЕ КОФЕ», «ГРАНД-ОТЕЛЬ») не должны обрезаться
  // по краям полотна: подбираем кегль под доступную ширину.
  const maxTextWidth = 500 - 24;
  let fontSize = 74;
  ctx.font = `700 ${fontSize}px Rubik, sans-serif`;
  const measured = ctx.measureText(text).width;
  if (measured > maxTextWidth) {
    fontSize = Math.floor((fontSize * maxTextWidth) / measured);
    ctx.font = `700 ${fontSize}px Rubik, sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 84);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, transparent: true });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  return mesh;
}
