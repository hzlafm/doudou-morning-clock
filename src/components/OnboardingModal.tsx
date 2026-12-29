import React, { useEffect, useState } from 'react';
import {
  BUNNY_COAT_OPTIONS,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_VOICE_PACK_ID,
  VOICE_PACKS,
} from '../core/defaults';
import type { BunnyCoatId, ChildProfile, FlowDefinition, VoicePackId } from '../core/types';
import { computeSuggestedAlarmClock } from '../core/timeEngine';
import { soundPlayer } from '../audio/soundPlayer';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { deleteAudioBlob, saveAudioBlob } from '../storage/localDb';
import { AlertCircleIcon } from './SoftIcons';

interface OnboardingModalProps {
  profile: ChildProfile;
  flow: FlowDefinition;
  wakeLockSupported: boolean;
  onPreviewCoatChange?: (coatId: BunnyCoatId) => void;
  onComplete: (nextProfile: ChildProfile, nextFlow: FlowDefinition) => void;
}

function toMinutes(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  profile,
  flow,
  wakeLockSupported,
  onPreviewCoatChange,
  onComplete,
}) => {
  const [nickname, setNickname] = useState(profile.childNickname || '宝贝');
  const [bunnyCoatId, setBunnyCoatId] = useState<BunnyCoatId>(
    profile.bunnyCoatId || DEFAULT_BUNNY_COAT_ID
  );
  const [startClock, setStartClock] = useState(flow.startClock || '08:00');
  const [deadlineClock, setDeadlineClock] = useState(flow.deadlineClock || '08:30');
  const [nicknameAudioId, setNicknameAudioId] = useState<string | null>(profile.nicknameAudioId);
  const [voicePackId, setVoicePackId] = useState<VoicePackId>(
    profile.voicePackId || DEFAULT_VOICE_PACK_ID
  );
  const [previewingVoiceId, setPreviewingVoiceId] = useState<VoicePackId | null>(null);
  const [recordNotice, setRecordNotice] = useState<string | null>(null);
  const [soundTested, setSoundTested] = useState(profile.hasConfirmedSoundTest);
  const [isTestingSound, setIsTestingSound] = useState(false);

  const recorder = useVoiceRecorder(3000);

  useEffect(() => {
    const unsub = soundPlayer.subscribe((st) => {
      setPreviewingVoiceId(st.previewingVoiceId);
    });
    return () => {
      unsub();
      soundPlayer.stopCurrent();
    };
  }, []);

  const windowMinutes = toMinutes(deadlineClock) - toMinutes(startClock);
  const isTimeValid = Number.isFinite(windowMinutes) && windowMinutes > 0;
  const suggestedAlarm = computeSuggestedAlarmClock(startClock, 3);
  const canFinish = soundTested && isTimeValid && !isTestingSound;

  const saveRecordedNickname = async (blob: Blob | null, autoStopped: boolean) => {
    if (blob) {
      const id = 'nickname_call_v1';
      await saveAudioBlob(id, blob);
      setNicknameAudioId(id);
      setRecordNotice(autoStopped ? '已到时间上限并自动保存好啦' : '已录好专属呼唤');
    } else {
      setRecordNotice('未录到有效声音，请靠近麦克风重试');
    }
  };

  const handleRecordNicknameToggle = async () => {
    if (recorder.isRecording) {
      await recorder.stopRecording();
    } else {
      soundPlayer.stopCurrent();
      setRecordNotice(null);
      await recorder.startRecording(saveRecordedNickname);
    }
  };

  const handlePreviewNickname = async () => {
    if (!nicknameAudioId) return;
    await soundPlayer.playSavedBlob(nicknameAudioId);
  };

  const handleClearNicknameAudio = async () => {
    if (nicknameAudioId) {
      soundPlayer.stopCurrent();
      await deleteAudioBlob(nicknameAudioId);
      setNicknameAudioId(null);
      setRecordNotice(null);
    }
  };

  const handleSelectVoicePack = async (nextVoiceId: VoicePackId) => {
    const wasPlayingSame = previewingVoiceId === nextVoiceId && voicePackId === nextVoiceId;
    setVoicePackId(nextVoiceId);
    if (wasPlayingSame) {
      soundPlayer.stopCurrent();
      return;
    }
    const ok = await soundPlayer.playVoicePackPreview(nextVoiceId, () => {
      setSoundTested(true);
    });
    if (ok) {
      setSoundTested(true);
    }
  };

  const handleSoundTest = async () => {
    if (isTestingSound) return;
    setIsTestingSound(true);
    const tempProfile: ChildProfile = {
      ...profile,
      childNickname: nickname.trim() || '宝贝',
      bunnyName: '乖乖兔',
      bunnyCoatId,
      nicknameAudioId,
      voicePackId,
    };
    try {
      await soundPlayer.playTestVoice(tempProfile);
      setSoundTested(true);
    } finally {
      setIsTestingSound(false);
    }
  };

  const handleFinish = () => {
    if (!canFinish) return;
    soundPlayer.stopCurrent();
    onComplete(
      {
        childNickname: nickname.trim() || '宝贝',
        bunnyName: '乖乖兔',
        bunnyCoatId,
        hasCompletedOnboarding: true,
        hasConfirmedSoundTest: true,
        nicknameAudioId,
        voicePackId,
      },
      {
        ...flow,
        startClock,
        deadlineClock,
      }
    );
  };

  const disabledHint = !isTimeValid
    ? '请先调整为有效的起止时间'
    : isTestingSound
    ? '正在试听音量，请稍候…'
    : !soundTested
    ? '请先点一次试听确认设备有声音'
    : '配置已完成，随时可以进入';

  return (
    <div className="modal-backdrop">
      <div className="modal-box modal-frame" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
        <div className="modal-top-fixed" style={{ paddingBottom: 14 }}>
          <h2 id="onboarding-title" className="modal-title">
            1 分钟设好乖乖柚小家
          </h2>
          <p className="modal-subtitle">
            所有录音、照片与作息均保存在本机，断网也能完整使用。内置 6 套离线自然人声语音包（含龙泡泡、知颖两套 184 条可爱卡通音色），随时可换。
          </p>
        </div>

        <div className="modal-scroll-body">
          <div className="step-section">
            <div className="step-label-row">
              <span className="step-num-badge">1</span>
              <span>女儿的小名与乖乖兔毛色</span>
            </div>
            <div className="modal-grid-2" style={{ alignItems: 'end' }}>
              <div className="form-row" style={{ marginBottom: 0 }}>
                <label htmlFor="onboard-nickname" className="form-label">
                  女儿的小名
                </label>
                <input
                  id="onboard-nickname"
                  className="form-input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="例如：朵朵"
                />
              </div>
              <div className="form-row" style={{ marginBottom: 0 }}>
                <span className="form-label">
                  乖乖兔毛色：{BUNNY_COAT_OPTIONS.find((c) => c.id === bunnyCoatId)?.label ?? '樱花粉'}
                </span>
                <div className="coat-swatch-row">
                  <div className="coat-swatch-pill" role="radiogroup" aria-label="选择乖乖兔毛色">
                    {BUNNY_COAT_OPTIONS.map((coat) => {
                      const isActive = bunnyCoatId === coat.id;
                      return (
                        <button
                          key={coat.id}
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          aria-label={coat.label}
                          title={coat.label}
                          className={`coat-swatch-btn ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            setBunnyCoatId(coat.id);
                            onPreviewCoatChange?.(coat.id);
                          }}
                        >
                          <span
                            className="coat-swatch-dot"
                            style={{
                              backgroundColor: coat.swatchFill,
                              borderColor: coat.swatchRim,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="step-section">
            <div className="step-label-row">
              <span className="step-num-badge">2</span>
              <span>早上开局与最晚出门死线</span>
            </div>
            <div className="modal-grid-2">
              <div className="form-row" style={{ marginBottom: 0 }}>
                <label htmlFor="onboard-start" className="form-label">
                  计划起床开局时间
                </label>
                <input
                  id="onboard-start"
                  type="time"
                  className="form-input"
                  value={startClock}
                  onChange={(e) => setStartClock(e.target.value)}
                />
              </div>

              <div className="form-row" style={{ marginBottom: 0 }}>
                <label htmlFor="onboard-deadline" className="form-label">
                  最晚出门死线（建议留足 30 分钟）
                </label>
                <input
                  id="onboard-deadline"
                  type="time"
                  className="form-input"
                  value={deadlineClock}
                  onChange={(e) => setDeadlineClock(e.target.value)}
                />
              </div>
            </div>
            {!isTimeValid && (
              <div className="inline-error-banner">
                <AlertCircleIcon size={16} />
                <span>开局时间必须早于最晚出门死线，请重新选择时间。</span>
              </div>
            )}
          </div>

          <div className="step-section">
            <div className="step-label-row">
              <span className="step-num-badge">3</span>
              <span>选一套孩子喜欢的乖乖兔语音（点一下立刻试听）</span>
            </div>
            <div className="voice-pack-grid">
              {VOICE_PACKS.map((vp) => {
                const isSelected = voicePackId === vp.id;
                const isPlaying = previewingVoiceId === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    className={`voice-pack-card ${isSelected ? 'is-active' : ''} ${
                      isPlaying ? 'is-playing' : ''
                    }`}
                    onClick={() => void handleSelectVoicePack(vp.id)}
                  >
                    <div className="voice-pack-card-head">
                      <span className="voice-pack-card-title">{vp.label}</span>
                      <span className="voice-pack-card-state">
                        {isPlaying ? '试听中…' : isSelected ? '已选中' : '点此试听'}
                      </span>
                    </div>
                    <div className="voice-pack-card-desc">{vp.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="step-section">
            <div className="step-label-row">
              <span className="step-optional-tag">可选</span>
              <span>录约 3 秒平时喊她小名的声音（每次提醒前亲切呼唤）</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn-secondary ${recorder.isRecording ? 'is-recording-btn' : ''}`}
                disabled={recorder.isRequestingPermission}
                onClick={() => void handleRecordNicknameToggle()}
              >
                {recorder.isRequestingPermission
                  ? '正在请求麦克风权限…'
                  : recorder.isRecording
                  ? `录音中（剩余 ${recorder.remainingSeconds} 秒）· 点此结束`
                  : nicknameAudioId
                  ? '重新录一声小名'
                  : '点此录一声小名（约 3 秒）'}
              </button>
              {nicknameAudioId && !recorder.isRecording && !recorder.isRequestingPermission && (
                <>
                  <button type="button" className="btn-secondary has-custom-audio" onClick={() => void handlePreviewNickname()}>
                    试听小名
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => void handleClearNicknameAudio()}>
                    删除录音
                  </button>
                </>
              )}
              {recorder.isRequestingPermission && (
                <span style={{ fontSize: 12.5, color: 'var(--amber-700)', fontWeight: 600 }}>
                  请在浏览器弹出的提示中允许使用麦克风…
                </span>
              )}
              {!recorder.isRequestingPermission &&
                (recordNotice || (nicknameAudioId && !recorder.isRecording)) && (
                  <span style={{ fontSize: 12.5, color: 'var(--sage-700)', fontWeight: 600 }}>
                    {recordNotice || '已录好专属呼唤'}
                  </span>
                )}
            </div>
            {recorder.errorMsg && (
              <div className="inline-error-banner">
                <AlertCircleIcon size={16} />
                <span>{recorder.errorMsg}</span>
              </div>
            )}
          </div>

          <div className="ui-section-card is-amber">
            <div className="step-label-row">
              <span className="step-num-badge">4</span>
              <span>音量确认与平板系统闹钟兜底提醒</span>
            </div>
            <div className="ui-section-desc">
              • 请在平板自带的「时钟」里设一个固定起床闹钟（建议比开局早 2～3 分钟，如{' '}
              <strong>{suggestedAlarm}</strong>），夜间正常锁屏省电，早上闹钟响后走过来拍屏立即开局。
            </div>
            <div className="ui-section-desc">
              • 点浏览器分享按钮选择<strong>「添加到主屏幕」</strong>即可全屏无地址栏独立运行。
              {!wakeLockSupported && '（当前系统版本较旧，建议在系统设置中将自动锁定调为 15 分钟）'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 2 }}>
              <button
                type="button"
                className="btn-primary-sm"
                disabled={isTestingSound}
                onClick={() => void handleSoundTest()}
              >
                {isTestingSound ? '正在播放试听…' : soundTested ? '再次试听乖乖兔声音' : '点此试听乖乖兔声音'}
              </button>
              <span
                style={{
                  fontSize: 13,
                  color: soundTested ? 'var(--sage-700)' : 'var(--amber-700)',
                  fontWeight: 600,
                }}
              >
                {isTestingSound
                  ? '正在播报试听语音，请听一下音量是否清晰…'
                  : soundTested
                  ? '已确认设备声音正常'
                  : '请先点左侧试听，确认未开静音后再进入'}
              </span>
            </div>
          </div>
        </div>

        <div className="modal-footer-fixed">
          <span
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: canFinish ? 'var(--sage-700)' : 'var(--text-secondary)',
            }}
          >
            {disabledHint}
          </span>
          <button
            type="button"
            className="btn-primary-sm"
            disabled={!canFinish}
            style={{ height: 44, padding: '0 22px', fontSize: 15 }}
            onClick={handleFinish}
          >
            完成设置，进入乖乖柚小家
          </button>
        </div>
      </div>
    </div>
  );
};
