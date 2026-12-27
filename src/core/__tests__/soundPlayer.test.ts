import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_EVENTS, DEFAULT_PROFILE } from '../defaults';
import { soundPlayer } from '../../audio/soundPlayer';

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
    soundPlayer.stopAll();
  });

  afterEach(() => {
    soundPlayer.stopAll();
    (globalThis as unknown as { Audio: typeof Audio }).Audio = originalAudio;
    vi.restoreAllMocks();
  });

  it('开场先播豆豆兔语音，语音播完后自动起播内置起床歌，中途提醒时先暂停音乐播完再续播', async () => {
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

    const voiceAudio = MockAudio.instances.find((a) => a.src.includes('wakeup_start.mp3'));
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
    const reminderAudio = MockAudio.instances.find((a) => a.src.includes('sys_deadline_10m.mp3'));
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
});
