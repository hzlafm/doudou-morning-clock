import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  resolveBreakfastFoodKind,
  resolveBunnyStagePlan,
  resolveDaytimeDormantSceneMode,
} from '../../art/bunny/allDayMapping';
import {
  ALL_BASE_CLIP_IDS,
  ALL_MORNING_ACTION_IDS,
  BASE_CLIPS,
  MORNING_ACTIONS,
} from '../../art/bunny/clips';
import {
  BUNNY_COATS,
  DEFAULT_ELEV,
  DEG,
  ELEV,
  OUTFIT_PALETTES,
  solveSkeleton,
  withProjectionElev,
} from '../../art/bunny/rigEngine';
import {
  CLAY_FLOOR_REGIONS,
  CLAY_NAV_NODES,
  CLAY_ROOM_SPECS,
  CLAY_SOLID_OBSTACLES,
  GARDEN_BUNNY_START,
  GARDEN_GUEST_START,
  GARDEN_PLAY_BOUNDS,
  GARDEN_YARN_START,
  planClayHomePath,
  resolveClayRoomForStage,
  SCHOOL_HOMECOMING_GUEST_PATH,
  SCHOOL_HOMECOMING_TO_GARDEN_PATH,
  shouldStayInCurrentRoomOnBoard,
} from '../../art/bunny/homeClay3d';
import type { Pose, SpecialSceneMode } from '../../art/bunny/types';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  BUNNY_COAT_OPTIONS,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_MORNING_FLOW,
  DINNER_VARIANTS,
  GARDEN_GUESTS,
  OUTFIT_VARIANTS,
  VOICE_PACKS,
  WAKEUP_MUSIC_TRACK,
} from '../defaults';
import { FULL_SCRIPT_SHORT_AUDIO_KEYS } from '../../audio/voiceCatalog';
import { computeMorningEarnedStars } from '../sessionEngine';
import { normalizeProfile } from '../bundleValidation';
import type { SceneId } from '../types';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(CURRENT_DIR, '../../..');
const SCENES_DIR = path.join(ROOT_DIR, 'public/scenes');
const AUDIO_DIR = path.join(ROOT_DIR, 'public/audio');
const MUSIC_DIR = path.join(ROOT_DIR, 'public/music');

const SAMPLE_RATE_TABLES: Record<number, number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000],  // MPEG 2.5
};

function parseFirstMp3SampleRate(bytes: Uint8Array): number | null {
  let offset = 0;
  if (
    bytes.length >= 10 &&
    bytes[0] === 0x49 &&
    bytes[1] === 0x44 &&
    bytes[2] === 0x33
  ) {
    const size =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    offset = 10 + size;
  }
  const limit = Math.min(bytes.length - 4, offset + 4096);
  for (let i = offset; i <= limit; i += 1) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      const versionBits = (bytes[i + 1] >> 3) & 0x03;
      const layerBits = (bytes[i + 1] >> 1) & 0x03;
      const bitrateIdx = (bytes[i + 2] >> 4) & 0x0f;
      const sampleRateIdx = (bytes[i + 2] >> 2) & 0x03;
      const table = SAMPLE_RATE_TABLES[versionBits];
      if (table && layerBits === 1 && bitrateIdx > 0 && bitrateIdx < 15 && sampleRateIdx < 3) {
        return table[sampleRateIdx];
      }
    }
  }
  return null;
}

function assertFinitePose(pose: Pose, label: string): void {
  const sk = solveSkeleton(pose);
  const points = [
    sk.pelvis,
    sk.chest,
    sk.mid,
    sk.head,
    sk.tailBase,
    sk.tailTip,
    sk.legs.legFL.foot,
    sk.legs.legFR.foot,
    sk.legs.legBL.foot,
    sk.legs.legBR.foot,
  ];
  for (const pt of points) {
    expect(Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z), `${label} 骨架出现非有限数值`).toBe(
      true
    );
  }
}

// Guard against raw system emoji sneaking back into child-facing UI
const RAW_EMOJI_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

describe('实时三维立体乖乖兔舞台与质量守卫检查', () => {
  it('全部 16 组基础动作与 15 节 6 大早起专属动作完整定义且骨架求解零 NaN', () => {
    expect(ALL_BASE_CLIP_IDS).toHaveLength(16);
    expect(ALL_MORNING_ACTION_IDS).toHaveLength(15);

    for (const id of ALL_BASE_CLIP_IDS) {
      const clip = BASE_CLIPS[id];
      expect(clip, `缺少基础动作 ${id}`).toBeDefined();
      expect(clip.duration).toBeGreaterThan(0);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        assertFinitePose(clip.pose(t), `base:${id}@${t}`);
      }
    }

    for (const id of ALL_MORNING_ACTION_IDS) {
      const act = MORNING_ACTIONS[id];
      expect(act, `缺少早起专属动作 ${id}`).toBeDefined();
      expect(act.duration).toBeGreaterThan(0);
      for (const t of [0, 0.2, 0.5, 0.8, 1]) {
        assertFinitePose(act.pose(t, false), `morning:${id}@${t}`);
      }
    }

    // 3 coordinated daily outfits must each have distinct coordinated cap/shoe/backpack colors (not all yellow caps!)
    const capColors = new Set(OUTFIT_VARIANTS.map((v) => OUTFIT_PALETTES[v.id].capMid));
    const shoeColors = new Set(OUTFIT_VARIANTS.map((v) => OUTFIT_PALETTES[v.id].shoeUpper));
    const bagColors = new Set(OUTFIT_VARIANTS.map((v) => OUTFIT_PALETTES[v.id].bpBody));
    expect(capColors.size).toBe(3);
    expect(shoeColors.size).toBe(3);
    expect(bagColors.size).toBe(3);

    // 3 daily breakfasts map cleanly to 3 distinct bunny-held natural foods (carrot, apple, leaf)
    const foodKinds = new Set(BREAKFAST_VARIANTS.map((b) => resolveBreakfastFoodKind(b.id)));
    expect(foodKinds.size).toBe(3);

    // 4 selectable bunny coat palettes must all exist with distinct fur colors & safe normalization
    expect(BUNNY_COAT_OPTIONS).toHaveLength(4);
    const coatFurs = new Set(BUNNY_COAT_OPTIONS.map((c) => BUNNY_COATS[c.id].fur));
    expect(coatFurs.size).toBe(4);
    expect(normalizeProfile({ bunnyCoatId: 'caramel' }).bunnyCoatId).toBe('caramel');
    expect(normalizeProfile({}).bunnyCoatId).toBe('sakura');
  });

  it('全天候所有任务阶段、暂停态、看板发呆与休眠模式均映射到合法动作，且上厕所绝不催促跺脚', () => {
    const validMorning = new Set<string>(ALL_MORNING_ACTION_IDS);
    const validBase = new Set<string>(ALL_BASE_CLIP_IDS);
    const sceneIds: SceneId[] = [
      'bed_wakeup',
      'wardrobe_dress',
      'sink_wash',
      'toilet_sit',
      'table_breakfast',
      'door_shoes',
      'dinner_handwash',
      'table_dinner',
      'dinner_rinse',
      'bed_brush',
      'bed_footbath',
      'bed_wash_bum',
      'bed_bath',
      'bed_bath_hair',
      'bed_blowdry',
      'bed_lotion',
      'bed_story',
      'bed_pretend',
    ];

    for (const sceneId of sceneIds) {
      for (const stageIndex of [0, 1, 2]) {
        for (const isCelebrating of [false, true]) {
          for (const isLateDeparture of [false, true]) {
            const plan = resolveBunnyStagePlan({
              sceneId,
              stageIndex,
              isCelebrating,
              isLateDeparture,
              isDressed: true,
            });
            if (plan.mode === 'morning_action') {
              expect(validMorning.has(plan.morningActionId ?? '')).toBe(true);
            } else {
              expect(validBase.has(plan.baseClipId ?? '')).toBe(true);
            }
            if (
              sceneId === 'toilet_sit' ||
              sceneId === 'dinner_handwash' ||
              sceneId === 'table_dinner' ||
              sceneId === 'dinner_rinse' ||
              (sceneId !== 'bed_wakeup' && sceneId.startsWith('bed_'))
            ) {
              expect(plan.allowAlertThump, '上厕所、晚饭与晚间洗漱流程绝不允许催促跺脚提醒').toBe(false);
            }
          }
        }
      }
    }

    // On-time departure triggers yellow school bus arrival & boarding cinema;
    // Late departure has NO bus — Doudou bravely walks to school on foot!
    const onTimeDepart = resolveBunnyStagePlan({
      sceneId: 'door_shoes',
      stageIndex: 1,
      isCelebrating: true,
      isLateDeparture: false,
    });
    expect(onTimeDepart.morningActionId).toBe('shoes_2');
    expect(onTimeDepart.propKind).toBe('bus_cinema');

    const lateDepart = resolveBunnyStagePlan({
      sceneId: 'door_shoes',
      stageIndex: 1,
      isCelebrating: true,
      isLateDeparture: true,
    });
    expect(lateDepart.propKind).toBe('walk_to_school');
    expect(lateDepart.targetVest).toBe(true);
    expect(lateDepart.targetHat).toBe(true);

    // Toilet sitting uses calm potty loading pose; completion switches to soapy handwash
    const toiletSit = resolveBunnyStagePlan({ sceneId: 'toilet_sit', stageIndex: 0, isCelebrating: false });
    expect(toiletSit.morningActionId).toBe('toilet_0');
    expect(toiletSit.propKind).toBe('toilet_potty');
    const toiletWash = resolveBunnyStagePlan({ sceneId: 'toilet_sit', stageIndex: 1, isCelebrating: true });
    expect(toiletWash.morningActionId).toBe('toilet_1');
    expect(toiletWash.propKind).toBe('toilet_wash');

    // Parent pause & board >10s idle map to gentle loading pose
    expect(resolveBunnyStagePlan({ sceneId: 'wardrobe_dress', isPaused: true }).baseClipId).toBe('loading');
    expect(resolveBunnyStagePlan({ specialMode: 'board_waiting', isBoardIdle: true }).baseClipId).toBe('loading');

    const specialModes: SpecialSceneMode[] = [
      'wake_ready',
      'board_waiting',
      'bus_depart_ontime',
      'home_rest_late',
      'daytime_school_dormant',
      'afternoon_story',
      'night_sleep',
    ];
    for (const specialMode of specialModes) {
      const plan = resolveBunnyStagePlan({ specialMode });
      if (plan.mode === 'morning_action') {
        expect(validMorning.has(plan.morningActionId ?? '')).toBe(true);
      } else {
        expect(validBase.has(plan.baseClipId ?? '')).toBe(true);
      }
    }
  });

  it('已彻底替换为实时双画布纯矢量三维舞台并清理旧版静态场景图残留，且全界面不含原生 Emoji', () => {
    const guardedFiles = [
      'src/App.tsx',
      'src/components/SoftIcons.tsx',
      'src/components/TaskBoardRow.tsx',
      'src/components/OnboardingModal.tsx',
      'src/components/ParentAdminModal.tsx',
      'src/core/defaults.ts',
    ];
    for (const rel of guardedFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      expect(
        RAW_EMOJI_REGEX.test(content),
        `检测到系统原生 Emoji 字符，请改用 SoftIcons.tsx 中的统一定制柔和图标：${rel}`
      ).toBe(false);
    }

    expect(
      fs.existsSync(SCENES_DIR),
      '旧版静态场景图目录 public/scenes 必须已清理，避免无用 WebP 挤占离线缓存体积'
    ).toBe(false);
    expect(
      fs.existsSync(path.join(ROOT_DIR, 'src/art/sceneManifest.ts')),
      '旧版静态场景清单 src/art/sceneManifest.ts 必须已移除，不保留双轨并存'
    ).toBe(false);

    const sceneComponent = fs.readFileSync(
      path.join(ROOT_DIR, 'src/art/DoudouBunnyScene.tsx'),
      'utf8'
    );
    expect(sceneComponent).toContain('<canvas');
    expect(sceneComponent).toContain('bunny-stage-overlay');
    expect(sceneComponent).toContain('createStarlightFxController');
    expect(sceneComponent).toContain('applyInRoomStarlightReaction');
    expect(
      sceneComponent,
      '3D 立体小家内禁止让乖乖兔飞出房子跨屏拍右侧卡片，请统一使用暖星传信 + 屋内分级回应'
    ).not.toContain('PAW_REACH');
    expect(
      sceneComponent,
      '3D 立体小家内禁止把乖乖兔拉到前景画布拍按钮，请保留在 3D 房间内回应'
    ).not.toContain('drawBunnyOnOverlay');
    expect(sceneComponent).not.toContain('<img');
    expect(sceneComponent).not.toContain('<svg');

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(cssCode, '背景场景不应保留旧版晃动动画 plushAmbientBreathe').not.toContain(
      'plushAmbientBreathe'
    );
    expect(cssCode, '前景拍拍画布必须设置为 pointer-events: none 避免阻挡按钮点击').toMatch(
      /\.bunny-stage-overlay\s*\{[^}]*pointer-events:\s*none/s
    );
    expect(cssCode, '前景拍拍画布不得被包在 z-index: 0 堆叠上下文内，必须高于右侧毛玻璃岛').toMatch(
      /\.bunny-stage-overlay\s*\{[^}]*z-index:\s*5/s
    );
    expect(cssCode, '禁止把双画布包在带 z-index: 0 的父容器 bunny-stage-root 中，以免遮挡拍按钮层').not.toContain(
      '.bunny-stage-root'
    );
    expect(cssCode, '立体软陶小家背景画布必须开启 pointer-events: auto 与 touch-action: none 支持自由拖动旋转与双指缩放').toMatch(
      /\.bunny-stage-bg\s*\{[^}]*pointer-events:\s*auto[^}]*touch-action:\s*none/s
    );
    expect(
      fs.existsSync(path.join(ROOT_DIR, 'public/home-3d-demo.html')),
      '已正式合入主舞台后，临时演示页 public/home-3d-demo.html 应已清理，避免无用文件占用离线缓存'
    ).toBe(false);
  });

  it('立体软陶小家（主卧+主卫）房间镜头映射完整、自由俯仰投影自动复原且保留原版乖乖兔融合', () => {
    expect(resolveClayRoomForStage({ propKind: 'wakeup_bed', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bed_wake'
    );
    expect(resolveClayRoomForStage({ propKind: 'dress_basket', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bed_dress'
    );
    expect(resolveClayRoomForStage({ propKind: 'wash_stand', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_wash'
    );
    expect(resolveClayRoomForStage({ propKind: 'toilet_potty', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_toilet'
    );
    expect(resolveClayRoomForStage({ propKind: 'breakfast_table', isNightDim: false, isRewardPlay: false })).toBe(
      'dining_breakfast'
    );
    expect(resolveClayRoomForStage({ propKind: 'dinner_handwash', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_wash'
    );
    expect(resolveClayRoomForStage({ propKind: 'dinner_table', isNightDim: false, isRewardPlay: false })).toBe(
      'dining_breakfast'
    );
    expect(resolveClayRoomForStage({ propKind: 'dinner_rinse', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_wash'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_footbath', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_wash'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_blowdry', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_wash'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_wash_bum', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_shower'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_bath', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_shower'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_bath_hair', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bath_shower'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_lotion', isNightDim: false, isRewardPlay: false })).toBe(
      'master_bed_wake'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_story', isNightDim: true, isRewardPlay: false })).toBe(
      'master_bed_wake'
    );
    expect(resolveClayRoomForStage({ propKind: 'bed_pretend', isNightDim: true, isRewardPlay: false })).toBe(
      'master_bed_wake'
    );
    expect(resolveClayRoomForStage({ propKind: 'shoes_entry', isNightDim: false, isRewardPlay: false })).toBe(
      'entry_shoes'
    );
    expect(resolveClayRoomForStage({ propKind: 'bus_cinema', isNightDim: false, isRewardPlay: false })).toBe(
      'outdoor_bus'
    );
    expect(resolveClayRoomForStage({ propKind: 'walk_to_school', isNightDim: false, isRewardPlay: false })).toBe(
      'outdoor_bus'
    );
    expect(
      resolveClayRoomForStage({ propKind: 'none', isNightDim: false, isRewardPlay: false, specialMode: 'board_waiting' })
    ).toBe('overview');
    expect(
      resolveClayRoomForStage({ propKind: 'wakeup_bed', isNightDim: true, isRewardPlay: false, specialMode: 'night_sleep' })
    ).toBe('overview');
    expect(resolveClayRoomForStage({ propKind: 'none', isNightDim: false, isRewardPlay: true })).toBe(
      'garden_reward'
    );

    // Outdoor Courtyard Garden playable lawn bounds & starting positions must stay strictly inside fence!
    expect(GARDEN_PLAY_BOUNDS.maxX - GARDEN_PLAY_BOUNDS.minX).toBeGreaterThanOrEqual(3.5);
    expect(GARDEN_PLAY_BOUNDS.maxZ - GARDEN_PLAY_BOUNDS.minZ).toBeGreaterThanOrEqual(3.2);
    for (const [label, pt] of [
      ['乖乖兔', GARDEN_BUNNY_START],
      ['做客小伙伴', GARDEN_GUEST_START],
      ['毛线球', GARDEN_YARN_START],
    ] as const) {
      expect(pt[0], `${label} 初始位置必须落在花园安全围栏内`).toBeGreaterThan(GARDEN_PLAY_BOUNDS.minX + 0.3);
      expect(pt[0], `${label} 初始位置必须落在花园安全围栏内`).toBeLessThan(GARDEN_PLAY_BOUNDS.maxX - 0.3);
      expect(pt[1], `${label} 初始位置必须落在花园安全围栏内`).toBeGreaterThan(GARDEN_PLAY_BOUNDS.minZ + 0.3);
      expect(pt[1], `${label} 初始位置必须落在花园安全围栏内`).toBeLessThan(GARDEN_PLAY_BOUNDS.maxZ - 0.3);
    }

    // All 7 forest kindergarten guest friends must be defined with distinct ids & labels
    expect(GARDEN_GUESTS).toHaveLength(7);
    expect(new Set(GARDEN_GUESTS.map((g) => g.id)).size).toBe(7);
    expect(new Set(GARDEN_GUESTS.map((g) => g.label)).size).toBe(7);

    // Every mapped room spec must have valid finite camera & bunny world coordinates
    for (const spec of Object.values(CLAY_ROOM_SPECS)) {
      for (const n of [...spec.target, ...spec.camSpherical, ...spec.bunnyPos, spec.bunnyWorldYaw]) {
        expect(Number.isFinite(n)).toBe(true);
      }
    }

    // Dynamic elevation wrapper for 360° orbit lockstep must always restore default 22° elevation
    let insideElev = 0;
    withProjectionElev(42 * DEG, () => {
      insideElev = ELEV;
    });
    expect(Math.abs(insideElev - 42 * DEG)).toBeLessThan(1e-6);
    expect(Math.abs(ELEV - DEFAULT_ELEV)).toBeLessThan(1e-6);

    // Doorway-respecting room-to-room hopping pathfinder guard (zero teleporting, zero wall-cutting!)
    expect(CLAY_NAV_NODES.length).toBeGreaterThanOrEqual(16);
    const roomSpecs = Object.values(CLAY_ROOM_SPECS);
    for (const fromSpec of roomSpecs) {
      for (const toSpec of roomSpecs) {
        const fromXZ: [number, number] = [fromSpec.bunnyPos[0], fromSpec.bunnyPos[2]];
        const toXZ: [number, number] = [toSpec.bunnyPos[0], toSpec.bunnyPos[2]];
        const pts = planClayHomePath(fromXZ, toXZ);
        expect(pts.length, `${fromSpec.id} -> ${toSpec.id} 寻路结果不能为空`).toBeGreaterThanOrEqual(1);
        for (const [px, pz] of pts) {
          expect(Number.isFinite(px) && Number.isFinite(pz)).toBe(true);
        }
        const last = pts[pts.length - 1];
        expect(Math.hypot(last[0] - toXZ[0], last[1] - toXZ[1])).toBeLessThan(1e-4);
      }
    }

    // Master Bed -> Living Room MUST route via central corridor (not diagonally through Guest Bed / Sofa!)
    const bedToLiving = planClayHomePath(
      [CLAY_ROOM_SPECS.master_bed_wake.bunnyPos[0], CLAY_ROOM_SPECS.master_bed_wake.bunnyPos[2]],
      [CLAY_ROOM_SPECS.overview.bunnyPos[0], CLAY_ROOM_SPECS.overview.bunnyPos[2]]
    );
    expect(bedToLiving.length).toBeGreaterThanOrEqual(5);
    expect(
      bedToLiving.some(([x, z]) => x > -0.5 && x < 0.3 && z > -1.2 && z < 0.4),
      '从主卧到客厅必须沿中央走廊蹦跳经过，不得直接穿墙'
    ).toBe(true);

    // Entryway -> Outdoor Bus MUST pass through the front door opening (x ≈ -4.96)
    const entryToBus = planClayHomePath(
      [CLAY_ROOM_SPECS.entry_shoes.bunnyPos[0], CLAY_ROOM_SPECS.entry_shoes.bunnyPos[2]],
      [CLAY_ROOM_SPECS.outdoor_bus.bunnyPos[0], CLAY_ROOM_SPECS.outdoor_bus.bunnyPos[2]]
    );
    expect(
      entryToBus.some(([x, z]) => Math.abs(x - -4.96) < 0.25 && z > 3.4 && z < 4.4),
      '从玄关出门坐校车必须经过入户大门门洞'
    ).toBe(true);

    // Living Room -> Outdoor Garden MUST route cleanly through front door & wooden garden gate (zero wall clipping!)
    const livingToGarden = planClayHomePath(
      [CLAY_ROOM_SPECS.living_reward.bunnyPos[0], CLAY_ROOM_SPECS.living_reward.bunnyPos[2]],
      [CLAY_ROOM_SPECS.garden_reward.bunnyPos[0], CLAY_ROOM_SPECS.garden_reward.bunnyPos[2]]
    );
    expect(
      livingToGarden.some(([x, z]) => Math.abs(x - -4.96) < 0.25 && z > 3.4 && z < 4.4),
      '从客厅跑去小花园玩毛线球必须先推开入户大门出门'
    ).toBe(true);
    expect(
      livingToGarden.some(([x, z]) => Math.abs(x - -5.98) < 0.25 && Math.abs(z - 2.02) < 0.25),
      '从家门口进花园必须经过白色围栏上的花园木拱门'
    ).toBe(true);

    // Non-overlapping floor partition guard: zero coplanar floor overlaps -> zero floor Z-fighting!
    expect(CLAY_FLOOR_REGIONS.length).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < CLAY_FLOOR_REGIONS.length; i += 1) {
      const a = CLAY_FLOOR_REGIONS[i];
      expect(a.x1).toBeGreaterThan(a.x0);
      expect(a.z1).toBeGreaterThan(a.z0);
      for (let j = i + 1; j < CLAY_FLOOR_REGIONS.length; j += 1) {
        const b = CLAY_FLOOR_REGIONS[j];
        const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const overlapZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
        expect(
          overlapX > 1e-4 && overlapZ > 1e-4,
          `地板区域 ${a.id} 与 ${b.id} 存在共面重叠，会导致画面闪烁，请拆分为严格不重叠的分区`
        ).toBe(false);
      }
    }

    // Mechanical collision & clearance guard across ALL room spots, nav edges, and outdoor departure paths!
    // Prevents any future prop, wall, door, sign, or bus placement from re-introducing clipping.
    const distPointToBox = (
      px: number,
      pz: number,
      box: { x0: number; x1: number; z0: number; z1: number }
    ) => {
      const dx = Math.max(box.x0 - px, 0, px - box.x1);
      const dz = Math.max(box.z0 - pz, 0, pz - box.z1);
      return Math.hypot(dx, dz);
    };

    expect(CLAY_SOLID_OBSTACLES.length).toBeGreaterThanOrEqual(18);
    for (const spec of roomSpecs) {
      const [bx, , bz] = spec.bunnyPos;
      for (const obs of CLAY_SOLID_OBSTACLES) {
        const clearance = distPointToBox(bx, bz, obs);
        expect(
          clearance,
          `房间站位 ${spec.id} (${bx}, ${bz}) 与障碍物 ${obs.id} 净空仅 ${clearance.toFixed(2)}m（须 >= 0.25m），容易穿模！请调整站位或挪开障碍物`
        ).toBeGreaterThanOrEqual(0.25);
      }
    }

    const navMap = new Map(CLAY_NAV_NODES.map((n) => [n.id, n]));
    for (const a of CLAY_NAV_NODES) {
      for (const nbId of a.neighbors) {
        const b = navMap.get(nbId);
        expect(b, `导航节点 ${a.id} 引用了不存在的邻居 ${nbId}`).toBeDefined();
        if (!b || a.id > b.id) continue;
        for (const obs of CLAY_SOLID_OBSTACLES) {
          let minD = Infinity;
          for (let s = 0; s <= 20; s += 1) {
            const u = s / 20;
            const px = a.x + (b.x - a.x) * u;
            const pz = a.z + (b.z - a.z) * u;
            minD = Math.min(minD, distPointToBox(px, pz, obs));
          }
          expect(
            minD,
            `移动路径 ${a.id} -> ${b.id} 与障碍物 ${obs.id} 最近净空仅 ${minD.toFixed(2)}m（须 >= 0.22m），走动时会穿模！`
          ).toBeGreaterThanOrEqual(0.22);
        }
      }
    }

    // Outdoor sidewalk lanes (bus boarding walk, late walk-to-school & after-school homecoming together!)
    // must strictly clear door, sign, parked bus & garden bench!
    const outdoorSegments: Array<[string, readonly [number, number], readonly [number, number]]> = [
      ['准点走向校车侧门', [-5.62, 4.36], [-6.99, 4.36]],
      ['迟到步行去幼儿园', [-5.62, 4.36], [-11.45, 4.36]],
    ];
    for (let i = 0; i < SCHOOL_HOMECOMING_TO_GARDEN_PATH.length - 1; i += 1) {
      outdoorSegments.push([
        `放学回家进花园(乖乖兔第${i + 1}段)`,
        SCHOOL_HOMECOMING_TO_GARDEN_PATH[i],
        SCHOOL_HOMECOMING_TO_GARDEN_PATH[i + 1],
      ]);
    }
    for (let i = 0; i < SCHOOL_HOMECOMING_GUEST_PATH.length - 1; i += 1) {
      outdoorSegments.push([
        `放学回家进花园(小伙伴第${i + 1}段)`,
        SCHOOL_HOMECOMING_GUEST_PATH[i],
        SCHOOL_HOMECOMING_GUEST_PATH[i + 1],
      ]);
    }
    for (const [label, p0, p1] of outdoorSegments) {
      for (const obsId of ['open_front_door', 'bus_stop_sign', 'school_bus_parked', 'garden_bench']) {
        const obs = CLAY_SOLID_OBSTACLES.find((o) => o.id === obsId)!;
        let minD = Infinity;
        for (let s = 0; s <= 24; s += 1) {
          const u = s / 24;
          const px = p0[0] + (p1[0] - p0[0]) * u;
          const pz = p0[1] + (p1[1] - p0[1]) * u;
          minD = Math.min(minD, distPointToBox(px, pz, obs));
        }
        expect(
          minD,
          `室外路线「${label}」与 ${obsId} 最近净空仅 ${minD.toFixed(2)}m（须 >= 0.30m），会穿模！`
        ).toBeGreaterThanOrEqual(0.30);
      }
    }

    // Away-at-school dormant screen must hide Doudou inside the home; coming home for afternoon story,
    // finishing garden playtime, or listening to rehearsal story MUST keep her visible resting at home!
    expect(resolveBunnyStagePlan({ specialMode: 'daytime_school_dormant' }).hideBunnyInHome).toBe(true);
    expect(resolveBunnyStagePlan({ specialMode: 'afternoon_story' }).hideBunnyInHome).not.toBe(true);
    expect(resolveBunnyStagePlan({ specialMode: 'home_rest_late' }).hideBunnyInHome).not.toBe(true);
    expect(resolveBunnyStagePlan({ specialMode: 'board_waiting' }).hideBunnyInHome).not.toBe(true);

    expect(
      resolveDaytimeDormantSceneMode({
        isDinnerRehearsalActive: false,
        wasAbortedByParent: false,
        dinnerCompletedToday: false,
        isPlayingCurrentStory: false,
        hasReturnedHomeFromSchool: false,
      })
    ).toBe('daytime_school_dormant');
    expect(
      resolveDaytimeDormantSceneMode({
        isDinnerRehearsalActive: false,
        wasAbortedByParent: false,
        dinnerCompletedToday: false,
        isPlayingCurrentStory: false,
        hasReturnedHomeFromSchool: true,
      })
    ).toBe('home_rest_late');
    expect(
      resolveDaytimeDormantSceneMode({
        isDinnerRehearsalActive: false,
        wasAbortedByParent: false,
        dinnerCompletedToday: false,
        isPlayingCurrentStory: true,
        hasReturnedHomeFromSchool: false,
      })
    ).toBe('home_rest_late');

    // School bus must ONLY be visible when arriving to pick up Doudou on time (never idling outside!)
    // and its wheel geometry must be pre-aligned on X so rolling on Z never twists wheels sideways,
    // and Doudou must appear waving goodbye in the bus window after boarding!
    const homeClayCode = fs.readFileSync(path.join(ROOT_DIR, 'src/art/bunny/homeClay3d.ts'), 'utf8');
    expect(
      homeClayCode,
      '校车只能在准点出发阶段开来接乖乖兔（busGroup.visible = propKind === \'bus_cinema\'），平时禁止停在门口！'
    ).toContain("busGroup.visible = propKind === 'bus_cinema'");
    expect(
      homeClayCode,
      '校车车轮几何体必须先做 tireGeo.rotateX(Math.PI * 0.5)，避免绕 Z 轴滚动时因欧拉角顺序发生斜向扭转'
    ).toContain('tireGeo.rotateX(Math.PI * 0.5)');
    expect(
      homeClayCode,
      '乖乖兔登上校车后必须在车窗中露脸挥手再见并随校车开走'
    ).toContain('busWindowBunnyMesh');
    expect(homeClayCode).toContain('showBunnyInBusWindow');
    expect(
      homeClayCode,
      '校车挥手车窗必须放在车身中部（x=-0.26），严禁与右侧车门（x=+0.58）重叠穿模'
    ).toContain('busWindowBunnyMesh.position.set(-0.26,');

    // Bunny must dine seated on her own baby dining chair at the family table (never on the floor),
    // and dinner must support 3 rotating home-cooked soft-clay sets with rising steam.
    expect(DINNER_VARIANTS).toHaveLength(3);
    expect(new Set(DINNER_VARIANTS.map((v) => v.id)).size).toBe(3);
    expect(new Set(DINNER_VARIANTS.map((v) => v.label)).size).toBe(3);
    expect(
      homeClayCode,
      '餐厅必须为乖乖兔配备专属宝宝餐椅并抬高坐姿上桌吃饭（禁止坐在地板上吃）'
    ).toContain('bunnyDiningChair');
    expect(homeClayCode).toContain('diningChairLift');
    expect(homeClayCode).toContain('dnSetPumpkin');
    expect(homeClayCode).toContain('dnSetTomatoEgg');
    expect(homeClayCode).toContain('dnSetStew');
    expect(homeClayCode).toContain('dinnerSteamGroup');
    // Bedtime soft-clay props & dedicated shower camera must exist
    expect(homeClayCode).toContain('master_bath_shower');
    expect(homeClayCode).toContain('footbathGroup');
    expect(homeClayCode).toContain('washBumGroup');
    expect(homeClayCode).toContain('bathtubGroup');
    expect(homeClayCode).toContain('rubberDuck');
    expect(homeClayCode).toContain('shampooCapGroup');
    expect(homeClayCode).toContain('blowdryGroup');
    expect(homeClayCode).toContain('lotionGroup');
    expect(homeClayCode).toContain('storybookGroup');
    expect(homeClayCode).toContain('pretendBearGroup');
    expect(
      homeClayCode,
      '3D 立体小家必须提供真实的 3D 暖星回应点光源与地面光环，承接按钮传来的星光信号'
    ).toContain('triggerReactionGlow');
    expect(homeClayCode).toContain('reactionPointLight');
    expect(homeClayCode).toContain('reactionHaloMesh');

    // Between morning tasks on board_waiting, camera zooms out to full house while Doudou stays right
    // where she just finished (only goes to living room rug for daytime rest / afternoon play).
    expect(shouldStayInCurrentRoomOnBoard('board_waiting')).toBe(true);
    expect(shouldStayInCurrentRoomOnBoard('daytime_school_dormant')).toBe(false);
    expect(shouldStayInCurrentRoomOnBoard('afternoon_story')).toBe(false);
    expect(shouldStayInCurrentRoomOnBoard('home_rest_late')).toBe(false);
    expect(shouldStayInCurrentRoomOnBoard('night_sleep')).toBe(false);
  });

  it('守卫回归：家长后台精简为 4 标签 + 顶栏彩排，无重复音色/录音/拍照/自定义事件/备份残留，引导缩为 3 步', () => {
    const adminCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/ParentAdminModal.tsx'),
      'utf8'
    );
    const onboardCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/OnboardingModal.tsx'),
      'utf8'
    );

    // 4 clean tabs + direct rehearsal shortcut, single voice-pack picker
    expect(adminCode).toContain("type AdminTab = 'morning' | 'schedule' | 'wishes' | 'companion'");
    expect(adminCode).toContain('试跑彩排');
    expect((adminCode.match(/VOICE_PACKS\.map\(/g) ?? []).length, '家长后台只允许保留一处音色选择区').toBe(1);
    expect(adminCode, '家长后台不再保留保底时长输入框').not.toContain('保底');
    expect(adminCode, '家长后台不再保留实拍对照图上传').not.toContain('referencePhotoDataUrl');
    expect(adminCode, '家长后台不再保留爸妈录音按钮').not.toContain('useVoiceRecorder');
    expect(adminCode, '家长后台不再保留导入导出备份').not.toContain('exportBackupPayload');
    expect(adminCode, '家长后台不再展示不准确的浏览器空间占用').not.toContain('estimateStorageUsageKb');
    expect(adminCode, '后台手动增减星星必须走 adjustStarLedger 保持可用星与累计星一致').toContain(
      'adjustStarLedger('
    );
    expect(
      adminCode,
      '点击试跑彩排关闭后台弹窗时，卸载清理不得打断刚刚触发的彩排开场语音'
    ).toContain('startingRehearsalRef');

    // Onboarding is strictly 3 steps with no duplicate sound-test button or mic recorder
    expect(onboardCode).not.toContain('useVoiceRecorder');
    expect(onboardCode).not.toContain('playTestVoice');
    expect((onboardCode.match(/step-num-badge/g) ?? []).length, '首次引导应精简为 3 步').toBe(3);

    expect(
      fs.existsSync(path.join(ROOT_DIR, 'src/hooks/useVoiceRecorder.ts')),
      '已移除录音功能后，src/hooks/useVoiceRecorder.ts 应一并删除'
    ).toBe(false);

    const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    expect(viteCfg, 'PWA manifest 必须显式标注中文语言 zh-CN').toContain("lang: 'zh-CN'");

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(cssCode, '长按家长锁必须禁用平板系统长按菜单').toContain('-webkit-touch-callout: none');
    expect(cssCode, '必须包含手机矮横屏响应式断点防止倒计时圈和底部按钮溢出').toContain(
      '(orientation: landscape) and (max-height: 500px)'
    );
    expect(cssCode, '后台横向标签栏必须隐藏原生粗滚动条').toContain('scrollbar-width: none');
    expect(cssCode, '弹窗外框必须使用 modal-frame 裁剪圆角防止滚动条切角').toContain(
      '.modal-box.modal-frame'
    );
    expect(
      cssCode,
      '夜间模式（.theater-shell.is-night）下的浅色弹窗必须恢复深色文字与暖色边框变量，禁止出现白底浅字看不清'
    ).toMatch(/\.theater-shell\.is-night\s+\.modal-box\s*\{[^}]*--text-primary:\s*#372820/s);

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(appCode, '彩排提前结束结果页必须有明确的彩排专属文案，不能误写成结束真实早起').toContain(
      '本次彩排已提前结束'
    );
    expect(appCode, '彩排结算页必须隐藏 +1分/+3分 快进按钮').toContain(
      "activeSession.status !== 'finished'"
    );
    expect(appCode, '家长后台必须使用真实系统时间 wallNowMs，避免彩排快进导致今天/明天日期偏移').toContain(
      'now={new Date(wallNowMs)}'
    );
    expect(appCode, '白天休息日必须也显示大号座钟，不能只在夜间显示').not.toContain(
      '{isNightHours && (\n                <div className="bedside-clock-block"'
    );
    expect(appCode, '迟到未等到校车结果页必须体现乖乖兔自己走路去幼儿园，不再残留在家看书旧文案').not.toContain(
      '在家安静看书'
    );
    expect(appCode, '主屏必须把点击选项拍拍指令传给实时乖乖兔舞台').toContain('patCommand={patCommand}');
    expect(appCode, '主屏必须支持下午准点 2 分钟毛线球奖励互动').toContain(
      'rewardPlayActive={rewardPlayActive}'
    );
    expect(appCode, '早点与晚饭吃饭页必须提供「提醒专心吃」手动提醒按钮').toContain('提醒专心吃');
    expect(appCode, '主屏必须包含晚饭三步开局入口').toContain('开饭啦 · 陪乖乖兔吃晚饭');
    expect(appCode, '白天休眠态必须走 resolveDaytimeDormantSceneMode，防止花园玩完回屋或试听故事后小兔消失').toContain(
      'resolveDaytimeDormantSceneMode('
    );
    expect(appCode, '彩排花园玩完或试听故事后必须标记已回家，禁止再被切回离家上学隐藏态').toContain(
      'rehearsalReturnedHome'
    );
    expect(appCode, '晚饭彩排顶栏必须支持一键切换每日三款晚饭菜色').toContain('换晚饭菜色');
    expect(appCode, '晚间彩排顶栏必须支持一键切换三种洗澡模式').toContain('换洗澡模式');
    expect(appCode, '主屏必须支持晚间洗漱睡觉流程与自动晚安熄灯').toContain('去洗漱睡觉');
    expect(adminCode, '家长后台必须包含晚间洗漱配置与晚间彩排入口').toContain('试跑晚间彩排');
    expect(appCode, '主屏不再残留实拍对照图浮窗').not.toContain('floating-ref-polaroid');
    const afterLoadedReturn = appCode.split('if (!loaded) {')[1] ?? '';
    expect(
      /\buse(State|Effect|Memo|Callback|Ref)\s*\(/.test(afterLoadedReturn),
      'src/App.tsx 禁止在 if (!loaded) 提前返回之后调用任何 React Hook（会触发 React Error #310 白屏崩溃）'
    ).toBe(false);
  });

  it('离线自然人声语音包守卫：4 套全量音色（龙泡泡/龙杰力豆/知颖/知琪）共 1264 段 MP3 齐全、合法且已清理旧 4 套残留', () => {
    const storyAudioKeys = ADVENTURE_STORIES.map((s) => s.audioKey);
    const fullRequiredKeys = [...FULL_SCRIPT_SHORT_AUDIO_KEYS, ...storyAudioKeys];
    expect(VOICE_PACKS).toHaveLength(4);
    expect(fullRequiredKeys).toHaveLength(316);
    expect(
      fullRequiredKeys,
      '已改为早起最多 1 颗星，含「拿满两颗星」的旧语音 sys_depart_ontime_3 必须从语音池移除'
    ).not.toContain('sys_depart_ontime_3');

    const rootMp3s = fs
      .readdirSync(AUDIO_DIR)
      .filter((name) => name.endsWith('.mp3'));
    expect(
      rootMp3s,
      '检测到旧版根目录机械语音残留文件，请删除 public/audio/*.mp3 并统一使用分音色目录 public/audio/<voicePackId>/*.mp3'
    ).toHaveLength(0);

    for (const retiredPack of ['xiaoxiao', 'xiaoyi', 'yunxia', 'yunxi']) {
      expect(
        fs.existsSync(path.join(AUDIO_DIR, retiredPack)),
        `检测到已下线的旧版语音目录 public/audio/${retiredPack}，请移除`
      ).toBe(false);
    }

    const bailianScript = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts/record_bailian_voices.py'),
      'utf8'
    );
    expect(
      bailianScript,
      'scripts/record_bailian_voices.py 禁止回退为机械系统朗读'
    ).not.toContain('Tingting');

    for (const pack of VOICE_PACKS) {
      const packDir = path.join(AUDIO_DIR, pack.id);
      // zhiying is native 16kHz Sambert; zhiqi is 48kHz Sambert; longpaopao & longjielidou are 24kHz Qwen-Audio
      const minSampleRate = pack.id === 'zhiying' ? 16_000 : 24_000;

      expect(
        fs.existsSync(packDir),
        `缺少自然人声语音包目录 public/audio/${pack.id}`
      ).toBe(true);
      expect(
        fs.existsSync(path.join(packDir, 'sys_depart_ontime_3.mp3')),
        `已下线的两颗星旧音频 public/audio/${pack.id}/sys_depart_ontime_3.mp3 必须清理`
      ).toBe(false);

      for (const key of fullRequiredKeys) {
        const fullPath = path.join(packDir, `${key}.mp3`);
        expect(
          fs.existsSync(fullPath),
          `缺少语音文件 public/audio/${pack.id}/${key}.mp3`
        ).toBe(true);

        const bytes = fs.readFileSync(fullPath);
        expect(
          bytes.length,
          `语音文件过小或为空：public/audio/${pack.id}/${key}.mp3，请重新生成`
        ).toBeGreaterThan(3_000);

        const sampleRate = parseFirstMp3SampleRate(bytes);
        expect(
          sampleRate,
          `无法解析合法 MP3 帧头：public/audio/${pack.id}/${key}.mp3`
        ).not.toBeNull();
        expect(
          sampleRate!,
          `检测到低采样率（${sampleRate}Hz）异常音频：public/audio/${pack.id}/${key}.mp3`
        ).toBeGreaterThanOrEqual(minSampleRate);
        expect(
          sampleRate!,
          `检测到疑似 macOS 22050Hz 机械系统朗读音频：public/audio/${pack.id}/${key}.mp3`
        ).not.toBe(22_050);
      }
    }
  });

  it('内置幼儿园起床歌音频守卫：文件齐全、合法高质量 MP3、默认开启且孩子主屏不引入音乐播放控件', () => {
    expect(DEFAULT_MORNING_FLOW.wakeupMusicEnabled).toBe(true);
    const fullPath = path.join(MUSIC_DIR, WAKEUP_MUSIC_TRACK.fileName);
    expect(
      fs.existsSync(fullPath),
      `缺少内置音乐文件 public/music/${WAKEUP_MUSIC_TRACK.fileName}，请运行 scripts/generate_wakeup_music.m 重新生成`
    ).toBe(true);
    const bytes = fs.readFileSync(fullPath);
    expect(
      bytes.length,
      `内置音乐文件过小或为空：public/music/${WAKEUP_MUSIC_TRACK.fileName}`
    ).toBeGreaterThan(200_000);
    const sampleRate = parseFirstMp3SampleRate(bytes);
    expect(sampleRate, `内置音乐不是合法 MP3：public/music/${WAKEUP_MUSIC_TRACK.fileName}`).not.toBeNull();
    expect(sampleRate!).toBeGreaterThanOrEqual(44_100);

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(appCode, '主屏必须同步管理起床歌并在离开/完成时停止音乐').toContain('soundPlayer.syncWakeupMusic(');
    expect(appCode, '主屏必须支持在家长应急条临时静音起床歌').toContain('暂时静音本次音乐');

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(
      cssCode,
      '孩子主屏的伴奏音乐标签必须是纯展示不可点击（pointer-events: none），守住防沉迷底线'
    ).toMatch(/\.event-music-pill\s*\{[^}]*pointer-events:\s*none/s);
    expect(
      cssCode,
      '夜间模式下的晚间洗漱卡片深色文字覆盖必须限定在 .frosted-island 内，防止污染浅色纸面弹窗（如 20:00 后弹出选模式弹窗变白字）'
    ).not.toMatch(/\.theater-shell\.is-night\s+\.bedtime-mode-btn/);
    expect(
      cssCode,
      '夜间模式下的 .frosted-island .bedtime-mode-btn 必须显式配置亮色高对比字色'
    ).toContain('.theater-shell.is-night .frosted-island .bedtime-mode-btn');

    const adminCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/ParentAdminModal.tsx'),
      'utf8'
    );
    expect(adminCode, '家长后台起床卡片必须支持开关和试听起床歌').toContain('wakeupMusicEnabled');
  });

  it('品牌名称与全套小兔子图标守卫：统一为「乖乖柚小家 / 乖乖兔」，标签页与主屏幕图标齐全且兼容旧档案迁移', () => {
    const requiredIcons = [
      'public/favicon.svg',
      'public/favicon.ico',
      'public/icons/favicon-32.png',
      'public/icons/apple-touch-icon.png',
      'public/icons/icon-192.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-512.png',
    ];
    for (const rel of requiredIcons) {
      const fullPath = path.join(ROOT_DIR, rel);
      expect(fs.existsSync(fullPath), `缺少图标文件 ${rel}，请补齐以免浏览器标签页回退为默认地球图标`).toBe(
        true
      );
      expect(fs.statSync(fullPath).size, `图标文件为空：${rel}`).toBeGreaterThan(200);
    }

    const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    expect(indexHtml, 'index.html 必须声明浏览器标签页 SVG 图标 ./favicon.svg').toContain(
      'href="./favicon.svg"'
    );
    expect(indexHtml, 'index.html 必须声明 32x32 PNG 图标 ./icons/favicon-32.png').toContain(
      'href="./icons/favicon-32.png"'
    );
    expect(indexHtml, 'index.html 必须声明苹果主屏幕图标 ./icons/apple-touch-icon.png').toContain(
      'href="./icons/apple-touch-icon.png"'
    );
    expect(indexHtml, 'index.html 页面标题必须为「乖乖柚小家」').toContain('<title>乖乖柚小家</title>');
    expect(indexHtml, 'index.html 苹果主屏标题必须为「乖乖柚小家」').toContain(
      'content="乖乖柚小家"'
    );

    const demoHtml = fs.readFileSync(path.join(ROOT_DIR, 'public/bunny-demo.html'), 'utf8');
    expect(demoHtml, '动作演示页 public/bunny-demo.html 也必须声明浏览器标签页小兔子图标').toContain(
      'href="./favicon.svg"'
    );

    const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    expect(viteCfg, 'PWA manifest 应用名必须为「乖乖柚小家」').toContain("name: '乖乖柚小家'");
    expect(viteCfg, 'PWA manifest 简称必须为「乖乖柚小家」').toContain("short_name: '乖乖柚小家'");
    expect(viteCfg, 'PWA manifest 必须包含 maskable 自适应图标').toContain('icons/icon-maskable-512.png');

    const brandCheckedFiles = [
      'index.html',
      'vite.config.ts',
      'public/bunny-demo.html',
      'src/App.tsx',
      'src/components/OnboardingModal.tsx',
      'src/components/ParentAdminModal.tsx',
      'src/core/defaults.ts',
      'src/art/bunny/clayTextures.ts',
      'scripts/record_bailian_voices.py',
    ];
    for (const rel of brandCheckedFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      expect(
        content,
        `${rel} 中仍残留旧角色名「豆豆兔」，请统一替换为「乖乖兔」`
      ).not.toContain('豆豆兔');
      expect(
        content,
        `${rel} 中仍残留旧产品名「早安座钟」，请统一替换为「乖乖柚小家」`
      ).not.toContain('早安座钟');
    }

    expect(DEFAULT_CHILD_NICKNAME).toBe('柚柚');
    expect(normalizeProfile({}).childNickname).toBe('柚柚');
  });

  it('儿童看板图标清晰度与防误触双区分离守卫：19 枚 40x40 动作图、三看板复用 TaskBoardRow、大热区两步确认防误触', () => {
    const iconsCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/SoftIcons.tsx'),
      'utf8'
    );
    const expectedIconIds = [
      'sun_wake',
      'cardigan_dress',
      'toothbrush_wash',
      'toothbrush_night',
      'waterdrop_toilet',
      'porridge_breakfast',
      'backpack_shoes',
      'soap_handwash',
      'bowl_dinner',
      'cup_rinse',
      'footbath_tub',
      'bubbles_bum',
      'bathtub_duck',
      'shampoo_bath',
      'hair_dryer',
      'lotion_jar',
      'storybook_night',
      'plush_bear_play',
      'moon_sleep',
    ];
    for (const id of expectedIconIds) {
      expect(iconsCode, `SoftIcons.tsx 缺少事项图标 case '${id}'`).toContain(`case '${id}':`);
    }
    expect(iconsCode, '事项图标应统一使用 40x40 精细动作画布，避免小屏发糊').toContain(
      'viewBox="0 0 40 40"'
    );
    expect(iconsCode, '上厕所图标应画成小马桶（带水箱/坐圈），禁止退回模糊水滴').toContain(
      'Toilet seat rim'
    );
    expect(iconsCode, '泡脚图标应明确画出两只小脚丫伸入木桶，禁止退回空木桶').toContain(
      'Two unmistakable chubby little feet'
    );
    expect(iconsCode, '洗手图标应明确画出水龙头与小手搓泡泡，禁止退回单块肥皂').toContain(
      'Two little pink hands rubbing'
    );

    const rowCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/TaskBoardRow.tsx'),
      'utf8'
    );
    expect(rowCode, 'TaskBoardRow 必须拆分为独立的左侧开始卡片与右侧完成按钮，禁止嵌套在同一按钮内').toContain(
      'className={`task-start-card'
    );
    expect(rowCode, 'TaskBoardRow 必须提供独立的右侧快捷完成大按钮与两步确认防误触态').toContain(
      'className={`task-done-btn ${isArmed'
    );
    expect(rowCode, 'TaskBoardRow 图标尺寸必须足够大（>=32px）便于不识字小朋友看图点击').toContain(
      '<SoftEventIcon iconId={iconId} size={36} />'
    );

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(
      (appCode.match(/<TaskBoardRow\b/g) ?? []).length,
      '早起、晚饭、晚间洗漱三个看板必须全部统一复用 TaskBoardRow 防误触组件'
    ).toBe(3);
    expect(appCode, '看板必须维护两步确认状态 armedQuickDoneKey 防止误触直接完成').toContain(
      'armedQuickDoneKey'
    );
    expect(appCode, '禁止回退到旧版挤在卡片内部的小字「已做好」按钮').not.toContain(
      'pillow-quick-done-btn'
    );

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(cssCode, '双区分离行必须留出明显物理缝隙防止串点误触').toMatch(
      /\.soft-task-row\s*\{[^}]*gap:\s*10px/s
    );
    expect(cssCode, '右侧独立完成大按钮热区必须宽大好点（宽 82px、高 >= 70px）').toMatch(
      /\.task-done-btn\s*\{[^}]*width:\s*82px[^}]*min-height:\s*70px/s
    );
    expect(cssCode, '看板图标底框必须放大到 52x52 保证图标清晰易懂').toMatch(
      /\.pillow-icon-well\s*\{[^}]*width:\s*52px[^}]*height:\s*52px/s
    );
    expect(cssCode, '夜间模式下的右侧完成按钮必须使用高对比清晰配色').toContain(
      '.theater-shell.is-night .task-done-btn'
    );
  });

  it('平板长时挂机散热省电与防静音守卫：禁止劫持语音输出、支持 MP3 分片响应、单例连接库、按需烘焙阴影与动静帧率休眠', () => {
    const soundCode = fs.readFileSync(path.join(ROOT_DIR, 'src/audio/soundPlayer.ts'), 'utf8');
    expect(
      soundCode,
      '严禁对语音 HTMLAudioElement 调用 createMediaElementSource（在 iPadOS WebKit 上挂机或闹钟中断 AudioContext 后会导致语音彻底无声），口型律动请走轻量包络'
    ).not.toContain('createMediaElementSource');
    expect(
      soundCode,
      'SoundPlayer 必须复用双通道预解锁语音池（VOICE_POOL_SIZE），禁止每次播报无限创建新 Audio 实例耗尽系统解码器'
    ).toContain('VOICE_POOL_SIZE');
    expect(
      soundCode,
      'SoundPlayer 必须兼容恢复 iPadOS WebKit 特有的 interrupted 音频上下文状态，不能只判断 suspended'
    ).toContain("'interrupted'");
    expect(
      soundCode,
      '严禁将起床歌加载挂在预解锁 Promise 之后（bgmPendingLoadAfterPrime），否则预解锁挂起会导致起床歌永久失声'
    ).not.toContain('bgmPendingLoadAfterPrime');

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(
      appCode,
      '待机态时钟按分钟节流后，点击开局/切换/完成等用户动作必须通过 getActionNowMs() 取实时时间戳，防止刚开局就跳掉最多 59 秒倒计时'
    ).toContain('startMorningSession(activeSession, flow, eventsMap, getActionNowMs())');
    expect(
      appCode,
      '晚饭与晚间开局也必须使用 getActionNowMs() 取实时时间戳，防止初始已过秒数跳变'
    ).toContain('startDinnerSession(activeDinnerSession, dinnerFlow, getActionNowMs(), events)');

    const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    expect(
      viteCfg,
      'Workbox globPatterns 禁止在未支持 206 分片时一次性预缓存全部 1264 个 MP3（会导致 iPad Safari Range 请求失败无声及 115MB 安装发热风暴）'
    ).not.toMatch(/globPatterns:\s*\[[^\]]*mp3/);
    expect(
      viteCfg,
      'MP3 离线运行时缓存必须开启 rangeRequests: true，确保 iPad Safari 的 HTTP 206 Range 请求始终正常发声'
    ).toContain('rangeRequests: true');

    const dbCode = fs.readFileSync(path.join(ROOT_DIR, 'src/storage/localDb.ts'), 'utf8');
    expect(
      dbCode,
      'IndexedDB 必须复用单例连接（cachedDbPromise），禁止每次 saveKv 重新打开新连接导致句柄泄漏与后台进程发热'
    ).toContain('cachedDbPromise');

    const clayCode = fs.readFileSync(path.join(ROOT_DIR, 'src/art/bunny/homeClay3d.ts'), 'utf8');
    expect(
      clayCode,
      '3D 软陶小家静态阴影必须关闭每帧自动重算（renderer.shadowMap.autoUpdate = false），改为仅在遮挡/道具变化时按需烘焙'
    ).toContain('renderer.shadowMap.autoUpdate = false');
    expect(
      clayCode,
      'WebGLRenderer 禁止强制声明 high-performance 持续拉满 iPad GPU 功耗档位，请使用 default'
    ).not.toContain("powerPreference: 'high-performance'");

    const sceneCode = fs.readFileSync(path.join(ROOT_DIR, 'src/art/DoudouBunnyScene.tsx'), 'utf8');
    expect(
      sceneCode,
      '三维舞台必须在页面隐藏（visibilityState === "hidden"）或白天离家全静态时停止 requestAnimationFrame 循环'
    ).toContain("document.visibilityState === 'hidden'");
    expect(
      sceneCode,
      '前景星光画布在无粒子活动时必须跳过每帧全屏 clearRect，避免触发平板合成器无意义重绘'
    ).toContain('starlightFx.isActive()');

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(
      cssCode,
      '全屏实时 WebGL 画布上方的常驻浮层禁止使用 backdrop-filter: blur()，否则每帧重算半屏高斯模糊会导致 iPad 严重发烫耗电'
    ).not.toMatch(/backdrop-filter:\s*blur\(/);
  });

  it('早起单星上限守卫：无论准时或超时完成每天早起都封顶 1 颗星，界面、脚本与文档不得残留“两颗星 / 2 颗星”旧文案', () => {
    expect(computeMorningEarnedStars({ completionStar: true, onTimeStar: true })).toBe(1);
    expect(computeMorningEarnedStars({ completionStar: true, onTimeStar: false })).toBe(1);
    expect(computeMorningEarnedStars({ completionStar: false, onTimeStar: false })).toBe(0);

    const staleTwoStarPattern = /两颗星|2\s*颗星|最多\s*2\s*颗|\+2\s*颗星|22～24\s*颗星/;
    const checkedFiles = [
      'src/App.tsx',
      'src/components/ParentAdminModal.tsx',
      'src/core/defaults.ts',
      '乖乖兔语音脚本.md',
      '需求与方案.md',
    ];
    for (const rel of checkedFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      expect(
        staleTwoStarPattern.test(content),
        `检测到已作废的早起两颗星旧文案（${rel}），早起已统一改为最多 1 颗星，请改为 1 颗星表述`
      ).toBe(false);
    }
  });
});
