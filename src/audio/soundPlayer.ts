import { BUILT_IN_MUSIC_BY_ID, DEFAULT_VOICE_PACK_ID } from '../core/defaults';
import type {
  BreakfastVariantId,
  BuiltInMusicId,
  ChildProfile,
  EventDefinition,
  EventMusicConfig,
  GardenGuestId,
  OutfitVariantId,
  PromptSlot,
  SystemVoiceCueKey,
  VoiceCue,
  VoicePackId,
} from '../core/types';
import { loadAudioBlob } from '../storage/localDb';
import {
  isFullScriptVoicePack,
  resolveBreakfastStartPool,
  resolveDressStartPool,
  voicePoolPicker,
  type VoicePoolId,
} from './voiceCatalog';

export interface VoiceCueContext {
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
}

const SYSTEM_CUE_TO_POOL: Partial<Record<SystemVoiceCueKey, VoicePoolId>> = {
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
  overtime_gentle: 'sys_overtime_first',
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
};

function resolveEventPoolId(
  ev: EventDefinition,
  slot: PromptSlot,
  mode: 'from_circle' | 'quick_swipe' | undefined,
  context?: VoiceCueContext
): VoicePoolId | null {
  if (slot === 'done' && mode === 'quick_swipe') {
    return 'board_quick_done';
  }
  if (!ev.isBuiltIn) {
    if (slot === 'start') return 'custom_start';
    if (slot === 'done') return 'custom_done';
    return null;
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
  if (cueKey === 'depart_ontime') return 'celebrate';
  if (cueKey === 'deadline_10m' || cueKey === 'deadline_5m' || cueKey === 'resume_chime') {
    return 'chime';
  }
  return null;
}

export interface SoundPlayerState {
  activeStoryKey: string | null;
  previewingVoiceId: VoicePackId | null;
  previewingMusicKey: string | null;
  isEventMusicPlaying: boolean;
  isBusy: boolean;
}

export interface EventMusicPlaybackSpec {
  runKey: string;
  music: EventMusicConfig;
  paused: boolean;
}

const EVENT_MUSIC_VOLUME = 0.62;

function getNormalizedBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function resolveBuiltInMusicUrl(trackId: BuiltInMusicId): string {
  const fileName = BUILT_IN_MUSIC_BY_ID[trackId]?.fileName ?? 'kindergarten_wakeup.mp3';
  return `${getNormalizedBaseUrl()}music/${fileName}`;
}

function buildMusicSignature(runKey: string, music: EventMusicConfig): string | null {
  if (music.kind === 'none') return null;
  if (music.kind === 'builtin') return `${runKey}|builtin:${music.trackId}`;
  return `${runKey}|custom:${music.blobId}`;
}

class SoundPlayer {
  private audioCtx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private queue: Array<{ token: number; run: () => Promise<void> }> = [];
  private isPlaying = false;
  private drainGeneration = 0;
  private playbackToken = 0;
  private activeStoryKey: string | null = null;
  private previewingVoiceId: VoicePackId | null = null;
  private previewingMusicKey: string | null = null;
  private activeWaitCancel: (() => void) | null = null;
  private activeAudioCancel: (() => void) | null = null;

  // Real-time speech RMS analyser for bunny lip-sync (safely bypassed if AudioContext isn't running)
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private activeMediaSource: MediaElementAudioSourceNode | null = null;
  private activeAnalyserAudio: HTMLAudioElement | null = null;
  private speechActive = false;

  // Dedicated event background music channel (reuses a single HTMLAudioElement for iOS Safari reliability)
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmObjectUrl: string | null = null;
  private bgmToken = 0;
  private bgmSignature: string | null = null;
  private bgmReady = false;
  private bgmPausedByParent = false;
  private bgmIsPlaying = false;
  private bgmNeedsGestureRetry = false;

  private listeners = new Set<(state: SoundPlayerState) => void>();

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
      previewingMusicKey: this.previewingMusicKey,
      isEventMusicPlaying: this.bgmIsPlaying,
      isBusy:
        this.isPlaying ||
        this.activeStoryKey !== null ||
        this.previewingVoiceId !== null ||
        this.previewingMusicKey !== null ||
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
      this.previewingMusicKey !== null
    );
  }

  private ensureBgmAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.bgmAudio) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = EVENT_MUSIC_VOLUME;
      audio.onplay = () => {
        this.bgmIsPlaying = true;
        this.bgmNeedsGestureRetry = false;
        this.emitState();
      };
      audio.onpause = () => {
        this.bgmIsPlaying = false;
        this.emitState();
      };
      audio.onerror = () => {
        this.bgmIsPlaying = false;
        this.bgmReady = false;
        this.emitState();
      };
      this.bgmAudio = audio;
    }
    return this.bgmAudio;
  }

  unlockAudioOnUserGesture(): void {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx && !this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
    } catch {
      // Ignore
    }
    this.ensureBgmAudioElement();
    if (this.bgmNeedsGestureRetry) {
      this.resumeBgmIfEligible();
    }
  }

  playGentleChime(kind: 'chime' | 'celebrate' = 'chime'): void {
    try {
      this.unlockAudioOnUserGesture();
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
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
    if (!this.bgmAudio) return;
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
    if (!this.bgmAudio || !this.bgmReady || !this.bgmSignature) return;
    if (this.bgmPausedByParent || this.isForegroundActive()) return;
    try {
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

  stopEventMusic(): void {
    this.bgmToken += 1;
    this.bgmSignature = null;
    this.bgmReady = false;
    this.bgmPausedByParent = false;
    this.bgmNeedsGestureRetry = false;
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
        this.bgmAudio.removeAttribute('src');
        this.bgmAudio.load();
      } catch {
        // Ignore
      }
    }
    if (this.bgmObjectUrl) {
      URL.revokeObjectURL(this.bgmObjectUrl);
      this.bgmObjectUrl = null;
    }
    if (this.bgmIsPlaying) {
      this.bgmIsPlaying = false;
      this.emitState();
    }
  }

  syncEventMusic(spec: EventMusicPlaybackSpec | null): void {
    if (!spec || spec.music.kind === 'none') {
      this.stopEventMusic();
      return;
    }
    const nextSignature = buildMusicSignature(spec.runKey, spec.music);
    if (!nextSignature) {
      this.stopEventMusic();
      return;
    }

    // Same running event & same track: only toggle pause/resume cleanly without resetting position
    if (nextSignature === this.bgmSignature) {
      this.bgmPausedByParent = spec.paused;
      if (spec.paused) {
        this.pauseBgmInPlace();
      } else {
        this.resumeBgmIfEligible();
      }
      return;
    }

    // Switching to a new event run or different track: tear down old track first
    this.stopEventMusic();
    const audio = this.ensureBgmAudioElement();
    if (!audio) return;

    const token = this.bgmToken;
    this.bgmSignature = nextSignature;
    this.bgmPausedByParent = spec.paused;

    if (spec.music.kind === 'builtin') {
      const url = resolveBuiltInMusicUrl(spec.music.trackId);
      audio.src = url;
      audio.currentTime = 0;
      audio.load();
      this.bgmReady = true;
      if (!spec.paused) {
        this.resumeBgmIfEligible();
      }
      return;
    }

    // Custom music stored in IndexedDB
    const blobId = spec.music.blobId;
    void (async () => {
      try {
        const blob = await loadAudioBlob(blobId);
        if (token !== this.bgmToken) return;
        if (!blob) {
          this.bgmReady = false;
          return;
        }
        const url = URL.createObjectURL(blob);
        if (token !== this.bgmToken) {
          URL.revokeObjectURL(url);
          return;
        }
        this.bgmObjectUrl = url;
        audio.src = url;
        audio.currentTime = 0;
        audio.load();
        this.bgmReady = true;
        if (!this.bgmPausedByParent) {
          this.resumeBgmIfEligible();
        }
      } catch {
        if (token === this.bgmToken) {
          this.bgmReady = false;
        }
      }
    })();
  }

  private detachAnalyser(): void {
    if (this.activeMediaSource) {
      try {
        this.activeMediaSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeMediaSource = null;
    }
    this.activeAnalyserAudio = null;
  }

  private tryAttachAnalyser(audio: HTMLAudioElement): void {
    this.detachAnalyser();
    if (typeof HTMLAudioElement === 'undefined' || !(audio instanceof HTMLAudioElement)) return;
    if (!this.audioCtx || this.audioCtx.state !== 'running') return;
    if (typeof this.audioCtx.createMediaElementSource !== 'function') return;
    try {
      if (!this.analyser) {
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        this.analyser = analyser;
        this.analyserData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }
      const src = this.audioCtx.createMediaElementSource(audio);
      src.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
      this.activeMediaSource = src;
      this.activeAnalyserAudio = audio;
    } catch {
      this.detachAnalyser();
    }
  }

  isSpeaking(): boolean {
    return Boolean(this.speechActive && this.currentAudio && !this.currentAudio.paused);
  }

  /**
   * Returns 0..1 live speech mouth openness for bunny lip-sync.
   * Reads Web Audio AnalyserNode RMS when attached, falling back to a natural syllable envelope
   * whenever Safari hasn't resumed AudioContext yet so audio playback is never silenced.
   */
  getSpeechLevel(): number {
    if (!this.isSpeaking() || !this.currentAudio) return 0;
    if (this.analyser && this.analyserData && this.activeAnalyserAudio === this.currentAudio) {
      try {
        this.analyser.getByteTimeDomainData(this.analyserData);
        let sumSq = 0;
        const len = this.analyserData.length;
        for (let i = 0; i < len; i += 1) {
          const v = (this.analyserData[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / len);
        if (rms > 0.004) {
          return Math.min(1, Math.max(0, (rms - 0.015) * 7.2));
        }
      } catch {
        // Fall through to gentle syllable envelope
      }
    }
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
    this.previewingMusicKey = null;
    this.speechActive = false;
    this.detachAnalyser();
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
    this.stopEventMusic();
    this.stopCurrent();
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
      const timer = window.setTimeout(finish, ms);
      this.activeWaitCancel = finish;
    });
  }

  private playUrlOnce(
    url: string,
    token: number,
    revokeAfter = false,
    onStarted?: () => void,
    isSpeech = true
  ): Promise<boolean> {
    if (token !== this.playbackToken) {
      if (revokeAfter) URL.revokeObjectURL(url);
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.currentAudio = audio;
      this.speechActive = isSpeech;
      if (isSpeech) {
        this.tryAttachAnalyser(audio);
      } else {
        this.detachAnalyser();
      }
      this.emitState();
      let settled = false;
      const cleanup = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.activeAudioCancel === cancelAudio) {
          this.activeAudioCancel = null;
        }
        audio.onended = null;
        audio.onerror = null;
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          this.speechActive = false;
          this.detachAnalyser();
        }
        if (revokeAfter) {
          URL.revokeObjectURL(url);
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
      this.activeAudioCancel = cancelAudio;
      audio.onended = () => cleanup(true);
      audio.onerror = () => cleanup(false);
      audio
        .play()
        .then(() => {
          if (token === this.playbackToken && onStarted) {
            onStarted();
          }
        })
        .catch(() => cleanup(false));
    });
  }

  private async playBlobIdIfExists(
    blobId: string | null | undefined,
    token: number,
    isSpeech = true
  ): Promise<boolean> {
    if (!blobId || token !== this.playbackToken) return false;
    try {
      const blob = await loadAudioBlob(blobId);
      if (!blob || token !== this.playbackToken) return false;
      const url = URL.createObjectURL(blob);
      return await this.playUrlOnce(url, token, true, undefined, isSpeech);
    } catch {
      return false;
    }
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
    return this.playUrlOnce(`${normalizedBase}audio/${pack}/${fileKey}.mp3`, token, false, onStarted);
  }

  async playSavedBlob(blobId: string): Promise<boolean> {
    this.stopCurrent();
    this.pauseBgmInPlace();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    return this.playBlobIdIfExists(blobId, token);
  }

  async previewEventMusic(previewKey: string, music: EventMusicConfig): Promise<boolean> {
    if (music.kind === 'none') return false;
    this.stopAll();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.previewingMusicKey = previewKey;
    this.emitState();

    let ok = false;
    if (music.kind === 'builtin') {
      ok = await this.playUrlOnce(resolveBuiltInMusicUrl(music.trackId), token, false, undefined, false);
    } else {
      ok = await this.playBlobIdIfExists(music.blobId, token, false);
    }

    if (token === this.playbackToken) {
      this.previewingMusicKey = null;
      this.emitState();
    }
    return ok;
  }

  private lastYarnPlayChatterAtMs = 0;
  private lastGuestSoundAtMs = 0;

  enqueueCues(
    cues: VoiceCue[],
    profile: ChildProfile,
    eventsMap: Record<string, EventDefinition>,
    options?: { interruptPrevious?: boolean; context?: VoiceCueContext }
  ): void {
    if (cues.length === 0) return;
    // Pause event BGM cleanly so voice prompts and music NEVER overlap
    this.pauseBgmInPlace();

    // Always interrupt story previews, voice previews, music previews, or explicitly requested interruptions
    if (
      this.activeStoryKey !== null ||
      this.previewingVoiceId !== null ||
      this.previewingMusicKey !== null ||
      options?.interruptPrevious
    ) {
      this.stopCurrent();
    }
    const token = this.playbackToken;
    const voicePackId = profile.voicePackId || DEFAULT_VOICE_PACK_ID;
    const isRichPack = isFullScriptVoicePack(voicePackId);

    for (const cue of cues) {
      this.queue.push({
        token,
        run: async () => {
          if (token !== this.playbackToken) return;
          if (cue.kind === 'event_prompt') {
            const ev = eventsMap[cue.eventId];
            if (!ev) return;

            // Rule 3: Keep celebration chime for completion; skip repetitive ding-dong on normal speech
            if (cue.slot === 'done') {
              this.playGentleChime('celebrate');
            } else if (!isRichPack) {
              this.playGentleChime('chime');
            }

            // 1. If parent recorded full custom prompt for this slot, play it directly (bunny listens without lip-sync)
            const customSlotBlobId = ev.customAudioIds?.[cue.slot];
            if (await this.playBlobIdIfExists(customSlotBlobId, token, false)) {
              return;
            }
            if (token !== this.playbackToken) return;

            // 2. Resolve pool key (anti-repeat random line on rich packs, legacy single clip on classic packs)
            const poolId = resolveEventPoolId(ev, cue.slot, cue.mode, options?.context);
            let prepackagedKey: string | null = poolId
              ? voicePoolPicker.pick(poolId, voicePackId)
              : null;
            if (!prepackagedKey && !isRichPack) {
              prepackagedKey =
                cue.slot === 'start'
                  ? ev.prompts.startKey ?? null
                  : cue.slot === 'mid'
                  ? ev.prompts.midKey ?? null
                  : cue.slot === 'lastMin'
                  ? ev.prompts.lastMinKey ?? null
                  : ev.prompts.doneKey ?? null;
            }

            // Rule 6: Parent 3s nickname audio plays with bunny listening (isSpeech=false)
            let spokeNickname = false;
            if (cue.prependNickname && profile.nicknameAudioId) {
              spokeNickname = await this.playBlobIdIfExists(profile.nicknameAudioId, token, false);
            }
            if (token !== this.playbackToken) return;
            if (prepackagedKey) {
              await this.playPrepackagedFile(prepackagedKey, voicePackId, token);
            } else if (!spokeNickname) {
              if (cue.slot !== 'done') {
                this.playGentleChime('chime');
              }
              await this.waitCancellable(480, token);
            }
          } else {
            if (cue.cueKey === 'resume_chime') {
              this.playGentleChime('chime');
              await this.waitCancellable(480, token);
              return;
            }
            const poolId = SYSTEM_CUE_TO_POOL[cue.cueKey];
            const audioKey = poolId ? voicePoolPicker.pick(poolId, voicePackId) : null;

            // Action resume on legacy 48-clip packs gracefully falls back to a soft chime
            if (!audioKey) {
              if (cue.cueKey === 'action_resume') {
                this.playGentleChime('chime');
                await this.waitCancellable(480, token);
              }
              return;
            }

            const chimeKind = shouldPlayChimeForSystemCue(cue.cueKey);
            if (chimeKind) {
              this.playGentleChime(chimeKind);
            }
            if (cue.prependNickname && profile.nicknameAudioId) {
              await this.playBlobIdIfExists(profile.nicknameAudioId, token, false);
            }
            if (token !== this.playbackToken) return;
            await this.playPrepackagedFile(audioKey, voicePackId, token);
          }
        },
      });
    }
    void this.drainQueue();
  }

  /**
   * Rule 5: Afternoon 2-minute yarn-ball reward interaction voice.
   * - Strictly muted while a 30s adventure story is playing (never interrupts stories!).
   * - Active play reactions (bat / pet / roll / dizzy) enforce a 12s cooldown so it stays charming and calm.
   */
  playRewardInteraction(
    kind: 'start' | 'bat' | 'pet' | 'roll' | 'dizzy' | 'end',
    voicePackId: VoicePackId = DEFAULT_VOICE_PACK_ID
  ): void {
    if (this.activeStoryKey !== null) return;
    if (!isFullScriptVoicePack(voicePackId)) return;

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
    const audioKey = voicePoolPicker.pick(poolId, voicePackId);
    if (!audioKey) return;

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

  /**
   * Original gentle WebAudio synth voices for garden guest friends (cat / dog / hamster).
   * - Strictly silent while a 30s adventure story or Doudou voice clip is playing.
   * - Calm 2.2s cooldown so repeated taps stay pleasant and storybook-soft.
   */
  playGuestPetSound(guestId: GardenGuestId): void {
    if (this.activeStoryKey !== null) return;
    if (this.isPlaying || this.currentAudio !== null) return;
    const nowMs = Date.now();
    if (nowMs - this.lastGuestSoundAtMs < 2200) return;
    this.lastGuestSoundAtMs = nowMs;

    try {
      this.unlockAudioOnUserGesture();
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      if (guestId === 'orange_cat' || guestId === 'black_cat') {
        // Soft melodic storybook "mew~"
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
        // Tiny cheerful double "squeak-squeak!"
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
        // Friendly playful puppy "arf!" (warm pitch for golden/brown, peppy higher pitch for pug/dachshund)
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
    const audioKey = voicePoolPicker.pick('story_end', voicePackId);
    if (!audioKey) return;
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
    const testKey = voicePoolPicker.pick('sys_sound_test', voicePackId) ?? 'sys_sound_test';
    const ok = await this.playPrepackagedFile(testKey, voicePackId, token, onStarted);
    if (token === this.playbackToken) {
      this.previewingVoiceId = null;
      this.emitState();
    }
    return ok;
  }

  async playTestVoice(profile: ChildProfile): Promise<boolean> {
    this.stopAll();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    const voicePackId = profile.voicePackId || DEFAULT_VOICE_PACK_ID;
    this.previewingVoiceId = voicePackId;
    this.emitState();
    this.playGentleChime('celebrate');
    if (profile.nicknameAudioId) {
      await this.playBlobIdIfExists(profile.nicknameAudioId, token, false);
    }
    if (token !== this.playbackToken) return false;
    const testKey = voicePoolPicker.pick('sys_sound_test', voicePackId) ?? 'sys_sound_test';
    const ok = await this.playPrepackagedFile(testKey, voicePackId, token);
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
