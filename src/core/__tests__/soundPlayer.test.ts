import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_EVENTS, DEFAULT_PROFILE } from '../defaults';
import { soundPlayer } from '../../audio/soundPlayer';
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

describe('SoundPlayer 事件音乐与语音协同播放', () => {
  const originalAudio = globalThis.Audio;

  beforeEach(() => {
    MockAudio.instances = [];
    (globalThis as unknown as { Audio: typeof MockAudio }).Audio = MockAudio;
    voicePoolPicker.reset();
    soundPlayer.stopAll();
  });

  afterEach(() => {
    soundPlayer.stopAll();
    (globalThis as unknown as { Audio: typeof Audio }).Audio = originalAudio;
    vi.restoreAllMocks();
  });

  it('开场先播乖乖兔语音，语音播完后自动起播内置起床歌，中途提醒时先暂停音乐播完再续播', async () => {
    // 1. Trigger wakeup start voice cue first
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'wakeup', slot: 'start', prependNickname: false }],
      DEFAULT_PROFILE,
      eventsMap,
      { interruptPrevious: true }
    );

    // 2. Sync event music while opening voice is still playing
    soundPlayer.syncEventMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      music: { kind: 'builtin', trackId: 'kindergarten_wakeup' },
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

    // Voice is playing -> music MUST wait (no overlap!)
    expect(voiceAudio!.paused).toBe(false);
    expect(bgmAudio!.paused).toBe(true);
    expect(soundPlayer.getState().isEventMusicPlaying).toBe(false);

    // 3. Finish opening voice -> music starts automatically and loops
    voiceAudio!.finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.loop).toBe(true);
    expect(soundPlayer.getState().isEventMusicPlaying).toBe(true);

    // 4. Mid-event system reminder arrives -> music pauses in place without resetting currentTime
    bgmAudio!.currentTime = 18.5;
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'deadline_10m', prependNickname: false }],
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

    // 5. Reminder finishes -> music resumes from exact spot
    reminderAudio!.finish();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.currentTime).toBe(18.5);

    // 6. Parent pauses event -> music pauses in place; resumes when parent resumes
    soundPlayer.syncEventMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      music: { kind: 'builtin', trackId: 'kindergarten_wakeup' },
      paused: true,
    });
    expect(bgmAudio!.paused).toBe(true);
    expect(bgmAudio!.currentTime).toBe(18.5);

    soundPlayer.syncEventMusic({
      runKey: 'real:2026-04-13:wakeup:1000',
      music: { kind: 'builtin', trackId: 'kindergarten_wakeup' },
      paused: false,
    });
    expect(bgmAudio!.paused).toBe(false);
    expect(bgmAudio!.currentTime).toBe(18.5);

    // 7. Complete / leave event -> music stops and resets immediately
    soundPlayer.stopEventMusic();
    expect(bgmAudio!.paused).toBe(true);
    expect(bgmAudio!.currentTime).toBe(0);
    expect(soundPlayer.getState().isEventMusicPlaying).toBe(false);
  });

  it('后台试听音乐不会叠音且可随时停止，试听结束恢复空闲状态', async () => {
    const previewPromise = soundPlayer.previewEventMusic('wakeup', {
      kind: 'builtin',
      trackId: 'kindergarten_wakeup',
    });
    expect(soundPlayer.getState().previewingMusicKey).toBe('wakeup');
    const previewAudio = MockAudio.instances.find((a) => a.src.includes('kindergarten_wakeup.mp3'));
    expect(previewAudio).toBeDefined();
    expect(previewAudio!.paused).toBe(false);

    soundPlayer.stopCurrent();
    await previewPromise;
    expect(previewAudio!.paused).toBe(true);
    expect(soundPlayer.getState().previewingMusicKey).toBeNull();
  });

  it('4 套全量音色均按当天衣服与早点选对应台词、且连续抽签不连撞', async () => {
    // 1. Outfit-aware dress start + breakfast-aware start on zhiying & longjielidou
    const zhiyingProfile = { ...DEFAULT_PROFILE, voicePackId: 'zhiying' as const };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'dress', slot: 'start', prependNickname: false }],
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
      [{ kind: 'event_prompt', eventId: 'breakfast', slot: 'start', prependNickname: false }],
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

    // 2. Anti-repeat picker never picks the exact same line twice in a row
    let prev = voicePoolPicker.pick('sys_sound_test');
    for (let i = 0; i < 8; i += 1) {
      const next = voicePoolPicker.pick('sys_sound_test');
      expect(next).not.toBe(prev);
      prev = next;
    }

    // 3. zhiqi pack also uses full 184-line filenames
    const zhiqiProfile = { ...DEFAULT_PROFILE, voicePackId: 'zhiqi' as const };
    soundPlayer.enqueueCues(
      [{ kind: 'event_prompt', eventId: 'wakeup', slot: 'start', prependNickname: false }],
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
    // Playing a story -> yarn interaction MUST be muted and must NOT interrupt story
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

    // Outside story -> yarn bat plays once, then immediate second bat is suppressed by 12s cooldown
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
});
