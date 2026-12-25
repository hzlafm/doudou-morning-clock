import type { ChildProfile, EventDefinition, VoiceCue } from '../core/types';
import { loadAudioBlob } from '../storage/localDb';

class SoundPlayer {
  private audioCtx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private queue: Array<() => Promise<void>> = [];
  private isPlaying = false;

  unlockAudioOnUserGesture(): void {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    this.queue = [];
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    this.isPlaying = false;
  }

  private playUrlOnce(url: string, revokeAfter = false): Promise<boolean> {
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.currentAudio = audio;
      const cleanup = (ok: boolean) => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        if (revokeAfter) {
          URL.revokeObjectURL(url);
        }
        resolve(ok);
      };
      audio.onended = () => cleanup(true);
      audio.onerror = () => cleanup(false);
      audio.play().catch(() => cleanup(false));
    });
  }

  private async playBlobIdIfExists(blobId: string | null | undefined): Promise<boolean> {
    if (!blobId) return false;
    try {
      const blob = await loadAudioBlob(blobId);
      if (!blob) return false;
      const url = URL.createObjectURL(blob);
      return await this.playUrlOnce(url, true);
    } catch {
      return false;
    }
  }

  async playPrepackagedFile(fileKey: string): Promise<boolean> {
    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return this.playUrlOnce(`${normalizedBase}audio/${fileKey}.mp3`, false);
  }

  enqueueCues(
    cues: VoiceCue[],
    profile: ChildProfile,
    eventsMap: Record<string, EventDefinition>
  ): void {
    for (const cue of cues) {
      this.queue.push(async () => {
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
          if (await this.playBlobIdIfExists(customSlotBlobId)) {
            return;
          }
          // 2. Otherwise optionally prepend 2-second parent nickname call + prepackaged gentle Mandarin female MP3
          if (cue.prependNickname && profile.nicknameAudioId) {
            await this.playBlobIdIfExists(profile.nicknameAudioId);
          }
          const prepackagedKey =
            cue.slot === 'start'
              ? ev.prompts.startKey
              : cue.slot === 'mid'
              ? ev.prompts.midKey
              : cue.slot === 'lastMin'
              ? ev.prompts.lastMinKey
              : ev.prompts.doneKey;
          if (prepackagedKey) {
            await this.playPrepackagedFile(prepackagedKey);
          }
        } else {
          this.playGentleChime('chime');
          if (cue.prependNickname && profile.nicknameAudioId) {
            await this.playBlobIdIfExists(profile.nicknameAudioId);
          }
          await this.playPrepackagedFile(`sys_${cue.cueKey}`);
        }
      });
    }
    void this.drainQueue();
  }

  async playStoryTrack(storyAudioKey: string, onEnded?: () => void): Promise<boolean> {
    this.stopCurrent();
    this.unlockAudioOnUserGesture();
    this.playGentleChime('celebrate');
    const ok = await this.playPrepackagedFile(storyAudioKey);
    if (onEnded) onEnded();
    return ok;
  }

  async playTestVoice(profile: ChildProfile): Promise<boolean> {
    this.stopCurrent();
    this.unlockAudioOnUserGesture();
    this.playGentleChime('celebrate');
    if (profile.nicknameAudioId) {
      await this.playBlobIdIfExists(profile.nicknameAudioId);
    }
    return this.playPrepackagedFile('sys_sound_test');
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlaying) return;
    this.isPlaying = true;
    while (this.queue.length > 0) {
      const nextTask = this.queue.shift();
      if (nextTask) {
        await nextTask();
      }
    }
    this.isPlaying = false;
  }
}

export const soundPlayer = new SoundPlayer();
