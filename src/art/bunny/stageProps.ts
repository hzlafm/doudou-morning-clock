import type { BunnyCoatId, OutfitVariantId } from '../../core/types';
import {
  bump,
  BUNNY_COATS,
  clamp,
  lerp,
  OUTFIT_PALETTES,
  project,
  rotY3,
  SAKURA_COAT,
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
  | 'dinner_handwash'
  | 'dinner_table'
  | 'dinner_rinse'
  | 'shoes_entry'
  | 'bus_cinema'
  | 'walk_to_school'
  | 'bed_footbath'
  | 'bed_wash_bum'
  | 'bed_bath'
  | 'bed_bath_hair'
  | 'bed_blowdry'
  | 'bed_lotion'
  | 'bed_story'
  | 'bed_pretend';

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
  isPortrait: boolean,
  visibleW = w,
  propKind: PropSceneKind = 'none'
) {
  if (isBusScene) {
    const sky = ctx.createLinearGradient(0, 0, 0, stageY);
    sky.addColorStop(0, '#D4ECFB');
    sky.addColorStop(0.62, '#FFF6E2');
    sky.addColorStop(1, '#FCEBC6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm morning sun glow
    const sunX = Math.max(62, stageX - 135);
    const sunY = isPortrait ? 68 : 92;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 82);
    sunHalo.addColorStop(0, 'rgba(255, 240, 172, 0.75)');
    sunHalo.addColorStop(1, 'rgba(255, 240, 172, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 82, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#FFE994';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const [cx, cy, sc] of [
      [stageX - 42, isPortrait ? 72 : 98, 1.08],
      [stageX + 112, isPortrait ? 58 : 80, 0.88],
      [stageX - 180, isPortrait ? 105 : 132, 0.72],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14 * sc, 0, TAU);
      ctx.arc(cx - 12 * sc, cy + 4 * sc, 10 * sc, 0, TAU);
      ctx.arc(cx + 13 * sc, cy + 4 * sc, 10 * sc, 0, TAU);
      ctx.fill();
    }

    const roadTop = Math.round(stageY - 22);
    // Distant gentle hills
    ctx.fillStyle = '#CBE4BE';
    ctx.beginPath();
    ctx.ellipse(stageX - 130, roadTop - 8, 180, 52, 0, Math.PI, TAU);
    ctx.ellipse(stageX + 120, roadTop - 6, 210, 58, 0, Math.PI, TAU);
    ctx.fill();

    ctx.fillStyle = '#B5DCA4';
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
    ctx.strokeStyle = 'rgba(255,250,238,0.68)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(0, roadTop + 56);
    ctx.lineTo(w, roadTop + 56);
    ctx.stroke();
    ctx.setLineDash([]);

    const signX = stageX + (isPortrait ? 115 : 138);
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

  // =========================================================================
  // HANDCRAFTED STORYBOOK NURSERY ROOM (Layered Depth, Sunlit Warmth, Calm)
  // =========================================================================
  const stageSpan = isPortrait ? w : Math.max(300, visibleW);
  const isShortLandscape = !isPortrait && h <= 500;
  const isBathroom =
    propKind === 'wash_stand' ||
    propKind === 'toilet_potty' ||
    propKind === 'toilet_wash' ||
    propKind === 'dinner_handwash' ||
    propKind === 'dinner_rinse' ||
    propKind === 'bed_footbath' ||
    propKind === 'bed_wash_bum' ||
    propKind === 'bed_bath' ||
    propKind === 'bed_bath_hair' ||
    propKind === 'bed_blowdry';
  const floorY = Math.round(stageY - (isPortrait ? 6 : 10));
  const wainH = isPortrait ? Math.min(54, h * 0.08) : isShortLandscape ? 46 : Math.round(clamp(h * 0.145, 76, 122));
  const wainY = floorY - wainH;

  // 1. Warm Plaster / Linen Wall Backdrop
  const wall = ctx.createLinearGradient(0, 0, w * 0.72, floorY);
  if (isNightDim) {
    wall.addColorStop(0, '#1A2036');
    wall.addColorStop(0.55, '#222844');
    wall.addColorStop(1, '#181C30');
  } else if (isBathroom) {
    wall.addColorStop(0, '#FAF8F1');
    wall.addColorStop(0.58, '#F1ECE0');
    wall.addColorStop(1, '#E6DFCE');
  } else {
    wall.addColorStop(0, '#FFF9EE');
    wall.addColorStop(0.56, '#F7EBD8');
    wall.addColorStop(1, '#ECDAC0');
  }
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, floorY + 2);

  // Subtle hand-painted vertical linen wallpaper stripes (ultra low-contrast warmth)
  ctx.fillStyle = isNightDim ? 'rgba(255, 245, 224, 0.018)' : 'rgba(182, 138, 94, 0.032)';
  const stripeW = isPortrait ? 26 : 36;
  for (let sx = 0; sx < w; sx += stripeW * 2) {
    ctx.fillRect(sx, 0, stripeW, wainY);
  }

  // Soft room corner shading to create natural depth
  const cornerShade = ctx.createLinearGradient(0, 0, stageSpan * 0.16, 0);
  cornerShade.addColorStop(0, isNightDim ? 'rgba(8, 10, 22, 0.28)' : 'rgba(164, 124, 84, 0.10)');
  cornerShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = cornerShade;
  ctx.fillRect(0, 0, stageSpan * 0.2, floorY);

  // 2. Arched Storybook Window (Left-of-stage anchor)
  const wx = isPortrait
    ? clamp(w * 0.055, 16, 36)
    : isShortLandscape
    ? 22
    : clamp(stageSpan * 0.065, 28, 68);
  const wy = isPortrait
    ? clamp(h * 0.095, 58, 86)
    : isShortLandscape
    ? 52
    : clamp(h * 0.115, 76, 104);
  const ww = isPortrait
    ? clamp(w * 0.22, 76, 112)
    : isShortLandscape
    ? 86
    : clamp(stageSpan * 0.235, 126, 194);
  const wh = isPortrait
    ? clamp(wainY - wy - 14, 78, 134)
    : isShortLandscape
    ? clamp(wainY - wy - 10, 76, 118)
    : clamp((wainY - wy) * 0.84, 140, 232);
  const archR = ww * 0.5;

  // Ambient window sunlight / moonlight wash on wall
  if (isNightDim) {
    const moonWash = ctx.createRadialGradient(wx + ww * 0.5, wy + wh * 0.4, 12, wx + ww * 0.7, wy + wh * 0.6, Math.max(240, stageSpan * 0.48));
    moonWash.addColorStop(0, 'rgba(202, 218, 255, 0.14)');
    moonWash.addColorStop(1, 'rgba(24, 28, 48, 0)');
    ctx.fillStyle = moonWash;
    ctx.fillRect(0, 0, w, floorY);
  } else {
    const sunWash = ctx.createRadialGradient(wx + ww * 0.55, wy + wh * 0.3, 18, wx + ww * 0.9, wy + wh * 0.6, Math.max(280, stageSpan * 0.62));
    sunWash.addColorStop(0, 'rgba(255, 252, 236, 0.72)');
    sunWash.addColorStop(0.55, 'rgba(255, 245, 215, 0.22)');
    sunWash.addColorStop(1, 'rgba(255, 245, 215, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, w, floorY);
  }

  // Diagonal morning sunbeam shafts reaching softly toward Doudou Bunny
  if (!isNightDim) {
    ctx.save();
    const beam = ctx.createLinearGradient(wx + ww * 0.3, wy, wx + ww + stageSpan * 0.44, floorY + 60);
    beam.addColorStop(0, 'rgba(255, 252, 232, 0.28)');
    beam.addColorStop(0.65, 'rgba(255, 248, 216, 0.10)');
    beam.addColorStop(1, 'rgba(255, 246, 210, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.88, wy + archR * 0.45);
    ctx.lineTo(wx + ww + stageSpan * 0.48, floorY + 42);
    ctx.lineTo(wx + ww + stageSpan * 0.12, floorY + 70);
    ctx.lineTo(wx + 8, wy + wh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Soft linen pennant bunting garland draped calmly across upper wall (desktop & tablet landscape)
  if (!isPortrait && !isShortLandscape && stageSpan >= 460 && !isBathroom) {
    ctx.save();
    const bStartX = wx + ww + 18;
    const bEndX = Math.min(stageSpan - 26, stageX + stageSpan * 0.42);
    const bStartY = wy + 16;
    const bEndY = wy + 22;
    if (bEndX - bStartX > 150) {
      const sag = 30;
      ctx.strokeStyle = isNightDim ? 'rgba(218, 206, 192, 0.22)' : 'rgba(176, 146, 118, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bStartX, bStartY);
      ctx.quadraticCurveTo((bStartX + bEndX) * 0.5, Math.max(bStartY, bEndY) + sag, bEndX, bEndY);
      ctx.stroke();

      const flagColors = isNightDim
        ? ['#474C6B', '#5C4A62', '#3D5258', '#605446']
        : ['#F4D8C6', '#DCE9DC', '#F5E4B8', '#F2D0D8'];
      const flagCount = 6;
      for (let i = 0; i < flagCount; i += 1) {
        const u0 = (i + 0.18) / flagCount;
        const u1 = (i + 0.82) / flagCount;
        const um = (u0 + u1) * 0.5;
        const pt = (u: number) => {
          const inv = 1 - u;
          const ctrlX = (bStartX + bEndX) * 0.5;
          const ctrlY = Math.max(bStartY, bEndY) + sag;
          return {
            x: inv * inv * bStartX + 2 * inv * u * ctrlX + u * u * bEndX,
            y: inv * inv * bStartY + 2 * inv * u * ctrlY + u * u * bEndY,
          };
        };
        const p0 = pt(u0);
        const p1 = pt(u1);
        const pm = pt(um);
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.strokeStyle = isNightDim ? 'rgba(255,255,255,0.08)' : 'rgba(156, 122, 92, 0.18)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(pm.x, pm.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draw the Arched Window Frame, Sky, Curtains & Sill
  ctx.save();
  const drawArchPath = (inset = 0) => {
    const x0 = wx + inset;
    const y0 = wy + inset;
    const w0 = Math.max(10, ww - inset * 2);
    const h0 = Math.max(10, wh - inset * 2);
    const r0 = Math.min(w0 * 0.5, archR - inset);
    ctx.beginPath();
    ctx.moveTo(x0, y0 + h0);
    ctx.lineTo(x0, y0 + r0);
    ctx.arc(x0 + w0 * 0.5, y0 + r0, r0, Math.PI, 0, false);
    ctx.lineTo(x0 + w0, y0 + h0);
    ctx.closePath();
  };

  // Soft drop shadow behind window recess
  ctx.fillStyle = isNightDim ? 'rgba(6, 8, 18, 0.35)' : 'rgba(148, 108, 70, 0.14)';
  ctx.save();
  ctx.translate(3, 5);
  drawArchPath(-2);
  ctx.fill();
  ctx.restore();

  // Clip interior sky
  ctx.save();
  drawArchPath(4);
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  if (isNightDim) {
    skyGrad.addColorStop(0, '#1D294D');
    skyGrad.addColorStop(0.65, '#2A3966');
    skyGrad.addColorStop(1, '#334572');
  } else {
    skyGrad.addColorStop(0, '#CBE7F8');
    skyGrad.addColorStop(0.62, '#E8F5FC');
    skyGrad.addColorStop(1, '#FFF5DE');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(wx, wy, ww, wh);

  if (isNightDim) {
    // Glowing crescent moon & gentle stars
    ctx.fillStyle = 'rgba(252, 226, 147, 0.22)';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.34, wy + wh * 0.34, ww * 0.22, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#FCE293';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.34, wy + wh * 0.34, ww * 0.125, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#24325B';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.40, wy + wh * 0.31, ww * 0.105, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#FFF6C8';
    for (const [sx, sy, sr] of [
      [0.68, 0.25, 1.9],
      [0.58, 0.44, 1.4],
      [0.24, 0.58, 1.5],
      [0.74, 0.62, 1.7],
      [0.44, 0.68, 1.3],
    ]) {
      ctx.beginPath();
      ctx.arc(wx + ww * sx, wy + wh * sy, sr, 0, TAU);
      ctx.fill();
    }
    // Night silhouette hills
    ctx.fillStyle = '#24354F';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.3, wy + wh * 0.96, ww * 0.56, wh * 0.22, 0, Math.PI, TAU);
    ctx.ellipse(wx + ww * 0.78, wy + wh * 0.98, ww * 0.52, wh * 0.18, 0, Math.PI, TAU);
    ctx.fill();
  } else {
    // Morning sun & soft fluffy clouds
    ctx.fillStyle = 'rgba(255, 241, 180, 0.42)';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.33, wy + wh * 0.34, ww * 0.22, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFEFA8';
    ctx.beginPath();
    ctx.arc(wx + ww * 0.33, wy + wh * 0.34, ww * 0.13, 0, TAU);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    const clX = wx + ww * 0.66;
    const clY = wy + wh * 0.42;
    ctx.beginPath();
    ctx.arc(clX, clY, ww * 0.09, 0, TAU);
    ctx.arc(clX - ww * 0.08, clY + 3, ww * 0.065, 0, TAU);
    ctx.arc(clX + ww * 0.08, clY + 3, ww * 0.065, 0, TAU);
    ctx.fill();

    // Rolling sunlit garden hills
    ctx.fillStyle = '#CBE4BE';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.25, wy + wh * 0.95, ww * 0.62, wh * 0.25, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#AED7A1';
    ctx.beginPath();
    ctx.ellipse(wx + ww * 0.75, wy + wh * 0.97, ww * 0.58, wh * 0.21, 0, Math.PI, TAU);
    ctx.fill();
  }

  // Mullion grid inside window
  ctx.strokeStyle = isNightDim ? '#4E4345' : '#D2A87B';
  ctx.lineWidth = isPortrait ? 2.4 : 3.2;
  ctx.beginPath();
  ctx.moveTo(wx + ww * 0.5, wy + 2);
  ctx.lineTo(wx + ww * 0.5, wy + wh);
  ctx.moveTo(wx, wy + archR);
  ctx.lineTo(wx + ww, wy + archR);
  ctx.moveTo(wx, wy + archR + (wh - archR) * 0.52);
  ctx.lineTo(wx + ww, wy + archR + (wh - archR) * 0.52);
  ctx.stroke();

  // Soft Linen Tied-Back Curtains (inside top corners of arch)
  const curtainFill = isNightDim ? '#3F4666' : propKind === 'breakfast_table' ? '#F6E2C5' : '#F4DFD5';
  const curtainStroke = isNightDim ? '#2C314B' : '#D5B5A6';
  ctx.fillStyle = curtainFill;
  ctx.strokeStyle = curtainStroke;
  ctx.lineWidth = 1.2;
  // Left curtain drape
  ctx.beginPath();
  ctx.moveTo(wx, wy);
  ctx.lineTo(wx + ww * 0.32, wy);
  ctx.quadraticCurveTo(wx + ww * 0.22, wy + wh * 0.5, wx + ww * 0.08, wy + wh * 0.62);
  ctx.quadraticCurveTo(wx + ww * 0.16, wy + wh * 0.82, wx + ww * 0.14, wy + wh);
  ctx.lineTo(wx, wy + wh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right curtain drape
  ctx.beginPath();
  ctx.moveTo(wx + ww, wy);
  ctx.lineTo(wx + ww * 0.68, wy);
  ctx.quadraticCurveTo(wx + ww * 0.78, wy + wh * 0.5, wx + ww * 0.92, wy + wh * 0.62);
  ctx.quadraticCurveTo(wx + ww * 0.84, wy + wh * 0.82, wx + ww * 0.86, wy + wh);
  ctx.lineTo(wx + ww, wy + wh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore(); // end interior clip

  // Outer Warm Oak Arch Frame
  ctx.strokeStyle = isNightDim ? '#5A4A46' : '#C79968';
  ctx.lineWidth = isPortrait ? 4.2 : 5.6;
  drawArchPath(2);
  ctx.stroke();
  ctx.strokeStyle = isNightDim ? 'rgba(255,255,255,0.08)' : 'rgba(255,250,238,0.55)';
  ctx.lineWidth = 1.2;
  drawArchPath(4.5);
  ctx.stroke();

  // Wooden Window Sill
  ctx.fillStyle = isNightDim ? '#4E3F3B' : '#D8AC7C';
  ctx.strokeStyle = isNightDim ? '#362B28' : '#AD7F50';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(wx - 9, wy + wh - 2, ww + 18, isPortrait ? 9 : 11, 5);
  ctx.fill();
  ctx.stroke();

  // Potted botanical plant on window sill
  const potX = wx + ww - (isPortrait ? 20 : 28);
  const potY = wy + wh - 2;
  ctx.fillStyle = isNightDim ? '#8E5A46' : '#DF8C69';
  ctx.strokeStyle = isNightDim ? '#5E3B2E' : '#B56646';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(potX - 7, potY - 12);
  ctx.lineTo(potX + 7, potY - 12);
  ctx.lineTo(potX + 5.5, potY);
  ctx.lineTo(potX - 5.5, potY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isNightDim ? '#4D7349' : '#7AB86E';
  ctx.beginPath();
  ctx.ellipse(potX - 5, potY - 15, 5.5, 2.8, -0.55, 0, TAU);
  ctx.ellipse(potX + 5, potY - 15.5, 5.5, 2.8, 0.55, 0, TAU);
  ctx.ellipse(potX, potY - 19, 3.2, 5.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 3. Upper-Right Wall Decor (Balances the Arched Window — eliminates upper-right wall void!)
  const rightWallX = isPortrait
    ? w - clamp(w * 0.25, 86, 126)
    : stageX + clamp(stageSpan * 0.25, 118, 224);
  const rightDecorRoom = !isShortLandscape && (isPortrait ? w >= 340 : rightWallX + 58 < stageSpan);

  if (rightDecorRoom) {
    ctx.save();
    if (isBathroom) {
      // Round oak-framed bathroom mirror & subtle shine
      const mirX = rightWallX;
      const mirY = wy + wh * 0.44;
      const mirR = isPortrait ? 28 : clamp(stageSpan * 0.068, 36, 52);
      ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.22)' : 'rgba(130, 98, 66, 0.12)';
      ctx.beginPath();
      ctx.arc(mirX + 2, mirY + 4, mirR + 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = isNightDim ? '#33405E' : '#EBF6FA';
      ctx.strokeStyle = isNightDim ? '#614F47' : '#CCA072';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(mirX, mirY, mirR, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // Diagonal glass gleam
      ctx.save();
      ctx.beginPath();
      ctx.arc(mirX, mirY, mirR - 2.5, 0, TAU);
      ctx.clip();
      ctx.fillStyle = isNightDim ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.moveTo(mirX - mirR, mirY + mirR * 0.2);
      ctx.lineTo(mirX + mirR * 0.25, mirY - mirR);
      ctx.lineTo(mirX + mirR * 0.55, mirY - mirR);
      ctx.lineTo(mirX - mirR * 0.7, mirY + mirR * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (propKind === 'wakeup_bed' || isNightDim) {
      // Cozy bedside framed moon/star art + warm wall sconce lamp
      const artW = isPortrait ? 44 : 62;
      const artH = isPortrait ? 52 : 74;
      const artX = rightWallX - artW * 0.5;
      const artY = wy + (isPortrait ? 12 : 24);

      ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.25)' : 'rgba(138, 102, 66, 0.11)';
      ctx.beginPath();
      ctx.roundRect(artX + 2, artY + 3, artW, artH, 8);
      ctx.fill();

      ctx.fillStyle = isNightDim ? '#2B314D' : '#FFFDF7';
      ctx.strokeStyle = isNightDim ? '#5A4A43' : '#CFA274';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.roundRect(artX, artY, artW, artH, 8);
      ctx.fill();
      ctx.stroke();

      // Gentle storybook moon & cloud inside frame
      ctx.fillStyle = isNightDim ? '#354066' : '#F6ECE0';
      ctx.beginPath();
      ctx.roundRect(artX + 6, artY + 6, artW - 12, artH - 12, 4);
      ctx.fill();
      ctx.fillStyle = '#F7D278';
      ctx.beginPath();
      ctx.arc(artX + artW * 0.48, artY + artH * 0.42, artW * 0.17, 0, TAU);
      ctx.fill();
      ctx.fillStyle = isNightDim ? '#354066' : '#F6ECE0';
      ctx.beginPath();
      ctx.arc(artX + artW * 0.56, artY + artH * 0.38, artW * 0.14, 0, TAU);
      ctx.fill();

      // Warm wall sconce glow on night mode
      if (isNightDim && !isPortrait) {
        const lampX = rightWallX - artW * 0.9;
        const lampY = wy + wh * 0.72;
        const halo = ctx.createRadialGradient(lampX, lampY, 6, lampX, lampY, 96);
        halo.addColorStop(0, 'rgba(255, 214, 138, 0.34)');
        halo.addColorStop(0.5, 'rgba(255, 198, 110, 0.10)');
        halo.addColorStop(1, 'rgba(255, 198, 110, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lampX, lampY, 96, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#FFE4A8';
        ctx.beginPath();
        ctx.arc(lampX, lampY, 10, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#806453';
        ctx.beginPath();
        ctx.roundRect(lampX - 4, lampY + 9, 8, 9, 3);
        ctx.fill();
      }
    } else {
      // Handcrafted Floating Oak Wall Shelf + Pastel Storybooks + Framed Botanical Print
      const shelfW = isPortrait ? 70 : clamp(stageSpan * 0.175, 102, 146);
      const shelfX = rightWallX - shelfW * 0.5;
      const shelfY = wy + wh * (isPortrait ? 0.62 : 0.66);

      // Framed botanical/sunshine print sitting above-left of the shelf (landscape only)
      if (!isPortrait) {
        const pw = 54;
        const ph = 66;
        const px = shelfX + shelfW * 0.12;
        const py = shelfY - ph - 32;
        ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.22)' : 'rgba(138, 102, 66, 0.10)';
        ctx.beginPath();
        ctx.roundRect(px + 2, py + 3, pw, ph, 7);
        ctx.fill();
        ctx.fillStyle = '#FFFDF8';
        ctx.strokeStyle = '#CEA072';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F7EFE2';
        ctx.beginPath();
        ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 3.5);
        ctx.fill();
        // Minimalist golden sun + sage leaf motif
        ctx.fillStyle = '#F5CA68';
        ctx.beginPath();
        ctx.arc(px + pw * 0.52, py + ph * 0.36, 9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#9BC697';
        ctx.beginPath();
        ctx.ellipse(px + pw * 0.5, py + ph * 0.74, 15, 7, 0, Math.PI, TAU);
        ctx.fill();
      }

      // Shelf drop shadow
      ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.24)' : 'rgba(134, 96, 58, 0.13)';
      ctx.beginPath();
      ctx.roundRect(shelfX + 3, shelfY + 6, shelfW, 8, 4);
      ctx.fill();

      // Storybooks resting on the shelf
      const books = [
        { x: shelfX + 10, w: 10, h: 24, c: '#E8A89A' },
        { x: shelfX + 21, w: 9, h: 20, c: '#9AC6A5' },
        { x: shelfX + 31, w: 11, h: 26, c: '#F1CA78' },
      ];
      for (const b of books) {
        if (b.x + b.w > shelfX + shelfW - 24) continue;
        ctx.fillStyle = b.c;
        ctx.strokeStyle = 'rgba(110, 78, 52, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(b.x, shelfY - b.h, b.w, b.h, 2.5);
        ctx.fill();
        ctx.stroke();
      }

      // Small round wooden clock / ceramic cup ornament on right end of shelf
      const decX = shelfX + shelfW - 18;
      ctx.fillStyle = '#FFF7EA';
      ctx.strokeStyle = '#C9A07A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(decX, shelfY - 10, 9.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F2AEBC';
      ctx.beginPath();
      ctx.arc(decX, shelfY - 10, 3.2, 0, TAU);
      ctx.fill();

      // Oak shelf plank + brackets
      ctx.fillStyle = isNightDim ? '#564740' : '#D4A574';
      ctx.strokeStyle = isNightDim ? '#3E322D' : '#AE7E4E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(shelfX, shelfY, shelfW, 8.5, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isNightDim ? '#433630' : '#BA8B5B';
      ctx.fillRect(shelfX + 14, shelfY + 8.5, 5, 8);
      ctx.fillRect(shelfX + shelfW - 19, shelfY + 8.5, 5, 8);
    }
    ctx.restore();
  }

  // 4. Wainscoting / Bathroom Half-Tile + Architectural Chair Rail & Baseboard
  if (isBathroom) {
    ctx.fillStyle = isNightDim ? '#232D3F' : '#EDF4EE';
    ctx.fillRect(0, wainY, w, wainH);
    ctx.strokeStyle = isNightDim ? 'rgba(255,255,255,0.06)' : 'rgba(130, 168, 146, 0.22)';
    ctx.lineWidth = 1;
    const tileH = 22;
    const tileW = 44;
    for (let ty = wainY; ty < floorY; ty += tileH) {
      const row = Math.round((ty - wainY) / tileH);
      ctx.beginPath();
      ctx.moveTo(0, ty);
      ctx.lineTo(w, ty);
      ctx.stroke();
      const offset = row % 2 === 0 ? 0 : tileW * 0.5;
      for (let tx = offset; tx < w; tx += tileW) {
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, Math.min(floorY, ty + tileH));
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = isNightDim ? '#242940' : '#F3E5D0';
    ctx.fillRect(0, wainY, w, wainH);
    ctx.strokeStyle = isNightDim ? 'rgba(255, 255, 255, 0.055)' : 'rgba(155, 118, 82, 0.16)';
    ctx.lineWidth = 1.1;
    for (let x = 24; x < w; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, wainY + 5);
      ctx.lineTo(x, floorY - 10);
      ctx.stroke();
    }
  }

  // Chair-rail molding ledge with subtle shadow below
  ctx.fillStyle = isNightDim ? '#323854' : isBathroom ? '#DFECE2' : '#E7D1B5';
  ctx.fillRect(0, wainY - 2, w, 6);
  ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.22)' : 'rgba(134, 96, 58, 0.11)';
  ctx.fillRect(0, wainY + 4, w, 4);

  // Solid wooden baseboard
  const baseH = isPortrait ? 9 : 12;
  ctx.fillStyle = isNightDim ? '#2D324A' : '#E8D5BC';
  ctx.fillRect(0, floorY - baseH, w, baseH);
  ctx.strokeStyle = isNightDim ? 'rgba(255,255,255,0.06)' : 'rgba(150, 112, 74, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, floorY - baseH);
  ctx.lineTo(w, floorY - baseH);
  ctx.stroke();

  // 5. Warm Honey-Oak Plank Floor & Sunlight Pool
  const fl = ctx.createLinearGradient(0, floorY, 0, Math.max(h, floorY + 200));
  if (isNightDim) {
    fl.addColorStop(0, '#2E2936');
    fl.addColorStop(1, '#1E1B24');
  } else {
    fl.addColorStop(0, '#D7AD80');
    fl.addColorStop(0.55, '#CA9C6C');
    fl.addColorStop(1, '#BA8B5B');
  }
  ctx.fillStyle = fl;
  ctx.fillRect(0, floorY, w, Math.max(0, h - floorY));

  // Floor-wall ambient occlusion crease
  const ao = ctx.createLinearGradient(0, floorY, 0, floorY + 14);
  ao.addColorStop(0, isNightDim ? 'rgba(0,0,0,0.34)' : 'rgba(98, 64, 34, 0.18)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, floorY, w, 14);

  // Subtle plank seams & staggered vertical joints
  ctx.strokeStyle = isNightDim ? 'rgba(255, 255, 255, 0.04)' : 'rgba(120, 76, 38, 0.13)';
  ctx.lineWidth = 1;
  let plankRow = 0;
  for (let fy = floorY + 26; fy < h; fy += 30) {
    ctx.beginPath();
    ctx.moveTo(0, fy);
    ctx.lineTo(w, fy);
    ctx.stroke();
    const step = 156;
    const off = (plankRow % 2) * 74 + 42;
    for (let jx = off; jx < w; jx += step) {
      ctx.beginPath();
      ctx.moveTo(jx, fy - 30);
      ctx.lineTo(jx, fy);
      ctx.stroke();
    }
    plankRow += 1;
  }

  // Soft sunlit glow pool on oak floor
  if (!isNightDim) {
    const floorGlow = ctx.createRadialGradient(stageX - 40, floorY + 34, 16, stageX - 10, floorY + 46, Math.max(200, stageSpan * 0.42));
    floorGlow.addColorStop(0, 'rgba(255, 246, 214, 0.28)');
    floorGlow.addColorStop(1, 'rgba(255, 246, 214, 0)');
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, floorY, w, Math.max(0, h - floorY));
  }

  // 6. Quiet Midground Room Furniture (Landscape Desktop & Tablet only — never crowds mobile!)
  if (!isPortrait && !isShortLandscape && stageSpan >= 520) {
    const furnX = stageSpan - clamp(stageSpan * 0.14, 78, 128);
    if (furnX - stageX > 155) {
      ctx.save();
      if (propKind === 'dress_basket') {
        // Low wooden nursery wardrobe cubby with hanging pastel garment silhouette
        const cw = 84;
        const ch = 128;
        const cx = furnX - cw * 0.5;
        const cy = floorY - ch + 8;
        ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.22)' : 'rgba(104, 68, 36, 0.12)';
        ctx.beginPath();
        ctx.ellipse(furnX, floorY + 10, cw * 0.56, 8, 0, 0, TAU);
        ctx.fill();

        ctx.fillStyle = isNightDim ? '#3C3642' : '#EAD3B7';
        ctx.strokeStyle = isNightDim ? '#5A4F5E' : '#B98C5E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cw, ch, [14, 14, 4, 4]);
        ctx.fill();
        ctx.stroke();
        // Open hanging recess
        ctx.fillStyle = isNightDim ? '#2A2530' : '#DFC3A1';
        ctx.beginPath();
        ctx.roundRect(cx + 8, cy + 12, cw - 16, 72, 8);
        ctx.fill();
        // Hanging rail & two tiny muted outfits
        ctx.strokeStyle = '#9C734B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + 10, cy + 24);
        ctx.lineTo(cx + cw - 10, cy + 24);
        ctx.stroke();
        for (const [ox, col] of [
          [cx + 25, '#F2C57C'],
          [cx + 49, '#B2D5C0'],
        ] as const) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(ox - 9, cy + 29, 18, 30, 5);
          ctx.fill();
        }
        // Bottom drawer
        ctx.fillStyle = isNightDim ? '#473F4D' : '#F3E3CD';
        ctx.beginPath();
        ctx.roundRect(cx + 8, cy + 92, cw - 16, 26, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#BA8B5B';
        ctx.beginPath();
        ctx.arc(furnX, cy + 105, 3, 0, TAU);
        ctx.fill();
      } else if (propKind === 'shoes_entry') {
        // Entryway low oak shoe bench + wall coat hooks
        const bw = 96;
        const bh = 44;
        const bx = furnX - bw * 0.5;
        const by = floorY - bh + 8;
        ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.2)' : 'rgba(104, 68, 36, 0.12)';
        ctx.beginPath();
        ctx.ellipse(furnX, floorY + 10, bw * 0.52, 7, 0, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#DFBC92';
        ctx.strokeStyle = '#AE7E4E';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, 11, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(bx + 8, by + 11, 7, bh - 11);
        ctx.fillRect(bx + bw - 15, by + 11, 7, bh - 11);
        ctx.fillStyle = '#CCA275';
        ctx.fillRect(bx + 15, by + 29, bw - 30, 5);
      } else if (!isBathroom) {
        // Low Montessori Wooden Bookcase & Woven Basket + Mini Potted Plant
        const bw = 108;
        const bh = 84;
        const bx = furnX - bw * 0.5;
        const by = floorY - bh + 8;

        ctx.fillStyle = isNightDim ? 'rgba(0,0,0,0.22)' : 'rgba(104, 68, 36, 0.12)';
        ctx.beginPath();
        ctx.ellipse(furnX, floorY + 10, bw * 0.54, 8, 0, 0, TAU);
        ctx.fill();

        ctx.fillStyle = isNightDim ? '#3A3545' : '#E7CEB0';
        ctx.strokeStyle = isNightDim ? '#564E63' : '#B78A5D';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, [10, 10, 4, 4]);
        ctx.fill();
        ctx.stroke();

        // Cubby interior
        ctx.fillStyle = isNightDim ? '#292533' : '#D9BC99';
        ctx.beginPath();
        ctx.roundRect(bx + 8, by + 10, bw - 16, 30, 5);
        ctx.roundRect(bx + 8, by + 46, bw - 16, 28, 5);
        ctx.fill();

        // Top cubby pastel picture books
        for (const [ox, hBook, col] of [
          [12, 24, '#E8A598'],
          [22, 20, '#F2CE7C'],
          [32, 25, '#9DC7A9'],
          [43, 21, '#A5C7DE'],
          [53, 23, '#E8B8C8'],
        ] as const) {
          ctx.fillStyle = isNightDim ? 'rgba(220,210,235,0.24)' : col;
          ctx.beginPath();
          ctx.roundRect(bx + ox, by + 39 - hBook, 8, hBook, 2);
          ctx.fill();
        }
        // Bottom cubby woven storage basket
        ctx.fillStyle = isNightDim ? '#4E444D' : '#F4E7D5';
        ctx.strokeStyle = isNightDim ? '#6D606B' : '#C39C74';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(bx + 14, by + 52, bw - 28, 21, 5);
        ctx.fill();
        ctx.stroke();

        // Small ceramic pot with gentle leaves resting on top-right of bookcase
        const tpX = bx + bw - 22;
        const tpY = by;
        ctx.fillStyle = isNightDim ? '#6B5A52' : '#F7EFE2';
        ctx.strokeStyle = isNightDim ? '#4D413C' : '#C5A27B';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(tpX - 7, tpY - 12, 14, 12, [3, 3, 5, 5]);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isNightDim ? '#4B714A' : '#7EB874';
        ctx.beginPath();
        ctx.ellipse(tpX - 5, tpY - 15, 5.5, 2.6, -0.5, 0, TAU);
        ctx.ellipse(tpX + 5, tpY - 16, 5.5, 2.6, 0.5, 0, TAU);
        ctx.ellipse(tpX, tpY - 19, 3, 5, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 7. Hand-Woven Braided Nursery Rug (anchors Doudou Bunny in the room)
  const rugR = isPortrait
    ? Math.min(144, w * 0.38)
    : isShortLandscape
    ? Math.min(138, stageSpan * 0.34)
    : Math.min(204, stageSpan * 0.30);

  // Soft rug contact shadow
  ctx.fillStyle = isNightDim ? 'rgba(0, 0, 0, 0.28)' : 'rgba(104, 68, 34, 0.13)';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 15, rugR + 5, (rugR + 5) * SE + 3.5, 0, 0, TAU);
  ctx.fill();

  // Outer braided jute border
  ctx.fillStyle = isNightDim ? '#37344A' : '#DFC8AC';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 10, rugR, rugR * SE, 0, 0, TAU);
  ctx.fill();

  // Middle warm oatmeal ring
  ctx.fillStyle = isNightDim ? '#423E56' : '#EFE0CB';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 9.5, rugR - 9, (rugR - 9) * SE, 0, 0, TAU);
  ctx.fill();

  // Soft cream inner rug field
  ctx.fillStyle = isNightDim ? '#4A4660' : '#FFFBF3';
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 9, rugR - 18, (rugR - 18) * SE, 0, 0, TAU);
  ctx.fill();

  // Delicate stitched trim
  ctx.strokeStyle = isNightDim ? 'rgba(255, 238, 210, 0.16)' : 'rgba(182, 145, 108, 0.44)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.ellipse(stageX, stageY + 9.2, rugR - 13, (rugR - 13) * SE, 0, 0, TAU);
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
  } else if (kind === 'wash_stand' || kind === 'dinner_handwash' || kind === 'dinner_rinse') {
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
  } else if (kind === 'breakfast_table' || kind === 'dinner_table') {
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
  tNorm: number,
  coatId: BunnyCoatId = 'sakura'
) {
  const vPal = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
  const cPal = BUNNY_COATS[coatId] ?? SAKURA_COAT;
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

    ctx.fillStyle = cPal.fur;
    ctx.strokeStyle = cPal.rim;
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
      ctx.fillStyle = cPal.pink;
      ctx.beginPath();
      ctx.ellipse(0, -3.3, 1.1, 3.2, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = cPal.fur;
    ctx.strokeStyle = cPal.rim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(bx, by - 4.8, 7.2, 6.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = cPal.light;
    ctx.beginPath();
    ctx.ellipse(bx, by - 2.4, 5.4, 2.8, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = cPal.lid;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bx - 2.6, by - 4.8, 1.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + 2.6, by - 4.8, 1.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = cPal.nose;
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
    ctx.fillStyle = cPal.fur;
    ctx.strokeStyle = cPal.rim;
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
