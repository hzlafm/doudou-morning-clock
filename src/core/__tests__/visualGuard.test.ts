import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_REQUIRED_SCENE_FILES,
  resolvePlushSceneFileName,
  type SpecialSceneMode,
} from '../../art/sceneManifest';
import type { SceneId } from '../types';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(CURRENT_DIR, '../../..');
const SCENES_DIR = path.join(ROOT_DIR, 'public/scenes');

// Guard against raw system emoji sneaking back into child-facing UI
const RAW_EMOJI_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

describe('方案一柔光玩偶剧场视觉与质量守卫检查', () => {
  it('19 张全套柔光玩偶实拍场景图全部存在且为非空有效 WebP 文件', () => {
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
          const file = resolvePlushSceneFileName({ sceneId, stageIndex, isCelebrating });
          expect(validSet.has(file)).toBe(true);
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
      expect(validSet.has(resolvePlushSceneFileName({ specialMode }))).toBe(true);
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
  });
});
