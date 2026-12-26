/** Everything is laid out on a 1600 x 900 stage, scaled to fit the window. */
export const STAGE = { width: 1600, height: 900 } as const;

export function createLayer(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas.getContext('2d')!;
}

/** Menus need at least this much room, and are given more in whichever direction is spare. */
const MENU = { width: 1000, height: 900 } as const;

export class Stage {
  readonly ctx: CanvasRenderingContext2D;
  /** Real pixels per stage unit. */
  scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  /** Match the canvas to its size on the page. Call at the start of every frame. */
  fit(): void {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.scale = Math.min(w / STAGE.width, h / STAGE.height);
    this.offsetX = (w - STAGE.width * this.scale) / 2;
    this.offsetY = (h - STAGE.height * this.scale) / 2;
  }

  /** Clear to a colour and set the transform so that drawing is in stage units. */
  begin(colour: string): void {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalAlpha = 1;
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
  }

  /** The window size in real pixels. */
  get pixels(): { width: number; height: number } {
    return { width: this.canvas.width, height: this.canvas.height };
  }

  private get menuScale(): number {
    const { width, height } = this.canvas;
    return Math.min(width / MENU.width, height / MENU.height);
  }

  /**
   * Set the transform for a menu and return how much room it has. Unlike the stage, this fills
   * the window, so text stays large in tall and square windows.
   */
  beginMenu(): { width: number; height: number } {
    const k = this.menuScale;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
    return { width: this.canvas.width / k, height: this.canvas.height / k };
  }

  /** Where a mouse position on the page falls in menu units. */
  toMenu(clientX: number, clientY: number): { x: number; y: number } {
    const k = this.menuScale;
    const box = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) * this.canvas.width) / box.width / k,
      y: ((clientY - box.top) * this.canvas.height) / box.height / k,
    };
  }

  setCursor(shown: boolean): void {
    this.canvas.style.cursor = shown ? 'default' : 'none';
  }
}
