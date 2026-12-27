import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_REQUIRED_SCENE_FILES,
  ANIMATED_SCENE_FILES,
  resolvePlushSceneFileName,
  STATIC_CALM_SCENE_FILES,
  type SpecialSceneMode,
} from '../../art/sceneManifest';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  BUILT_IN_MUSIC_TRACKS,
  DEFAULT_EVENTS,
  OUTFIT_VARIANTS,
  SYSTEM_AUDIO_KEYS,
  VOICE_PACKS,
} from '../defaults';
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

// Guard against raw system emoji sneaking back into child-facing UI
const RAW_EMOJI_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

describe('方案一柔光玩偶剧场视觉与质量守卫检查', () => {
  it('37 张全套柔光玩偶场景图（含 3 套每日随机衣服与 3 套每日随机早饭）全部存在且为非空有效 WebP 文件', () => {
    expect(ALL_REQUIRED_SCENE_FILES).toHaveLength(37);
    expect(ANIMATED_SCENE_FILES).toHaveLength(33);
    expect(STATIC_CALM_SCENE_FILES).toHaveLength(4);
    for (const fileName of ALL_REQUIRED_SCENE_FILES) {
      const fullPath = path.join(SCENES_DIR, fileName);
      expect(fs.existsSync(fullPath), `缺少场景图文件: public/scenes/${fileName}`).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size, `场景图文件过小或为空: public/scenes/${fileName}`).toBeGreaterThan(10_000);
      const bytes = fs.readFileSync(fullPath);
      const header = String.fromCharCode(...bytes.slice(0, 12));
      expect(header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP').toBe(true);
    }
  });

  it('已升级为慢定格循环动画的场景图必须是轻量多帧动画 WebP，且样式不晃动整幅背景家具', () => {
    for (const fileName of ANIMATED_SCENE_FILES) {
      const fullPath = path.join(SCENES_DIR, fileName);
      const bytes = fs.readFileSync(fullPath);
      expect(
        bytes.length,
        `动画场景图体积过大（>450KB），请检查是否误用无损编码：public/scenes/${fileName}`
      ).toBeLessThanOrEqual(450_000);
      const hasFourCC = (fourCC: string): boolean => {
        const c0 = fourCC.charCodeAt(0);
        const c1 = fourCC.charCodeAt(1);
        const c2 = fourCC.charCodeAt(2);
        const c3 = fourCC.charCodeAt(3);
        for (let i = 0; i <= bytes.length - 4; i += 1) {
          if (bytes[i] === c0 && bytes[i + 1] === c1 && bytes[i + 2] === c2 && bytes[i + 3] === c3) {
            return true;
          }
        }
        return false;
      };
      const countFourCC = (fourCC: string): number => {
        const c0 = fourCC.charCodeAt(0);
        const c1 = fourCC.charCodeAt(1);
        const c2 = fourCC.charCodeAt(2);
        const c3 = fourCC.charCodeAt(3);
        let count = 0;
        for (let i = 0; i <= bytes.length - 4; i += 1) {
          if (bytes[i] === c0 && bytes[i + 1] === c1 && bytes[i + 2] === c2 && bytes[i + 3] === c3) {
            count += 1;
            i += 3;
          }
        }
        return count;
      };
      expect(
        hasFourCC('VP8X') && hasFourCC('ANIM'),
        `动画场景图缺少 WebP ANIM 动画头（可能被静图误覆盖）：public/scenes/${fileName}`
      ).toBe(true);
      const anmfCount = countFourCC('ANMF');
      expect(
        anmfCount,
        `动画场景图帧数不足 2 帧：public/scenes/${fileName}`
      ).toBeGreaterThanOrEqual(2);
    }

    const cssCode = fs.readFileSync(path.join(ROOT_DIR, 'src/styles.css'), 'utf8');
    expect(
      cssCode,
      '背景场景图不应使用整图缩放呼吸动画 plushAmbientBreathe，以免房间家具一起晃动'
    ).not.toContain('plushAmbientBreathe');
  });

  it('所有事件阶段与特殊休眠状态都能映射到清单内的合法场景图', () => {
    const validSet = new Set<string>(ALL_REQUIRED_SCENE_FILES);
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
          for (const outfit of OUTFIT_VARIANTS) {
            for (const breakfast of BREAKFAST_VARIANTS) {
              const file = resolvePlushSceneFileName({
                sceneId,
                stageIndex,
                isCelebrating,
                outfitId: outfit.id,
                breakfastId: breakfast.id,
              });
              expect(validSet.has(file)).toBe(true);
            }
          }
        }
      }
    }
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
      for (const outfit of OUTFIT_VARIANTS) {
        expect(
          validSet.has(resolvePlushSceneFileName({ specialMode, outfitId: outfit.id }))
        ).toBe(true);
      }
    }
  });

  it('主界面、定制图标库与默认事件配置不包含杂乱的系统原生 Emoji，且彻底移除旧几何简笔画', () => {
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
    const sceneComponent = fs.readFileSync(
      path.join(ROOT_DIR, 'src/art/DoudouBunnyScene.tsx'),
      'utf8'
    );
    expect(sceneComponent).toContain('<img');
    expect(sceneComponent).not.toContain('<svg');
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

  it('离线自然人声语音包守卫：4 套语音包共 192 段 MP3 齐全、合法且严禁混入机械系统朗读回退音频', () => {
    const eventAudioKeys = DEFAULT_EVENTS.flatMap((ev) =>
      [ev.prompts.startKey, ev.prompts.midKey, ev.prompts.lastMinKey, ev.prompts.doneKey].filter(
        (k): k is string => Boolean(k)
      )
    );
    const storyAudioKeys = ADVENTURE_STORIES.map((s) => s.audioKey);
    const requiredKeys = [...SYSTEM_AUDIO_KEYS, ...eventAudioKeys, ...storyAudioKeys];
    expect(requiredKeys).toHaveLength(48);

    // Block leftover legacy robotic root-level MP3 files
    const rootMp3s = fs
      .readdirSync(AUDIO_DIR)
      .filter((name) => name.endsWith('.mp3'));
    expect(
      rootMp3s,
      '检测到旧版根目录机械语音残留文件，请删除 public/audio/*.mp3 并统一使用分音色目录 public/audio/<voicePackId>/*.mp3'
    ).toHaveLength(0);

    // Block robotic macOS say fallback from re-entering the audio generator script
    const generatorScript = fs.readFileSync(
      path.join(ROOT_DIR, 'scripts/generate_audio.py'),
      'utf8'
    );
    expect(
      generatorScript,
      'scripts/generate_audio.py 禁止保留 macOS Tingting 机械朗读回退逻辑，请保持纯自然人声合成并在失败时报错'
    ).not.toContain('Tingting');

    for (const pack of VOICE_PACKS) {
      const packDir = path.join(AUDIO_DIR, pack.id);
      expect(
        fs.existsSync(packDir),
        `缺少自然人声语音包目录 public/audio/${pack.id}，请运行 .venv/bin/python scripts/generate_audio.py 生成`
      ).toBe(true);

      for (const key of requiredKeys) {
        const fullPath = path.join(packDir, `${key}.mp3`);
        expect(
          fs.existsSync(fullPath),
          `缺少语音文件 public/audio/${pack.id}/${key}.mp3，请运行 .venv/bin/python scripts/generate_audio.py 补齐`
        ).toBe(true);

        const bytes = fs.readFileSync(fullPath);
        expect(
          bytes.length,
          `语音文件过小或为空：public/audio/${pack.id}/${key}.mp3，请重新生成`
        ).toBeGreaterThan(3_000);

        const headerAscii = String.fromCharCode(...bytes.slice(0, Math.min(256, bytes.length)));
        expect(
          headerAscii.includes('Lavf'),
          `检测到疑似 ffmpeg 转码的机械系统朗读音频（Lavf）：public/audio/${pack.id}/${key}.mp3，请用 .venv/bin/python scripts/generate_audio.py --force 重新生成自然人声`
        ).toBe(false);

        const sampleRate = parseFirstMp3SampleRate(bytes);
        expect(
          sampleRate,
          `无法解析合法 MP3 帧头：public/audio/${pack.id}/${key}.mp3`
        ).not.toBeNull();
        expect(
          sampleRate!,
          `检测到低采样率（${sampleRate}Hz）疑似机械系统朗读音频：public/audio/${pack.id}/${key}.mp3，请用 .venv/bin/python scripts/generate_audio.py --force 重新生成 24kHz 自然人声`
        ).toBeGreaterThanOrEqual(24_000);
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
      'target?.music?.kind === \'custom\''
    );
  });
});
