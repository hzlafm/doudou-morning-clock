import React, { useEffect, useState } from 'react';
import { DEFAULT_VOICE_PACK_ID, VOICE_PACKS } from '../core/defaults';
import type { ChildProfile, FlowDefinition, VoicePackId } from '../core/types';
import { computeSuggestedAlarmClock } from '../core/timeEngine';
import { soundPlayer } from '../audio/soundPlayer';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { deleteAudioBlob, saveAudioBlob } from '../storage/localDb';

interface OnboardingModalProps {
  profile: ChildProfile;
  flow: FlowDefinition;
  wakeLockSupported: boolean;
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
  onComplete,
}) => {
  const [nickname, setNickname] = useState(profile.childNickname || '宝贝');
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
      bunnyName: '豆豆兔',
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
    if (!soundTested || !isTimeValid || isTestingSound) return;
    soundPlayer.stopCurrent();
    onComplete(
      {
        childNickname: nickname.trim() || '宝贝',
        bunnyName: '豆豆兔',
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

  return (
    <div className="modal-backdrop">
      <div className="modal-box modal-frame">
        <div className="modal-scroll-body">
          <h2 style={{ margin: '0 0 6px' }}>1 分钟设好早安座钟</h2>
          <p style={{ margin: '0 0 16px', color: '#7c6a63', fontSize: 14 }}>
            所有录音、照片与作息全部保存在这台设备本机，断网也能完整使用。陪伴玩偶为「豆豆兔」，内置 4 套离线自然人声语音包，随时可换。
          </p>

          <div className="form-row">
            <label style={{ fontWeight: 800, fontSize: 14 }}>1. 女儿的小名</label>
            <input
              className="form-input"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="例如：朵朵"
            />
          </div>

          <div className="modal-grid-2">
            <div className="form-row">
              <label style={{ fontWeight: 800, fontSize: 14 }}>2. 计划起床开局时间</label>
              <input
                type="time"
                className="form-input"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value)}
              />
            </div>

            <div className="form-row">
              <label style={{ fontWeight: 800, fontSize: 14 }}>最晚出门死线（建议留足 30 分钟）</label>
              <input
                type="time"
                className="form-input"
                value={deadlineClock}
                onChange={(e) => setDeadlineClock(e.target.value)}
              />
            </div>
          </div>

          {!isTimeValid && (
            <div className="inline-error-banner" style={{ marginBottom: 14 }}>
              开局时间必须早于最晚出门死线，请重新选择时间。
            </div>
          )}

          <div className="form-row">
            <label style={{ fontWeight: 800, fontSize: 14 }}>
              3. 选一套孩子喜欢的豆豆兔语音（点一下立刻试听）
            </label>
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

          <div className="form-row">
            <label style={{ fontWeight: 800, fontSize: 14 }}>
              可选：录约 3 秒你平时喊她小名的声音（每次提醒前亲切呼唤，到点自动保存）
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
                  <button type="button" className="btn-secondary" onClick={() => void handlePreviewNickname()}>
                    试听小名
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => void handleClearNicknameAudio()}>
                    删除录音
                  </button>
                </>
              )}
              {recorder.isRequestingPermission && (
                <span style={{ fontSize: 13, color: '#9c6e2f', fontWeight: 800 }}>
                  请在浏览器弹出的提示中允许使用麦克风…
                </span>
              )}
              {!recorder.isRequestingPermission &&
                (recordNotice || (nicknameAudioId && !recorder.isRecording)) && (
                  <span style={{ fontSize: 13, color: '#3e8e5a', fontWeight: 800 }}>
                    {recordNotice || '已录好专属呼唤'}
                  </span>
                )}
              {recorder.errorMsg && <span style={{ color: '#c95252', fontSize: 13 }}>{recorder.errorMsg}</span>}
            </div>
          </div>

          <div
            style={{
              background: '#fff7ea',
              border: '1.5px solid #f0d7ac',
              borderRadius: 18,
              padding: '13px 16px',
              marginBottom: 18,
              fontSize: 14,
              lineHeight: 1.58,
            }}
          >
            <div style={{ fontWeight: 900, marginBottom: 4 }}>4. 音量确认与平板系统闹钟兜底提醒</div>
            <div>
              • 请在苹果平板自带的「时钟」里设一个固定起床闹钟（建议比开局早 2～3 分钟，如{' '}
              <strong>{suggestedAlarm}</strong>），夜间正常锁屏省电，早上闹钟响后走过来拍一下屏幕立即开局。
            </div>
            <div>
              • 点浏览器分享按钮选择<strong>「添加到主屏幕」</strong>即可全屏无地址栏独立运行。
              {!wakeLockSupported && '（当前系统版本较旧，建议在平板设置→显示与亮度→自动锁定设为 15 分钟）'}
            </div>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary-sm"
                disabled={isTestingSound}
                onClick={() => void handleSoundTest()}
              >
                {isTestingSound ? '正在播放试听…' : soundTested ? '再次试听豆豆兔声音' : '点此试听豆豆兔声音'}
              </button>
              <span style={{ fontSize: 13, color: soundTested ? '#388352' : '#9c6e2f', fontWeight: 800 }}>
                {isTestingSound
                  ? '正在播报试听语音，请听一下音量是否清晰…'
                  : soundTested
                  ? '已确认平板声音正常'
                  : '请先点上方试听，确认未开静音后再进入'}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn-primary-sm"
              disabled={!soundTested || !isTimeValid || isTestingSound}
              style={{
                fontSize: 17,
                padding: '12px 28px',
                opacity: soundTested && isTimeValid && !isTestingSound ? 1 : 0.45,
                cursor: soundTested && isTimeValid && !isTestingSound ? 'pointer' : 'not-allowed',
              }}
              onClick={handleFinish}
            >
              完成设置，进入早安座钟
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
