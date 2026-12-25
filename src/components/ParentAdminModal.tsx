import React, { useEffect, useState } from 'react';
import type {
  ChildProfile,
  EventDefinition,
  FlowDefinition,
  PromptSlot,
  SceneId,
  ScheduleOverrideConfig,
  StarLedger,
  WishItem,
} from '../core/types';
import { validateFlowBuffer } from '../core/timeEngine';
import { ADVENTURE_STORIES } from '../core/defaults';
import { getTomorrowDateKey } from '../core/holidayCalendar';
import {
  compressAndStripPhotoExif,
  deleteAudioBlob,
  estimateStorageUsageKb,
  exportBackupPayload,
  importBackupPayload,
  saveAudioBlob,
  type AppPersistedBundle,
} from '../storage/localDb';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { soundPlayer } from '../audio/soundPlayer';

interface ParentAdminModalProps {
  bundle: AppPersistedBundle;
  now: Date;
  onSaveProfile: (p: ChildProfile) => void;
  onSaveEventsAndFlow: (events: EventDefinition[], flow: FlowDefinition) => void;
  onSaveSchedule: (s: ScheduleOverrideConfig) => void;
  onSaveWishesAndLedger: (wishes: WishItem[], ledger: StarLedger) => void;
  onImportBundle: (b: AppPersistedBundle) => void;
  onStartRehearsal: () => void;
  onClose: () => void;
}

export const ParentAdminModal: React.FC<ParentAdminModalProps> = ({
  bundle,
  now,
  onSaveProfile,
  onSaveEventsAndFlow,
  onSaveSchedule,
  onSaveWishesAndLedger,
  onImportBundle,
  onStartRehearsal,
  onClose,
}) => {
  const [tab, setTab] = useState<'flow' | 'schedule' | 'wishes' | 'rehearsal' | 'backup'>('flow');
  const [profile, setProfile] = useState<ChildProfile>(bundle.profile);
  const [events, setEvents] = useState<EventDefinition[]>(bundle.events);
  const [flow, setFlow] = useState<FlowDefinition>(bundle.flow);
  const [schedule, setSchedule] = useState<ScheduleOverrideConfig>(bundle.schedule);
  const [wishes, setWishes] = useState<WishItem[]>(bundle.wishes);
  const [ledger, setLedger] = useState<StarLedger>(bundle.ledger);
  const [storageKb, setStorageKb] = useState<number>(0);
  const [recordingTarget, setRecordingTarget] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventMin, setNewEventMin] = useState(3);
  const [newEventScene, setNewEventScene] = useState<SceneId>('wardrobe_dress');

  const recorder = useVoiceRecorder(15000);

  useEffect(() => {
    void estimateStorageUsageKb().then(setStorageKb);
  }, []);

  const eventsMap = Object.fromEntries(events.map((e) => [e.id, e]));
  const bufferCheck = validateFlowBuffer(flow, eventsMap);
  const tomorrowKey = getTomorrowDateKey(now);
  const isTomorrowManualRest = schedule.manualRestDates.includes(tomorrowKey);
  const isTomorrowManualSchool = schedule.manualSchoolDates.includes(tomorrowKey);

  const flash = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(null), 2600);
  };

  const handleUpdateEventField = (id: string, patch: Partial<EventDefinition>) => {
    const next = events.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev));
    setEvents(next);
    onSaveEventsAndFlow(next, flow);
  };

  const handleUpdateFlowField = (patch: Partial<FlowDefinition>) => {
    const nextFlow = { ...flow, ...patch };
    setFlow(nextFlow);
    onSaveEventsAndFlow(events, nextFlow);
  };

  const handlePhotoUpload = async (eventId: string, file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressAndStripPhotoExif(file);
      handleUpdateEventField(eventId, { referencePhotoDataUrl: dataUrl });
      setStorageKb(await estimateStorageUsageKb());
      flash('已清除照片定位信息并压缩保存');
    } catch {
      flash('图片处理失败，请换一张试试');
    }
  };

  const handleRecordSlot = async (eventId: string, slot: PromptSlot) => {
    const key = `${eventId}_${slot}`;
    if (recorder.isRecording && recordingTarget === key) {
      const blob = await recorder.stopRecording();
      setRecordingTarget(null);
      if (blob) {
        const blobId = `custom_${key}`;
        await saveAudioBlob(blobId, blob);
        const target = events.find((e) => e.id === eventId);
        if (target) {
          handleUpdateEventField(eventId, {
            customAudioIds: { ...(target.customAudioIds ?? {}), [slot]: blobId },
          });
        }
        setStorageKb(await estimateStorageUsageKb());
        flash('爸妈专属语音已保存');
      }
    } else {
      setRecordingTarget(key);
      await recorder.startRecording();
    }
  };

  const handleClearSlotAudio = async (eventId: string, slot: PromptSlot) => {
    const target = events.find((e) => e.id === eventId);
    const blobId = target?.customAudioIds?.[slot];
    if (blobId) {
      await deleteAudioBlob(blobId);
      const nextCustom = { ...(target?.customAudioIds ?? {}) };
      delete nextCustom[slot];
      handleUpdateEventField(eventId, { customAudioIds: nextCustom });
      flash('已恢复默认温和女声');
    }
  };

  const handleAddCustomEvent = () => {
    const title = newEventTitle.trim();
    if (!title) return;
    const id = `custom_${Date.now()}`;
    const newEv: EventDefinition = {
      id,
      title,
      actionButtonLabel: `我${title}好啦`,
      icon: '✨',
      sceneId: newEventScene,
      role: 'required',
      audioMode: 'companion',
      plannedMin: Math.max(1, newEventMin),
      minFloorMin: Math.max(1, Math.min(newEventMin, 2)),
      stageCount: 2,
      stageCaptions: [`豆豆兔正在陪你${title}`, `快要完成${title}啦`],
      prompts: {
        startKey: 'dress_start',
        doneKey: 'dress_done',
        startText: `现在我们开始${title}吧`,
        doneText: `${title}完成得真棒！`,
      },
      isBuiltIn: false,
    };
    const nextEvents = [...events, newEv];
    const lastIdx = flow.items.findIndex((i) => i.position === 'fixed_last');
    const nextItems = [...flow.items];
    const insertAt = lastIdx >= 0 ? lastIdx : nextItems.length;
    nextItems.splice(insertAt, 0, {
      eventId: id,
      position: 'flexible_middle',
      order: insertAt,
    });
    const nextFlow = {
      ...flow,
      items: nextItems.map((it, idx) => ({ ...it, order: idx })),
    };
    setEvents(nextEvents);
    setFlow(nextFlow);
    onSaveEventsAndFlow(nextEvents, nextFlow);
    setNewEventTitle('');
    flash(`已把「${title}」加入早起流程，可给它录一句专属提醒`);
  };

  const handleRemoveCustomEvent = (eventId: string) => {
    const nextEvents = events.filter((e) => e.id !== eventId);
    const nextFlow = {
      ...flow,
      items: flow.items.filter((i) => i.eventId !== eventId).map((it, idx) => ({ ...it, order: idx })),
    };
    setEvents(nextEvents);
    setFlow(nextFlow);
    onSaveEventsAndFlow(nextEvents, nextFlow);
  };

  const toggleTomorrowRest = () => {
    const nextRest = isTomorrowManualRest
      ? schedule.manualRestDates.filter((d) => d !== tomorrowKey)
      : [...schedule.manualRestDates, tomorrowKey];
    const nextSchool = schedule.manualSchoolDates.filter((d) => d !== tomorrowKey);
    const next = { ...schedule, manualRestDates: nextRest, manualSchoolDates: nextSchool };
    setSchedule(next);
    onSaveSchedule(next);
    flash(isTomorrowManualRest ? '已恢复明天正常作息' : `已设置明天（${tomorrowKey}）休息一天跳过早起`);
  };

  const toggleTomorrowMakeupSchool = () => {
    const nextSchool = isTomorrowManualSchool
      ? schedule.manualSchoolDates.filter((d) => d !== tomorrowKey)
      : [...schedule.manualSchoolDates, tomorrowKey];
    const nextRest = schedule.manualRestDates.filter((d) => d !== tomorrowKey);
    const next = { ...schedule, manualSchoolDates: nextSchool, manualRestDates: nextRest };
    setSchedule(next);
    onSaveSchedule(next);
  };

  const handleRedeemWish = (wishId: string) => {
    const wish = wishes.find((w) => w.id === wishId);
    if (!wish || ledger.availableStars < wish.targetStars) return;
    const nextLedger: StarLedger = {
      ...ledger,
      availableStars: ledger.availableStars - wish.targetStars,
    };
    const nextWishes = wishes.map((w) =>
      w.id === wishId
        ? { ...w, redeemedCount: w.redeemedCount + 1, lastRedeemedAt: new Date().toLocaleDateString('zh-CN') }
        : w
    );
    setLedger(nextLedger);
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, nextLedger);
    flash(`已核销兑现「${wish.title}」！`);
  };

  const handleExportBackup = async () => {
    const json = await exportBackupPayload({
      profile,
      events,
      flow,
      schedule,
      ledger,
      wishes,
      dailySession: bundle.dailySession,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `豆豆兔早安座钟备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('本地备份文件已导出');
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const restored = await importBackupPayload(text);
      onImportBundle(restored);
      flash('家庭备份已完整恢复！');
    } catch {
      flash('备份文件读取失败，请确认文件正确');
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box">
        <div className="modal-header">
          <h3 style={{ margin: 0 }}>家长设置后台（纯本机离线存储）</h3>
          <button type="button" className="btn-secondary" onClick={onClose}>
            关闭返回
          </button>
        </div>

        {statusToast && (
          <div
            style={{
              background: '#eaf8ee',
              border: '1px solid #a9dcb8',
              color: '#2d7044',
              padding: '8px 14px',
              borderRadius: 12,
              marginBottom: 12,
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            {statusToast}
          </div>
        )}

        <div className="tabs-bar">
          <button type="button" className={`tab-btn ${tab === 'flow' ? 'active' : ''}`} onClick={() => setTab('flow')}>
            早起流程与事件库
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`}
            onClick={() => setTab('schedule')}
          >
            请假与节假日免打扰
          </button>
          <button type="button" className={`tab-btn ${tab === 'wishes' ? 'active' : ''}`} onClick={() => setTab('wishes')}>
            星星与周末愿望池 ({ledger.availableStars}⭐)
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'rehearsal' ? 'active' : ''}`}
            onClick={() => setTab('rehearsal')}
          >
            试跑彩排与故事试听
          </button>
          <button type="button" className={`tab-btn ${tab === 'backup' ? 'active' : ''}`} onClick={() => setTab('backup')}>
            画风与本地备份
          </button>
        </div>

        {tab === 'flow' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>开局时间</label>
                <input
                  type="time"
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={flow.startClock}
                  onChange={(e) => handleUpdateFlowField({ startClock: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>最晚出门硬死线</label>
                <input
                  type="time"
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={flow.deadlineClock}
                  onChange={(e) => handleUpdateFlowField({ deadlineClock: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={flow.liteReminderMode}
                    onChange={(e) => handleUpdateFlowField({ liteReminderMode: e.target.checked })}
                  />
                  精简提醒档（熟练后少说话）
                </label>
              </div>
            </div>

            <div
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                marginBottom: 14,
                fontSize: 13,
                fontWeight: 700,
                background: bufferCheck.hasEnoughBuffer ? '#eff9f2' : '#fff2e6',
                border: `1px solid ${bufferCheck.hasEnoughBuffer ? '#b7e2c4' : '#f2c094'}`,
                color: bufferCheck.hasEnoughBuffer ? '#317347' : '#a85716',
              }}
            >
              总窗口 {bufferCheck.windowMinutes} 分钟 · 必消事件合计 {bufferCheck.requiredPlannedMinutes} 分钟 · 天然机动余量{' '}
              {bufferCheck.bufferMinutes} 分钟（优先吸收走动与如厕耗时）
              {bufferCheck.warningMessage && <div style={{ marginTop: 4 }}>⚠️ {bufferCheck.warningMessage}</div>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {flow.items.map((item) => {
                const ev = eventsMap[item.eventId];
                if (!ev) return null;
                return (
                  <div
                    key={ev.id}
                    style={{
                      border: '1.5px solid #eadad0',
                      borderRadius: 16,
                      padding: '12px 14px',
                      background: '#fffaf6',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 800, fontSize: 16 }}>
                        {ev.icon} {ev.title}{' '}
                        <span style={{ fontSize: 12, color: '#8a756d', fontWeight: 600 }}>
                          ({ev.role === 'on_demand' ? '按需可重复·不占必消总长' : item.position === 'fixed_first' ? '固定首步' : item.position === 'fixed_last' ? '固定收尾' : '自由顺序必消'})
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <label style={{ fontSize: 13 }}>
                          预计
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={ev.plannedMin}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              handleUpdateEventField(ev.id, {
                                plannedMin: v,
                                minFloorMin: Math.min(ev.minFloorMin, v),
                              });
                            }}
                            style={{ width: 52, margin: '0 4px', padding: 4, borderRadius: 8, border: '1px solid #d5c2b6' }}
                          />
                          分
                        </label>
                        {ev.role === 'required' && (
                          <label style={{ fontSize: 13 }}>
                            保底
                            <input
                              type="number"
                              min={1}
                              max={ev.plannedMin}
                              value={ev.minFloorMin}
                              onChange={(e) =>
                                handleUpdateEventField(ev.id, {
                                  minFloorMin: Math.max(1, Math.min(ev.plannedMin, Number(e.target.value) || 1)),
                                })
                              }
                              style={{ width: 48, margin: '0 4px', padding: 4, borderRadius: 8, border: '1px solid #d5c2b6' }}
                            />
                            分
                          </label>
                        )}
                        {!ev.isBuiltIn && (
                          <button type="button" className="btn-secondary" onClick={() => handleRemoveCustomEvent(ev.id)}>
                            删除
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleRecordSlot(ev.id, 'start')}
                      >
                        {recorder.isRecording && recordingTarget === `${ev.id}_start`
                          ? '录音中…点此停止'
                          : ev.customAudioIds?.start
                          ? '重录开场原声'
                          : '录爸妈开场语音'}
                      </button>
                      {ev.customAudioIds?.start && (
                        <button type="button" className="btn-secondary" onClick={() => handleClearSlotAudio(ev.id, 'start')}>
                          恢复女声
                        </button>
                      )}

                      <label className="btn-secondary" style={{ display: 'inline-block' }}>
                        {ev.referencePhotoDataUrl ? '更换实拍对照图' : '添加家里实拍对照图'}
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => void handlePhotoUpload(ev.id, e.target.files?.[0])}
                        />
                      </label>
                      {ev.referencePhotoDataUrl && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => handleUpdateEventField(ev.id, { referencePhotoDataUrl: undefined })}
                        >
                          移除照片
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 16, padding: 14, borderRadius: 16, background: '#f8f1eb', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="form-input"
                placeholder="新增自定义早起事件（如：扎小辫子）"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                style={{ flex: 1, minWidth: 180 }}
              />
              <input
                type="number"
                min={1}
                max={20}
                className="form-input"
                value={newEventMin}
                onChange={(e) => setNewEventMin(Number(e.target.value) || 3)}
                style={{ width: 76 }}
              />
              <span style={{ fontSize: 13 }}>分钟</span>
              <select
                className="form-input"
                value={newEventScene}
                onChange={(e) => setNewEventScene(e.target.value as SceneId)}
              >
                <option value="wardrobe_dress">卧室镜前场景</option>
                <option value="sink_wash">洗漱台场景</option>
                <option value="table_breakfast">餐桌场景</option>
                <option value="door_shoes">门口鞋柜场景</option>
              </select>
              <button type="button" className="btn-primary-sm" onClick={handleAddCustomEvent}>
                加入流程
              </button>
            </div>
          </div>
        )}

        {tab === 'schedule' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary-sm" onClick={toggleTomorrowRest}>
                {isTomorrowManualRest ? `取消明天（${tomorrowKey}）休息` : `明天（${tomorrowKey}）休息一天（跳过早起）`}
              </button>
              <button type="button" className="btn-secondary" onClick={toggleTomorrowMakeupSchool}>
                {isTomorrowManualSchool ? `取消明天临时上学` : `设明天（${tomorrowKey}）为临时上学日`}
              </button>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={schedule.respectChinaHolidays}
                onChange={(e) => {
                  const next = { ...schedule, respectChinaHolidays: e.target.checked };
                  setSchedule(next);
                  onSaveSchedule(next);
                }}
              />
              自动跳过中国法定节假日，并自动开启周末调休补班上学日（内置 2026–2027 日历）
            </label>

            <div style={{ padding: 14, borderRadius: 16, background: '#faf3ec', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 800, marginBottom: 8 }}>寒暑假 / 连续请假免打扰区间</div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  className="form-input"
                  value={schedule.vacationRange?.startDate ?? ''}
                  onChange={(e) => {
                    const start = e.target.value;
                    const end = schedule.vacationRange?.endDate || start;
                    const next = { ...schedule, vacationRange: start ? { startDate: start, endDate: end } : null };
                    setSchedule(next);
                    onSaveSchedule(next);
                  }}
                />
                <span>至</span>
                <input
                  type="date"
                  className="form-input"
                  value={schedule.vacationRange?.endDate ?? ''}
                  onChange={(e) => {
                    const end = e.target.value;
                    const start = schedule.vacationRange?.startDate || end;
                    const next = { ...schedule, vacationRange: end ? { startDate: start, endDate: end } : null };
                    setSchedule(next);
                    onSaveSchedule(next);
                  }}
                />
                {schedule.vacationRange && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      const next = { ...schedule, vacationRange: null };
                      setSchedule(next);
                      onSaveSchedule(next);
                    }}
                  >
                    清除假期区间
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'wishes' && (
          <div>
            <div style={{ marginBottom: 14, fontSize: 15, fontWeight: 700 }}>
              当前可用星星：<span style={{ color: '#d98a16', fontSize: 20 }}>{ledger.availableStars} ⭐</span>（累计获得{' '}
              {ledger.totalEarnedStars} 颗 · 准点出发 {ledger.onTimeDaysCount} 天，迟到或请假绝不扣星清零）
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {wishes.map((w, idx) => (
                <div
                  key={w.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 16,
                    background: '#fffaf5',
                    border: '1.5px solid #eadad0',
                  }}
                >
                  <div style={{ flex: 1, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      className="form-input"
                      style={{ flex: 1 }}
                      value={w.title}
                      onChange={(e) => {
                        const next = wishes.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item));
                        setWishes(next);
                        onSaveWishesAndLedger(next, ledger);
                      }}
                    />
                    <input
                      type="number"
                      min={1}
                      max={100}
                      className="form-input"
                      style={{ width: 72 }}
                      value={w.targetStars}
                      onChange={(e) => {
                        const next = wishes.map((item, i) =>
                          i === idx ? { ...item, targetStars: Math.max(1, Number(e.target.value) || 5) } : item
                        );
                        setWishes(next);
                        onSaveWishesAndLedger(next, ledger);
                      }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>颗星</span>
                  </div>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    disabled={ledger.availableStars < w.targetStars}
                    style={{ opacity: ledger.availableStars >= w.targetStars ? 1 : 0.45 }}
                    onClick={() => handleRedeemWish(w.id)}
                  >
                    核销兑现 {w.redeemedCount > 0 ? `(已兑${w.redeemedCount}次)` : ''}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'rehearsal' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ padding: 16, borderRadius: 16, background: '#fff7e8', border: '1.5px solid #efd39e' }}>
              <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 6 }}>随时试跑彩排模式（不计入真实打卡与星星）</div>
              <p style={{ margin: '0 0 12px', fontSize: 14, color: '#6e5c54' }}>
                平时非早起时段屏幕会保持静态休眠防沉迷。点下方按钮可立即开启一次完整早起演练（顶部带「快进 +1 分钟 / +3 分钟」按钮方便快速查看小兔子分阶段穿裤子、套上衣、刷牙洗脸与自动收紧效果，也可在睡前带女儿彩排 1 分钟）。
              </p>
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => {
                  onStartRehearsal();
                  onClose();
                }}
              >
                立即开启早起试跑彩排
              </button>
            </div>

            <div style={{ padding: 16, borderRadius: 16, background: '#f5faf7', border: '1.5px solid #cbe4d4' }}>
              <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>
                内置 20 篇离线森林幼儿园探险故事试听
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxHeight: 160, overflowY: 'auto' }}>
                {ADVENTURE_STORIES.map((st) => (
                  <button
                    key={st.audioKey}
                    type="button"
                    className="btn-secondary"
                    onClick={() => void soundPlayer.playStoryTrack(st.audioKey)}
                  >
                    #{st.index + 1} {st.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'backup' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-row">
              <label style={{ fontWeight: 800 }}>切换座钟主视觉画风</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    ['plush_dollhouse', '风格一：立体毛绒木屋风（推荐）'],
                    ['storybook_watercolor', '风格二：温柔水彩童书绘本风'],
                    ['flat_cutout', '风格三：清爽圆润剪纸扁平风'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`tab-btn ${profile.visualStyle === val ? 'active' : ''}`}
                    onClick={() => {
                      const next = { ...profile, visualStyle: val };
                      setProfile(next);
                      onSaveProfile(next);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>孩子小名</label>
                <input
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={profile.childNickname}
                  onChange={(e) => {
                    const next = { ...profile, childNickname: e.target.value };
                    setProfile(next);
                    onSaveProfile(next);
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 700 }}>小兔子名字</label>
                <input
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={profile.bunnyName}
                  onChange={(e) => {
                    const next = { ...profile, bunnyName: e.target.value };
                    setProfile(next);
                    onSaveProfile(next);
                  }}
                />
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 16, background: '#faf4ee', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>
                本地离线空间占用：约 {storageKb} KB（全部数据仅存本机）
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                <button type="button" className="btn-primary-sm" onClick={() => void handleExportBackup()}>
                  导出本地家庭备份文件
                </button>
                <label className="btn-secondary" style={{ display: 'inline-block' }}>
                  导入恢复家庭备份文件
                  <input
                    type="file"
                    accept="application/json,.json"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleImportBackup(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
