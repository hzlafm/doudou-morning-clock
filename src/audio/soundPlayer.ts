import { ADVENTURE_STORIES, DEFAULT_VOICE_PACK_ID, WAKEUP_MUSIC_TRACK } from '../core/defaults';
import type {
  BreakfastVariantId,
  ChildProfile,
  EventDefinition,
  GardenGuestId,
  OutfitVariantId,
  PromptSlot,
  SystemVoiceCueKey,
  VoiceCue,
  VoicePackId,
} from '../core/types';
import {
  FULL_SCRIPT_SHORT_AUDIO_KEYS,
  resolveBreakfastStartPool,
  resolveDressStartPool,
  voicePoolPicker,
  type VoicePoolId,
} from './voiceCatalog';

export interface VoiceCueContext {
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
}

const SYSTEM_CUE_TO_POOL: Record<SystemVoiceCueKey, VoicePoolId> = {
  board_mutter: 'board_mutter',
  board_idle_ask: 'board_ask',
  board_wait: 'board_wait',
  action_switch_board: 'action_switch_board',
  action_switch_toilet: 'action_switch_toilet',
  action_resume: 'action_resume',
  action_undo: 'action_undo',
  wakeup_idle: 'wakeup_idle',
  dress_mutter: 'dress_mutter',
  wash_mutter: 'wash_mutter',
  toilet_mutter: 'toilet_mutter',
  breakfast_mutter_early: 'breakfast_mutter_early',
  breakfast_mutter_late: 'breakfast_mutter_late',
  shoes_mutter_early: 'shoes_mutter_early',
  shoes_mutter_hat: 'shoes_mutter_hat',
  deadline_10m: 'sys_deadline_10m',
  deadline_5m: 'sys_deadline_5m',
  tight_schedule_cheer: 'sys_tight_cheer',
  overtime_first: 'sys_overtime_first',
  overtime_second: 'sys_overtime_second',
  toilet_8m_check: 'toilet_8m',
  depart_ontime: 'sys_depart_ontime',
  depart_late: 'sys_depart_late',
  yarn_start: 'yarn_start',
  yarn_bat: 'yarn_bat',
  yarn_pet: 'yarn_pet',
  yarn_roll: 'yarn_roll',
  yarn_dizzy: 'yarn_dizzy',
  yarn_end: 'yarn_end',
  story_end: 'story_end',
  meal_focus_nudge: 'meal_focus_nudge',
  dinner_eat_mutter_early: 'dinner_eat_mutter_early',
  dinner_eat_mutter_late: 'dinner_eat_mutter_late',
  dinner_complete_star: 'dinner_complete_star',
  dinner_board_ask: 'dinner_board_ask',
  bed_mode_nobath: 'bed_mode_nobath',
  bed_mode_bath: 'bed_mode_bath',
  bed_mode_washhair: 'bed_mode_washhair',
  bed_board_ask: 'bed_board_ask',
  bed_quick_done: 'bed_quick_done',
  bed_all_washed: 'bed_all_washed',
  bed_brush_mutter: 'bed_brush_mutter',
  bed_footbath_mutter: 'bed_footbath_mutter',
  bed_bath_mutter: 'bed_bath_mutter',
  bed_bath_hair_mutter: 'bed_bath_hair_mutter',
  bed_story_start_short: 'bed_story_start_short',
  bed_pretend_start_short: 'bed_pretend_start_short',
  bed_goodnight_star: 'bed_goodnight_star',
  bed_goodnight_auto: 'bed_goodnight_auto',
};

function isBedtimeEventId(eventId: string): boolean {
  return eventId.startsWith('bed_');
}

function resolveEventPoolId(
  ev: EventDefinition,
  slot: PromptSlot,
  mode: 'from_circle' | 'quick_swipe' | undefined,
  context?: VoiceCueContext
): VoicePoolId | null {
  if (ev.id === 'bed_brush') {
    if (slot === 'start') return 'bed_brush_start';
    if (slot === 'mid') return 'bed_brush_mid';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_brush_done';
    return null;
  }
  if (ev.id === 'bed_footbath') {
    if (slot === 'start') return 'bed_footbath_start';
    if (slot === 'mid') return 'bed_footbath_mid';
    if (slot === 'lastMin') return 'bed_footbath_last';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_footbath_done';
    return null;
  }
  if (ev.id === 'bed_wash_bum') {
    if (slot === 'start') return 'bed_wash_bum_start';
    if (slot === 'mid') return 'bed_wash_bum_mid';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_wash_bum_done';
    return null;
  }
  if (ev.id === 'bed_bath') {
    if (slot === 'start') return 'bed_bath_start';
    if (slot === 'mid') return 'bed_bath_mid';
    if (slot === 'lastMin') return 'bed_bath_last';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_bath_done';
    return null;
  }
  if (ev.id === 'bed_bath_hair') {
    if (slot === 'start') return 'bed_bath_hair_start';
    if (slot === 'mid') return 'bed_bath_hair_mid';
    if (slot === 'lastMin') return 'bed_bath_hair_last';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_bath_hair_done';
    return null;
  }
  if (ev.id === 'bed_blowdry') {
    if (slot === 'start') return 'bed_blowdry_start';
    if (slot === 'mid') return 'bed_blowdry_mid';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_blowdry_done';
    return null;
  }
  if (ev.id === 'bed_lotion') {
    if (slot === 'start') return 'bed_lotion_start';
    if (slot === 'mid') return 'bed_lotion_mid';
    if (slot === 'done') return mode === 'quick_swipe' ? 'bed_quick_done' : 'bed_lotion_done';
    return null;
  }
  if (ev.id === 'bed_story') {
    if (slot === 'start') return 'bed_story_start';
    return null;
  }
  if (ev.id === 'bed_pretend') {
    if (slot === 'start') return 'bed_pretend_start';
    if (slot === 'mid') return 'bed_pretend_mid';
    if (slot === 'lastMin') return 'bed_pretend_last2m';
    return null;
  }
  if (ev.id === 'dinner_wash') {
    if (slot === 'start') return 'dinner_wash_start';
    if (slot === 'mid') return 'dinner_wash_mid';
    if (slot === 'done') return 'dinner_wash_done';
    return null;
  }
  if (ev.id === 'dinner_eat') {
    if (slot === 'start') return 'dinner_eat_start';
    if (slot === 'mid') return 'dinner_eat_mid';
    if (slot === 'lastMin') return 'dinner_eat_last';
    if (slot === 'done') return 'dinner_eat_done';
    return null;
  }
  if (ev.id === 'dinner_rinse') {
    if (slot === 'start') return 'dinner_rinse_start';
    if (slot === 'mid') return 'dinner_rinse_mid';
    return null;
  }
  if (slot === 'done' && mode === 'quick_swipe') {
    return 'board_quick_done';
  }
  if (ev.id === 'wakeup') {
    if (slot === 'start') return 'wakeup_start';
    if (slot === 'done') return 'wakeup_done';
    return null;
  }
  if (ev.id === 'dress') {
    if (slot === 'start') return resolveDressStartPool(context?.outfitId);
    if (slot === 'mid') return 'dress_mid';
    if (slot === 'lastMin') return 'dress_last';
    if (slot === 'done') return 'dress_done';
    return null;
  }
  if (ev.id === 'wash') {
    if (slot === 'start') return 'wash_start';
    if (slot === 'mid') return 'wash_mid';
    if (slot === 'lastMin') return 'wash_last';
    if (slot === 'done') return 'wash_done';
    return null;
  }
  if (ev.id === 'toilet') {
    if (slot === 'start') return 'toilet_start';
    if (slot === 'done') return 'toilet_done';
    return null;
  }
  if (ev.id === 'breakfast') {
    if (slot === 'start') return resolveBreakfastStartPool(context?.breakfastId);
    if (slot === 'mid') return 'breakfast_mid';
    if (slot === 'lastMin') return 'breakfast_last';
    if (slot === 'done') return 'breakfast_done';
    return null;
  }
  if (ev.id === 'shoes') {
    if (slot === 'start') return 'shoes_start';
    if (slot === 'lastMin') return 'shoes_last';
    return null;
  }
  return null;
}

function shouldPlayChimeForSystemCue(cueKey: SystemVoiceCueKey): 'celebrate' | 'chime' | null {
  if (cueKey === 'depart_ontime' || cueKey === 'dinner_complete_star') return 'celebrate';
  if (cueKey === 'deadline_10m' || cueKey === 'deadline_5m') {
    return 'chime';
  }
  return null;
}

export const MEAL_FOCUS_NUDGE_COOLDOWN_MS = 8_000;
export const AUDIO_OFFLINE_CACHE_NAME = 'guaiguai-audio-v2';

/**
 * Generates a spec-compliant 40ms 16-bit 8kHz mono PCM silent WAV data URI (684 bytes).
 * Used to unlock reusable HTMLAudioElement channels on the first user gesture in iPadOS/iOS WebKit
 * without hanging AVFoundation (unlike 1-sample / malformed-RIFF micro-WAVs).
 */
function createSilentUnlockWavDataUri(): string {
  const sampleRate = 8000;
  const numSamples = 320; // 40ms
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      v.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // Mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeAscii(36, 'data');
  v.setUint32(40, dataBytes, true);
  if (typeof btoa !== 'function') return '';
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(bin)}`;
}

export const SILENT_UNLOCK_WAV = createSilentUnlockWavDataUri();

const VOICE_POOL_SIZE = 2;
const PRIME_SAFETY_TIMEOUT_MS = 900;
const DEFAULT_PLAYBACK_STALL_TIMEOUT_MS = 12_000;
const MAX_SINGLE_CLIP_WATCHDOG_MS = 95_000;

export interface SoundPlayerState {
  activeStoryKey: string | null;
  previewingVoiceId: VoicePackId | null;
  previewingWakeupMusic: boolean;
  isWakeupMusicPlaying: boolean;
  isBusy: boolean;
}

export interface WakeupMusicPlaybackSpec {
  runKey: string;
  enabled: boolean;
  paused: boolean;
}

const EVENT_MUSIC_VOLUME = 0.62;

function getNormalizedBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function resolveWakeupMusicUrl(): string {
  return `${getNormalizedBaseUrl()}music/${WAKEUP_MUSIC_TRACK.fileName}`;
}

function configureInlineAudioElement(audio: HTMLAudioElement): void {
  try {
    (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    if (typeof audio.setAttribute === 'function') {
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
    }
  } catch {
    // Ignore in minimal mock environments
  }
}

function configurePlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  try {
    const navWithSession = navigator as Navigator & {
      audioSession?: { type: string };
    };
    if (navWithSession.audioSession && navWithSession.audioSession.type !== 'playback') {
      navWithSession.audioSession.type = 'playback';
    }
  } catch {
    // Ignore on browsers without navigator.audioSession
  }
}

class SoundPlayer {
  private audioCtx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private voicePool: HTMLAudioElement[] = [];
  private voicePoolCursor = 0;
  private blessedElements = new WeakSet<HTMLAudioElement>();
  private primingElements = new WeakSet<HTMLAudioElement>();
  private globalGestureHooked = false;
  private stallTimeoutMs = DEFAULT_PLAYBACK_STALL_TIMEOUT_MS;

  private queue: Array<{ token: number; run: () => Promise<void> }> = [];
  private isPlaying = false;
  private drainGeneration = 0;
  private playbackToken = 0;
  private activeStoryKey: string | null = null;
  private previewingVoiceId: VoicePackId | null = null;
  private previewingWakeupMusic = false;
  private activeWaitCancel: (() => void) | null = null;
  private activeAudioCancel: (() => void) | null = null;
  private speechActive = false;

  // Dedicated wakeup song background channel (reuses a single HTMLAudioElement for iOS Safari reliability)
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmRunKey: string | null = null;
  private bgmReady = false;
  private bgmPausedByParent = false;
  private bgmIsPlaying = false;
  private bgmNeedsGestureRetry = false;

  // Gentle background offline cache warmer state (warms ONLY the active voice pack, 1 file at a time)
  private warmingPackId: VoicePackId | null = null;
  private warmedPacks = new Set<VoicePackId>();
  private warmJobId = 0;

  private listeners = new Set<(state: SoundPlayerState) => void>();

  constructor() {
    this.installGlobalGestureUnlockHooks();
  }

  private installGlobalGestureUnlockHooks(): void {
    if (
      this.globalGestureHooked ||
      typeof window === 'undefined' ||
      typeof document === 'undefined'
    ) {
      return;
    }
    this.globalGestureHooked = true;
    const onUserGesture = () => {
      this.unlockAudioOnUserGesture();
    };
    window.addEventListener('pointerdown', onUserGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onUserGesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.resumeAudioContextIfInterrupted();
        if (this.bgmNeedsGestureRetry) {
          this.resumeBgmIfEligible();
        }
      }
    });
  }

  subscribe(listener: (state: SoundPlayerState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): SoundPlayerState {
    return {
      activeStoryKey: this.activeStoryKey,
      previewingVoiceId: this.previewingVoiceId,
      previewingWakeupMusic: this.previewingWakeupMusic,
      isWakeupMusicPlaying: this.bgmIsPlaying,
      isBusy:
        this.isPlaying ||
        this.activeStoryKey !== null ||
        this.previewingVoiceId !== null ||
        this.previewingWakeupMusic ||
        this.currentAudio !== null,
    };
  }

  private emitState(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
  }

  private isForegroundActive(): boolean {
    return (
      this.isPlaying ||
      this.queue.length > 0 ||
      this.currentAudio !== null ||
      this.activeStoryKey !== null ||
      this.previewingVoiceId !== null ||
      this.previewingWakeupMusic
    );
  }

  /**
   * Acquires one of the 2 reusable foreground voice channels instead of allocating
   * unbounded `new Audio()` instances (prevents iPadOS AVPlayer decoder exhaustion and
   * preserves user-gesture unlock across timer-driven scheduled reminders).
   */
  private acquireVoiceAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (this.voicePool.length < VOICE_POOL_SIZE) {
      const audio = new Audio();
      audio.preload = 'auto';
      configureInlineAudioElement(audio);
      this.voicePool.push(audio);
      this.voicePoolCursor = this.voicePool.length % VOICE_POOL_SIZE;
      return audio;
    }
    const idx = this.voicePoolCursor % VOICE_POOL_SIZE;
    this.voicePoolCursor = (idx + 1) % VOICE_POOL_SIZE;
    const candidate = this.voicePool[idx];
    if (candidate === this.currentAudio) {
      const alt = this.voicePool[(idx + 1) % VOICE_POOL_SIZE];
      return alt ?? candidate;
    }
    return candidate;
  }

  private ensureVoicePoolCreated(): void {
    if (typeof Audio === 'undefined') return;
    while (this.voicePool.length < VOICE_POOL_SIZE) {
      const audio = new Audio();
      audio.preload = 'auto';
      configureInlineAudioElement(audio);
      this.voicePool.push(audio);
    }
  }

  private ensureBgmAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.bgmAudio) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = EVENT_MUSIC_VOLUME;
      configureInlineAudioElement(audio);
      audio.onplay = () => {
        if (this.primingElements.has(audio)) return;
        this.blessedElements.add(audio);
        this.bgmIsPlaying = true;
        this.bgmNeedsGestureRetry = false;
        this.emitState();
      };
      audio.onpause = () => {
        if (this.primingElements.has(audio)) return;
        this.bgmIsPlaying = false;
        this.emitState();
      };
      audio.onerror = () => {
        if (this.primingElements.has(audio)) return;
        this.bgmIsPlaying = false;
        this.bgmReady = false;
        this.emitState();
      };
      this.bgmAudio = audio;
    }
    return this.bgmAudio;
  }

  private resumeAudioContextIfInterrupted(): void {
    if (!this.audioCtx) return;
    // Handles BOTH standard 'suspended' AND iPadOS/iOS WebKit's 'interrupted' AudioContext state
    const state = this.audioCtx.state as string;
    if (state !== 'running' && state !== 'closed') {
      try {
        void this.audioCtx.resume().catch(() => undefined);
      } catch {
        // Ignore
      }
    }
  }

  private primeSingleElementOnGesture(audio: HTMLAudioElement, isBgm: boolean): void {
    if (typeof document === 'undefined' || !SILENT_UNLOCK_WAV) return;
    if (this.blessedElements.has(audio) || this.primingElements.has(audio)) return;
    if (audio === this.currentAudio) return;
    if (isBgm && (this.bgmIsPlaying || this.bgmReady || this.bgmRunKey !== null)) return;
    if (!audio.paused) return;

    this.primingElements.add(audio);
    const restoreVolume = isBgm ? EVENT_MUSIC_VOLUME : 1;
    let primeSettled = false;
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const finalizePrime = (ok: boolean) => {
      if (primeSettled) return;
      primeSettled = true;
      if (safetyTimer !== null) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (!this.primingElements.has(audio)) return;
      this.primingElements.delete(audio);
      if (ok) {
        this.blessedElements.add(audio);
      }
      try {
        audio.pause();
        audio.muted = false;
        audio.loop = isBgm;
        audio.volume = restoreVolume;
      } catch {
        // Ignore
      }
    };

    // Hard safety bound so primingElements can NEVER stay stuck if WebKit suspends a data-URI play()
    safetyTimer = setTimeout(() => finalizePrime(false), PRIME_SAFETY_TIMEOUT_MS);

    try {
      // Must disable loop while priming so AVFoundation never attempts AVPlayerLooper on a 40ms clip
      audio.loop = false;
      audio.muted = true;
      audio.src = SILENT_UNLOCK_WAV;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => finalizePrime(true)).catch(() => finalizePrime(false));
      } else {
        finalizePrime(true);
      }
    } catch {
      finalizePrime(false);
    }
  }

  unlockAudioOnUserGesture(): void {
    configurePlaybackAudioSession();
    try {
      if (typeof window !== 'undefined') {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx && !this.audioCtx) {
          const ctx = new Ctx();
          ctx.onstatechange = () => {
            // Do not auto-loop when hidden; recover promptly when visible
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
              const st = ctx.state as string;
              if (st === 'interrupted') {
                void ctx.resume().catch(() => undefined);
              }
            }
          };
          this.audioCtx = ctx;
        }
      }
      this.resumeAudioContextIfInterrupted();
    } catch {
      // Ignore
    }

    const bgm = this.ensureBgmAudioElement();
    if (typeof document !== 'undefined') {
      this.ensureVoicePoolCreated();
      for (const el of this.voicePool) {
        this.primeSingleElementOnGesture(el, false);
      }
      if (bgm) {
        this.primeSingleElementOnGesture(bgm, true);
      }
    }

    if (this.bgmNeedsGestureRetry) {
      this.resumeBgmIfEligible();
    }
  }

  playGentleChime(kind: 'chime' | 'celebrate' = 'chime'): void {
    try {
      this.unlockAudioOnUserGesture();
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      if ((ctx.state as string) !== 'running') return;
      const now = ctx.currentTime;
      const notes = kind === 'celebrate' ? [523.25, 659.25, 783.99] : [587.33, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.13);
        gain.gain.setValueAtTime(0.001, now + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.13 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.48);
      });
    } catch {
      // Ignore audio synth error
    }
  }

  private pauseBgmInPlace(): void {
    if (!this.bgmAudio || this.primingElements.has(this.bgmAudio)) return;
    try {
      if (!this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
    } catch {
      // Ignore
    }
    if (this.bgmIsPlaying) {
      this.bgmIsPlaying = false;
      this.emitState();
    }
  }

  private resumeBgmIfEligible(): void {
    if (!this.bgmAudio || !this.bgmReady || !this.bgmRunKey) return;
    if (this.primingElements.has(this.bgmAudio)) return;
    if (this.bgmPausedByParent || this.isForegroundActive()) return;
    try {
      this.bgmAudio.muted = false;
      this.bgmAudio.loop = true;
      this.bgmAudio.volume = EVENT_MUSIC_VOLUME;
      const playPromise = this.bgmAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.bgmIsPlaying = false;
          this.bgmNeedsGestureRetry = true;
          this.emitState();
        });
      }
    } catch {
      this.bgmIsPlaying = false;
      this.bgmNeedsGestureRetry = true;
      this.emitState();
    }
  }

  private loadAndMaybeStartBgm(audio: HTMLAudioElement): void {
    try {
      audio.pause();
      audio.muted = false;
      audio.loop = true;
      audio.volume = EVENT_MUSIC_VOLUME;
      audio.src = resolveWakeupMusicUrl();
      audio.load();
    } catch {
      // Ignore media reset errors in restricted environments
    }
    this.bgmReady = true;
    if (!this.bgmPausedByParent) {
      this.resumeBgmIfEligible();
    }
  }

  stopWakeupMusic(): void {
    this.bgmRunKey = null;
    this.bgmReady = false;
    this.bgmPausedByParent = false;
    this.bgmNeedsGestureRetry = false;
    if (this.bgmAudio) {
      this.primingElements.delete(this.bgmAudio);
      try {
        this.bgmAudio.pause();
        if (typeof this.bgmAudio.readyState !== 'number' || this.bgmAudio.readyState > 0) {
          this.bgmAudio.currentTime = 0;
        }
      } catch {
        // Ignore WebKit InvalidStateError when readyState === HAVE_NOTHING
      }
    }
    if (this.bgmIsPlaying) {
      this.bgmIsPlaying = false;
      this.emitState();
    }
  }

  syncWakeupMusic(spec: WakeupMusicPlaybackSpec | null): void {
    if (!spec || !spec.enabled) {
      this.stopWakeupMusic();
      return;
    }

    if (spec.runKey === this.bgmRunKey) {
      this.bgmPausedByParent = spec.paused;
      if (spec.paused) {
        this.pauseBgmInPlace();
      } else {
        this.resumeBgmIfEligible();
      }
      return;
    }

    this.stopWakeupMusic();
    const audio = this.ensureBgmAudioElement();
    if (!audio) return;

    this.bgmRunKey = spec.runKey;
    this.bgmPausedByParent = spec.paused;
    this.primingElements.delete(audio);
    this.loadAndMaybeStartBgm(audio);
  }

  isSpeaking(): boolean {
    return Boolean(this.speechActive && this.currentAudio && !this.currentAudio.paused);
  }

  getSpeechLevel(): number {
    if (!this.isSpeaking() || !this.currentAudio) return 0;
    const t =
      typeof this.currentAudio.currentTime === 'number' && this.currentAudio.currentTime > 0
        ? this.currentAudio.currentTime
        : Date.now() * 0.001;
    const syllable = Math.sin(t * 16.5) * 0.52 + Math.sin(t * 25.3 + 0.8) * 0.28 + 0.28;
    const phrase = 0.62 + 0.38 * Math.sin(t * 3.4);
    return Math.min(1, Math.max(0, syllable * phrase * 0.72));
  }

  stopCurrent(): void {
    this.playbackToken += 1;
    this.drainGeneration += 1;
    this.queue = [];
    this.activeStoryKey = null;
    this.previewingVoiceId = null;
    this.previewingWakeupMusic = false;
    this.speechActive = false;
    if (this.activeWaitCancel) {
      const cancel = this.activeWaitCancel;
      this.activeWaitCancel = null;
      cancel();
    }
    if (this.activeAudioCancel) {
      const cancelAudio = this.activeAudioCancel;
      this.activeAudioCancel = null;
      cancelAudio();
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.currentAudio = null;
    }
    this.isPlaying = false;
    this.emitState();
  }

  stopAll(): void {
    this.lastYarnPlayChatterAtMs = 0;
    this.lastMealFocusNudgeAtMs = 0;
    this.stopWakeupMusic();
    this.stopCurrent();
  }

  /**
   * Test-only helper to clear pooled mock audio instances between isolated unit tests
   * without sacrificing pooled element reuse during real app `stopAll()` transitions.
   */
  resetHardwareChannelsForTest(): void {
    this.stopAll();
    this.voicePool = [];
    this.voicePoolCursor = 0;
    this.bgmAudio = null;
    this.blessedElements = new WeakSet<HTMLAudioElement>();
    this.primingElements = new WeakSet<HTMLAudioElement>();
    this.stallTimeoutMs = DEFAULT_PLAYBACK_STALL_TIMEOUT_MS;
  }

  setStallTimeoutForTest(ms: number): void {
    this.stallTimeoutMs = Math.max(20, ms);
  }

  /**
   * Gently caches full 200-OK MP3 files for ONLY the active voice pack + wakeup song
   * during browser idle time (1 file at a time, paused when hidden or speaking), so
   * Workbox's RangeRequestsPlugin can serve valid 206 Partial Content responses offline
   * on iPadOS Safari without a 115MB 1,268-file install storm.
   */
  warmVoicePackOfflineCache(voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID): void {
    if (
      typeof window === 'undefined' ||
      typeof document === 'undefined' ||
      typeof fetch !== 'function' ||
      !('caches' in window)
    ) {
      return;
    }
    const pack = voicePackId || DEFAULT_VOICE_PACK_ID;
    if (this.warmedPacks.has(pack) || this.warmingPackId === pack) {
      return;
    }
    this.warmingPackId = pack;
    const jobId = ++this.warmJobId;
    const base = getNormalizedBaseUrl();
    const priorityKeys = new Set([
      'wakeup_start_1',
      'wakeup_start_2',
      'wakeup_start_3',
      'wakeup_start_4',
    ]);
    const priorityUrls = [
      resolveWakeupMusicUrl(),
      ...Array.from(priorityKeys).map((k) => `${base}audio/${pack}/${k}.mp3`),
    ];
    const remainingUrls = [
      ...FULL_SCRIPT_SHORT_AUDIO_KEYS.filter((k) => !priorityKeys.has(k)).map(
        (k) => `${base}audio/${pack}/${k}.mp3`
      ),
      ...ADVENTURE_STORIES.map((s) => `${base}audio/${pack}/${s.audioKey}.mp3`),
    ];
    const urls = [...priorityUrls, ...remainingUrls];

    void (async () => {
      // Cache wakeup song + opening wakeup lines promptly at 2.5s, then trickle remaining clips
      await new Promise((r) => setTimeout(r, 2500));
      if (jobId !== this.warmJobId) return;
      try {
        const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
        for (let idx = 0; idx < urls.length; idx += 1) {
          const url = urls[idx];
          if (jobId !== this.warmJobId) return;
          if (idx === priorityUrls.length) {
            await new Promise((r) => setTimeout(r, 5000));
            if (jobId !== this.warmJobId) return;
          }
          while (
            typeof document !== 'undefined' &&
            (document.visibilityState === 'hidden' || this.isForegroundActive())
          ) {
            await new Promise((r) => setTimeout(r, 1500));
            if (jobId !== this.warmJobId) return;
          }
          const existing = await cache.match(url);
          if (existing) continue;
          try {
            const resp = await fetch(url, { credentials: 'same-origin' });
            if (resp.ok && resp.status === 200) {
              // Ensure full 200 response is stored even before SW claims the very first page load
              const alreadyStored = await cache.match(url);
              if (!alreadyStored) {
                await cache.put(url, resp.clone());
              }
            }
          } catch {
            // Offline or transient network blip; stop warming quietly until next session/switch
            this.warmingPackId = null;
            return;
          }
          await new Promise((r) => setTimeout(r, 160));
        }
        if (jobId === this.warmJobId) {
          this.warmedPacks.add(pack);
          this.warmingPackId = null;
        }
      } catch {
        if (jobId === this.warmJobId) {
          this.warmingPackId = null;
        }
      }
    })();
  }

  private waitCancellable(ms: number, token: number): Promise<void> {
    if (token !== this.playbackToken) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (this.activeWaitCancel === finish) {
          this.activeWaitCancel = null;
        }
        resolve();
      };
      const timer = setTimeout(finish, ms);
      this.activeWaitCancel = finish;
    });
  }

  private playUrlOnce(
    url: string,
    token: number,
    onStarted?: () => void,
    isSpeech = true
  ): Promise<boolean> {
    if (token !== this.playbackToken) {
      return Promise.resolve(false);
    }
    const audio = this.acquireVoiceAudioElement();
    if (!audio) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      this.primingElements.delete(audio);
      try {
        audio.onended = null;
        audio.onerror = null;
        if (!audio.paused) {
          audio.pause();
        }
        audio.muted = false;
        audio.loop = false;
        audio.volume = 1;
        audio.src = url;
        audio.currentTime = 0;
      } catch {
        // Ignore
      }

      this.currentAudio = audio;
      this.speechActive = isSpeech;
      this.emitState();

      let settled = false;
      let retriedOnce = false;
      let startedNotified = false;
      let lastObservedTime = -1;
      let lastProgressWallMs = Date.now();
      const clipStartedWallMs = lastProgressWallMs;

      const clearWatchdog = () => {
        if (watchdogTimer !== null) {
          clearInterval(watchdogTimer);
          watchdogTimer = null;
        }
      };

      const cleanup = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearWatchdog();
        if (this.activeAudioCancel === cancelAudio) {
          this.activeAudioCancel = null;
        }
        audio.onended = null;
        audio.onerror = null;
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          this.speechActive = false;
        }
        this.emitState();
        resolve(ok);
      };

      const cancelAudio = () => {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore
        }
        cleanup(false);
      };

      const attemptPlay = () => {
        if (settled || token !== this.playbackToken) {
          cleanup(false);
          return;
        }
        lastProgressWallMs = Date.now();
        try {
          const p = audio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (settled || token !== this.playbackToken) return;
              this.blessedElements.add(audio);
              lastProgressWallMs = Date.now();
              if (!startedNotified && onStarted) {
                startedNotified = true;
                onStarted();
              }
            }).catch((err: unknown) => {
              if (settled) return;
              const errName =
                err && typeof err === 'object' && 'name' in err
                  ? String((err as { name?: unknown }).name)
                  : '';
              if (errName === 'NotAllowedError' || errName === 'AbortError') {
                cleanup(false);
                return;
              }
              handleFailureOrRetry();
            });
          } else {
            this.blessedElements.add(audio);
            if (!startedNotified && onStarted) {
              startedNotified = true;
              onStarted();
            }
          }
        } catch {
          handleFailureOrRetry();
        }
      };

      const handleFailureOrRetry = () => {
        if (settled) return;
        // Only retry in a real browser environment once on transient media/network hiccup
        if (!retriedOnce && typeof document !== 'undefined' && token === this.playbackToken) {
          retriedOnce = true;
          try {
            audio.load();
          } catch {
            // Ignore
          }
          attemptPlay();
          return;
        }
        cleanup(false);
      };

      // Anti-deadlock watchdog: if iPadOS Safari stalls mid-stream or play() hangs without
      // firing onended/onerror, recover cleanly so drainQueue() never freezes subsequent voices!
      const checkIntervalMs = Math.min(1000, Math.max(25, Math.floor(this.stallTimeoutMs / 3)));
      let watchdogTimer: ReturnType<typeof setInterval> | null = setInterval(() => {
        if (settled || token !== this.playbackToken) {
          cleanup(false);
          return;
        }
        const now = Date.now();
        if (now - clipStartedWallMs > MAX_SINGLE_CLIP_WATCHDOG_MS) {
          cancelAudio();
          return;
        }
        const curT = typeof audio.currentTime === 'number' ? audio.currentTime : 0;
        if (!audio.paused && curT > 0 && curT !== lastObservedTime) {
          lastObservedTime = curT;
          lastProgressWallMs = now;
          return;
        }
        if (now - lastProgressWallMs >= this.stallTimeoutMs) {
          try {
            audio.pause();
          } catch {
            // Ignore
          }
          handleFailureOrRetry();
        }
      }, checkIntervalMs);

      this.activeAudioCancel = cancelAudio;
      audio.onended = () => cleanup(true);
      audio.onerror = () => handleFailureOrRetry();
      attemptPlay();
    });
  }

  async playPrepackagedFile(
    fileKey: string,
    voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID,
    token = this.playbackToken,
    onStarted?: () => void
  ): Promise<boolean> {
    if (!fileKey || token !== this.playbackToken) return false;
    const normalizedBase = getNormalizedBaseUrl();
    const pack = voicePackId || DEFAULT_VOICE_PACK_ID;
    return this.playUrlOnce(`${normalizedBase}audio/${pack}/${fileKey}.mp3`, token, onStarted);
  }

  async previewWakeupMusic(): Promise<boolean> {
    this.stopAll();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.previewingWakeupMusic = true;
    this.emitState();

    const ok = await this.playUrlOnce(resolveWakeupMusicUrl(), token, undefined, false);

    if (token === this.playbackToken) {
      this.previewingWakeupMusic = false;
      this.emitState();
    }
    return ok;
  }

  private lastYarnPlayChatterAtMs = 0;
  private lastGuestSoundAtMs = 0;
  private lastMealFocusNudgeAtMs = 0;

  playMealFocusNudge(voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID): boolean {
    if (this.activeStoryKey !== null || this.isPlaying || this.currentAudio !== null) {
      return false;
    }
    const now = Date.now();
    if (now - this.lastMealFocusNudgeAtMs < MEAL_FOCUS_NUDGE_COOLDOWN_MS) {
      return false;
    }
    this.lastMealFocusNudgeAtMs = now;
    this.unlockAudioOnUserGesture();
    const audioKey = voicePoolPicker.pick('meal_focus_nudge');
    const token = this.playbackToken;
    this.queue.push({
      token,
      run: async () => {
        if (token !== this.playbackToken) return;
        await this.playPrepackagedFile(audioKey, voicePackId, token);
      },
    });
    void this.drainQueue();
    return true;
  }

  resetMealFocusNudgeCooldown(): void {
    this.lastMealFocusNudgeAtMs = 0;
  }

  enqueueCues(
    cues: VoiceCue[],
    profile: ChildProfile,
    eventsMap: Record<string, EventDefinition>,
    options?: { interruptPrevious?: boolean; context?: VoiceCueContext }
  ): void {
    if (cues.length === 0) return;
    // Pause wakeup music cleanly so voice prompts and music NEVER overlap
    this.pauseBgmInPlace();

    if (
      this.activeStoryKey !== null ||
      this.previewingVoiceId !== null ||
      this.previewingWakeupMusic ||
      options?.interruptPrevious
    ) {
      this.stopCurrent();
    }
    const token = this.playbackToken;
    const voicePackId = profile.voicePackId || DEFAULT_VOICE_PACK_ID;

    for (const cue of cues) {
      this.queue.push({
        token,
        run: async () => {
          if (token !== this.playbackToken) return;
          if (cue.kind === 'event_prompt') {
            const ev = eventsMap[cue.eventId];
            if (!ev) return;

            if (cue.slot === 'done' && !isBedtimeEventId(ev.id)) {
              this.playGentleChime('celebrate');
            }

            const poolId = resolveEventPoolId(ev, cue.slot, cue.mode, options?.context);
            const prepackagedKey: string | null = poolId ? voicePoolPicker.pick(poolId) : null;

            if (prepackagedKey) {
              await this.playPrepackagedFile(prepackagedKey, voicePackId, token);
            } else {
              if (cue.slot !== 'done' && !isBedtimeEventId(ev.id)) {
                this.playGentleChime('chime');
              }
              await this.waitCancellable(480, token);
            }
          } else {
            const poolId = SYSTEM_CUE_TO_POOL[cue.cueKey];
            const audioKey = voicePoolPicker.pick(poolId);

            const chimeKind = shouldPlayChimeForSystemCue(cue.cueKey);
            if (chimeKind) {
              this.playGentleChime(chimeKind);
            }
            if (token !== this.playbackToken) return;
            await this.playPrepackagedFile(audioKey, voicePackId, token);
          }
        },
      });
    }
    void this.drainQueue();
  }

  playRewardInteraction(
    kind: 'start' | 'bat' | 'pet' | 'roll' | 'dizzy' | 'end',
    voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID
  ): void {
    if (this.activeStoryKey !== null) return;

    const isChatter = kind === 'bat' || kind === 'pet' || kind === 'roll' || kind === 'dizzy';
    const now = Date.now();
    if (isChatter) {
      if (this.isPlaying || this.currentAudio !== null) return;
      if (now - this.lastYarnPlayChatterAtMs < 12_000) return;
      this.lastYarnPlayChatterAtMs = now;
    } else {
      this.stopCurrent();
      if (kind === 'start') {
        this.lastYarnPlayChatterAtMs = now;
      }
    }

    const poolId: VoicePoolId = `yarn_${kind}`;
    const audioKey = voicePoolPicker.pick(poolId);
    const token = this.playbackToken;
    this.queue.push({
      token,
      run: async () => {
        if (token !== this.playbackToken) return;
        await this.playPrepackagedFile(audioKey, voicePackId, token);
      },
    });
    void this.drainQueue();
  }

  playGuestPetSound(guestId: GardenGuestId): void {
    if (this.activeStoryKey !== null) return;
    if (this.isPlaying || this.currentAudio !== null) return;
    const nowMs = Date.now();
    if (nowMs - this.lastGuestSoundAtMs < 2200) return;
    this.lastGuestSoundAtMs = nowMs;

    try {
      this.unlockAudioOnUserGesture();
      if (!this.audioCtx || (this.audioCtx.state as string) !== 'running') return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      if (guestId === 'orange_cat' || guestId === 'black_cat') {
        const base = guestId === 'orange_cat' ? 560 : 510;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(base * 0.92, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.13);
        osc.frequency.exponentialRampToValueAtTime(base * 0.86, now + 0.34);
        overtone.frequency.setValueAtTime(base * 1.84, now);
        overtone.frequency.exponentialRampToValueAtTime(base * 2.76, now + 0.13);
        overtone.frequency.exponentialRampToValueAtTime(base * 1.72, now + 0.34);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1650, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
        osc.connect(filter);
        overtone.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        overtone.start(now);
        osc.stop(now + 0.38);
        overtone.stop(now + 0.38);
      } else if (guestId === 'hamster') {
        [0, 0.13].forEach((offset, i) => {
          const t = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const f0 = i === 0 ? 1180 : 1320;
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * 1.36, t + 0.045);
          osc.frequency.exponentialRampToValueAtTime(f0 * 1.06, t + 0.09);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.055, t + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.11);
        });
      } else {
        const isSmallDog = guestId === 'pug_dog' || guestId === 'dachshund_dog';
        const fStart = isSmallDog ? 360 : 275;
        const fPeak = isSmallDog ? 520 : 390;
        const fEnd = isSmallDog ? 260 : 200;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(fStart, now);
        osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.17);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1250, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.095, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    } catch {
      // Ignore WebAudio block
    }
  }

  async playStoryTrack(
    storyAudioKey: string,
    voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID,
    onEnded?: () => void
  ): Promise<boolean> {
    this.stopAll();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.activeStoryKey = storyAudioKey;
    this.emitState();
    this.playGentleChime('celebrate');
    const ok = await this.playPrepackagedFile(storyAudioKey, voicePackId, token);
    if (token === this.playbackToken) {
      this.activeStoryKey = null;
      this.emitState();
      if (onEnded) onEnded();
    }
    return ok;
  }

  playStoryEndFarewell(voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID): void {
    const audioKey = voicePoolPicker.pick('story_end');
    const token = this.playbackToken;
    this.queue.push({
      token,
      run: async () => {
        if (token !== this.playbackToken) return;
        await this.playPrepackagedFile(audioKey, voicePackId, token);
      },
    });
    void this.drainQueue();
  }

  async playVoicePackPreview(voicePackId: VoicePackId, onStarted?: () => void): Promise<boolean> {
    this.stopAll();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.previewingVoiceId = voicePackId;
    this.emitState();
    const testKey = voicePoolPicker.pick('sys_sound_test');
    const ok = await this.playPrepackagedFile(testKey, voicePackId, token, onStarted);
    if (token === this.playbackToken) {
      this.previewingVoiceId = null;
      this.emitState();
    }
    return ok;
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlaying) return;
    const gen = ++this.drainGeneration;
    this.isPlaying = true;
    this.pauseBgmInPlace();
    this.emitState();
    while (this.queue.length > 0 && gen === this.drainGeneration) {
      const item = this.queue.shift();
      if (!item || item.token !== this.playbackToken) {
        continue;
      }
      await item.run();
    }
    if (gen === this.drainGeneration) {
      this.isPlaying = false;
      this.emitState();
      this.resumeBgmIfEligible();
    }
  }
}

export const soundPlayer = new SoundPlayer();
