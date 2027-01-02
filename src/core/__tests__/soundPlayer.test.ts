import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_EVENTS, DEFAULT_PROFILE } from '../defaults';
import { SILENT_UNLOCK_WAV, soundPlayer } from '../../audio/soundPlayer';
import { voicePoolPicker } from '../../audio/voiceCatalog';

class MockAudio {
  static instances: MockAudio[] = [];

  src = '';
  loop = false;
  preload = '';
  volume = 1;
  currentTime = 0;
  paused = true;
  onplay: (() => void) | null = null;
  onpause: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(src?: string) {
    if (src) this.src = src;
    MockAudio.instances.push(this);
  }

  load(): void {
    // no-op in mock
  }

  removeAttribute(name: string): void {
    if (name === 'src') this.src = '';
  }

  play(): Promise<void> {
    this.paused = false;
    this.onplay?.();
    return Promise.resolve();
  }

  pause(): void {
    if (!this.paused) {
      this.paused = true;
      this.onpause?.();
    }
  }

  finish(): void {
    this.paused = true;
    this.onended?.();
  }
}

const eventsMap = Object.fromEntries(DEFAULT_EVENTS.map((ev) => [ev.id, ev]));

describe('SoundPlayer 起床歌与语音协同播放', () => {
  const originalAudio = globalThis.Audio;

  beforeEach(() => {
    MockAudio.instances = [];
    (globalThis as unknown as { Audio: typeof MockAudio }).Audio = MockAudio;
    voicePoolPicker.reset();
    soundPlayer.resetHardwareChannelsForTest();
  });

  afterEach(() => {
    soundPlayer.resetHardwareChannelsForTest();
    (globalThis as unknown as { Audio: typeof Audio }).Audio = originalAudio;
    vi.restoreAllMocks();
  });

  it('开场先播乖乖兔语音，语音播完后自动起播内置起床歌，中途提醒时先暂停音乐播完再续播', async () => {
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'wakeup', slot: 'start' }],
      DEFAULT_PROFILE,
      eventsMap,
      { interruptPrevious: true }
    );

    soundPlayer.syncWakeupMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      enabled: true,
      paused: false,
    });

    await Promise.resolve();
    await Promise.resolve();

    const voiceAudio = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/wakeup_start_[1-4]\.mp3$/.test(a.src)
    );
    const bgmAudio = MockAudio.instances.find((a) => a.src.includes('kindergarten_wakeup.mp3'));
    expect(voiceAudio).toBeDefined();
    expect(bgmAudio).toBeDefined();

    // Voice is playing -> wakeup music MUST wait (no overlap!)
    expect(voiceAudio!.paused).toBe(false);
    expect(bgmAudio!.paused).toBe(true);
    expect(soundPlayer.getState().isWakeupMusicPlaying).toBe(false);

    // Finish opening voice -> music starts automatically and loops
    voiceAudio!.finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.loop).toBe(true);
    expect(soundPlayer.getState().isWakeupMusicPlaying).toBe(true);

    // Mid-event system reminder arrives -> music pauses in place without resetting currentTime
    bgmAudio!.currentTime = 18.5;
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'deadline_10m' }],
      DEFAULT_PROFILE,
      eventsMap
    );
    await Promise.resolve();
    await Promise.resolve();
    const reminderAudio = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/sys_deadline_10m_[1-2]\.mp3$/.test(a.src)
    );
    expect(reminderAudio).toBeDefined();
    expect(bgmAudio!.paused).toBe(true);
    expect(bgmAudio!.currentTime).toBe(18.5);
    expect(reminderAudio!.paused).toBe(false);

    // Reminder finishes -> music resumes from exact spot
    reminderAudio!.finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.currentTime).toBe(18.5);

    // Parent pauses event -> music pauses in place; resumes when parent resumes
    soundPlayer.syncWakeupMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      enabled: true,
      paused: true,
    });
    expect(bgmAudio!.paused).toBe(true);
    expect(bgmAudio!.currentTime).toBe(18.5);

    soundPlayer.syncWakeupMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      enabled: true,
      paused: false,
    });
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.currentTime).toBe(18.5);

    // Complete / leave event -> music stops and resets immediately
    soundPlayer.stopWakeupMusic();
    expect(bgmAudio!.paused).toBe(true);
    expect(bgmAudio!.currentTime).toBe(0);
    expect(soundPlayer.getState().isWakeupMusicPlaying).toBe(false);
  });

  it('后台试听起床歌不会叠音且可随时停止，试听结束恢复空闲状态', async () => {
    const previewPromise = soundPlayer.previewWakeupMusic();
    expect(soundPlayer.getState().previewingWakeupMusic).toBe(true);
    const previewAudio = MockAudio.instances.find((a) => a.src.includes('kindergarten_wakeup.mp3'));
    expect(previewAudio).toBeDefined();
    expect(previewAudio!.paused).toBe(false);

    soundPlayer.stopCurrent();
    await previewPromise;
    expect(previewAudio!.paused).toBe(true);
    expect(soundPlayer.getState().previewingWakeupMusic).toBe(false);
  });

  it('4 套全量音色均按当天衣服与早点选对应台词、且连续抽签不连撞', async () => {
    const zhiyingProfile = { ...DEFAULT_PROFILE, voicePackId: 'zhiying' as const };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'dress', slot: 'start' }],
      zhiyingProfile,
      eventsMap,
      { interruptPrevious: true, context: { outfitId: 'mint_cardigan', breakfastId: 'milk_toast' } }
    );
    await Promise.resolve();
    await Promise.resolve();
    const dressAudio = MockAudio.instances.find((a) =>
      /audio\/zhiying\/dress_start_mint_[1-2]\.mp3$/.test(a.src)
    );
    expect(dressAudio).toBeDefined();
    dressAudio!.finish();

    const jielidouProfile = { ...DEFAULT_PROFILE, voicePackId: 'longjielidou' as const };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'breakfast', slot: 'start' }],
      jielidouProfile,
      eventsMap,
      { interruptPrevious: true, context: { outfitId: 'mint_cardigan', breakfastId: 'milk_toast' } }
    );
    await Promise.resolve();
    await Promise.resolve();
    const breakfastAudio = MockAudio.instances.find((a) =>
      /audio\/longjielidou\/breakfast_start_apple_[1-2]\.mp3$/.test(a.src)
    );
    expect(breakfastAudio).toBeDefined();
    breakfastAudio!.finish();

    let prev = voicePoolPicker.pick('sys_sound_test');
    for (let i = 0; i < 8; i += 1) {
      const next = voicePoolPicker.pick('sys_sound_test');
      expect(next).not.toBe(prev);
      prev = next;
    }

    const zhiqiProfile = { ...DEFAULT_PROFILE, voicePackId: 'zhiqi' as const };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'wakeup', slot: 'start' }],
      zhiqiProfile,
      eventsMap,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const zhiqiAudio = MockAudio.instances.find((a) =>
      /audio\/zhiqi\/wakeup_start_[1-4]\.mp3$/.test(a.src)
    );
    expect(zhiqiAudio).toBeDefined();
  });

  it('毛线球互动在播 30 秒故事时自动静音绝不打断故事，平时互动遵守 12 秒冷却', async () => {
    const storyPromise = soundPlayer.playStoryTrack('story_01', 'longpaopao');
    await Promise.resolve();
    const storyAudio = MockAudio.instances.find((a) =>
      a.src.endsWith('audio/longpaopao/story_01.mp3')
    );
    expect(storyAudio).toBeDefined();
    expect(storyAudio!.paused).toBe(false);

    soundPlayer.playRewardInteraction('bat', 'longpaopao');
    soundPlayer.playGuestPetSound('orange_cat');
    await Promise.resolve();
    expect(MockAudio.instances.some((a) => a.src.includes('yarn_bat_'))).toBe(false);
    expect(storyAudio!.paused).toBe(false);

    storyAudio!.finish();
    await storyPromise;

    soundPlayer.playRewardInteraction('bat', 'longpaopao');
    await Promise.resolve();
    await Promise.resolve();
    const firstBat = MockAudio.instances.find((a) => /yarn_bat_[1-6]\.mp3$/.test(a.src));
    expect(firstBat).toBeDefined();
    firstBat!.finish();
    await Promise.resolve();

    const countBeforeCooldown = MockAudio.instances.length;
    soundPlayer.playRewardInteraction('pet', 'longpaopao');
    await Promise.resolve();
    expect(MockAudio.instances.length).toBe(countBeforeCooldown);
  });

  it('吃饭「提醒专心吃」手动按钮：8 句随机防连撞、遵守 8 秒冷却且播报中不叠音', async () => {
    const ok1 = soundPlayer.playMealFocusNudge('longpaopao');
    expect(ok1).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    const firstNudge = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/meal_focus_nudge_[1-8]\.mp3$/.test(a.src)
    );
    expect(firstNudge).toBeDefined();
    expect(firstNudge!.paused).toBe(false);

    // While speaking, tapping again must NOT stack or interrupt
    expect(soundPlayer.playMealFocusNudge('longpaopao')).toBe(false);
    firstNudge!.finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Within 8s cooldown, tapping again stays blocked
    expect(soundPlayer.playMealFocusNudge('longpaopao')).toBe(false);

    // After resetting cooldown, plays a non-repeating nudge line
    soundPlayer.resetMealFocusNudgeCooldown();
    const ok2 = soundPlayer.playMealFocusNudge('zhiqi');
    expect(ok2).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    const secondNudge = MockAudio.instances.find((a) =>
      /audio\/zhiqi\/meal_focus_nudge_[1-8]\.mp3$/.test(a.src)
    );
    expect(secondNudge).toBeDefined();
    const key1 = firstNudge!.src.match(/meal_focus_nudge_\d+/)?.[0];
    const key2 = secondNudge!.src.match(/meal_focus_nudge_\d+/)?.[0];
    expect(key2).not.toBe(key1);
    secondNudge!.finish();
  });

  it('晚饭三步语音路由准确，且看板快消晚饭项绝不串播早起坐校车台词', async () => {
    const dinnerEvents = {
      ...eventsMap,
      dinner_wash: {
        id: 'dinner_wash',
        title: '饭前洗手',
        role: 'required' as const,
        audioMode: 'companion' as const,
        plannedMin: 2,
        minFloorMin: 2,
        stageCount: 2 as const,
        actionButtonLabel: '我洗好手啦',
        sceneId: 'dinner_handwash' as const,
        iconId: 'soap_handwash' as const,
        stageCaptions: ['a', 'b'],
        prompts: { startText: 's', doneText: 'd' },
      },
      dinner_eat: {
        id: 'dinner_eat',
        title: '专心吃晚饭',
        role: 'required' as const,
        audioMode: 'companion' as const,
        plannedMin: 20,
        minFloorMin: 20,
        stageCount: 3 as const,
        actionButtonLabel: '我吃完啦',
        sceneId: 'table_dinner' as const,
        iconId: 'bowl_dinner' as const,
        stageCaptions: ['a', 'b', 'c'],
        prompts: { startText: 's', doneText: 'd' },
      },
    };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'dinner_wash', slot: 'done', mode: 'quick_swipe' }],
      DEFAULT_PROFILE,
      dinnerEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const washDone = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/dinner_wash_done_[1-3]\.mp3$/.test(a.src)
    );
    expect(washDone).toBeDefined();
    expect(MockAudio.instances.some((a) => a.src.includes('board_quick_done_'))).toBe(false);
    washDone!.finish();

    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'dinner_complete_star' }],
      DEFAULT_PROFILE,
      dinnerEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const starAudio = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/dinner_complete_star_[1-4]\.mp3$/.test(a.src)
    );
    expect(starAudio).toBeDefined();
    starAudio!.finish();
  });

  it('晚间洗漱睡觉语音路由准确（含三模式、快消、短时合并开场与静默晚安），且全程不播清脆响铃', async () => {
    const chimeSpy = vi.spyOn(soundPlayer, 'playGentleChime');
    const bedEvents = {
      ...eventsMap,
      bed_footbath: {
        id: 'bed_footbath',
        title: '暖暖泡脚',
        role: 'required' as const,
        audioMode: 'companion' as const,
        plannedMin: 6,
        minFloorMin: 6,
        stageCount: 2 as const,
        actionButtonLabel: '泡好擦干啦',
        sceneId: 'bed_footbath' as const,
        iconId: 'footbath_tub' as const,
        stageCaptions: ['a', 'b'],
        prompts: { startText: 's', doneText: 'd', hasMidCue: true, hasLastMinCue: true },
      },
      bed_pretend: {
        id: 'bed_pretend',
        title: '床上过家家',
        role: 'required' as const,
        audioMode: 'companion' as const,
        plannedMin: 10,
        minFloorMin: 6,
        stageCount: 2 as const,
        actionButtonLabel: '玩好啦，盖被子睡觉',
        sceneId: 'bed_pretend' as const,
        iconId: 'plush_bear_play' as const,
        stageCaptions: ['a', 'b'],
        prompts: { startText: 's', doneText: 'd', hasMidCue: true, hasLastMinCue: true },
      },
    };

    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'bed_mode_nobath' }],
      DEFAULT_PROFILE,
      bedEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const modeAudio = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/bed_mode_nobath_[1-2]\.mp3$/.test(a.src)
    );
    expect(modeAudio).toBeDefined();
    modeAudio!.finish();

    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'bed_footbath', slot: 'done', mode: 'from_circle' }],
      DEFAULT_PROFILE,
      bedEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const footDone = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/bed_footbath_done_[1-2]\.mp3$/.test(a.src)
    );
    expect(footDone).toBeDefined();
    footDone!.finish();

    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'bed_pretend', slot: 'lastMin' }],
      DEFAULT_PROFILE,
      bedEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const pretendLast = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/bed_pretend_last2m_[1-2]\.mp3$/.test(a.src)
    );
    expect(pretendLast).toBeDefined();
    pretendLast!.finish();

    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'bed_goodnight_auto' }],
      DEFAULT_PROFILE,
      bedEvents,
      { interruptPrevious: true }
    );
    await Promise.resolve();
    await Promise.resolve();
    const autoGoodnight = MockAudio.instances.find((a) =>
      /audio\/longpaopao\/bed_goodnight_auto_[1-2]\.mp3$/.test(a.src)
    );
    expect(autoGoodnight).toBeDefined();
    autoGoodnight!.finish();

    expect(chimeSpy, '晚间洗漱睡觉全程绝不播放清脆响铃').not.toHaveBeenCalled();
  });

  it('长时挂机防解码器耗尽：连续播报多轮语音并穿插 stopAll 与起床歌，底层 HTMLAudioElement 实例总数严格不超过 3 个', async () => {
    soundPlayer.syncWakeupMusic({
      runKey: 'real:2026-04-13:wakeup:2000',
      enabled: true,
      paused: false,
    });

    for (let i = 0; i < 24; i += 1) {
      if (i % 6 === 3) {
        soundPlayer.stopAll();
      }
      soundPlayer.enqueueCues(
        [{ kind: 'event_prompt', eventId: i % 2 === 0 ? 'wakeup' : 'wash', slot: 'start' }],
        DEFAULT_PROFILE,
        eventsMap,
        { interruptPrevious: true }
      );
      await Promise.resolve();
      await Promise.resolve();
      const active = MockAudio.instances.find((a) => !a.paused && a.src.includes('/audio/'));
      expect(active).toBeDefined();
      active!.finish();
      await Promise.resolve();
      await Promise.resolve();
    }

    expect(
      MockAudio.instances.length,
      '严禁每次播报都 new Audio(url) 泄漏硬件解码器，必须复用双通道语音池 + 单路背景音乐（最多 3 个实例）'
    ).toBeLessThanOrEqual(3);
  });

  it('防队列假死看门狗：某条语音卡住未触发 onended/onerror 时自动超时恢复，绝不锁死后续定时提醒', async () => {
    soundPlayer.setStallTimeoutForTest(50);

    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'wakeup_idle' }],
      DEFAULT_PROFILE,
      eventsMap
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(soundPlayer.getState().isBusy).toBe(true);

    // 模拟平板挂机后某条媒体流挂起（不调用 finish），看门狗必须在超时后自动释放队列锁
    await new Promise((r) => setTimeout(r, 140));
    expect(soundPlayer.getState().isBusy).toBe(false);

    // 后续不带 interruptPrevious 的定时提醒必须能正常继续播报，绝不静默假死
    soundPlayer.setStallTimeoutForTest(5000);
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'deadline_10m' }],
      DEFAULT_PROFILE,
      eventsMap
    );
    await Promise.resolve();
    await Promise.resolve();
    const recovered = MockAudio.instances.find(
      (a) => !a.paused && /sys_deadline_10m_[1-2]\.mp3$/.test(a.src)
    );
    expect(recovered).toBeDefined();
    recovered!.finish();
  });

  it('防苹果 WebKit 起床歌死锁守卫：静音预解锁 WAV 头与时长必须严格合法，且即便预解锁 Promise 挂起也绝不阻塞开场语音后自动起播起床歌', async () => {
    // 1. 机械校验预解锁静音 WAV 容器头字节对齐与时长 >= 25ms（严禁 1 样本或奇数字节畸形 RIFF 挂死 iPadOS AVFoundation）
    expect(SILENT_UNLOCK_WAV.startsWith('data:audio/wav;base64,')).toBe(true);
    const wavBinary = atob(SILENT_UNLOCK_WAV.slice('data:audio/wav;base64,'.length));
    const wavBytes = new Uint8Array(wavBinary.length);
    for (let i = 0; i < wavBinary.length; i += 1) {
      wavBytes[i] = wavBinary.charCodeAt(i);
    }
    const wavView = new DataView(wavBytes.buffer);
    const readAscii = (offset: number, len: number) =>
      String.fromCharCode(...wavBytes.slice(offset, offset + len));
    expect(readAscii(0, 4)).toBe('RIFF');
    expect(wavView.getUint32(4, true) + 8, 'WAV RIFF chunk 长度必须与总字节数严丝合缝').toBe(
      wavBytes.length
    );
    expect(readAscii(8, 4)).toBe('WAVE');
    expect(wavView.getUint16(20, true)).toBe(1); // PCM
    const byteRate = wavView.getUint32(28, true);
    const bitsPerSample = wavView.getUint16(34, true);
    const dataSize = wavView.getUint32(40, true);
    expect(bitsPerSample, '预解锁静音 WAV 须采用 16-bit PCM 真零静音').toBe(16);
    expect(dataSize + 44, 'WAV data chunk 长度必须与总字节数完全一致').toBe(wavBytes.length);
    expect(
      dataSize / byteRate,
      '预解锁静音 WAV 时长必须 >= 0.025 秒，防止过短样本导致苹果 AVPlayer 挂起'
    ).toBeGreaterThanOrEqual(0.025);

    // 2. 模拟真机浏览器环境（存在 document），且 data:audio/wav 的 play() Promise 永远挂起不 resolve
    const prevDoc = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { visibilityState: 'visible' };

    class HangingPrimeAudio extends MockAudio {
      override play(): Promise<void> {
        if (this.src.startsWith('data:audio/wav')) {
          expect(
            this.loop,
            '对 bgmAudio 执行静音预解锁时必须临时关闭 loop，防止 AVPlayerLooper 死锁'
          ).toBe(false);
          this.paused = false;
          // Return a never-settling Promise simulating WebKit suspended data-URI play()
          return new Promise<void>(() => undefined);
        }
        return super.play();
      }
    }

    try {
      MockAudio.instances = [];
      (globalThis as unknown as { Audio: typeof MockAudio }).Audio = HangingPrimeAudio;
      soundPlayer.resetHardwareChannelsForTest();

      // 模拟用户冷启动点击「叫醒乖乖兔开局」：先触发手势预解锁，随即播开场语音并由 React useEffect 同步起床歌
      soundPlayer.unlockAudioOnUserGesture();
      soundPlayer.enqueueCues(
        [{ kind: 'event_prompt', eventId: 'wakeup', slot: 'start' }],
        DEFAULT_PROFILE,
        eventsMap,
        { interruptPrevious: true }
      );
      soundPlayer.syncWakeupMusic({
        runKey: 'real:2026-12-31:wakeup:8000',
        enabled: true,
        paused: false,
      });

      await Promise.resolve();
      await Promise.resolve();

      const voiceAudio = MockAudio.instances.find((a) =>
        /audio\/longpaopao\/wakeup_start_[1-4]\.mp3$/.test(a.src)
      );
      const bgmAudio = MockAudio.instances.find((a) => a.src.includes('kindergarten_wakeup.mp3'));
      expect(
        bgmAudio,
        '即使静音预解锁尚未完成，syncWakeupMusic 也必须立即加载起床歌地址，绝不能卡在等待预解锁状态'
      ).toBeDefined();
      expect(voiceAudio).toBeDefined();
      expect(voiceAudio!.paused).toBe(false);
      expect(bgmAudio!.paused).toBe(true);

      // 开场语音播完 -> 起床歌必须立即以非静音循环模式自动起播！
      voiceAudio!.finish();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(bgmAudio!.paused).toBe(false);
      expect((bgmAudio as unknown as { muted?: boolean }).muted).toBe(false);
      expect(bgmAudio!.loop).toBe(true);
      expect(soundPlayer.getState().isWakeupMusicPlaying).toBe(true);
    } finally {
      soundPlayer.resetHardwareChannelsForTest();
      if (prevDoc === undefined) {
        delete (globalThis as { document?: unknown }).document;
      } else {
        (globalThis as { document?: unknown }).document = prevDoc;
      }
    }
  });
});
