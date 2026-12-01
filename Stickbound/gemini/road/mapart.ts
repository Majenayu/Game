/**
 * Champion Road map art, drawn in code after the owner's mock-up (gemini/extra/champion-road-map.png): a dense neon
 * night city, one large floating island per district packed with lit buildings and its own landmark, the Summit
 * tower inside Null's purple vortex, and glowing energy roads. Static parts are baked once into canvases; flames,
 * bolts, turbines, water, sparks and the vortex move (render only, from the frame number).
 */
import { EL, bolt, flame, gearShape } from '../screens/art';
import { W, H, glowDot, rng, type G } from '../screens/ui';
import type { El } from '../screens/save';

const TAU = Math.PI * 2;
export type IslandKind = 'fire' | 'water' | 'leaf' | 'ice' | 'earth' | 'wind' | 'lightning' | 'observatory' | 'summit';
export interface Island {
  kind: IslandKind;
  /** centre of the top face */
  x: number;
  y: number;
  /** half width of the top face */
  rx: number;
  col: string;
}
export const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const toRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`;
};
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const mk = (w: number, h: number): [HTMLCanvasElement, G] => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
};
/** top-face and building colours per district */
const LOOK: Record<IslandKind, { top: string; top2: string; wall: string; win: string }> = {
  fire: { top: '#5a2a1c', top2: '#2e1410', wall: '#4a2418', win: '#ffb050' },
  water: { top: '#173e6e', top2: '#0c2244', wall: '#123a66', win: '#7fe8ff' },
  leaf: { top: '#1c4a2c', top2: '#0e2818', wall: '#16402a', win: '#8aff9a' },
  ice: { top: '#24507a', top2: '#122a4a', wall: '#1c4a74', win: '#bff4ff' },
  earth: { top: '#4a3622', top2: '#261a10', wall: '#3e2c1c', win: '#ffc86a' },
  wind: { top: '#174a48', top2: '#0c2826', wall: '#164240', win: '#8affe6' },
  lightning: { top: '#33205e', top2: '#1a1034', wall: '#2c1c54', win: '#ff8ae6' },
  observatory: { top: '#1e3058', top2: '#0e1834', wall: '#1a2a50', win: '#ffe27a' },
  summit: { top: '#341a56', top2: '#180a2c', wall: '#24123e', win: '#d9a6ff' },
};

// ---------------------------------------------------------------- background: dense night city
let bg: HTMLCanvasElement | null = null;
export function background(): HTMLCanvasElement {
  if (bg) return bg;
  const [c, g] = mk(W, H);
  const r = rng(11);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0f34');
  sky.addColorStop(0.4, '#1a2466');
  sky.addColorStop(0.75, '#26307c');
  sky.addColorStop(1, '#0e1440');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (const [x, y, rad, col, a] of [
    [690, 150, 460, 'rgb(170,70,255)', 0.3],
    [1100, 520, 360, 'rgb(40,200,255)', 0.18],
    [240, 470, 360, 'rgb(255,120,60)', 0.16],
    [940, 640, 300, 'rgb(60,255,140)', 0.12],
  ] as const)
    glowDot(g, x, y, rad, col, a);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(220,235,255,${0.12 + r() * 0.45})`;
    g.fillRect(r() * W, r() * 260, 1.4, 1.4);
  }
  const winCols = ['#3fe6ff', '#ff4fd8', '#ffd24a', '#7a8cff', '#9affe0'];
  const tower = (x: number, w: number, top: number, body: string, lit: number, edge: string | null) => {
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, shade(body, 1.25));
    gr.addColorStop(1, shade(body, 0.7));
    g.fillStyle = gr;
    g.fillRect(x, top, w, H - top);
    // stepped crown
    g.fillRect(x + w * 0.2, top - 10, w * 0.6, 10);
    g.fillRect(x + w * 0.45, top - 26, 2, 16);
    glowDot(g, x + w * 0.45 + 1, top - 26, 4, 'rgb(255,80,80)', 0.8);
    for (let yy = top + 8; yy < H; yy += 8)
      for (let xx = x + 4; xx < x + w - 4; xx += 6)
        if (r() < lit) {
          g.fillStyle = rgba(winCols[Math.floor(r() * winCols.length)], 0.25 + r() * 0.5);
          g.fillRect(xx, yy, 3, 4);
        }
    if (edge) {
      g.save();
      g.strokeStyle = edge;
      g.shadowColor = edge;
      g.shadowBlur = 10;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x + w, top);
      g.lineTo(x + w, H);
      g.stroke();
      g.restore();
    }
  };
  // far row across the whole width, lower in the middle
  for (let i = 0; i < 46; i++) {
    const x = r() * W;
    const mid = 1 - Math.abs(x - W / 2) / (W / 2);
    tower(x - 20, 24 + r() * 40, 300 + mid * 170 + r() * 120, '#141c4c', 0.1, null);
  }
  // near rows on both sides
  for (let i = 0; i < 30; i++) {
    const left = i % 2 === 0;
    const x = left ? r() * 320 - 50 : W - 300 + r() * 340;
    tower(x, 40 + r() * 70, 90 + r() * 280, `#${[16 + r() * 10, 24 + r() * 14, 72 + r() * 36].map((v) => Math.floor(v).toString(16).padStart(2, '0')).join('')}`, 0.16, r() < 0.4 ? winCols[Math.floor(r() * 4)] : null);
  }
  // billboards with simple pictures
  const board = (x: number, y: number, w: number, h: number, col: string, pic: 'mask' | 'hand' | 'bolt' | 'data') => {
    g.save();
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, rgba(col, 0.35));
    gr.addColorStop(1, rgba(col, 0.12));
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
    g.strokeStyle = col;
    g.shadowColor = col;
    g.shadowBlur = 16;
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
    g.lineWidth = 2.5;
    g.strokeStyle = rgba('#ffffff', 0.75);
    const cx = x + w / 2;
    const cy = y + h / 2;
    g.beginPath();
    if (pic === 'mask') {
      g.ellipse(cx, cy, w * 0.22, h * 0.3, 0, 0, TAU);
      g.moveTo(cx - w * 0.12, cy - 2);
      g.lineTo(cx - w * 0.03, cy - 2);
      g.moveTo(cx + w * 0.03, cy - 2);
      g.lineTo(cx + w * 0.12, cy - 2);
    } else if (pic === 'hand') {
      g.moveTo(x + w * 0.2, y + h * 0.7);
      g.lineTo(x + w * 0.5, y + h * 0.45);
      g.lineTo(x + w * 0.8, y + h * 0.55);
      g.moveTo(x + w * 0.5, y + h * 0.45);
      g.lineTo(x + w * 0.6, y + h * 0.25);
    } else if (pic === 'bolt') {
      g.moveTo(cx + 6, y + h * 0.15);
      g.lineTo(cx - 8, cy + 2);
      g.lineTo(cx + 4, cy + 2);
      g.lineTo(cx - 6, y + h * 0.85);
    }
    g.stroke();
    if (pic === 'data') {
      g.shadowBlur = 0;
      for (let yy = y + 8; yy < y + h - 6; yy += 9)
        for (let xx = x + 6; xx < x + w - 10; xx += 12)
          if (r() < 0.7) {
            g.fillStyle = rgba(col, 0.5 + r() * 0.5);
            g.fillRect(xx, yy, 4 + r() * 6, 3);
          }
    }
    g.restore();
  };
  board(46, 170, 64, 120, '#ff4fd8', 'mask');
  board(40, 400, 80, 54, '#3fe6ff', 'hand');
  board(1210, 300, 80, 120, '#3fe6ff', 'bolt');
  board(1270, 160, 90, 130, '#3fe6ff', 'data');
  board(1080, 330, 40, 60, '#ff4fd8', 'mask');
  // low haze
  const fog = g.createLinearGradient(0, H - 260, 0, H);
  fog.addColorStop(0, 'rgba(30,60,150,0)');
  fog.addColorStop(1, 'rgba(50,90,190,0.5)');
  g.fillStyle = fog;
  g.fillRect(0, H - 260, W, 260);
  bg = c;
  return c;
}
/** flying ships with light trails crossing the sky */
export function traffic(g: G, t: number): void {
  for (let i = 0; i < 6; i++) {
    const sp = 0.5 + (i % 3) * 0.3;
    const dir = i % 2 ? 1 : -1;
    const y = 110 + i * 34 + (i % 2) * 40;
    const x = ((t * sp * dir + i * 300) % (W + 300) + W + 300) % (W + 300) - 150;
    const col = i % 3 ? '120,230,255' : '255,120,220';
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(x, y, x - dir * 70, y);
    gr.addColorStop(0, `rgba(${col},0.9)`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.strokeStyle = gr;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - dir * 70, y);
    g.stroke();
    g.restore();
    // the ship
    g.fillStyle = '#1a2450';
    g.beginPath();
    g.moveTo(x + dir * 12, y);
    g.lineTo(x - dir * 6, y - 4);
    g.lineTo(x - dir * 8, y + 3);
    g.closePath();
    g.fill();
    glowDot(g, x + dir * 10, y, 3, `rgb(${col})`, 0.9);
  }
}

// ---------------------------------------------------------------- island parts
/** iso box standing on the top face: base centre (x, y), half width w, height h, lit windows in `win` */
function box(g: G, x: number, y: number, w: number, h: number, wall: string, win: string, lit = 0.55, seed = 1, rim?: string): void {
  const d = w * 0.5;
  const r = rng(seed);
  const face = (sx: -1 | 1) => {
    g.beginPath();
    g.moveTo(x + sx * w, y);
    g.lineTo(x, y + d);
    g.lineTo(x, y + d - h);
    g.lineTo(x + sx * w, y - h);
    g.closePath();
    const gr = g.createLinearGradient(0, y - h, 0, y + d);
    gr.addColorStop(0, shade(wall, sx < 0 ? 1.3 : 0.95));
    gr.addColorStop(1, shade(wall, sx < 0 ? 0.8 : 0.55));
    g.fillStyle = gr;
    g.fill();
  };
  face(-1);
  face(1);
  // roof
  g.beginPath();
  g.moveTo(x - w, y - h);
  g.lineTo(x, y + d - h);
  g.lineTo(x + w, y - h);
  g.lineTo(x, y - d - h);
  g.closePath();
  g.fillStyle = shade(wall, 1.6);
  g.fill();
  if (rim) {
    g.save();
    g.strokeStyle = rim;
    g.shadowColor = rim;
    g.shadowBlur = 8;
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
  }
  // windows in rows on both faces
  const rows = Math.max(1, Math.floor((h - 8) / 7));
  const cols = Math.max(1, Math.floor(w / 6));
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < cols; k++) {
      const f = (k + 0.5) / cols;
      const yy = y - h + 6 + j * 7;
      if (r() < lit) {
        g.fillStyle = rgba(win, 0.55 + r() * 0.45);
        g.fillRect(x - w + w * f - 1, yy + d * f, 2.6, 3.6);
      }
      if (r() < lit) {
        g.fillStyle = rgba(win, 0.4 + r() * 0.4);
        g.fillRect(x + w * f - 1, yy + d * (1 - f), 2.6, 3.6);
      }
    }
  // edge highlight
  g.strokeStyle = rgba(win, 0.35);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, y + d);
  g.lineTo(x, y + d - h);
  g.stroke();
}
/** a glass cylinder tower */
function cyl(g: G, x: number, y: number, r: number, h: number, light: string, deep: string, rim: string): void {
  const ry = r * 0.4;
  const gr = g.createLinearGradient(x - r, 0, x + r, 0);
  gr.addColorStop(0, deep);
  gr.addColorStop(0.35, light);
  gr.addColorStop(0.6, shade(light.startsWith('#') ? light : '#ffffff', 0.8));
  gr.addColorStop(1, deep);
  g.beginPath();
  g.moveTo(x - r, y - h);
  g.lineTo(x - r, y);
  g.ellipse(x, y, r, ry, 0, Math.PI, 0, true);
  g.lineTo(x + r, y - h);
  g.closePath();
  g.fillStyle = gr;
  g.fill();
  // bands
  g.strokeStyle = rgba(rim, 0.55);
  g.lineWidth = 1;
  for (let yy = y - h + 10; yy < y; yy += 10) {
    g.beginPath();
    g.ellipse(x, yy, r, ry, 0, 0.1, Math.PI - 0.1);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(x, y - h, r, ry, 0, 0, TAU);
  g.fillStyle = shade(light.startsWith('#') ? light : '#ffffff', 1.1);
  g.fill();
  g.save();
  g.strokeStyle = rim;
  g.shadowColor = rim;
  g.shadowBlur = 10;
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
}
function slab(g: G, is: Island, x: number, y: number, seed: number): void {
  const rx = is.rx;
  const ry = rx * 0.46;
  const th = 18;
  const col = is.col;
  const lk = LOOK[is.kind];
  const r = rng(seed);
  // rock underside: a jagged cone down to a tip
  g.beginPath();
  g.moveTo(x - rx, y + th);
  const n = 12;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const px = x - rx + 2 * rx * k;
    const depth = Math.pow(Math.sin(Math.PI * k), 1.4) * (rx * 0.95) + (r() - 0.5) * 22;
    g.lineTo(px, y + th + ry * (1 - Math.abs(1 - 2 * k)) + depth);
  }
  g.lineTo(x + rx, y + th);
  g.closePath();
  const rock = g.createLinearGradient(0, y, 0, y + rx * 1.3);
  rock.addColorStop(0, '#2c3266');
  rock.addColorStop(0.6, '#161a3e');
  rock.addColorStop(1, '#080a1e');
  g.fillStyle = rock;
  g.fill();
  // rock facets
  g.save();
  g.clip();
  for (let i = 0; i < 10; i++) {
    const sx = x - rx + r() * rx * 2;
    g.beginPath();
    g.moveTo(sx, y + th + ry * 0.5);
    g.lineTo(sx + (r() - 0.5) * 40, y + th + ry + 30 + r() * 60);
    g.lineTo(sx + 20 + r() * 20, y + th + ry * 0.7);
    g.closePath();
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.06})`;
    g.fill();
  }
  g.restore();
  // glowing veins
  g.save();
  g.strokeStyle = rgba(col, 0.7);
  g.lineWidth = 1.6;
  g.shadowColor = col;
  g.shadowBlur = 10;
  for (let i = 0; i < 5; i++) {
    const sx = x - rx * 0.7 + r() * rx * 1.4;
    let py = y + th + ry * 0.7;
    let px = sx;
    g.beginPath();
    g.moveTo(px, py);
    for (let k = 0; k < 4; k++) {
      px += (r() - 0.5) * 22;
      py += 12 + r() * 16;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  g.restore();
  // waterfalls off the rim for the wet districts
  if (is.kind === 'water' || is.kind === 'ice' || is.kind === 'leaf' || is.kind === 'wind') {
    const wc = is.kind === 'leaf' ? '#7aff8a' : is.kind === 'wind' ? '#8affe6' : '#8ae4ff';
    for (const k of [0.22, 0.7]) {
      const px = x - rx + 2 * rx * k;
      const py = y + th + ry * (1 - Math.abs(1 - 2 * k));
      const gr = g.createLinearGradient(0, py, 0, py + 120);
      gr.addColorStop(0, rgba(wc, 0.75));
      gr.addColorStop(1, rgba(wc, 0));
      g.fillStyle = gr;
      g.fillRect(px - 4, py - 2, 8, 120);
      g.fillStyle = rgba('#ffffff', 0.5);
      g.fillRect(px - 1, py, 2, 60);
    }
  }
  // slab sides
  const side = (sx: -1 | 1, c: string) => {
    g.beginPath();
    g.moveTo(x + sx * rx, y);
    g.lineTo(x, y + ry);
    g.lineTo(x, y + ry + th);
    g.lineTo(x + sx * rx, y + th);
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  side(-1, shade(lk.top2, 1.3));
  side(1, shade(lk.top2, 0.9));
  // window strip along the slab sides
  for (let k = 0.05; k < 0.97; k += 0.06) {
    g.fillStyle = rgba(lk.win, 0.35 + r() * 0.4);
    g.fillRect(x - rx + rx * k, y + ry * k + 7, 3, 4);
    g.fillRect(x + rx * k, y + ry * (1 - k) + 7, 3, 4);
  }
  // top face
  g.beginPath();
  g.moveTo(x - rx, y);
  g.lineTo(x, y - ry);
  g.lineTo(x + rx, y);
  g.lineTo(x, y + ry);
  g.closePath();
  const top = g.createLinearGradient(0, y - ry, 0, y + ry);
  top.addColorStop(0, shade(lk.top, 1.25));
  top.addColorStop(1, lk.top2);
  g.fillStyle = top;
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = rgba(col, 0.16);
  g.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    g.beginPath();
    g.moveTo(x - rx + i * 16, y - ry);
    g.lineTo(x + i * 16, y + ry);
    g.moveTo(x + rx - i * 16, y - ry);
    g.lineTo(x - i * 16, y + ry);
    g.stroke();
  }
  glowDot(g, x, y, rx * 0.8, toRgb(col), 0.16);
  g.restore();
  // neon rim
  g.save();
  g.beginPath();
  g.moveTo(x - rx, y);
  g.lineTo(x, y - ry);
  g.lineTo(x + rx, y);
  g.strokeStyle = rgba(col, 0.55);
  g.lineWidth = 1.5;
  g.stroke();
  g.beginPath();
  g.moveTo(x - rx, y);
  g.lineTo(x, y + ry);
  g.lineTo(x + rx, y);
  g.strokeStyle = col;
  g.lineWidth = 2.5;
  g.shadowColor = col;
  g.shadowBlur = 14;
  g.stroke();
  g.beginPath();
  g.moveTo(x - rx, y + th);
  g.lineTo(x, y + ry + th);
  g.lineTo(x + rx, y + th);
  g.strokeStyle = rgba(col, 0.6);
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();
}
/** a row of buildings along the back edges of the top face, behind the landmark */
function backRow(g: G, is: Island, x: number, y: number, seed: number, n: number, hMin: number, hMax: number): void {
  const lk = LOOK[is.kind];
  const r = rng(seed + 5);
  const s = is.rx / 80;
  const spots: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    // along the two back edges, from left corner over the back tip to the right corner
    const px = x - is.rx * 0.78 + is.rx * 1.56 * k;
    const py = y - is.rx * 0.46 * (1 - Math.abs(1 - 2 * k)) * 0.62 + 4 * s;
    spots.push([px, py]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  for (const [px, py] of spots) box(g, px, py, (7 + r() * 6) * s, (hMin + r() * (hMax - hMin)) * s, lk.wall, lk.win, 0.6, Math.floor(r() * 999), r() < 0.4 ? is.col : undefined);
}
/** buildings on the front corners of the top face, drawn after the landmark */
function frontPair(g: G, is: Island, x: number, y: number, seed: number, h: number): void {
  const lk = LOOK[is.kind];
  const s = is.rx / 80;
  box(g, x - is.rx * 0.6, y + 10 * s, 11 * s, h * s, lk.wall, lk.win, 0.6, seed + 11, is.col);
  box(g, x + is.rx * 0.62, y + 8 * s, 10 * s, h * 0.8 * s, lk.wall, lk.win, 0.6, seed + 12, is.col);
}

/** the static part of one island, baked into a canvas (lit, and a darker copy for a locked district) */
function bakeIsland(is: Island): { lit: HTMLCanvasElement; dim: HTMLCanvasElement; ox: number; oy: number } {
  const cw = Math.ceil(is.rx * 2 + 120);
  const top = is.kind === 'summit' ? 340 : is.kind === 'lightning' ? 240 : 190;
  const ch = Math.ceil(top + is.rx * 1.5 + 140);
  const ox = cw / 2;
  const oy = top;
  const [c, g] = mk(cw, ch);
  const x = ox;
  const y = oy;
  const rx = is.rx;
  const col = is.col;
  const seed = is.kind.length * 97 + Math.round(is.x);
  const s = rx / 80;
  glowDot(g, x, y + rx * 0.5, rx * 1.3, toRgb(col), 0.3);
  slab(g, is, x, y, seed);
  switch (is.kind) {
    case 'fire': {
      backRow(g, is, x, y, seed, 6, 26, 46);
      // smelter chimneys
      for (const [tx, h] of [[-34, 62], [36, 54]] as const) {
        g.fillStyle = '#3a1c18';
        g.fillRect(x + tx * s - 6 * s, y - (h + 4) * s, 12 * s, h * s);
        g.fillStyle = '#ff8a2a';
        g.fillRect(x + tx * s - 7 * s, y - (h + 6) * s, 14 * s, 4 * s);
      }
      // the round furnace tower with a molten bowl
      cyl(g, x, y + 4 * s, 22 * s, 64 * s, '#8a3a20', '#2a1008', '#ff8a2a');
      g.beginPath();
      g.ellipse(x, y - 60 * s, 30 * s, 11 * s, 0, 0, TAU);
      g.fillStyle = '#5a2414';
      g.fill();
      g.beginPath();
      g.ellipse(x, y - 61 * s, 25 * s, 8 * s, 0, 0, TAU);
      const mg = g.createRadialGradient(x, y - 61 * s, 2, x, y - 61 * s, 25 * s);
      mg.addColorStop(0, '#fff2a0');
      mg.addColorStop(0.5, '#ffa020');
      mg.addColorStop(1, '#c83a10');
      g.fillStyle = mg;
      g.fill();
      // lava channels across the top
      g.save();
      g.strokeStyle = '#ff9a2a';
      g.shadowColor = '#ff6a1a';
      g.shadowBlur = 14;
      g.lineWidth = 4 * s;
      g.beginPath();
      g.moveTo(x - rx * 0.8, y + 6 * s);
      g.quadraticCurveTo(x - 10 * s, y + 30 * s, x + rx * 0.7, y + 10 * s);
      g.stroke();
      g.restore();
      frontPair(g, is, x, y, seed, 30);
      break;
    }
    case 'water': {
      backRow(g, is, x, y, seed, 5, 34, 62);
      // glass towers
      cyl(g, x - 24 * s, y - 4 * s, 12 * s, 70 * s, '#7fe8ff', '#0c3a6a', '#7fe8ff');
      box(g, x + 4 * s, y - 2 * s, 13 * s, 52 * s, '#155a8a', '#bff4ff', 0.7, seed + 3, '#3fb8ff');
      // the bottle tower with a fountain top
      cyl(g, x + 36 * s, y + 6 * s, 9 * s, 50 * s, '#3fb8ff', '#0b2f66', '#c8f4ff');
      g.fillStyle = '#c8f4ff';
      g.fillRect(x + 33 * s, y - 64 * s, 6 * s, 20 * s);
      // harbour pool and containers
      g.beginPath();
      g.ellipse(x - 6 * s, y + 22 * s, 30 * s, 9 * s, 0, 0, TAU);
      g.fillStyle = 'rgba(40,170,255,0.6)';
      g.fill();
      const cc = ['#2a6aa8', '#a83a5a', '#3a8a6a', '#c88a2a'];
      for (let i = 0; i < 3; i++) box(g, x - rx * 0.62 + i * 9 * s, y + 8 * s + i * 4 * s, 7 * s, 8 * s, shade(cc[i], 0.7), '#ffffff', 0, seed + i);
      box(g, x + rx * 0.6, y + 8 * s, 9 * s, 26 * s, '#123a66', '#7fe8ff', 0.6, seed + 9, '#3fb8ff');
      break;
    }
    case 'leaf': {
      backRow(g, is, x, y, seed, 5, 28, 50);
      // trees
      for (const [tx, ty, tr] of [[-50, 6, 11], [48, 4, 12], [-30, 18, 9], [30, 18, 8]] as const) {
        g.fillStyle = '#3a2a1a';
        g.fillRect(x + tx * s - 2, y + ty * s - 14 * s, 4, 14 * s);
        g.beginPath();
        g.arc(x + tx * s, y + (ty - 18) * s, tr * s, 0, TAU);
        const tg = g.createRadialGradient(x + tx * s - 3, y + (ty - 21) * s, 1, x + tx * s, y + (ty - 18) * s, tr * s);
        tg.addColorStop(0, '#8aff7a');
        tg.addColorStop(1, '#1a7a2a');
        g.fillStyle = tg;
        g.fill();
      }
      // glass dome greenhouse
      g.beginPath();
      g.ellipse(x, y + 2 * s, 42 * s, 58 * s, 0, Math.PI, 0);
      g.closePath();
      const dg = g.createLinearGradient(x - 42 * s, 0, x + 42 * s, 0);
      dg.addColorStop(0, 'rgba(90,255,120,0.12)');
      dg.addColorStop(0.4, 'rgba(160,255,170,0.3)');
      dg.addColorStop(1, 'rgba(40,160,70,0.15)');
      g.fillStyle = dg;
      g.fill();
      g.save();
      g.clip();
      g.beginPath();
      g.arc(x, y - 16 * s, 22 * s, 0, TAU);
      g.fillStyle = 'rgba(80,230,100,0.75)';
      g.fill();
      g.strokeStyle = rgba(col, 0.5);
      g.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.ellipse(x, y + 2 * s, Math.abs(i) * 14 * s + 0.1, 58 * s, 0, Math.PI, 0);
        g.stroke();
      }
      for (let k = 1; k < 5; k++) {
        g.beginPath();
        g.moveTo(x - 42 * s, y + 2 * s - k * 12 * s);
        g.lineTo(x + 42 * s, y + 2 * s - k * 12 * s);
        g.stroke();
      }
      g.restore();
      g.save();
      g.beginPath();
      g.ellipse(x, y + 2 * s, 42 * s, 58 * s, 0, Math.PI, 0);
      g.strokeStyle = col;
      g.shadowColor = col;
      g.shadowBlur = 12;
      g.lineWidth = 2;
      g.stroke();
      g.restore();
      frontPair(g, is, x, y, seed, 24);
      break;
    }
    case 'ice': {
      backRow(g, is, x, y, seed, 5, 30, 52);
      // three glass cryo towers, the middle one tallest
      cyl(g, x - 30 * s, y + 2 * s, 13 * s, 58 * s, '#e0f8ff', '#2a5a8a', '#a9e6ff');
      cyl(g, x + 30 * s, y + 2 * s, 12 * s, 52 * s, '#e0f8ff', '#2a5a8a', '#a9e6ff');
      cyl(g, x, y + 10 * s, 17 * s, 84 * s, '#ffffff', '#3a6a9a', '#bff4ff');
      g.fillStyle = 'rgba(80,220,255,0.85)';
      g.fillRect(x - 2, y - 66 * s, 4, 66 * s);
      frontPair(g, is, x, y, seed, 22);
      // icicles under the front rim
      g.fillStyle = 'rgba(225,248,255,0.9)';
      for (let i = 0; i < 9; i++) {
        const k = (i + 0.5) / 9;
        const px = x - rx + 2 * rx * k;
        const py = y + rx * 0.46 * (1 - Math.abs(1 - 2 * k)) + 18;
        g.beginPath();
        g.moveTo(px - 4, py);
        g.lineTo(px, py + 12 + (i % 3) * 6);
        g.lineTo(px + 4, py);
        g.fill();
      }
      break;
    }
    case 'earth': {
      backRow(g, is, x, y, seed, 4, 22, 36);
      // rune pillars
      for (const [tx, ty, h] of [[-44, 0, 46], [-16, -6, 66], [16, -2, 56], [44, 4, 40]] as const) box(g, x + tx * s, y + ty * s, 8 * s, h * s, '#5a4028', '#ffc86a', 0, seed + tx, '#ffb43a');
      g.save();
      g.fillStyle = '#ffd27a';
      g.shadowColor = '#ffb43a';
      g.shadowBlur = 12;
      for (const [tx, ty] of [[-16, 44], [16, 34], [-44, 28], [44, 22]] as const) {
        // a rune: a diamond with a tick through it
        const rx0 = x + tx * s;
        const ry0 = y - ty * s + 5 * s;
        g.beginPath();
        g.moveTo(rx0, ry0 - 6 * s);
        g.lineTo(rx0 + 4 * s, ry0);
        g.lineTo(rx0, ry0 + 6 * s);
        g.lineTo(rx0 - 4 * s, ry0);
        g.closePath();
        g.lineWidth = 1.6;
        g.strokeStyle = '#ffd27a';
        g.stroke();
        g.fillRect(rx0 - 0.8, ry0 - 3 * s, 1.6, 6 * s);
      }
      g.restore();
      // a quarry pit
      g.beginPath();
      g.ellipse(x, y + 22 * s, 26 * s, 8 * s, 0, 0, TAU);
      g.fillStyle = '#1a1008';
      g.fill();
      g.strokeStyle = '#ffb43a';
      g.lineWidth = 1.5;
      g.stroke();
      break;
    }
    case 'wind': {
      backRow(g, is, x, y, seed, 5, 30, 58);
      box(g, x - 30 * s, y + 2 * s, 14 * s, 40 * s, '#16504c', '#8affe6', 0.7, seed + 2, '#3fffd0');
      // sky rail arc
      g.save();
      g.strokeStyle = rgba(col, 0.95);
      g.lineWidth = 3 * s;
      g.shadowColor = col;
      g.shadowBlur = 12;
      g.beginPath();
      g.moveTo(x - rx * 0.95, y - 6 * s);
      g.quadraticCurveTo(x, y - 90 * s, x + rx * 0.95, y - 6 * s);
      g.stroke();
      g.restore();
      // turbine masts (blades drawn live)
      g.strokeStyle = '#e6f8ff';
      g.lineWidth = 2.2 * s;
      for (const tx of [12, 44]) {
        g.beginPath();
        g.moveTo(x + tx * s, y + 6 * s);
        g.lineTo(x + tx * s, y - 66 * s);
        g.stroke();
      }
      frontPair(g, is, x, y, seed, 20);
      break;
    }
    case 'lightning': {
      backRow(g, is, x, y, seed, 6, 30, 56);
      // the needle spire with a saucer deck
      g.beginPath();
      g.moveTo(x - 16 * s, y + 6 * s);
      g.lineTo(x - 6 * s, y - 120 * s);
      g.lineTo(x, y - 180 * s);
      g.lineTo(x + 6 * s, y - 120 * s);
      g.lineTo(x + 16 * s, y + 6 * s);
      g.closePath();
      const sg = g.createLinearGradient(x - 16 * s, 0, x + 16 * s, 0);
      sg.addColorStop(0, '#4a3a8a');
      sg.addColorStop(0.5, '#e8d8ff');
      sg.addColorStop(1, '#2a1a5a');
      g.fillStyle = sg;
      g.fill();
      for (const [k, w] of [[0.62, 34], [0.4, 22]] as const) {
        const yy = y - 180 * s * k;
        g.beginPath();
        g.ellipse(x, yy, w * s, 9 * s, 0, 0, TAU);
        const dk = g.createLinearGradient(0, yy - 9 * s, 0, yy + 9 * s);
        dk.addColorStop(0, '#f0e0ff');
        dk.addColorStop(1, '#7a4ac8');
        g.fillStyle = dk;
        g.fill();
        g.save();
        g.strokeStyle = '#ff6ad8';
        g.shadowColor = '#ff6ad8';
        g.shadowBlur = 12;
        g.lineWidth = 2;
        g.stroke();
        g.restore();
      }
      // pink screens on the buildings
      for (const [tx, ty] of [[-50, -30], [46, -36]] as const) {
        g.save();
        g.fillStyle = 'rgba(255,90,216,0.55)';
        g.shadowColor = '#ff5ad8';
        g.shadowBlur = 10;
        g.fillRect(x + tx * s - 9 * s, y + ty * s, 18 * s, 13 * s);
        g.restore();
      }
      frontPair(g, is, x, y, seed, 34);
      break;
    }
    case 'observatory': {
      backRow(g, is, x, y, seed, 4, 24, 40);
      // observatory dome with a slit and a telescope
      g.fillStyle = '#2a3a6a';
      g.fillRect(x - 32 * s, y - 34 * s, 64 * s, 34 * s);
      g.beginPath();
      g.arc(x, y - 34 * s, 32 * s, Math.PI, 0);
      const og = g.createLinearGradient(x - 32 * s, 0, x + 32 * s, 0);
      og.addColorStop(0, '#8a9ac8');
      og.addColorStop(0.4, '#e0e8ff');
      og.addColorStop(1, '#4a5a8a');
      g.fillStyle = og;
      g.fill();
      g.save();
      g.strokeStyle = col;
      g.shadowColor = col;
      g.shadowBlur = 10;
      g.lineWidth = 1.6;
      g.stroke();
      g.strokeRect(x - 32 * s, y - 34 * s, 64 * s, 34 * s);
      g.restore();
      g.fillStyle = '#0a0e24';
      g.fillRect(x - 5 * s, y - 66 * s, 10 * s, 32 * s);
      g.save();
      g.translate(x, y - 52 * s);
      g.rotate(-0.7);
      g.fillStyle = '#e6ecff';
      g.fillRect(0, -4 * s, 44 * s, 8 * s);
      g.restore();
      gearShape(g, x + 48 * s, y - 12 * s, 14 * s, 10, '#3fe0c8');
      frontPair(g, is, x, y, seed, 20);
      break;
    }
    case 'summit': {
      // dark city blocks around the base of the tower
      backRow(g, is, x, y, seed, 6, 30, 60);
      // the Summit tower: dark glass with a white-violet light core
      const tw = 30 * s;
      const th = 250 * s;
      g.beginPath();
      g.moveTo(x - tw, y + 8 * s);
      g.lineTo(x - tw * 0.62, y - th);
      g.lineTo(x + tw * 0.62, y - th);
      g.lineTo(x + tw, y + 8 * s);
      g.closePath();
      const tg = g.createLinearGradient(x - tw, 0, x + tw, 0);
      tg.addColorStop(0, '#1e1040');
      tg.addColorStop(0.5, '#4a3090');
      tg.addColorStop(1, '#140a2c');
      g.fillStyle = tg;
      g.fill();
      g.save();
      g.strokeStyle = '#d9a6ff';
      g.shadowColor = '#b45cff';
      g.shadowBlur = 14;
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
      const core = g.createLinearGradient(0, y - th, 0, y);
      core.addColorStop(0, 'rgba(255,240,255,0.95)');
      core.addColorStop(1, 'rgba(200,140,255,0.6)');
      g.fillStyle = core;
      g.fillRect(x - 5 * s, y - th, 10 * s, th);
      glowDot(g, x, y - th * 0.5, 40 * s, 'rgb(200,140,255)', 0.35);
      frontPair(g, is, x, y, seed, 34);
      break;
    }
  }
  const [d, dg] = mk(cw, ch);
  dg.filter = 'saturate(0.55) brightness(0.68)';
  dg.drawImage(c, 0, 0);
  return { lit: c, dim: d, ox, oy };
}
const baked = new Map<string, ReturnType<typeof bakeIsland>>();
function bakedOf(is: Island): ReturnType<typeof bakeIsland> {
  const key = `${is.kind}:${is.x}:${is.y}:${is.rx}`;
  let b = baked.get(key);
  if (!b) {
    b = bakeIsland(is);
    baked.set(key, b);
  }
  return b;
}
/** the island's baked picture (for the district tiles) and where its top-face centre sits in it */
export function islandPicture(is: Island, open: boolean): { img: HTMLCanvasElement; ox: number; oy: number } {
  const b = bakedOf(is);
  return { img: open ? b.lit : b.dim, ox: b.ox, oy: b.oy };
}
/** vertical bob of an island at frame t (stops on the island move with it) */
export const bobOf = (is: Island, t: number): number => Math.sin(t / 70 + is.x * 0.01) * 3;

/** draws an island; open = unlocked district (lit and moving), else darker and still */
export function drawIsland(g: G, is: Island, open: boolean, t: number): void {
  const b = bakedOf(is);
  const x = is.x;
  const y = is.y + bobOf(is, t);
  if (is.kind === 'summit') vortexBack(g, x, y, is.rx / 80, t, open);
  g.drawImage(open ? b.lit : b.dim, x - b.ox, y - b.oy);
  const s = is.rx / 80;
  if (is.kind === 'summit') vortexFront(g, x, y, s, t, open);
  if (!open) return;
  switch (is.kind) {
    case 'fire':
      flame(g, x, y - 66 * s, 16 * s + Math.sin(t / 5) * 2);
      flame(g, x - 34 * s, y - 70 * s, 7 * s + Math.sin(t / 4) * 1);
      flame(g, x + 36 * s, y - 62 * s, 6 * s + Math.sin(t / 6 + 1) * 1);
      glowDot(g, x, y - 70 * s, 54 * s, 'rgb(255,120,40)', 0.32 + 0.1 * Math.sin(t / 7));
      break;
    case 'water':
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(160,230,255,0.6)';
      g.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const k = (t / 50 + i / 3) % 1;
        g.globalAlpha = 1 - k;
        g.beginPath();
        g.ellipse(x - 6 * s, y + 22 * s, 30 * s * k, 9 * s * k, 0, 0, TAU);
        g.stroke();
      }
      g.restore();
      for (let i = 0; i < 6; i++) {
        const k = (t / 40 + i / 6) % 1;
        glowDot(g, x + 36 * s + Math.cos(i * 1.7) * 10 * s * k, y - 64 * s - Math.sin(Math.PI * k) * 16 * s, 2.5, 'rgb(200,240,255)', 1 - k);
      }
      break;
    case 'leaf':
      glowDot(g, x, y - 20 * s, 54 * s, 'rgb(120,255,120)', 0.2 + 0.06 * Math.sin(t / 30));
      for (let i = 0; i < 6; i++) {
        const k = (t / 120 + i / 6) % 1;
        glowDot(g, x - 36 * s + i * 14 * s, y - 8 * s - k * 70 * s, 3, 'rgb(200,255,120)', 1 - k);
      }
      break;
    case 'ice':
      for (let i = 0; i < 8; i++) {
        const k = (t / 160 + i / 8) % 1;
        glowDot(g, x - 50 * s + i * 14 * s, y - 100 * s + k * 110 * s, 2.5, 'rgb(230,250,255)', Math.sin(Math.PI * k));
      }
      break;
    case 'earth':
      for (let i = 0; i < 4; i++) {
        const fy = y - 90 * s - (i % 2) * 18 * s + Math.sin(t / 40 + i * 2) * 6;
        const fx = x - 42 * s + i * 28 * s;
        g.beginPath();
        g.moveTo(fx - 8 * s, fy);
        g.lineTo(fx, fy - 7 * s);
        g.lineTo(fx + 9 * s, fy - 1 * s);
        g.lineTo(fx + 3 * s, fy + 7 * s);
        g.closePath();
        g.fillStyle = '#7a5a38';
        g.fill();
        g.strokeStyle = '#ffb43a';
        g.lineWidth = 1;
        g.stroke();
      }
      break;
    case 'wind':
      for (const tx of [12, 44]) {
        g.save();
        g.translate(x + tx * s, y - 66 * s);
        g.rotate(t / 14 + tx);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2.5 * s;
        for (let k = 0; k < 3; k++) {
          g.rotate(TAU / 3);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(0, -20 * s);
          g.stroke();
        }
        g.restore();
      }
      break;
    case 'lightning':
      glowDot(g, x, y - 180 * s, 30 * s, 'rgb(255,120,240)', 0.55 + 0.3 * Math.sin(t / 6));
      if (t % 110 < 8) bolt(g, x, y - 180 * s, x + 50 * s, y - 250 * s, Math.floor(t / 110), '#fff6a0', 2.5);
      if ((t + 55) % 150 < 6) bolt(g, x, y - 180 * s, x - 56 * s, y - 240 * s, Math.floor(t / 150) + 9, '#ffb0ff', 2);
      break;
    case 'observatory': {
      g.save();
      g.translate(x, y - 40 * s);
      g.rotate(-0.3);
      g.strokeStyle = 'rgba(255,226,122,0.65)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(0, 0, 76 * s, 20 * s, 0, 0, TAU);
      g.stroke();
      const a = t / 60;
      glowDot(g, Math.cos(a) * 76 * s, Math.sin(a) * 20 * s, 6, 'rgb(255,240,160)', 0.95);
      g.restore();
      break;
    }
    case 'summit':
      break;
  }
}

// ---------------------------------------------------------------- Null's vortex around the Summit tower
/** flame tongues of the vortex, behind the tower */
function vortexBack(g: G, x: number, y: number, s: number, t: number, open: boolean): void {
  const cy = y - 200 * s;
  const a = open ? 1 : 0.55;
  glowDot(g, x, cy, 190 * s, 'rgb(150,60,255)', 0.4 * a);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * TAU + t / 90;
    const len = (120 + 40 * Math.sin(t / 23 + i * 1.3)) * s;
    const bx = x + Math.cos(ang) * 30 * s;
    const by = cy + Math.sin(ang) * 18 * s + 30 * s;
    const tx = x + Math.cos(ang) * len;
    const ty = cy + Math.sin(ang) * len * 0.62 - 50 * s;
    const mx = (bx + tx) / 2 + Math.cos(ang + 1.4) * 40 * s;
    const my = (by + ty) / 2 + Math.sin(ang + 1.4) * 26 * s;
    g.beginPath();
    g.moveTo(bx - 14 * s, by);
    g.quadraticCurveTo(mx, my, tx, ty);
    g.quadraticCurveTo(mx + 12 * s, my + 14 * s, bx + 14 * s, by);
    g.closePath();
    const gr = g.createLinearGradient(bx, by, tx, ty);
    gr.addColorStop(0, `rgba(200,120,255,${0.32 * a})`);
    gr.addColorStop(1, 'rgba(120,40,255,0)');
    g.fillStyle = gr;
    g.fill();
  }
  g.restore();
}
/** swirl rings and Null's mask in front of the tower top */
function vortexFront(g: G, x: number, y: number, s: number, t: number, open: boolean): void {
  const cy = y - 215 * s;
  const a = open ? 1 : 0.6;
  g.save();
  g.translate(x, cy);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 5; k++) {
    g.save();
    g.rotate(Math.sin(t / 80 + k) * 0.15);
    g.beginPath();
    const rx = (95 - k * 12) * s;
    const ry = (30 - k * 3) * s;
    const st = t / (40 + k * 8) + k * 1.3;
    g.ellipse(0, k * 8 * s, rx, ry, 0, st, st + Math.PI * 1.3);
    g.strokeStyle = `rgba(${210 - k * 15},${110 + k * 18},255,${(0.6 - k * 0.08) * a})`;
    g.lineWidth = 3.5 - k * 0.4;
    g.stroke();
    g.restore();
  }
  g.restore();
  // the mask
  g.save();
  g.translate(x, cy - 4 * s);
  const ms = s * 1.3;
  glowDot(g, 0, 0, 34 * ms, 'rgb(220,140,255)', 0.5 * a);
  g.beginPath();
  g.moveTo(-17 * ms, -16 * ms);
  g.quadraticCurveTo(0, -27 * ms, 17 * ms, -16 * ms);
  g.quadraticCurveTo(20 * ms, 10 * ms, 0, 24 * ms);
  g.quadraticCurveTo(-20 * ms, 10 * ms, -17 * ms, -16 * ms);
  const mg = g.createLinearGradient(0, -24 * ms, 0, 24 * ms);
  mg.addColorStop(0, '#5a2a8a');
  mg.addColorStop(1, '#1a0832');
  g.fillStyle = mg;
  g.fill();
  g.strokeStyle = '#e8c8ff';
  g.lineWidth = 1.8;
  g.stroke();
  g.fillStyle = '#ff6ae0';
  g.shadowColor = '#ff6ae0';
  g.shadowBlur = 10;
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.moveTo(sx * 3 * ms, -4 * ms);
    g.lineTo(sx * 12 * ms, -7 * ms);
    g.lineTo(sx * 10 * ms, -1 * ms);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ---------------------------------------------------------------- energy roads
/** a glowing energy stream along a polyline: soft glow, coloured body, white core, crackling bolts and sparks */
export function energy(g: G, pts: Array<{ x: number; y: number }>, col: string, t: number, power: number, seed: number): void {
  if (pts.length < 2) return;
  const path = () => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  path();
  g.strokeStyle = rgba(col, 0.16 * power);
  g.lineWidth = 26;
  g.stroke();
  g.strokeStyle = rgba(col, 0.45 * power);
  g.lineWidth = 10;
  g.stroke();
  g.strokeStyle = `rgba(255,255,255,${0.75 * power})`;
  g.lineWidth = 3;
  g.stroke();
  // two crackling strands, re-rolled every 4 frames
  const f = Math.floor(t / 4);
  for (let k = 0; k < 2; k++) {
    const r = rng(seed * 31 + f * 7 + k);
    g.beginPath();
    for (let i = 0; i < pts.length; i += 6) {
      const p = pts[i];
      const j = (r() - 0.5) * 14;
      i ? g.lineTo(p.x + j, p.y + j * 0.6) : g.moveTo(p.x, p.y);
    }
    const last = pts[pts.length - 1];
    g.lineTo(last.x, last.y);
    g.strokeStyle = rgba(col, 0.8 * power);
    g.lineWidth = 1.4;
    g.stroke();
  }
  // sparks running along the road
  const n = Math.max(2, Math.floor(pts.length / 40));
  for (let i = 0; i < n; i++) {
    const k = (t / 160 + i / n) % 1;
    const p = pts[Math.floor(k * (pts.length - 1))];
    glowDot(g, p.x, p.y, 7, 'rgb(255,255,255)', 0.8 * power);
  }
  g.restore();
}
export const elCol = (el: El): string => EL[el].line;
