import type { ChildProfile, EventDefinition, VoiceCue } from '../core/types';
import { loadAudioBlob } from '../storage/localDb';

export interface SoundPlayerState {
  activeStoryKey: string | null;
  isBusy: boolean;
}

class SoundPlayer {
  private audioCtx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private queue: Array<{ token: number; run: () => Promise<void> }> = [];
  private isPlaying = false;
  private playbackToken = 0;
  private activeStoryKey: string | null = null;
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
      isBusy: this.isPlaying || this.activeStoryKey !== null || this.currentAudio !== null,
    };
  }

  private emitState(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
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

  stopCurrent(): void {
    this.playbackToken += 1;
    this.queue = [];
    this.activeStoryKey = null;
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

  private playUrlOnce(url: string, token: number, revokeAfter = false): Promise<boolean> {
    if (token !== this.playbackToken) {
      if (revokeAfter) URL.revokeObjectURL(url);
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.currentAudio = audio;
      this.emitState();
      const cleanup = (ok: boolean) => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        if (revokeAfter) {
          URL.revokeObjectURL(url);
        }
        this.emitState();
        resolve(ok);
      };
      audio.onended = () => cleanup(true);
      audio.onerror = () => cleanup(false);
      audio.play().catch(() => cleanup(false));
    });
  }

  private async playBlobIdIfExists(blobId: string | null | undefined, token: number): Promise<boolean> {
    if (!blobId || token !== this.playbackToken) return false;
    try {
      const blob = await loadAudioBlob(blobId);
      if (!blob || token !== this.playbackToken) return false;
      const url = URL.createObjectURL(blob);
      return await this.playUrlOnce(url, token, true);
    } catch {
      return false;
    }
  }

  async playPrepackagedFile(fileKey: string, token = this.playbackToken): Promise<boolean> {
    if (!fileKey || token !== this.playbackToken) return false;
    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return this.playUrlOnce(`${normalizedBase}audio/${fileKey}.mp3`, token, false);
  }

  async playSavedBlob(blobId: string): Promise<boolean> {
    this.stopCurrent();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    return this.playBlobIdIfExists(blobId, token);
  }

  enqueueCues(
    cues: VoiceCue[],
    profile: ChildProfile,
    eventsMap: Record<string, EventDefinition>,
    options?: { interruptPrevious?: boolean }
  ): void {
    if (cues.length === 0) return;
    // Always interrupt story previews or explicitly requested interruptions so audio never overlaps
    if (this.activeStoryKey !== null || options?.interruptPrevious) {
      this.stopCurrent();
    }
    const token = this.playbackToken;
    for (const cue of cues) {
      this.queue.push({
        token,
        run: async () => {
          if (token !== this.playbackToken) return;
          if (cue.kind === 'event_prompt') {
            const ev = eventsMap[cue.eventId];
            if (!ev) return;
            if (cue.slot === 'done') {
              this.playGentleChime('celebrate');
            } else {
              this.playGentleChime('chime');
            }
            // 1. If parent recorded full custom prompt for this slot, play it directly
            const customSlotBlobId = ev.customAudioIds?.[cue.slot];
            if (await this.playBlobIdIfExists(customSlotBlobId, token)) {
              return;
            }
            if (token !== this.playbackToken) return;
            // 2. Check if a prepackaged audio key exists (custom events intentionally have none -> chime only!)
            const prepackagedKey =
              cue.slot === 'start'
                ? ev.prompts.startKey
                : cue.slot === 'mid'
                ? ev.prompts.midKey
                : cue.slot === 'lastMin'
                ? ev.prompts.lastMinKey
                : ev.prompts.doneKey;
            if (cue.prependNickname && profile.nicknameAudioId) {
              await this.playBlobIdIfExists(profile.nicknameAudioId, token);
            }
            if (token !== this.playbackToken) return;
            if (prepackagedKey) {
              await this.playPrepackagedFile(prepackagedKey, token);
            }
          } else {
            if (cue.cueKey === 'resume_chime') {
              this.playGentleChime('chime');
              return;
            }
            this.playGentleChime('chime');
            if (cue.prependNickname && profile.nicknameAudioId) {
              await this.playBlobIdIfExists(profile.nicknameAudioId, token);
            }
            if (token !== this.playbackToken) return;
            await this.playPrepackagedFile(`sys_${cue.cueKey}`, token);
          }
        },
      });
    }
    void this.drainQueue();
  }

  async playStoryTrack(storyAudioKey: string, onEnded?: () => void): Promise<boolean> {
    this.stopCurrent();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.activeStoryKey = storyAudioKey;
    this.emitState();
    this.playGentleChime('celebrate');
    const ok = await this.playPrepackagedFile(storyAudioKey, token);
    if (token === this.playbackToken) {
      this.activeStoryKey = null;
      this.emitState();
      if (onEnded) onEnded();
    }
    return ok;
  }

  async playTestVoice(profile: ChildProfile): Promise<boolean> {
    this.stopCurrent();
    this.unlockAudioOnUserGesture();
    const token = this.playbackToken;
    this.playGentleChime('celebrate');
    if (profile.nicknameAudioId) {
      await this.playBlobIdIfExists(profile.nicknameAudioId, token);
    }
    if (token !== this.playbackToken) return false;
    return this.playPrepackagedFile('sys_sound_test', token);
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.emitState();
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      if (!item || item.token !== this.playbackToken) {
        continue;
      }
      await item.run();
    }
    this.isPlaying = false;
    this.emitState();
  }
}

export const soundPlayer = new SoundPlayer();
