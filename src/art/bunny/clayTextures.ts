import * as THREE from 'three';

export type ClayThemeId = 'storybook_oak' | 'cream_minimal' | 'pastel_dollhouse';

export interface ClayThemePalette {
  id: ClayThemeId;
  label: string;
  tagline: string;
  bgDay: string;
  bgNight: string;
  plinthTrim: number;
  plinthBase: number;
  wallColor: number;
  baseboardColor: number;
  floorWoodColors: [string, string, string, string];
  floorWoodSeam: string;
  bathTileBg: string;
  bathTileGrout: string;
  kitchenTileBg: string;
  entryTileBg: string;
  balconyTileBg: string;
  woodLight: number;
  woodMid: number;
  woodDark: number;
  sofaMain: number;
  sofaPillowA: number;
  sofaPillowB: number;
  masterDuvet: number;
  guestDuvet: number;
  rugStripes: [string, string, string];
  chairA: number;
  chairB: number;
  lampCone: number;
}

export const CLAY_THEMES: Record<ClayThemeId, ClayThemePalette> = {
  storybook_oak: {
    id: 'storybook_oak',
    label: '暖阳绘本软陶屋',
    tagline: '温润蜂蜜橡木、抹茶软沙发与彩色三角旗，治愈童趣感拉满（推荐）',
    bgDay: '#F7E7D2',
    bgNight: '#181E34',
    plinthTrim: 0xdfb282,
    plinthBase: 0xc08a58,
    wallColor: 0xfbf3e6,
    baseboardColor: 0xe3be92,
    floorWoodColors: ['#F0D1A6', '#EBC99B', '#F4D8B2', '#E5BF8E'],
    floorWoodSeam: 'rgba(150, 98, 52, 0.22)',
    bathTileBg: '#E4F4ED',
    bathTileGrout: 'rgba(130, 174, 156, 0.30)',
    kitchenTileBg: '#F4EDE2',
    entryTileBg: '#EFE2CE',
    balconyTileBg: '#E6D9C6',
    woodLight: 0xecc79b,
    woodMid: 0xd6a572,
    woodDark: 0xb5804f,
    sofaMain: 0x95d47e,
    sofaPillowA: 0xf7b8c6,
    sofaPillowB: 0xffe08a,
    masterDuvet: 0xf6b8c4,
    guestDuvet: 0xaed9be,
    rugStripes: ['#FFFBF3', '#F9C79B', '#FDE3B8'],
    chairA: 0xf6d57a,
    chairB: 0x89cde0,
    lampCone: 0xf59f63,
  },
  cream_minimal: {
    id: 'cream_minimal',
    label: '日式奶油微缩屋',
    tagline: '柔和白桦浅木与奶油布艺，通透安静、樱花粉豆豆兔最醒目',
    bgDay: '#F6F0E6',
    bgNight: '#191E30',
    plinthTrim: 0xe4d5c0,
    plinthBase: 0xc8b59c,
    wallColor: 0xfffcf7,
    baseboardColor: 0xe7d8c5,
    floorWoodColors: ['#F2E0C6', '#ECD7BA', '#F6E6CF', '#E7CFAF'],
    floorWoodSeam: 'rgba(156, 126, 92, 0.18)',
    bathTileBg: '#EAF3F6',
    bathTileGrout: 'rgba(142, 168, 184, 0.26)',
    kitchenTileBg: '#F6F2EC',
    entryTileBg: '#F1EAE0',
    balconyTileBg: '#EAE3D8',
    woodLight: 0xf0dfc6,
    woodMid: 0xdcc3a2,
    woodDark: 0xbfa382,
    sofaMain: 0xf6eee3,
    sofaPillowA: 0xeebbb2,
    sofaPillowB: 0xc5d8c8,
    masterDuvet: 0xebd3c6,
    guestDuvet: 0xd0ded5,
    rugStripes: ['#FFFEFA', '#EAD8C2', '#F5E8D6'],
    chairA: 0xebd0a8,
    chairB: 0xb9cfd8,
    lampCone: 0xe8b08a,
  },
  pastel_dollhouse: {
    id: 'pastel_dollhouse',
    label: '糖果柔彩娃娃屋',
    tagline: '轻快北欧马卡龙点缀，每个房间辨识度极高、小朋友一眼爱上',
    bgDay: '#F5EBF2',
    bgNight: '#1B1F38',
    plinthTrim: 0xe6be94,
    plinthBase: 0xc8996e,
    wallColor: 0xfffaf6,
    baseboardColor: 0xe8c9a8,
    floorWoodColors: ['#F3D8B4', '#EED0A8', '#F7E0C0', '#E8C69A'],
    floorWoodSeam: 'rgba(155, 108, 66, 0.19)',
    bathTileBg: '#DFF5F0',
    bathTileGrout: 'rgba(104, 174, 160, 0.28)',
    kitchenTileBg: '#EEF7F0',
    entryTileBg: '#F7E6CE',
    balconyTileBg: '#EBF0E1',
    woodLight: 0xf2cfa4,
    woodMid: 0xdfa976,
    woodDark: 0xc18858,
    sofaMain: 0x8fd694,
    sofaPillowA: 0xffb3c6,
    sofaPillowB: 0x9ad4f5,
    masterDuvet: 0xffb8cc,
    guestDuvet: 0x9fdcc5,
    rugStripes: ['#FFFDF8', '#FFB9C8', '#FFE49E'],
    chairA: 0xffd97d,
    chairB: 0x7ec8e3,
    lampCone: 0xff9d76,
  },
};

export const CLAY_THEME_LIST: ClayThemePalette[] = [
  CLAY_THEMES.storybook_oak,
  CLAY_THEMES.cream_minimal,
  CLAY_THEMES.pastel_dollhouse,
];

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createWoodFloorTexture(
  palette: ClayThemePalette,
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const rows = 8;
  const rowH = 512 / rows;
  const cols = palette.floorWoodColors;

  for (let r = 0; r < rows; r += 1) {
    const y = r * rowH;
    const offset = (r % 2) * 140 + ((r * 53) % 70);
    const segW = 256;
    for (let sx = -segW; sx < 512 + segW; sx += segW) {
      const x = sx + offset;
      const idx = Math.abs(r * 3 + Math.round(sx / segW)) % cols.length;
      ctx.fillStyle = cols[idx];
      ctx.fillRect(x, y, segW, rowH);

      // Soft warm woodgrain streaks
      ctx.fillStyle = 'rgba(180, 120, 62, 0.045)';
      ctx.fillRect(x + 8, y + rowH * 0.24, segW - 16, rowH * 0.14);
      ctx.fillRect(x + 18, y + rowH * 0.62, segW - 36, rowH * 0.11);

      // Plank seams
      ctx.strokeStyle = palette.floorWoodSeam;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, segW, rowH);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createTileTexture(
  bg: string,
  grout: string,
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle checkerboard warm luminance shift
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = grout;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createStripedRugTexture(stripes: [string, string, string]): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;

  // Transparent outside circle, crisp concentric playful clay stripes inside
  const rings: Array<[number, string]> = [
    [248, stripes[0]],
    [224, stripes[1]],
    [200, stripes[0]],
    [176, stripes[2]],
    [154, stripes[0]],
  ];
  for (const [r, col] of rings) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Delicate stitched trim ring
  ctx.strokeStyle = 'rgba(176, 134, 96, 0.26)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createGardenGrassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Warm sunlit storybook meadow base
  ctx.fillStyle = '#9CD47C';
  ctx.fillRect(0, 0, 512, 512);

  // Soft sunlit center lawn wash
  const glow = ctx.createRadialGradient(256, 256, 24, 256, 256, 260);
  glow.addColorStop(0, 'rgba(226, 246, 168, 0.42)');
  glow.addColorStop(0.6, 'rgba(182, 226, 128, 0.16)');
  glow.addColorStop(1, 'rgba(116, 174, 88, 0.18)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);

  // Soft pastel meadow mowing stripes (ultra subtle storybook craft feel)
  ctx.fillStyle = 'rgba(255, 252, 224, 0.06)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 32);
  }

  // Deterministic clover speckles & tiny wild daisy dots
  for (let i = 0; i < 120; i += 1) {
    const px = ((i * 79 + 31) % 488) + 12;
    const py = ((i * 137 + 53) % 488) + 12;
    const r = 3 + (i % 4) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(124, 184, 92, 0.34)' : 'rgba(218, 244, 162, 0.32)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 24; i += 1) {
    const px = ((i * 173 + 41) % 460) + 26;
    const py = ((i * 211 + 67) % 460) + 26;
    ctx.fillStyle = 'rgba(255, 252, 240, 0.65)';
    ctx.beginPath();
    ctx.arc(px, py, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(250, 212, 96, 0.75)';
    ctx.beginPath();
    ctx.arc(px, py, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createWindowSkyTexture(isNight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (isNight) {
    g.addColorStop(0, '#1C284D');
    g.addColorStop(0.65, '#2A3B6E');
    g.addColorStop(1, '#364A7E');
  } else {
    g.addColorStop(0, '#9DD8F8');
    g.addColorStop(0.58, '#CBEBFB');
    g.addColorStop(1, '#FFF6DA');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  if (isNight) {
    // Glowing crescent moon
    ctx.fillStyle = 'rgba(255, 230, 148, 0.26)';
    ctx.beginPath();
    ctx.arc(90, 82, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE699';
    ctx.beginPath();
    ctx.arc(90, 82, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#243360';
    ctx.beginPath();
    ctx.arc(102, 74, 21, 0, Math.PI * 2);
    ctx.fill();
    // Twinkling stars
    ctx.fillStyle = '#FFF9D6';
    for (const [sx, sy, sr] of [
      [172, 58, 5],
      [205, 108, 3.8],
      [148, 128, 3.2],
      [62, 148, 3.5],
      [188, 166, 4.2],
    ]) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dark hills silhouette
    ctx.fillStyle = '#253852';
    ctx.beginPath();
    ctx.ellipse(76, 252, 130, 56, 0, Math.PI, Math.PI * 2);
    ctx.ellipse(200, 258, 120, 48, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  } else {
    // Cheerful golden morning sun
    ctx.fillStyle = 'rgba(255, 236, 152, 0.45)';
    ctx.beginPath();
    ctx.arc(182, 72, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE07A';
    ctx.beginPath();
    ctx.arc(182, 72, 24, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy white clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (const [cx, cy, sc] of [
      [78, 76, 1.0],
      [146, 122, 0.72],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 20 * sc, 0, Math.PI * 2);
      ctx.arc(cx - 18 * sc, cy + 6 * sc, 15 * sc, 0, Math.PI * 2);
      ctx.arc(cx + 20 * sc, cy + 5 * sc, 16 * sc, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright soft green rolling hills (exact joyful storybook look!)
    ctx.fillStyle = '#A8DC89';
    ctx.beginPath();
    ctx.ellipse(78, 252, 134, 62, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#90CE72';
    ctx.beginPath();
    ctx.ellipse(196, 258, 124, 52, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWallClockTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  // Subtle hour ticks
  ctx.fillStyle = '#BBA590';
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46, i % 3 === 0 ? 3.5 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cute 8:00 morning clock hands
  ctx.strokeStyle = '#4A3A30';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 28);
  ctx.stroke();

  ctx.strokeStyle = '#E06E86';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(39, 79);
  ctx.stroke();

  ctx.fillStyle = '#4A3A30';
  ctx.beginPath();
  ctx.arc(64, 64, 5.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFramedArtTexture(kind: 'moon' | 'botanical'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = kind === 'moon' ? '#FBF3E6' : '#F3F7EE';
  ctx.fillRect(20, 20, 216, 216);

  if (kind === 'moon') {
    ctx.fillStyle = '#FAD470';
    ctx.beginPath();
    ctx.arc(118, 108, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FBF3E6';
    ctx.beginPath();
    ctx.arc(138, 96, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5B5C3';
    ctx.beginPath();
    ctx.arc(178, 76, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(106, 178, 22, 0, Math.PI * 2);
    ctx.arc(134, 172, 26, 0, Math.PI * 2);
    ctx.arc(162, 180, 20, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#FAD275';
    ctx.beginPath();
    ctx.arc(162, 86, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8CC884';
    ctx.beginPath();
    ctx.ellipse(94, 176, 44, 22, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6FAF6A';
    ctx.beginPath();
    ctx.ellipse(158, 184, 38, 18, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
