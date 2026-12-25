import React, { useState } from 'react';
import type { ChildProfile, FlowDefinition } from '../core/types';
import { soundPlayer } from '../audio/soundPlayer';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { deleteAudioBlob, saveAudioBlob } from '../storage/localDb';

interface OnboardingModalProps {
  profile: ChildProfile;
  flow: FlowDefinition;
  wakeLockSupported: boolean;
  onComplete: (nextProfile: ChildProfile, nextFlow: FlowDefinition) => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  profile,
  flow,
  wakeLockSupported,
  onComplete,
}) => {
  const [nickname, setNickname] = useState(profile.childNickname || '宝贝');
  const [bunnyName, setBunnyName] = useState(profile.bunnyName || '豆豆兔');
  const [startClock, setStartClock] = useState(flow.startClock || '08:00');
  const [deadlineClock, setDeadlineClock] = useState(flow.deadlineClock || '08:30');
  const [visualStyle, setVisualStyle] = useState<ChildProfile['visualStyle']>(profile.visualStyle);
  const [nicknameAudioId, setNicknameAudioId] = useState<string | null>(profile.nicknameAudioId);
  const [soundTested, setSoundTested] = useState(profile.hasConfirmedSoundTest);

  const recorder = useVoiceRecorder(3500);

  const handleRecordNicknameToggle = async () => {
    if (recorder.isRecording) {
      const blob = await recorder.stopRecording();
      if (blob) {
        const id = 'nickname_call_v1';
        await saveAudioBlob(id, blob);
        setNicknameAudioId(id);
      }
    } else {
      await recorder.startRecording();
    }
  };

  const handleClearNicknameAudio = async () => {
    if (nicknameAudioId) {
      await deleteAudioBlob(nicknameAudioId);
      setNicknameAudioId(null);
    }
  };

  const handleSoundTest = async () => {
    const tempProfile: ChildProfile = {
      ...profile,
      childNickname: nickname.trim() || '宝贝',
      bunnyName: bunnyName.trim() || '豆豆兔',
      visualStyle,
      nicknameAudioId,
    };
    await soundPlayer.playTestVoice(tempProfile);
    setSoundTested(true);
  };

  const handleFinish = () => {
    onComplete(
      {
        childNickname: nickname.trim() || '宝贝',
        bunnyName: bunnyName.trim() || '豆豆兔',
        visualStyle,
        hasCompletedOnboarding: true,
        hasConfirmedSoundTest: true,
        nicknameAudioId,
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
      <div className="modal-box">
        <h2 style={{ margin: '0 0 6px' }}>1 分钟设好早安座钟</h2>
        <p style={{ margin: '0 0 16px', color: '#7c6a63', fontSize: 14 }}>
          所有录音、照片与作息全部保存在这台苹果平板本地，断网也能完整使用。
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="form-row">
            <label style={{ fontWeight: 700, fontSize: 14 }}>1. 女儿的小名</label>
            <input
              className="form-input"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="例如：朵朵"
            />
          </div>

          <div className="form-row">
            <label style={{ fontWeight: 700, fontSize: 14 }}>2. 小兔子的名字</label>
            <input
              className="form-input"
              value={bunnyName}
              onChange={(e) => setBunnyName(e.target.value)}
              placeholder="例如：豆豆兔"
            />
          </div>

          <div className="form-row">
            <label style={{ fontWeight: 700, fontSize: 14 }}>3. 计划起床开局时间</label>
            <input
              type="time"
              className="form-input"
              value={startClock}
              onChange={(e) => setStartClock(e.target.value)}
            />
          </div>

          <div className="form-row">
            <label style={{ fontWeight: 700, fontSize: 14 }}>最晚出门死线（默认含 5 分钟机动余量）</label>
            <input
              type="time"
              className="form-input"
              value={deadlineClock}
              onChange={(e) => setDeadlineClock(e.target.value)}
            />
          </div>
        </div>

        <div className="form-row">
          <label style={{ fontWeight: 700, fontSize: 14 }}>可选：录 2 秒你平时喊她小名的声音（提醒前自动亲切呼唤）</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary" onClick={handleRecordNicknameToggle}>
              {recorder.isRecording ? '正在录音… 点此结束' : nicknameAudioId ? '重新录一声小名' : '点此录一声小名（2秒）'}
            </button>
            {nicknameAudioId && (
              <>
                <span style={{ fontSize: 13, color: '#4d9a68', fontWeight: 700 }}>已录好专属呼唤</span>
                <button type="button" className="btn-secondary" onClick={handleClearNicknameAudio}>
                  删除录音
                </button>
              </>
            )}
            {recorder.errorMsg && <span style={{ color: '#c95252', fontSize: 13 }}>{recorder.errorMsg}</span>}
          </div>
        </div>

        <div className="form-row">
          <label style={{ fontWeight: 700, fontSize: 14 }}>主视觉画风</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                ['plush_dollhouse', '立体毛绒木屋风（推荐）'],
                ['storybook_watercolor', '温柔水彩童书绘本风'],
                ['flat_cutout', '清爽圆润剪纸扁平风'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`tab-btn ${visualStyle === val ? 'active' : ''}`}
                onClick={() => setVisualStyle(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{
            background: '#fff7ea',
            border: '1.5px solid #f0d7ac',
            borderRadius: 16,
            padding: '12px 16px',
            marginBottom: 16,
            fontSize: 14,
            lineHeight: 1.55,
          }}
        >
          <div style={{ fontWeight: 800, marginBottom: 4 }}>4. 音量确认与平板系统闹钟兜底提醒</div>
          <div>
            • 请在苹果平板自带的「时钟」里设一个固定起床闹钟（建议比开局早 2～3 分钟，如 <strong>07:57</strong>），夜间平板可直接锁屏省电，早上系统闹钟响后走过来拍一下屏幕立即开局。
          </div>
          <div>
            • 点浏览器分享按钮选择<strong>「添加到主屏幕」</strong>即可全屏无地址栏独立运行。
            {!wakeLockSupported && '（当前系统版本较旧，建议在平板设置→显示与亮度→自动锁定设为 15 分钟）'}
          </div>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="btn-primary-sm" onClick={handleSoundTest}>
              点此试听小兔子声音
            </button>
            <span style={{ fontSize: 13, color: soundTested ? '#3f8f5b' : '#9c6e2f', fontWeight: 700 }}>
              {soundTested ? '✓ 已确认平板声音正常' : '请先点试听，确认平板没开侧边静音键'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn-primary-sm"
            style={{ fontSize: 17, padding: '12px 28px', opacity: soundTested ? 1 : 0.65 }}
            onClick={handleFinish}
          >
            完成设置，开始使用
          </button>
        </div>
      </div>
    </div>
  );
};
