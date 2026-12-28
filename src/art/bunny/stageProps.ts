import type { OutfitVariantId } from '../../core/types';
import {
  bump,
  clamp,
  lerp,
  OUTFIT_PALETTES,
  project,
  rotY3,
  SE,
  ss,
  TAU,
} from './rigEngine';
import type { BunnyFoodKind, CoordinatedOutfitPalette } from './types';

export type PropSceneKind =
  | 'none'
  | 'wakeup_bed'
  | 'dress_basket'
  | 'wash_stand'
  | 'toilet_potty'
  | 'toilet_wash'
  | 'breakfast_table'
  | 'shoes_entry'
  | 'bus_cinema';

export interface ScenePropLayer {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stageX: number,
  stageY: number,
  isNightDim: boolean,
  isBusScene: boolean,
  isPortrait: boolean
) {
  if (isBusScene) {
    const sky = ctx.createLinearGradient(0, 0, 0, stageY);
    sky.addColorStop(0, '#D9F0FC');
    sky.addColorStop(0.65, '#FFF7E4');
    sky.addColorStop(1, '#FCECC8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#FFF0A8';
    ctx.beginPath();
    ctx.arc(Math.max(58, stageX - 135), isPortrait ? 64 : 88, 26, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, sc] of [
      [stageX - 40, isPortrait ? 68 : 96, 1.05],
      [stageX + 115, isPortrait ? 56 : 78, 0.85],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14 * sc, 0, TAU);
      ctx.arc(cx - 12 * sc, cy + 4 * sc, 10 * sc, 0, TAU);
      ctx.arc(cx + 13 * sc, cy + 4 * sc, 10 * sc, 0, TAU);
      ctx.fill();
    }

    const roadTop = Math.round(stageY - 22);
    ctx.fillStyle = '#B8DEA8';
    for (let x = 20; x < w + 40; x += 72) {
      ctx.beginPath();
      ctx.arc(x, roadTop, 36, Math.PI, TAU);
      ctx.fill();
    }

    ctx.fillStyle = '#FFF9EE';
    ctx.strokeStyle = '#D5BC99';
    ctx.lineWidth = 1.2;
    ctx.fillRect(0, roadTop - 18, w, 5);
    for (let x = 10; x < w; x += 22) {
      ctx.beginPath();
      ctx.roundRect(x, roadTop - 26, 9, 26, [4, 4, 0, 0]);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#F2E0C4';
    ctx.fillRect(0, roadTop, w, 24);
    ctx.fillStyle = '#C9B9A6';
    ctx.fillRect(0, roadTop + 24, w, Math.max(0, h - roadTop - 24));
    ctx.strokeStyle = 'rgba(255,250,238,0.65)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(0, roadTop + 56);
    ctx.lineTo(w, roadTop + 56);
    ctx.stroke();
    ctx.setLineDash([]);

    const signX = stageX + (isPortrait ? 115 : 135);
    const signY = roadTop + 6;
    ctx.fillStyle = '#B3804E';
    ctx.fillRect(signX - 2, signY - 66, 4, 66);
    ctx.fillStyle = '#F6C644';
    ctx.strokeStyle = '#B8821B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(signX, signY - 70, 14, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFBF0';
    ctx.beginPath();
    ctx.roundRect(signX - 7, signY - 74, 14, 8.5, 2.5);
    ctx.fill();
    return;
  }

  // Serene Starlit Bedside Oak Room at Night vs Warm Sunlit Morning Oak Room
  const wall = ctx.createLinearGradient(0, 0, w * 0.78, h * 0.78);
  if (isNightDim) {
    wall.addColorStop(0, '#1D2238');
    wall.addColorStop(0.6, '#232842');
    wall.addColorStop(1, '#1A1E31');
  } else {
    wall.addColorStop(0, '#FFF8EB');
    wall.addColorStop(0.58, '#F5E5CC');
    wall.addColorStop(1, '#EAD3B2');
  }
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);

  if (isNightDim) {
    const moonGlow = ctx.createRadialGradient(stageX - 80, 96, 12, stageX - 20, 180, 320);
    moonGlow.addColorStop(0, 'rgba(255, 232, 168, 0.16)');
    moonGlow.addColorStop(1, 'rgba(26, 30, 50, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);
  } else {
    const sun = ctx.createRadialGradient(stageX - 90, 60, 10, stageX - 20, 140, 340);
    sun.addColorStop(0, 'rgba(255, 253, 244, 0.85)');
    sun.addColorStop(1, 'rgba(255, 246, 224, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
  }

  const wx = isPortrait ? 18 : 30;
  const wy = isPortrait ? 92 : 74;
  const ww = isPortrait ? 60 : 92;
  const wh = isPortrait ? 64 : 104;

  ctx.save();
  if (!isNightDim) {
    const beam = ctx.createLinearGradient(wx, wy, wx + 280, wy + 300);
    beam.addColorStop(0, 'rgba(255, 250, 225, 0.34)');
    beam.addColorStop(1, 'rgba(255, 246, 210, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(wx + ww, wy);
    ctx.lineTo(wx + ww + 260, wy + 250);
    ctx.lineTo(wx + 120, wy + 310);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = isNightDim ? '#2B365E' : '#D9EEF9';
  ctx.strokeStyle = isNightDim ? '#5A4A42' : '#C99B6B';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, 11);
  ctx.fill();
  ctx.stroke();

  if (isNightDim) {
    // Glowing golden crescent moon & tiny stars
    ctx.fillStyle = '#FCE293';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.32, wy + wh * 0.3, ww * 0.13, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2B365E';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.38, wy + wh * 0.27, ww * 0.11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFF5C2';
    for (const [sx, sy, sr] of [
      [0.72, 0.26, 1.8],
      [0.64, 0.42, 1.4],
      [0.24, 0.65, 1.5],
      [0.78, 0.7, 1.6],
    ]) {
      ctx.beginPath();
      ctx.arc(wx + ww * sx, wy + wh * sy, sr, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#FFF4C2';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.29, wy + wh * 0.28, ww * 0.14, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#B8DFB0';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.55, wy + wh * 0.91, ww * 0.5, wh * 0.21, 0, Math.PI, TAU);
    ctx.fill();
  }

  ctx.strokeStyle = isNightDim ? '#5A4A42' : '#C99B6B';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh / 2);
  ctx.lineTo(wx + ww, wy + wh / 2);
  ctx.stroke();

  ctx.fillStyle = isNightDim ? '#4E3F38' : '#D7A97A';
  ctx.strokeStyle = isNightDim ? '#3A2E29' : '#B08050';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(wx - 7, wy + wh - 2, ww + 14, 9, 4.5);
  ctx.fill();
  ctx.stroke();

  const potX = wx + ww - 18;
  const potY = wy + wh - 2;
  ctx.fillStyle = isNightDim ? '#8E5A46' : '#DD8B68';
  ctx.beginPath();
  ctx.roundRect(potX - 5.5, potY - 10, 11, 10, 2);
  ctx.fill();
  ctx.fillStyle = isNightDim ? '#4D7349' : '#7BB86E';
  ctx.beginPath();
  ctx.ellipse(potX - 3.5, potY - 13, 4.5, 2.5, -0.5, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(potX + 3.5, potY - 13.5, 4.5, 2.5, 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  const floorY = Math.round(stageY - 8);
  const wainH = isPortrait ? 52 : 78;
  const wainY = floorY - wainH;
  ctx.fillStyle = isNightDim ? '#242940' : '#F4E7D3';
  ctx.fillRect(0, wainY, w, wainH);
  ctx.strokeStyle = isNightDim ? 'rgba(255, 255, 255, 0.06)' : 'rgba(155, 118, 82, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, wainY);
  ctx.lineTo(w, wainY);
  for (let x = 24; x < w; x += 42) {
    ctx.moveTo(x, wainY);
    ctx.lineTo(x, floorY);
  }
  ctx.stroke();

  const fl = ctx.createLinearGradient(0, floorY, 0, Math.max(h, floorY + 180));
  if (isNightDim) {
    fl.addColorStop(0, '#2E2832');
    fl.addColorStop(1, '#201C24');
  } else {
    fl.addColorStop(0, '#D4A97B');
    fl.addColorStop(1, '#BC8E5E');
  }
  ctx.fillStyle = fl;
  ctx.fillRect(0, floorY, w, Math.max(0, h - floorY));
  ctx.strokeStyle = isNightDim ? 'rgba(255, 255, 255, 0.04)' : 'rgba(128, 84, 44, 0.14)';
  ctx.lineWidth = 1;
  for (let fy = floorY + 28; fy < h; fy += 32) {
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(w, fy);
    ctx.stroke();
  }

  const rugR = isPortrait ? Math.min(138, w * 0.36) : Math.min(185, w * 0.24);
  ctx.fillStyle = isNightDim ? 'rgba(0, 0, 0, 0.22)' : 'rgba(110, 72, 38, 0.11)';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 14, rugR + 4, (rugR + 4) * SE + 3, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = isNightDim ? '#383447' : '#E6D2B8';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 10, rugR, rugR * SE, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = isNightDim ? '#454057' : '#FFF9F0';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 9, rugR - 12, (rugR - 12) * SE, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = isNightDim ? 'rgba(255, 238, 210, 0.14)' : 'rgba(190, 155, 118, 0.42)';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 9, rugR - 6, (rugR - 6) * SE, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawMiniPotty(
  ctx: CanvasRenderingContext2D,
  lidOpen: boolean,
  totalYaw: number,
  scaleS = 1.0
) {
  ctx.save();
  ctx.scale(scaleS, scaleS);

  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  ctx.beginPath();
  ctx.ellipse(0, 6.0, 31, 31 * SE, 0, 0, TAU);
  ctx.fill();

  const back3 = rotY3(0, 0, -17.5, totalYaw);
  const back2 = project(back3);
  const tankW = 18.5;
  const baseRx = 27.0;
  const baseRy = 27.0 * SE;
  const seatY = -12.0;

  const pottyBasePath = () => {
    ctx.beginPath();
    ctx.ellipse(0, seatY, baseRx * 0.94, baseRy * 0.94, 0, Math.PI, TAU);
    ctx.lineTo(baseRx, 1.5);
    ctx.ellipse(0, 1.5, baseRx, baseRy, 0, 0, Math.PI);
    ctx.closePath();
  };

  ctx.fillStyle = '#FFF9F0';
  ctx.strokeStyle = '#B89B82';
  ctx.lineWidth = 1.55;
  if (lidOpen) {
    ctx.beginPath();
    ctx.roundRect(back2.x - tankW, back2.y - 44, tankW * 2, 34, [13, 13, 6, 6]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.roundRect(back2.x - tankW - 2.0, back2.y - 46.5, tankW * 2 + 4.0, 6.2, 3.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D9F0E5';
    ctx.beginPath();
    ctx.roundRect(back2.x - tankW + 4.5, back2.y - 36, tankW * 2 - 9, 20, 9);
    ctx.fill();
    ctx.fillStyle = '#95D6BC';
    ctx.strokeStyle = '#5E9C84';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.roundRect(back2.x + tankW - 9.5, back2.y - 50.0, 6.8, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(back2.x - tankW * 0.86, back2.y - 33, tankW * 1.72, 23, [10, 10, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.roundRect(back2.x - tankW * 0.92, back2.y - 35.5, tankW * 1.84, 5.2, 2.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#95D6BC';
    ctx.strokeStyle = '#5E9C84';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(back2.x + tankW * 0.35, back2.y - 38.5, 5.5, 3.2, 1.5);
    ctx.fill();
    ctx.stroke();
  }

  const gBody = ctx.createLinearGradient(-baseRx, seatY, baseRx, 4);
  gBody.addColorStop(0, '#FFFDF9');
  gBody.addColorStop(0.6, '#FAF1E4');
  gBody.addColorStop(1, '#E8DAC6');
  ctx.fillStyle = gBody;
  ctx.strokeStyle = '#B89B82';
  ctx.lineWidth = 1.55;
  pottyBasePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = lidOpen ? '#BEE7D6' : '#A9DFC8';
  ctx.strokeStyle = '#6A9E89';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.ellipse(0, seatY, baseRx * 0.96, baseRy * 0.96, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  if (lidOpen) {
    ctx.fillStyle = '#F3E8D9';
    ctx.beginPath();
    ctx.ellipse(0, seatY + 0.5, baseRx * 0.66, baseRy * 0.64, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.ellipse(-4, seatY - 1.5, baseRx * 0.58, baseRy * 0.45, -0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = '#6A9E89';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-4, seatY + baseRy * 0.72, 8, 3.2, 1.5);
    ctx.fill();
    ctx.stroke();
  }

  if (lidOpen) {
    const step3 = rotY3(0, 0, 18.5, totalYaw);
    const step2 = project(step3);
    ctx.fillStyle = '#E5BE90';
    ctx.strokeStyle = '#A87948';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.ellipse(step2.x, step2.y + 1.2, 18.5, 6.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5D6AE';
    ctx.beginPath();
    ctx.ellipse(step2.x, step2.y - 0.6, 17.5, 5.4, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export interface BuildPropsOptions {
  kind: PropSceneKind;
  outfitId: OutfitVariantId;
  foodKind: BunnyFoodKind;
  tNorm: number;
  eatStage: 0 | 1 | 2;
  showFoldedVest: boolean;
  showWaitingCap: boolean;
  isDressTapBeat: boolean;
  isShoesTapBeat: boolean;
  isHatPopBeat: boolean;
  pottyYaw: number;
}

export function buildSceneProps(opts: BuildPropsOptions): ScenePropLayer[] {
  const {
    kind,
    outfitId,
    foodKind,
    tNorm,
    eatStage,
    showFoldedVest,
    showWaitingCap,
    isDressTapBeat,
    isShoesTapBeat,
    isHatPopBeat,
    pottyYaw,
  } = opts;
  const pal: CoordinatedOutfitPalette = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
  const props: ScenePropLayer[] = [];

  if (kind === 'wakeup_bed') {
    props.push({
      depth: -1e4,
      draw(ctx) {
        const rx = 44;
        const ry = 44 * SE;
        const hBolster = 9.5;
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.beginPath();
        ctx.ellipse(0, 7, rx + 4, ry + 3, 0, 0, TAU);
        ctx.fill();

        const outerPath = () => {
          ctx.beginPath();
          ctx.ellipse(0, -hBolster, rx, ry, 0, Math.PI, TAU);
          ctx.lineTo(rx, 0);
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI);
          ctx.closePath();
        };

        ctx.fillStyle = '#F3C5D0';
        outerPath();
        ctx.fill();

        ctx.fillStyle = '#FADCE3';
        ctx.beginPath();
        ctx.ellipse(0, -hBolster, rx, ry, 0, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#E5D6C5';
        ctx.beginPath();
        ctx.ellipse(0, -hBolster + 1.8, rx * 0.73, ry * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.ellipse(0, -hBolster + 2.6, rx * 0.7, ry * 0.66, 0, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = '#C98A99';
        ctx.lineWidth = 1.6;
        outerPath();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -hBolster + 1.8, rx * 0.73, ry * 0.7, 0, 0, TAU);
        ctx.stroke();

        const qP = project(rotY3(-22, 9.2, -17, 0));
        ctx.fillStyle = '#FFFDF9';
        ctx.strokeStyle = '#C98A99';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.ellipse(qP.x, qP.y, 11.5, 6.2, -0.2, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      },
    });
  } else if (kind === 'dress_basket') {
    const b2 = project(rotY3(-43, 0, 13, 0));
    const tapSquash = isDressTapBeat
      ? (bump(tNorm, 0.48, 0.08) + 0.8 * bump(tNorm, 0.65, 0.08)) * 0.12
      : 0;
    props.push({
      depth: b2.depth,
      draw(ctx) {
        ctx.save();
        ctx.translate(b2.x, b2.y);
        ctx.scale(1 + tapSquash, 1 - tapSquash);

        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.beginPath();
        ctx.ellipse(0, 3, 20, 20 * SE, 0, 0, TAU);
        ctx.fill();

        const bTopY = -13.5;
        const rTop = 18.5;
        const rBot = 14.5;
        const basketSil = () => {
          ctx.beginPath();
          ctx.ellipse(0, bTopY, rTop, rTop * SE, 0, Math.PI, TAU);
          ctx.lineTo(rBot, 0);
          ctx.ellipse(0, 0, rBot, rBot * SE, 0, 0, Math.PI);
          ctx.closePath();
        };

        ctx.fillStyle = '#DDA76E';
        basketSil();
        ctx.fill();
        ctx.strokeStyle = '#B07942';
        ctx.lineWidth = 1.5;
        basketSil();
        ctx.stroke();
        for (const ty of [-4.5, -9.0]) {
          const rr = lerp(rBot, rTop, -ty / 13.5);
          ctx.beginPath();
          ctx.ellipse(0, ty, rr, rr * SE, 0, 0.08 * Math.PI, 0.92 * Math.PI);
          ctx.stroke();
        }

        ctx.fillStyle = '#FFF8EE';
        ctx.beginPath();
        ctx.ellipse(0, bTopY, rTop, rTop * SE, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#E7D8C3';
        ctx.beginPath();
        ctx.ellipse(0, bTopY + 0.8, rTop * 0.82, rTop * SE * 0.78, 0, 0, TAU);
        ctx.fill();

        if (showFoldedVest) {
          ctx.save();
          ctx.translate(0, bTopY - 3.6);
          ctx.rotate(-0.08);
          ctx.fillStyle = pal.rib;
          ctx.strokeStyle = pal.rim;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-12.5, -4.6, 25.0, 11.2, 4.8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.body;
          ctx.beginPath();
          ctx.roundRect(-12.5, -6.4, 25.0, 10.4, 4.6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.collar;
          ctx.beginPath();
          ctx.ellipse(0, -4.2, 6.2, 2.7, 0, 0, Math.PI);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.btn;
          ctx.beginPath();
          ctx.arc(0, 0.2, 1.55, 0, TAU);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      },
    });
  } else if (kind === 'wash_stand') {
    const w2 = project(rotY3(45, 0, 11, 0));
    props.push({
      depth: w2.depth,
      draw(ctx) {
        ctx.save();
        ctx.translate(w2.x, w2.y);

        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.beginPath();
        ctx.ellipse(0, 3, 24, 24 * SE, 0, 0, TAU);
        ctx.fill();

        const tableY = -12.5;
        const tRx = 22.5;
        const tRy = 22.5 * SE;
        ctx.fillStyle = '#C28D58';
        ctx.strokeStyle = '#966638';
        ctx.lineWidth = 1.5;
        for (const lx of [-14, -7, 7, 14]) {
          const hLeg = lx === -7 || lx === 7 ? 9.5 : 12.5;
          ctx.beginPath();
          ctx.roundRect(lx - 2.3, tableY + 1, 4.6, hLeg, 2.2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#CC9762';
        ctx.beginPath();
        ctx.ellipse(0, tableY - 3, tRx, tRy, 0, Math.PI, TAU);
        ctx.lineTo(tRx, tableY);
        ctx.ellipse(0, tableY, tRx, tRy, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E8BE8E';
        ctx.beginPath();
        ctx.ellipse(0, tableY - 3, tRx, tRy, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFE3EC';
        ctx.strokeStyle = '#CE8A9C';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(-18.5, tableY - 4.2, 11, 5.5, 2.2);
        ctx.fill();
        ctx.stroke();

        const bx = -4.5;
        const by = tableY - 5.5;
        ctx.fillStyle = '#FFFDF9';
        ctx.strokeStyle = '#6B9AB8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.8, 12.2, 12.2 * SE, 0, Math.PI, TAU);
        ctx.lineTo(bx + 10.2, by);
        ctx.ellipse(bx, by, 10.2, 10.2 * SE, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#BCE4FA';
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.8, 10.8, 10.8 * SE, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        const rip = 0.35 + 0.65 * ((tNorm * 2) % 1);
        ctx.strokeStyle = `rgba(255,255,255,${(1 - rip) * 0.9})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.8, 7.5 * rip, 7.5 * SE * rip, 0, 0, TAU);
        ctx.stroke();

        const cxCup = 13.0;
        const cyCup = tableY - 4.8;
        ctx.strokeStyle = '#E56B81';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cxCup, cyCup - 7);
        ctx.lineTo(cxCup + 5.8, cyCup - 19.5);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#7A8B99';
        ctx.lineWidth = 1.1;
        ctx.save();
        ctx.translate(cxCup + 4.8, cyCup - 18.2);
        ctx.rotate(-2.05);
        ctx.beginPath();
        ctx.roundRect(-2.0, -4.5, 4.2, 5.2, 1.2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#FCE08B';
        ctx.strokeStyle = '#C49535';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.roundRect(cxCup - 4.4, cyCup - 10.5, 8.8, 10.5, 2.4);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      },
    });
  } else if (kind === 'toilet_potty') {
    props.push({
      depth: -2,
      draw(ctx) {
        drawMiniPotty(ctx, true, pottyYaw, 1.0);
      },
    });
  } else if (kind === 'toilet_wash') {
    const pot2 = project(rotY3(-44, 0, -10, 0));
    props.push({
      depth: pot2.depth,
      draw(ctx) {
        ctx.save();
        ctx.translate(pot2.x, pot2.y);
        drawMiniPotty(ctx, false, 0, 0.78);
        ctx.restore();
      },
    });

    const hw2 = project(rotY3(43, 0, 12, 0));
    props.push({
      depth: hw2.depth,
      draw(ctx) {
        ctx.save();
        ctx.translate(hw2.x, hw2.y);
        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.beginPath();
        ctx.ellipse(0, 3, 24, 24 * SE, 0, 0, TAU);
        ctx.fill();

        const tableY = -12.5;
        const tRx = 22;
        const tRy = 22 * SE;
        ctx.fillStyle = '#C99B6B';
        ctx.strokeStyle = '#996D42';
        ctx.lineWidth = 1.45;
        for (const lx of [-13.5, -6.5, 6.5, 13.5]) {
          const hLeg = lx === -6.5 || lx === 6.5 ? 9.5 : 12.2;
          ctx.beginPath();
          ctx.roundRect(lx - 2.2, tableY + 1, 4.4, hLeg, 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#D5A777';
        ctx.beginPath();
        ctx.ellipse(0, tableY - 3, tRx, tRy, 0, Math.PI, TAU);
        ctx.lineTo(tRx, tableY);
        ctx.ellipse(0, tableY, tRx, tRy, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F1CEA2';
        ctx.beginPath();
        ctx.ellipse(0, tableY - 3, tRx, tRy, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#B8E8D4';
        ctx.strokeStyle = '#6EA891';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(-18.5, tableY - 3.8, 10.5, 8.2, 2.6);
        ctx.fill();
        ctx.stroke();

        const bx = -4.5;
        const by = tableY - 5.2;
        ctx.fillStyle = '#FFFDF9';
        ctx.strokeStyle = '#6E9DB8';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.8, 11.8, 11.8 * SE, 0, Math.PI, TAU);
        ctx.lineTo(bx + 9.8, by);
        ctx.ellipse(bx, by, 9.8, 9.8 * SE, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#C6ECFD';
        ctx.beginPath();
        ctx.ellipse(bx, by - 3.8, 10.4, 10.4 * SE, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#8CC4E0';
        ctx.lineWidth = 0.95;
        for (const [ox, oy, rr] of [
          [-4, -4.4, 2.3],
          [2.5, -3.5, 2.6],
          [-0.5, -5.2, 1.9],
        ]) {
          ctx.beginPath();
          ctx.arc(bx + ox, by + oy, rr, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }

        const sx = 12.6;
        const sy = tableY - 4.8;
        ctx.fillStyle = '#F7B7C6';
        ctx.strokeStyle = '#C47589';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.roundRect(sx - 4.5, sy - 10.2, 9.0, 10.2, 3.6);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#8A6E74';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 10.2);
        ctx.lineTo(sx, sy - 13.8);
        ctx.moveTo(sx - 3.2, sy - 13.8);
        ctx.lineTo(sx + 1.4, sy - 13.8);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#9AC6DF';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(sx - 3.8, sy - 13.2, 2.0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      },
    });
  } else if (kind === 'breakfast_table') {
    const tbl2 = project(rotY3(-38, 0, 26, 0));
    props.push({
      depth: tbl2.depth + 2,
      draw(ctx) {
        ctx.save();
        ctx.translate(tbl2.x, tbl2.y);

        ctx.fillStyle = 'rgba(0,0,0,0.09)';
        ctx.beginPath();
        ctx.ellipse(0, 3.2, 27, 27 * SE, 0, 0, TAU);
        ctx.fill();

        const ty = -11.5;
        const rx = 25.5;
        const ry = 25.5 * SE;
        ctx.fillStyle = '#C28C57';
        ctx.strokeStyle = '#926234';
        ctx.lineWidth = 1.45;
        for (const lx of [-15.5, -7.5, 7.5, 15.5]) {
          const hL = lx === -7.5 || lx === 7.5 ? 9.0 : 11.5;
          ctx.beginPath();
          ctx.roundRect(lx - 2.1, ty + 1, 4.2, hL, 2.0);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#CC9762';
        ctx.beginPath();
        ctx.ellipse(0, ty - 3.0, rx, ry, 0, Math.PI, TAU);
        ctx.lineTo(rx, ty);
        ctx.ellipse(0, ty, rx, ry, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ECC596';
        ctx.beginPath();
        ctx.ellipse(0, ty - 3.0, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        const mx = -11.8;
        const my = ty - 3.0;
        ctx.fillStyle = '#E8F4FA';
        ctx.strokeStyle = '#7AA7BE';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(mx - 4.2, my - 10.2, 8.4, 10.2, 2.2);
        ctx.fill();
        ctx.stroke();
        if (eatStage < 2) {
          const fh = eatStage === 0 ? 7.6 : 4.0;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.roundRect(mx - 3.3, my - fh - 0.7, 6.6, fh, 1.2);
          ctx.fill();
        }
        ctx.fillStyle = eatStage === 0 ? '#FFFFFF' : '#E8F4FA';
        ctx.beginPath();
        ctx.ellipse(mx, my - 10.0, 4.1, 1.6, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        const px = 6.4;
        const py = ty - 3.2;
        ctx.fillStyle = '#FFFDF8';
        ctx.strokeStyle = '#8FAAC0';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.ellipse(px, py, 12.2, 12.2 * SE, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();

        if (eatStage < 2) {
          ctx.fillStyle = '#83D170';
          ctx.strokeStyle = '#478E3B';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(px - 3.5, py - 1.2, 5.2, 2.8, -0.25, 0, TAU);
          ctx.fill();
          ctx.stroke();
          if (eatStage === 0) {
            ctx.beginPath();
            ctx.ellipse(px + 4.0, py - 0.6, 4.8, 2.5, 0.3, 0, TAU);
            ctx.fill();
            ctx.stroke();
          }
          if (eatStage === 0 || foodKind !== 'carrot') {
            ctx.fillStyle = '#F78A38';
            ctx.strokeStyle = '#B85518';
            ctx.lineWidth = 1.15;
            ctx.save();
            ctx.translate(px + 1.2, py - 2.4);
            ctx.rotate(-0.2);
            ctx.beginPath();
            ctx.ellipse(0, 0, 5.6, 2.3, 0, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#6DB85C';
            ctx.beginPath();
            ctx.arc(6.0, -0.4, 1.8, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
          if (eatStage === 0) {
            ctx.fillStyle = '#EB5A6E';
            ctx.strokeStyle = '#B03447';
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            ctx.arc(px - 4.8, py - 2.8, 2.6, 0, TAU);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FFF3C4';
            ctx.beginPath();
            ctx.arc(px - 5.4, py - 3.4, 0.8, 0, TAU);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = '#F5C438';
          ctx.beginPath();
          ctx.arc(px, py - 0.4, 1.5, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      },
    });
  } else if (kind === 'shoes_entry') {
    props.push({
      depth: -1e4,
      draw(ctx) {
        ctx.save();
        const rx = 44;
        const ry = 44 * SE;
        ctx.fillStyle = '#DFC49C';
        ctx.strokeStyle = '#B38B5A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 3.5, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F7EAD2';
        ctx.beginPath();
        ctx.ellipse(0, 2.2, rx * 0.85, ry * 0.83, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      },
    });

    const sh2 = project(rotY3(10, 0, 31, 0));
    const shoeBounce = isShoesTapBeat ? bump(tNorm, 0.28, 0.08) * 1.6 : 0;
    props.push({
      depth: sh2.depth + 2,
      draw(ctx) {
        ctx.save();
        ctx.translate(sh2.x, sh2.y);
        const drawOneShoe = (ox: number, oy: number, flipX: number) => {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(flipX, 1);
          ctx.fillStyle = 'rgba(0,0,0,0.09)';
          ctx.beginPath();
          ctx.ellipse(0, 2.2, 6.8, 3.2, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = pal.shoeSole;
          ctx.strokeStyle = pal.shoeRim;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(-6.2, -1.0, 12.4, 3.2, 1.6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.shoeUpper;
          ctx.beginPath();
          ctx.roundRect(-5.8, -5.4, 11.4, 5.2, 2.8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.shoeSole;
          ctx.beginPath();
          ctx.arc(3.6, -2.5, 2.4, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = pal.shoeStrap;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-1.8, -4.6);
          ctx.lineTo(1.6, -4.1);
          ctx.stroke();
          ctx.restore();
        };
        drawOneShoe(-7.8, -shoeBounce, 1);
        drawOneShoe(7.8, 1.0, -1);
        ctx.restore();
      },
    });

    const bn2 = project(rotY3(-46, 0, 8, 0));
    const benchPop = isHatPopBeat ? bump(tNorm, 0.34, 0.08) * 0.08 : 0;
    props.push({
      depth: bn2.depth,
      draw(ctx) {
        ctx.save();
        ctx.translate(bn2.x, bn2.y);
        ctx.scale(1 + benchPop, 1 - benchPop);

        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.beginPath();
        ctx.ellipse(0, 3, 24, 24 * SE, 0, 0, TAU);
        ctx.fill();

        const topY = -12.5;
        ctx.fillStyle = '#C48D58';
        ctx.strokeStyle = '#926234';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.roundRect(-18.5, topY + 2, 4.8, 11.5, 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(13.7, topY + 2, 4.8, 11.5, 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-22, topY - 4.2, 44, 7.2, 3.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E8BE8E';
        ctx.beginPath();
        ctx.roundRect(-22, topY - 4.6, 44, 4.6, 2.6);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.translate(-5.5, topY - 4.5);
        ctx.strokeStyle = pal.bpRim;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, -16.8, 3.2, Math.PI, TAU);
        ctx.stroke();
        ctx.fillStyle = pal.canteen;
        ctx.strokeStyle = pal.canteenRim;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(7.8, -11.0, 5.0, 9.5, 2.0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.canteenCap;
        ctx.beginPath();
        ctx.roundRect(8.4, -13.0, 3.8, 2.2, 1.0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.bpBody;
        ctx.strokeStyle = pal.bpRim;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.roundRect(-8.8, -16.8, 17.6, 16.8, 5.0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.bpFlap;
        ctx.beginPath();
        ctx.roundRect(-7.5, -15.5, 15.0, 7.2, 3.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.bpPocket;
        ctx.beginPath();
        ctx.roundRect(-5.8, -6.8, 11.6, 5.4, 2.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.collar;
        ctx.beginPath();
        ctx.arc(0, -12.0, 1.9, 0, TAU);
        ctx.arc(-1.6, -11.5, 1.3, 0, TAU);
        ctx.arc(1.6, -11.5, 1.3, 0, TAU);
        ctx.fill();
        ctx.restore();

        if (showWaitingCap) {
          ctx.save();
          ctx.translate(12.2, topY - 4.6);
          ctx.fillStyle = pal.capVisor;
          ctx.strokeStyle = pal.capRim;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.ellipse(4.8, -0.6, 5.6, 2.0, 0.08, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = pal.capMid;
          ctx.beginPath();
          ctx.arc(0, 0, 7.6, Math.PI, TAU);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = pal.collar;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-7.2, -1.2);
          ctx.lineTo(7.2, -1.2);
          ctx.stroke();
          ctx.fillStyle = pal.collar;
          ctx.strokeStyle = pal.capRim;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(0, -7.8, 1.5, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  return props;
}

export interface BusCinemaState {
  busScale: number;
  bunnyScale: number;
  busScreenX: number;
  busScreenY: number;
  bunnyScreenX: number;
  bunnyScreenY: number;
  bunnyVisibleOutside: boolean;
  bunnyInsideBus: boolean;
  insideProgress: number;
  doorOpen: number;
  wheelAng: number;
  chugY: number;
  headlights: number;
  exhaust: number;
  showWaitingBag: boolean;
  bagScreenX: number;
  bagScreenY: number;
  bagAlpha: number;
}

export function computeBusCinema(
  tNorm: number,
  homeX: number,
  homeY: number,
  baseScale: number,
  playWidth: number
): BusCinemaState {
  const busScale = baseScale * 1.15;
  const bunnyBaseScale = baseScale * 0.64;
  const stageLeftLimit = -homeX - 150;
  const stageRightExit = playWidth - homeX + 160;
  const busStopX = -28 * baseScale;
  const waitX = 68 * baseScale;

  let busX = busStopX;
  let wheelAng = 0;
  let chugY = Math.sin(tNorm * TAU * 10) * 0.75;
  let doorOpen = 0;
  let headlights = 0;
  let exhaust = 0.25;
  let bunnyVisibleOutside = true;
  let bunnyInsideBus = false;
  let insideProgress = 0;
  let bunnyLocalX = waitX;
  let bunnyScaleK = 1.0;
  let showWaitingBag = true;
  let bagX = waitX + 20 * baseScale;
  let bagY = 2 * baseScale;
  let bagAlpha = 1;

  if (tNorm < 0.22) {
    const u = tNorm / 0.22;
    const easeOut = 1 - Math.pow(1 - u, 3);
    busX = lerp(stageLeftLimit, busStopX, easeOut);
    wheelAng = easeOut * TAU * 4.5;
    chugY = Math.sin(u * TAU * 4) * 1.1;
    exhaust = 0.9;
  } else if (tNorm < 0.34) {
    const u = (tNorm - 0.22) / 0.12;
    busX = busStopX;
    doorOpen = ss(0.15, 0.85, u);
    headlights = Math.sin(u * Math.PI * 2) > 0 ? 1 : 0.25;
  } else if (tNorm < 0.58) {
    const u = (tNorm - 0.34) / 0.24;
    busX = busStopX;
    doorOpen = 1.0;
    const doorWorldX = busStopX + 18.2 * busScale;
    bunnyLocalX = lerp(waitX, doorWorldX, ss(0, 0.92, u));
    if (u > 0.78) bunnyScaleK = lerp(1.0, 0.72, (u - 0.78) / 0.22);
    bagX = lerp(waitX + 20 * baseScale, doorWorldX + 4 * baseScale, ss(0.1, 0.86, u));
    bagY = -Math.abs(Math.sin(u * Math.PI * 3)) * 10 * baseScale;
    bagAlpha = 1 - ss(0.74, 0.94, u);
    showWaitingBag = bagAlpha > 0.04;
  } else if (tNorm < 0.72) {
    const u = (tNorm - 0.58) / 0.14;
    busX = busStopX;
    doorOpen = 1 - ss(0.08, 0.72, u);
    bunnyVisibleOutside = false;
    bunnyInsideBus = true;
    insideProgress = u;
    showWaitingBag = false;
    exhaust = 0.35;
  } else {
    const u = (tNorm - 0.72) / 0.28;
    const easeIn = u * u * (2.2 - 1.2 * u);
    busX = lerp(busStopX, stageRightExit, easeIn);
    wheelAng = easeIn * TAU * 5.0;
    chugY = Math.sin(u * TAU * 5) * 1.15;
    doorOpen = 0;
    bunnyVisibleOutside = false;
    bunnyInsideBus = true;
    insideProgress = 1;
    showWaitingBag = false;
    exhaust = 1.0;
  }

  return {
    busScale,
    bunnyScale: bunnyBaseScale * bunnyScaleK,
    busScreenX: homeX + busX,
    busScreenY: homeY + 14 * baseScale,
    bunnyScreenX: homeX + bunnyLocalX,
    bunnyScreenY: homeY + 10 * baseScale,
    bunnyVisibleOutside,
    bunnyInsideBus,
    insideProgress,
    doorOpen,
    wheelAng,
    chugY,
    headlights,
    exhaust,
    showWaitingBag,
    bagScreenX: homeX + bagX,
    bagScreenY: homeY + 10 * baseScale + bagY,
    bagAlpha,
  };
}

export function drawCinematicBus(
  ctx: CanvasRenderingContext2D,
  bus: BusCinemaState,
  outfitId: OutfitVariantId,
  tNorm: number
) {
  const vPal = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
  ctx.save();
  ctx.translate(bus.busScreenX, bus.busScreenY);
  ctx.scale(bus.busScale, bus.busScale);

  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 60, 13, 0, 0, TAU);
  ctx.fill();

  if (bus.exhaust > 0.05) {
    for (let i = 0; i < 3; i += 1) {
      const ph = (tNorm * 3.0 + i / 3) % 1;
      const a = ss(0, 0.2, ph) * (1 - ss(0.65, 1, ph)) * bus.exhaust * 0.85;
      if (a < 0.02) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#C9CDD2';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(-59 - ph * 22, -7 - ph * 11, lerp(2.8, 6.5, ph), 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.translate(0, bus.chugY);

  const busBody = () => {
    ctx.beginPath();
    ctx.roundRect(-56, -58, 112, 53, [16, 22, 10, 10]);
  };

  ctx.fillStyle = '#F8CA48';
  ctx.strokeStyle = '#B57D18';
  ctx.lineWidth = 1.7;
  busBody();
  ctx.fill();

  ctx.save();
  busBody();
  ctx.clip();
  ctx.fillStyle = '#FFF9E8';
  ctx.fillRect(-58, -60, 116, 12);
  ctx.fillStyle = '#F09738';
  ctx.fillRect(-58, -22, 116, 6.5);
  ctx.restore();

  ctx.strokeStyle = '#B57D18';
  ctx.lineWidth = 1.7;
  busBody();
  ctx.stroke();

  ctx.fillStyle = '#EF8698';
  ctx.strokeStyle = '#B85468';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-14, -63.5, 28, 6.8, 3.4);
  ctx.fill();
  ctx.stroke();

  const drawWinFrame = (wx: number, wy: number, ww: number, wh: number, r: number | number[] = 4.5) => {
    ctx.fillStyle = '#D8EFFB';
    ctx.strokeStyle = '#7AA4BC';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.roundRect(wx, wy, ww, wh, r);
    ctx.fill();
    ctx.stroke();
  };
  drawWinFrame(-46, -45, 19, 17, 4.5);

  const hwx = -22;
  const hwy = -45;
  const hww = 26;
  const hwh = 17;
  ctx.save();
  ctx.fillStyle = bus.bunnyInsideBus ? '#FFF8E8' : '#D8EFFB';
  ctx.beginPath();
  ctx.roundRect(hwx, hwy, hww, hwh, 4.8);
  ctx.fill();
  ctx.clip();
  if (bus.bunnyInsideBus) {
    const bPop = ss(0, 0.35, bus.insideProgress);
    const bob = Math.sin(tNorm * TAU * 4) * 1.1;
    const bx = hwx + hww * 0.48;
    const by = hwy + hwh + 4 - bPop * 5.2 + bob;
    ctx.fillStyle = vPal.body;
    ctx.strokeStyle = vPal.rim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bx, by + 2.5, 8.2, 5.5, 0, Math.PI, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F3A8B7';
    ctx.strokeStyle = '#D6899A';
    ctx.lineWidth = 1.1;
    for (const [ex, rot] of [
      [-4.2, -0.18],
      [4.2, 0.18],
    ]) {
      ctx.save();
      ctx.translate(bx + ex, by - 9.5);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 2.3, 5.0, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FCD2DC';
      ctx.beginPath();
      ctx.ellipse(0, -3.3, 1.1, 3.2, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = '#F3A8B7';
    ctx.strokeStyle = '#D6899A';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bx, by - 4.8, 7.2, 6.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF6F8';
    ctx.beginPath();
    ctx.ellipse(bx, by - 2.4, 5.4, 2.8, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#2B1B1E';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bx - 2.6, by - 4.8, 1.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + 2.6, by - 4.8, 1.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#DD5F77';
    ctx.beginPath();
    ctx.arc(bx, by - 3.3, 0.9, 0, TAU);
    ctx.fill();

    ctx.fillStyle = vPal.capMid;
    ctx.strokeStyle = vPal.capRim;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(bx, by - 10.2, 4.8, 2.6, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = vPal.capVisor;
    ctx.beginPath();
    ctx.ellipse(bx + 1.5, by - 9.8, 4.4, 1.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    const wAng = Math.sin(tNorm * TAU * 6) * 0.45;
    ctx.save();
    ctx.translate(bx + 7.2, by - 1.5);
    ctx.rotate(-0.35 + wAng);
    ctx.fillStyle = '#F3A8B7';
    ctx.strokeStyle = '#D6899A';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, -3.5, 2.4, 3.8, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(hwx + 4, hwy);
    ctx.lineTo(hwx + 11, hwy);
    ctx.lineTo(hwx + 2, hwy + hwh);
    ctx.lineTo(hwx - 3, hwy + hwh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#7AA4BC';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.roundRect(hwx, hwy, hww, hwh, 4.8);
  ctx.stroke();

  const dx = 9;
  const dy = -45;
  const dw = 18.5;
  const dh = 36;
  const openAmt = clamp(bus.doorOpen, 0, 1);
  ctx.fillStyle = '#6E5542';
  ctx.beginPath();
  ctx.roundRect(dx, dy, dw, dh, 3.5);
  ctx.fill();
  ctx.fillStyle = '#F5E2C3';
  ctx.beginPath();
  ctx.roundRect(dx + 1.5, dy + 1.5, dw - 3, dh - 3, 2.8);
  ctx.fill();
  ctx.fillStyle = '#E5B982';
  ctx.beginPath();
  ctx.roundRect(dx + 3, dy + 22, dw - 6, 9, 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(dx - 1, dy - 1, dw + 2, dh + 2, 4);
  ctx.clip();
  const slideX = -openAmt * (dw - 3.2);
  ctx.fillStyle = '#FCE18B';
  ctx.strokeStyle = '#B57D18';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(dx + slideX, dy, dw, dh, 3.2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#D8EFFB';
  ctx.strokeStyle = '#7AA4BC';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(dx + slideX + 3, dy + 3.5, dw - 6, 14.5, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B57D18';
  ctx.beginPath();
  ctx.arc(dx + slideX + dw - 3.5, dy + 23, 1.3, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#B57D18';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.roundRect(dx, dy, dw, dh, 3.5);
  ctx.stroke();

  if (openAmt > 0.15) {
    ctx.fillStyle = '#DFD8CC';
    ctx.strokeStyle = '#8F8578';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(dx + 2, -6 + openAmt * 2.5, (dw - 4) * openAmt, 4.0, 1.6);
    ctx.fill();
    ctx.stroke();
  }

  drawWinFrame(33, -45, 19, 17.5, [4, 10, 4, 4]);
  if (bus.headlights > 0.05) {
    ctx.save();
    ctx.globalAlpha = bus.headlights * 0.55;
    ctx.fillStyle = '#FFF2A0';
    ctx.beginPath();
    ctx.moveTo(54, -17);
    ctx.lineTo(76, -26);
    ctx.lineTo(76, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#FFF5B8';
  ctx.strokeStyle = '#C9962B';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(52.5, -17, 3.8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E5DFD5';
  ctx.strokeStyle = '#9B9285';
  ctx.beginPath();
  ctx.roundRect(48, -11, 11, 5.2, 2.5);
  ctx.fill();
  ctx.stroke();

  for (const wx of [-32, 31]) {
    ctx.fillStyle = '#4B3C35';
    ctx.strokeStyle = '#2E231E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(wx, -4, 9.6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF6E6';
    ctx.beginPath();
    ctx.arc(wx, -4, 4.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#B8821B';
    ctx.beginPath();
    ctx.arc(wx + Math.cos(bus.wheelAng) * 1.9, -4 + Math.sin(bus.wheelAng) * 1.9, 1.15, 0, TAU);
    ctx.arc(wx - Math.cos(bus.wheelAng) * 1.9, -4 - Math.sin(bus.wheelAng) * 1.9, 1.15, 0, TAU);
    ctx.fill();
  }

  if (bus.bunnyInsideBus) {
    for (let i = 0; i < 2; i += 1) {
      const ph = (tNorm * 1.5 + i * 0.5) % 1;
      const a = ss(0, 0.2, ph) * (1 - ss(0.7, 1, ph));
      if (a < 0.05) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(hwx + 8 + i * 12, hwy - 6 - ph * 16);
      ctx.fillStyle = i === 0 ? '#F07188' : '#F5C438';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawHoppingBackpack(
  ctx: CanvasRenderingContext2D,
  bus: BusCinemaState,
  outfitId: OutfitVariantId
) {
  if (!bus.showWaitingBag) return;
  const bpPal = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
  ctx.save();
  ctx.globalAlpha = bus.bagAlpha;
  ctx.translate(bus.bagScreenX, bus.bagScreenY);
  ctx.scale(bus.bunnyScale * 0.88, bus.bunnyScale * 0.88);
  ctx.fillStyle = bpPal.canteen;
  ctx.strokeStyle = bpPal.canteenRim;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(7.8, -11.0, 5.0, 9.5, 2.0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bpPal.bpBody;
  ctx.strokeStyle = bpPal.bpRim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-8.8, -16.8, 17.6, 16.8, 5.0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bpPal.bpFlap;
  ctx.beginPath();
  ctx.roundRect(-7.5, -15.5, 15.0, 7.2, 3.2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawYarnBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  tail: Array<{ x: number; y: number }>
) {
  const r = 18;
  ctx.save();
  // Soft string tail
  if (tail.length > 1) {
    ctx.strokeStyle = '#D9647C';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tail[0].x, tail[0].y);
    for (let i = 1; i < tail.length; i += 1) ctx.lineTo(tail[i].x, tail[i].y);
    ctx.stroke();
  }
  // Shadow
  ctx.fillStyle = 'rgba(42, 24, 28, 0.14)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.9, r * 0.95, r * 0.34, 0, 0, TAU);
  ctx.fill();

  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#F27D95';
  ctx.strokeStyle = '#BA4B64';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // Cozy knitted yarn bands
  ctx.strokeStyle = '#FFD0DA';
  ctx.lineWidth = 1.6;
  for (const ang of [-0.55, 0.15, 0.95]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.92, r * 0.42, ang, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
