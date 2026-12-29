import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  resolveBreakfastFoodKind,
  resolveBunnyStagePlan,
} from '../../art/bunny/allDayMapping';
import {
  ALL_BASE_CLIP_IDS,
  ALL_MORNING_ACTION_IDS,
  BASE_CLIPS,
  MORNING_ACTIONS,
} from '../../art/bunny/clips';
import { BUNNY_COATS, OUTFIT_PALETTES, solveSkeleton } from '../../art/bunny/rigEngine';
import type { Pose, SpecialSceneMode } from '../../art/bunny/types';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  BUILT_IN_MUSIC_TRACKS,
  BUNNY_COAT_OPTIONS,
  DEFAULT_EVENTS,
  OUTFIT_VARIANTS,
  SYSTEM_AUDIO_KEYS,
  VOICE_PACKS,
} from '../defaults';
import {
  FULL_SCRIPT_SHORT_AUDIO_KEYS,
  isFullScriptVoicePack,
} from '../../audio/voiceCatalog';
import { normalizeEvents, normalizeProfile } from '../bundleValidation';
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
            if (sceneId === 'toilet_sit') {
              expect(plan.allowAlertThump, '上厕所绝不允许催促跺脚提醒').toBe(false);
            }
          }
        }
      }
    }

    // On-time departure triggers full yellow school bus boarding cinema; late departure stays home gently
    const onTimeDepart = resolveBunnyStagePlan({
      sceneId: 'door_shoes',
      stageIndex: 1,
      isCelebrating: true,
      isLateDeparture: false,
    });
    expect(onTimeDepart.morningActionId).toBe('shoes_2');
    expect(onTimeDepart.propKind).toBe('bus_cinema');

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
  });

  it('守卫回归：自定义事件不借用换衣服语音、应用语言为中文、长按锁防系统菜单且录音自动保存', () => {
    const adminCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/ParentAdminModal.tsx'),
      'utf8'
    );
    expect(adminCode, '自定义事件禁止硬编码借用 dress_start 语音').not.toContain("startKey: 'dress_start'");
    expect(adminCode, '自定义事件禁止硬编码借用 dress_done 语音').not.toContain("doneKey: 'dress_done'");

    const viteCfg = fs.readFileSync(path.join(ROOT_DIR, 'vite.config.ts'), 'utf8');
    expect(viteCfg, 'PWA manifest 必须显式标注中文语言 zh-CN').toContain("lang: 'zh-CN'");

    const recorderCode = fs.readFileSync(path.join(ROOT_DIR, 'src/hooks/useVoiceRecorder.ts'), 'utf8');
    expect(recorderCode, '录音必须在 startRecording 内绑定 onstop 以确保到点自动保存并释放麦克风').toContain(
      'recorder.onstop ='
    );

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(cssCode, '长按家长锁必须禁用平板系统长按菜单').toContain('-webkit-touch-callout: none');
    expect(cssCode, '必须包含手机矮横屏响应式断点防止倒计时圈和底部按钮溢出').toContain(
      '(orientation: landscape) and (max-height: 500px)'
    );
    expect(cssCode, '后台横向标签栏必须隐藏原生粗滚动条').toContain('scrollbar-width: none');
    expect(cssCode, '弹窗外框必须使用 modal-frame 裁剪圆角防止滚动条切角').toContain(
      '.modal-box.modal-frame'
    );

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
    expect(appCode, '主屏必须把点击选项拍拍指令传给实时乖乖兔舞台').toContain('patCommand={patCommand}');
    expect(appCode, '主屏必须支持下午准点 2 分钟毛线球奖励互动').toContain(
      'rewardPlayActive={rewardPlayActive}'
    );

    expect(recorderCode, '录音 Hook 必须暴露等待麦克风权限状态与实时倒计时秒数').toContain(
      'isRequestingPermission'
    );
    expect(recorderCode, '录音 Hook 必须暴露实时倒计时秒数 remainingSeconds').toContain(
      'remainingSeconds'
    );
    expect(adminCode, '后台任务卡片必须给已录爸妈原声的任务加上显眼标记').toContain(
      'custom-audio-badge'
    );
    expect(adminCode, '后台手动增减星星必须走 adjustStarLedger 保持可用星与累计星一致').toContain(
      'adjustStarLedger('
    );
    expect(
      adminCode,
      '点击立即开启早起试跑彩排关闭后台弹窗时，卸载清理不得打断刚刚触发的彩排开场语音'
    ).toContain('startingRehearsalRef');
  });

  it('离线自然人声语音包守卫：龙泡泡与知颖全套 184 段 + 经典 4 套 48 段 MP3 齐全、合法且严禁混入机械系统朗读回退音频', () => {
    const eventAudioKeys = DEFAULT_EVENTS.flatMap((ev) =>
      [ev.prompts.startKey, ev.prompts.midKey, ev.prompts.lastMinKey, ev.prompts.doneKey].filter(
        (k): k is string => Boolean(k)
      )
    );
    const storyAudioKeys = ADVENTURE_STORIES.map((s) => s.audioKey);
    const legacyRequiredKeys = [...SYSTEM_AUDIO_KEYS, ...eventAudioKeys, ...storyAudioKeys];
    expect(legacyRequiredKeys).toHaveLength(48);

    const fullRequiredKeys = [...FULL_SCRIPT_SHORT_AUDIO_KEYS, ...storyAudioKeys];
    expect(fullRequiredKeys).toHaveLength(184);

    const rootMp3s = fs
      .readdirSync(AUDIO_DIR)
      .filter((name) => name.endsWith('.mp3'));
    expect(
      rootMp3s,
      '检测到旧版根目录机械语音残留文件，请删除 public/audio/*.mp3 并统一使用分音色目录 public/audio/<voicePackId>/*.mp3'
    ).toHaveLength(0);

    const generatorScript = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts/generate_audio.py'),
      'utf8'
    );
    expect(
      generatorScript,
      'scripts/generate_audio.py 禁止保留 macOS Tingting 机械朗读回退逻辑，请保持纯自然人声合成并在失败时报错'
    ).not.toContain('Tingting');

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
      const isRichPack = isFullScriptVoicePack(pack.id);
      const requiredKeys = isRichPack ? fullRequiredKeys : legacyRequiredKeys;
      // zhiying uses native 16kHz Aliyun Sambert neural voice; longpaopao & classic packs are >= 24kHz
      const minSampleRate = pack.id === 'zhiying' ? 16_000 : 24_000;

      expect(
        fs.existsSync(packDir),
        `缺少自然人声语音包目录 public/audio/${pack.id}`
      ).toBe(true);

      for (const key of requiredKeys) {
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

        if (!isRichPack) {
          const headerAscii = String.fromCharCode(...bytes.slice(0, Math.min(256, bytes.length)));
          expect(
            headerAscii.includes('Lavf'),
            `检测到疑似 ffmpeg 转码的机械系统朗读音频（Lavf）：public/audio/${pack.id}/${key}.mp3`
          ).toBe(false);
        }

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

  it('内置幼儿园起床歌音频守卫：文件齐全、合法高质量 MP3、起床事件默认绑定且孩子主屏不引入音乐播放控件', () => {
    expect(BUILT_IN_MUSIC_TRACKS.length).toBeGreaterThanOrEqual(1);
    const wakeupEv = DEFAULT_EVENTS.find((ev) => ev.id === 'wakeup');
    expect(wakeupEv?.music).toEqual({ kind: 'builtin', trackId: 'kindergarten_wakeup' });

    for (const track of BUILT_IN_MUSIC_TRACKS) {
      const fullPath = path.join(MUSIC_DIR, track.fileName);
      expect(
        fs.existsSync(fullPath),
        `缺少内置音乐文件 public/music/${track.fileName}，请运行 scripts/generate_wakeup_music.m 重新生成`
      ).toBe(true);
      const bytes = fs.readFileSync(fullPath);
      expect(
        bytes.length,
        `内置音乐文件过小或为空：public/music/${track.fileName}`
      ).toBeGreaterThan(200_000);
      const sampleRate = parseFirstMp3SampleRate(bytes);
      expect(sampleRate, `内置音乐不是合法 MP3：public/music/${track.fileName}`).not.toBeNull();
      expect(sampleRate!).toBeGreaterThanOrEqual(44_100);
    }

    const appCode = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
    expect(appCode, '主屏必须同步管理事件音乐并在离开/完成时停止音乐').toContain('soundPlayer.syncEventMusic(');
    expect(appCode, '主屏必须支持在家长应急条临时静音当前事件音乐').toContain('暂时静音本次音乐');

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(
      cssCode,
      '孩子主屏的伴奏音乐标签必须是纯展示不可点击（pointer-events: none），守住防沉迷底线'
    ).toMatch(/\.event-music-pill\s*\{[^}]*pointer-events:\s*none/s);

    const adminCode = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/ParentAdminModal.tsx'),
      'utf8'
    );
    expect(adminCode, '家长后台事件卡片必须支持插入音乐与恢复内置起床歌').toContain('恢复内置起床歌');
    expect(adminCode, '删除自定义事件时必须同步清理本地 IndexedDB 音乐附件').toContain(
      "target?.music?.kind === 'custom'"
    );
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
      'scripts/generate_audio.py',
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

    expect(normalizeProfile({ bunnyName: '豆豆兔' }).bunnyName).toBe('乖乖兔');
    const migrated = normalizeEvents([
      {
        ...DEFAULT_EVENTS[0],
        stageCaptions: ['豆豆兔在软软的云朵圆窝里伸个大懒腰打哈欠…'],
        prompts: {
          ...DEFAULT_EVENTS[0].prompts,
          startText: '叫醒豆豆兔起床吧。',
          doneText: '豆豆兔也掀开小被子坐起来咯！',
        },
      },
    ]);
    expect(migrated[0].stageCaptions[0]).not.toContain('豆豆兔');
    expect(migrated[0].stageCaptions[0]).toContain('乖乖兔');
    expect(migrated[0].prompts.startText).toContain('乖乖兔');
    expect(migrated[0].prompts.doneText).toContain('乖乖兔');
  });
});
