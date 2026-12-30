import React, { useEffect, useState } from 'react';
import {
  BUNNY_COAT_OPTIONS,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_VOICE_PACK_ID,
  VOICE_PACKS,
} from '../core/defaults';
import type { BunnyCoatId, ChildProfile, FlowDefinition, VoicePackId } from '../core/types';
import { computeSuggestedAlarmClock } from '../core/timeEngine';
import { soundPlayer } from '../audio/soundPlayer';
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
  const [nickname, setNickname] = useState(profile.childNickname || DEFAULT_CHILD_NICKNAME);
  const [bunnyCoatId, setBunnyCoatId] = useState<BunnyCoatId>(
    profile.bunnyCoatId || DEFAULT_BUNNY_COAT_ID
  );
  const [startClock, setStartClock] = useState(flow.startClock || '08:00');
  const [deadlineClock, setDeadlineClock] = useState(flow.deadlineClock || '08:30');
  const [voicePackId, setVoicePackId] = useState<VoicePackId>(
    profile.voicePackId || DEFAULT_VOICE_PACK_ID
  );
  const [previewingVoiceId, setPreviewingVoiceId] = useState<VoicePackId | null>(null);
  const [soundTested, setSoundTested] = useState(false);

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
  const canFinish = soundTested && isTimeValid;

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

  const handleFinish = () => {
    if (!canFinish) return;
    soundPlayer.stopCurrent();
    onComplete(
      {
        childNickname: nickname.trim() || DEFAULT_CHILD_NICKNAME,
        bunnyCoatId,
        hasCompletedOnboarding: true,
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
    : !soundTested
    ? '请点选上方任意一套声音试听，确认设备未静音'
    : '已确认声音正常，随时可以进入';

  return (
    <div className="modal-backdrop">
      <div className="modal-box modal-frame" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
        <div className="modal-top-fixed" style={{ paddingBottom: 14 }}>
          <h2 id="onboarding-title" className="modal-title">
            1 分钟设好乖乖柚小家
          </h2>
          <p className="modal-subtitle">
            全部设置存在本机，断网也能完整使用，之后随时可在家长设置里调整。
          </p>
        </div>

        <div className="modal-scroll-body">
          <div className="step-section">
            <div className="step-label-row">
              <span className="step-num-badge">1</span>
              <span>孩子小名与乖乖兔毛色</span>
            </div>
            <div className="modal-grid-2" style={{ alignItems: 'end' }}>
              <div className="form-row" style={{ marginBottom: 0 }}>
                <label htmlFor="onboard-nickname" className="form-label">
                  孩子小名
                </label>
                <input
                  id="onboard-nickname"
                  className="form-input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={`例如：${DEFAULT_CHILD_NICKNAME}`}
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
              <span>早起时间</span>
            </div>
            <div className="modal-grid-2">
              <div className="form-row" style={{ marginBottom: 0 }}>
                <label htmlFor="onboard-start" className="form-label">
                  开局时间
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
                  最晚出门时间（建议留足 30 分钟）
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
                <span>开局时间必须早于最晚出门时间，请重新调整。</span>
              </div>
            )}
          </div>

          <div className="step-section">
            <div className="step-label-row">
              <span className="step-num-badge">3</span>
              <span>选乖乖兔声音并试听（听到声音即确认未静音）</span>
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

          <div className="ui-section-card is-amber" style={{ gap: 6, padding: '12px 14px' }}>
            <div className="ui-section-desc">
              • 建议在平板「时钟」里设一个固定起床闹钟（如 <strong>{suggestedAlarm}</strong>），夜间正常锁屏省电，早上闹钟响后再拍屏开局。
            </div>
            <div className="ui-section-desc">
              • 点浏览器分享按钮选择<strong>「添加到主屏幕」</strong>即可全屏独立运行。
              {!wakeLockSupported && '（当前系统版本较旧，建议把自动锁定调为 15 分钟）'}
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
