import React, { useEffect, useRef, useState } from 'react';
import type {
  BedtimeFlowConfig,
  BedtimeModeId,
  BunnyCoatId,
  ChildProfile,
  DinnerFlowConfig,
  EventDefinition,
  FlowDefinition,
  ScheduleOverrideConfig,
  StarLedger,
  VoicePackId,
  WishItem,
} from '../core/types';
import { computeAutoMinFloorMin, isFlowItemEnabled, validateFlowBuffer } from '../core/timeEngine';
import { adjustStarLedger } from '../core/bundleValidation';
import {
  BUNNY_COAT_OPTIONS,
  DEFAULT_BEDTIME_FLOW,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_DINNER_FLOW,
  DEFAULT_VOICE_PACK_ID,
  GARDEN_GUESTS,
  VOICE_PACKS,
  WAKEUP_MUSIC_TRACK,
} from '../core/defaults';
import { getUnlockedGardenGuests } from '../core/sessionEngine';
import {
  applyDateOverride,
  formatDateKey,
  getSmartDateToggleInfo,
  getTomorrowDateKey,
  SUPPORTED_CALENDAR_MAX_YEAR,
} from '../core/holidayCalendar';
import type { AppPersistedBundle } from '../storage/localDb';
import { soundPlayer } from '../audio/soundPlayer';
import { AlertCircleIcon, PlumpStarIcon, SoftEventIcon, SoftMusicNoteIcon } from './SoftIcons';

interface ParentAdminModalProps {
  bundle: AppPersistedBundle;
  now: Date;
  onSaveProfile: (p: ChildProfile) => void;
  onSaveEventsAndFlow: (events: EventDefinition[], flow: FlowDefinition) => void;
  onSaveDinnerFlow: (dinnerFlow: DinnerFlowConfig) => void;
  onSaveBedtimeFlow: (bedtimeFlow: BedtimeFlowConfig) => void;
  onSaveSchedule: (s: ScheduleOverrideConfig) => void;
  onSaveWishesAndLedger: (wishes: WishItem[], ledger: StarLedger) => void;
  onStartRehearsal: () => void;
  onStartDinnerRehearsal: () => void;
  onStartBedtimeRehearsal: (modeId?: BedtimeModeId) => void;
  onClose: () => void;
}

type AdminTab = 'morning' | 'schedule' | 'wishes' | 'companion';

function clockToMins(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

export const ParentAdminModal: React.FC<ParentAdminModalProps> = ({
  bundle,
  now,
  onSaveProfile,
  onSaveEventsAndFlow,
  onSaveDinnerFlow,
  onSaveBedtimeFlow,
  onSaveSchedule,
  onSaveWishesAndLedger,
  onStartRehearsal,
  onStartDinnerRehearsal,
  onStartBedtimeRehearsal,
  onClose,
}) => {
  const [tab, setTab] = useState<AdminTab>('morning');
  const [routineSubTab, setRoutineSubTab] = useState<'morning' | 'dinner' | 'bedtime'>('morning');
  const [profile, setProfile] = useState<ChildProfile>(bundle.profile);
  const [events, setEvents] = useState<EventDefinition[]>(bundle.events);
  const [flow, setFlow] = useState<FlowDefinition>(bundle.flow);
  const [dinnerFlow, setDinnerFlow] = useState<DinnerFlowConfig>(
    bundle.dinnerFlow ?? DEFAULT_DINNER_FLOW
  );
  const [bedtimeFlow, setBedtimeFlow] = useState<BedtimeFlowConfig>(
    bundle.bedtimeFlow ?? DEFAULT_BEDTIME_FLOW
  );
  const [schedule, setSchedule] = useState<ScheduleOverrideConfig>(bundle.schedule);
  const [wishes, setWishes] = useState<WishItem[]>(bundle.wishes);
  const [ledger, setLedger] = useState<StarLedger>(bundle.ledger);

  // Draft validation states
  const [startClockDraft, setStartClockDraft] = useState(bundle.flow.startClock);
  const [deadlineClockDraft, setDeadlineClockDraft] = useState(bundle.flow.deadlineClock);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [dinnerStartDraft, setDinnerStartDraft] = useState(
    (bundle.dinnerFlow ?? DEFAULT_DINNER_FLOW).windowStartClock
  );
  const [dinnerEndDraft, setDinnerEndDraft] = useState(
    (bundle.dinnerFlow ?? DEFAULT_DINNER_FLOW).windowEndClock
  );
  const [dinnerTimeError, setDinnerTimeError] = useState<string | null>(null);
  const [bedStartDraft, setBedStartDraft] = useState(
    (bundle.bedtimeFlow ?? DEFAULT_BEDTIME_FLOW).windowStartClock
  );
  const [bedTargetDraft, setBedTargetDraft] = useState(
    (bundle.bedtimeFlow ?? DEFAULT_BEDTIME_FLOW).targetSleepClock
  );
  const [bedEndDraft, setBedEndDraft] = useState(
    (bundle.bedtimeFlow ?? DEFAULT_BEDTIME_FLOW).windowEndClock
  );
  const [bedTimeError, setBedTimeError] = useState<string | null>(null);

  const [vacStartDraft, setVacStartDraft] = useState(bundle.schedule.vacationRange?.startDate ?? '');
  const [vacEndDraft, setVacEndDraft] = useState(bundle.schedule.vacationRange?.endDate ?? '');
  const [vacationError, setVacationError] = useState<string | null>(null);
  const [customDateDraft, setCustomDateDraft] = useState('');

  // Wishes creation
  const [newWishTitle, setNewWishTitle] = useState('');
  const [newWishStars, setNewWishStars] = useState(8);

  // Audio preview states
  const [previewingVoiceId, setPreviewingVoiceId] = useState<VoicePackId | null>(null);
  const [previewingWakeupMusic, setPreviewingWakeupMusic] = useState(false);

  // Toast
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const eventsRef = useRef(events);
  const flowRef = useRef(flow);
  const profileRef = useRef(profile);
  const startingRehearsalRef = useRef(false);
  const lastValidWishTitlesRef = useRef<Record<string, string>>(
    Object.fromEntries(bundle.wishes.map((w) => [w.id, w.title.trim() || '周末小愿望']))
  );
  eventsRef.current = events;
  flowRef.current = flow;
  profileRef.current = profile;

  useEffect(() => {
    const unsub = soundPlayer.subscribe((st) => {
      setPreviewingVoiceId(st.previewingVoiceId);
      setPreviewingWakeupMusic(st.previewingWakeupMusic);
    });
    return () => {
      unsub();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (!startingRehearsalRef.current) {
        soundPlayer.stopCurrent();
      }
    };
  }, []);

  const flash = (msg: string) => {
    setStatusToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusToast(null), 2600);
  };

  const restoreBlankDraftWishes = () => {
    let restoredAny = false;
    const nextWishes = wishes.map((w) => {
      if (w.title.trim()) return w;
      restoredAny = true;
      return { ...w, title: lastValidWishTitlesRef.current[w.id] || '周末小愿望' };
    });
    if (restoredAny) {
      setWishes(nextWishes);
      onSaveWishesAndLedger(nextWishes, ledger);
    }
  };

  const switchTab = (nextTab: AdminTab) => {
    restoreBlankDraftWishes();
    setTab(nextTab);
  };

  const handleCloseClean = () => {
    restoreBlankDraftWishes();
    soundPlayer.stopCurrent();
    onClose();
  };

  const handleLaunchRehearsal = () => {
    restoreBlankDraftWishes();
    startingRehearsalRef.current = true;
    soundPlayer.stopAll();
    onStartRehearsal();
    onClose();
  };

  const handleLaunchDinnerRehearsal = () => {
    restoreBlankDraftWishes();
    startingRehearsalRef.current = true;
    soundPlayer.stopAll();
    onStartDinnerRehearsal();
    onClose();
  };

  const handleLaunchBedtimeRehearsal = (modeId: BedtimeModeId = 'bath_and_hair') => {
    restoreBlankDraftWishes();
    startingRehearsalRef.current = true;
    soundPlayer.stopAll();
    onStartBedtimeRehearsal(modeId);
    onClose();
  };

  const handleUpdateBedtimeField = (patch: Partial<BedtimeFlowConfig>) => {
    const next = { ...bedtimeFlow, ...patch };
    setBedtimeFlow(next);
    onSaveBedtimeFlow(next);
  };

  const handleBedtimeClockChange = (kind: 'start' | 'target' | 'end', value: string) => {
    const nextStart = kind === 'start' ? value : bedStartDraft;
    const nextTarget = kind === 'target' ? value : bedTargetDraft;
    const nextEnd = kind === 'end' ? value : bedEndDraft;
    if (kind === 'start') setBedStartDraft(value);
    else if (kind === 'target') setBedTargetDraft(value);
    else setBedEndDraft(value);
    const startM = clockToMins(nextStart);
    const targetM = clockToMins(nextTarget);
    const endM = clockToMins(nextEnd);
    if (!Number.isFinite(startM) || !Number.isFinite(targetM) || !Number.isFinite(endM) || startM >= endM) {
      setBedTimeError('晚间开放开始时间必须早于结束时间，请重新调整');
      return;
    }
    if (targetM <= startM || targetM > endM) {
      setBedTimeError('目标睡觉点需落在晚间开放时段内，请重新调整');
      return;
    }
    setBedTimeError(null);
    handleUpdateBedtimeField({
      windowStartClock: nextStart,
      targetSleepClock: nextTarget,
      windowEndClock: nextEnd,
    });
  };

  const handleUpdateDinnerField = (patch: Partial<DinnerFlowConfig>) => {
    const next = { ...dinnerFlow, ...patch };
    setDinnerFlow(next);
    onSaveDinnerFlow(next);
  };

  const handleDinnerClockChange = (kind: 'start' | 'end', value: string) => {
    const nextStart = kind === 'start' ? value : dinnerStartDraft;
    const nextEnd = kind === 'end' ? value : dinnerEndDraft;
    if (kind === 'start') setDinnerStartDraft(value);
    else setDinnerEndDraft(value);
    const diff = clockToMins(nextEnd) - clockToMins(nextStart);
    if (!Number.isFinite(diff) || diff <= 0) {
      setDinnerTimeError('晚饭开始时间必须早于结束时间，请重新调整');
      return;
    }
    setDinnerTimeError(null);
    handleUpdateDinnerField({ windowStartClock: nextStart, windowEndClock: nextEnd });
  };

  const eventsMap = Object.fromEntries(events.map((e) => [e.id, e]));
  const bufferCheck = validateFlowBuffer(flow, eventsMap);
  const todayKey = formatDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);
  const todayToggle = getSmartDateToggleInfo(todayKey, '今天', schedule);
  const tomorrowToggle = getSmartDateToggleInfo(tomorrowKey, '明天', schedule);
  const unlockedGuests = getUnlockedGardenGuests(ledger.onTimeDaysCount);

  const handleUpdateEventMinutes = (id: string, plannedMin: number) => {
    const safePlanned = Math.max(1, Math.min(30, Math.round(plannedMin || 1)));
    const next = eventsRef.current.map((ev) =>
      ev.id === id
        ? { ...ev, plannedMin: safePlanned, minFloorMin: computeAutoMinFloorMin(safePlanned) }
        : ev
    );
    setEvents(next);
    onSaveEventsAndFlow(next, flowRef.current);
  };

  const handleUpdateFlowField = (patch: Partial<FlowDefinition>) => {
    const nextFlow = { ...flowRef.current, ...patch };
    setFlow(nextFlow);
    onSaveEventsAndFlow(eventsRef.current, nextFlow);
  };

  const handleClockChange = (kind: 'start' | 'deadline', value: string) => {
    const nextStart = kind === 'start' ? value : startClockDraft;
    const nextDeadline = kind === 'deadline' ? value : deadlineClockDraft;
    if (kind === 'start') setStartClockDraft(value);
    else setDeadlineClockDraft(value);

    const diff = clockToMins(nextDeadline) - clockToMins(nextStart);
    if (!Number.isFinite(diff) || diff <= 0) {
      setTimeError('开局时间必须早于最晚出门时间，请重新调整');
      return;
    }
    setTimeError(null);
    handleUpdateFlowField({ startClock: nextStart, deadlineClock: nextDeadline });
  };

  const handleToggleItemEnabled = (eventId: string) => {
    const nextItems = flow.items.map((item) =>
      item.eventId === eventId ? { ...item, enabled: !isFlowItemEnabled(item) } : item
    );
    const toggled = nextItems.find((i) => i.eventId === eventId);
    handleUpdateFlowField({ items: nextItems });
    const title = eventsMap[eventId]?.title ?? eventId;
    flash(toggled && isFlowItemEnabled(toggled) ? `已启用「${title}」` : `已隐藏「${title}」`);
  };

  const handleMoveMiddleItem = (eventId: string, direction: -1 | 1) => {
    const middleIndices = flow.items
      .map((item, idx) => ({ item, idx }))
      .filter((entry) => entry.item.position === 'flexible_middle');
    const posInMiddle = middleIndices.findIndex((entry) => entry.item.eventId === eventId);
    const swapPos = posInMiddle + direction;
    if (posInMiddle < 0 || swapPos < 0 || swapPos >= middleIndices.length) return;

    const nextItems = [...flow.items];
    const idxA = middleIndices[posInMiddle].idx;
    const idxB = middleIndices[swapPos].idx;
    const tmp = nextItems[idxA];
    nextItems[idxA] = nextItems[idxB];
    nextItems[idxB] = tmp;
    handleUpdateFlowField({
      items: nextItems.map((it, order) => ({ ...it, order })),
    });
    flash('已调整任务顺序');
  };

  const handleToggleWakeupMusicPreview = () => {
    if (previewingWakeupMusic) {
      soundPlayer.stopCurrent();
      return;
    }
    void soundPlayer.previewWakeupMusic();
  };

  // Schedule handlers
  const setDateOverride = (dateKey: string, mode: 'rest' | 'school' | 'clear', customToast?: string) => {
    const next = applyDateOverride(schedule, dateKey, mode);
    setSchedule(next);
    onSaveSchedule(next);
    if (customToast) {
      flash(customToast);
    } else if (mode === 'rest') {
      flash(`已设 ${dateKey} 为休息日`);
    } else if (mode === 'school') {
      flash(`已设 ${dateKey} 为临时上学日`);
    } else {
      flash(`已取消 ${dateKey} 的日程标记`);
    }
  };

  const handleVacationChange = (kind: 'start' | 'end', value: string) => {
    let nextStart = kind === 'start' ? value : vacStartDraft;
    let nextEnd = kind === 'end' ? value : vacEndDraft;
    if (kind === 'start' && value && !nextEnd) nextEnd = value;
    if (kind === 'end' && value && !nextStart) nextStart = value;
    setVacStartDraft(nextStart);
    setVacEndDraft(nextEnd);

    if (!nextStart && !nextEnd) {
      setVacationError(null);
      const next = { ...schedule, vacationRange: null };
      setSchedule(next);
      onSaveSchedule(next);
      return;
    }
    if (nextStart && nextEnd && nextStart > nextEnd) {
      setVacationError('开始日期不能晚于结束日期，请重新选择');
      return;
    }
    setVacationError(null);
    if (nextStart && nextEnd) {
      const next = { ...schedule, vacationRange: { startDate: nextStart, endDate: nextEnd } };
      setSchedule(next);
      onSaveSchedule(next);
      flash(`已设假期免打扰：${nextStart} 至 ${nextEnd}`);
    }
  };

  // Wishes & Stars handlers
  const handleAdjustStars = (delta: number) => {
    const { ledger: nextLedger, actualDelta } = adjustStarLedger(ledger, delta);
    if (actualDelta === 0) return;
    setLedger(nextLedger);
    onSaveWishesAndLedger(wishes, nextLedger);
    flash(actualDelta > 0 ? `已补发 ${actualDelta} 颗星星` : `已减少 ${Math.abs(actualDelta)} 颗星星`);
  };

  const handleAddWish = () => {
    const title = newWishTitle.trim();
    if (!title) {
      flash('请先填写愿望名称');
      return;
    }
    const id = `wish_${Date.now()}`;
    lastValidWishTitlesRef.current[id] = title;
    const nextWishes: WishItem[] = [
      ...wishes,
      {
        id,
        title,
        targetStars: Math.max(1, newWishStars || 6),
        redeemedCount: 0,
      },
    ];
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, ledger);
    setNewWishTitle('');
    flash(`已添加愿望「${title}」`);
  };

  const handleDeleteWish = (wishId: string) => {
    const target = wishes.find((w) => w.id === wishId);
    const nextWishes = wishes.filter((w) => w.id !== wishId);
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, ledger);
    flash(`已删除愿望「${target?.title ?? ''}」`);
  };

  const handleRedeemWish = (wishId: string) => {
    const wish = wishes.find((w) => w.id === wishId);
    if (!wish || ledger.availableStars < wish.targetStars) return;
    const nextLedger: StarLedger = {
      ...ledger,
      availableStars: ledger.availableStars - wish.targetStars,
    };
    const nextWishes = wishes.map((w) =>
      w.id === wishId ? { ...w, redeemedCount: w.redeemedCount + 1 } : w
    );
    setLedger(nextLedger);
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, nextLedger);
    flash(`已核销兑现「${wish.title}」`);
  };

  const handleSelectBunnyCoat = (nextCoatId: BunnyCoatId) => {
    const label = BUNNY_COAT_OPTIONS.find((c) => c.id === nextCoatId)?.label ?? nextCoatId;
    const nextProfile: ChildProfile = {
      ...profileRef.current,
      bunnyCoatId: nextCoatId,
    };
    setProfile(nextProfile);
    onSaveProfile(nextProfile);
    flash(`毛色已切换为「${label}」`);
  };

  const handleSelectVoicePack = (nextVoiceId: VoicePackId) => {
    const currentVoice = profileRef.current.voicePackId || DEFAULT_VOICE_PACK_ID;
    const label = VOICE_PACKS.find((v) => v.id === nextVoiceId)?.label ?? nextVoiceId;
    if (currentVoice !== nextVoiceId) {
      const nextProfile: ChildProfile = {
        ...profileRef.current,
        voicePackId: nextVoiceId,
      };
      setProfile(nextProfile);
      onSaveProfile(nextProfile);
      flash(`语音已切换为「${label}」`);
    }
    if (previewingVoiceId === nextVoiceId && currentVoice === nextVoiceId) {
      soundPlayer.stopCurrent();
      return;
    }
    void soundPlayer.playVoicePackPreview(nextVoiceId);
  };

  const middleItems = flow.items.filter((i) => i.position === 'flexible_middle');

  return (
    <div className="modal-backdrop" onClick={handleCloseClean}>
      <div
        className="modal-box modal-frame admin-modal"
        role="dialog"
        aria-modal="true"
        aria-label="家长设置"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-top-fixed">
          <div className="modal-header">
            <h3 className="modal-title">家长设置</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="btn-primary-sm" onClick={handleLaunchRehearsal}>
                试跑彩排
              </button>
              <button type="button" className="btn-secondary" onClick={handleCloseClean}>
                关闭返回
              </button>
            </div>
          </div>

          <div className="tabs-bar admin-tabs-bar">
            <button
              type="button"
              className={`tab-btn ${tab === 'morning' ? 'active' : ''}`}
              onClick={() => switchTab('morning')}
            >
              早晚安排
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`}
              onClick={() => switchTab('schedule')}
            >
              休息日
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'wishes' ? 'active' : ''}`}
              onClick={() => switchTab('wishes')}
            >
              星星与愿望
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'companion' ? 'active' : ''}`}
              onClick={() => switchTab('companion')}
            >
              兔子与声音
            </button>
          </div>
        </div>

        <div className="modal-scroll-body admin-scroll-body">
          {statusToast && <div className="modal-sticky-toast">{statusToast}</div>}

          {/* TAB 1: MORNING & DINNER SCHEDULE */}
          {tab === 'morning' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="routine-segment-bar" role="tablist" aria-label="选择作息流程">
                <button
                  type="button"
                  role="tab"
                  aria-selected={routineSubTab === 'morning'}
                  className={`routine-segment-btn ${routineSubTab === 'morning' ? 'is-active' : ''}`}
                  onClick={() => setRoutineSubTab('morning')}
                >
                  <SoftEventIcon iconId="sun_wake" size={18} />
                  <span>早起上学</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={routineSubTab === 'dinner'}
                  className={`routine-segment-btn ${routineSubTab === 'dinner' ? 'is-active' : ''}`}
                  onClick={() => setRoutineSubTab('dinner')}
                >
                  <SoftEventIcon iconId="bowl_dinner" size={18} />
                  <span>香香晚饭（+1 星）</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={routineSubTab === 'bedtime'}
                  className={`routine-segment-btn ${routineSubTab === 'bedtime' ? 'is-active' : ''}`}
                  onClick={() => setRoutineSubTab('bedtime')}
                >
                  <SoftEventIcon iconId="moon_sleep" size={18} />
                  <span>晚间洗漱（+1 星）</span>
                </button>
              </div>

              {routineSubTab === 'bedtime' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="ui-section-card" style={{ gap: 10 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <label className="admin-inline-checkbox">
                        <input
                          type="checkbox"
                          checked={bedtimeFlow.enabled}
                          onChange={(e) => {
                            const nextEnabled = e.target.checked;
                            handleUpdateBedtimeField({ enabled: nextEnabled });
                            flash(nextEnabled ? '已开启晚间洗漱睡觉流程' : '已暂时关闭晚间洗漱睡觉流程');
                          }}
                        />
                        <span style={{ fontWeight: 700, fontSize: 14.5 }}>
                          开启晚间洗漱睡觉流程（完成奖励 1 颗晚安星）
                        </span>
                      </label>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleLaunchBedtimeRehearsal('bath_and_hair')}
                      >
                        试跑晚间彩排
                      </button>
                    </div>
                    <div className="ui-section-desc">
                      支持「不洗澡泡脚 / 洗澡不洗头 / 洗澡又洗头」三路线；洗漱全消完后解锁「听睡前故事 / 床上过家家」二选一，拍完晚安或倒计时结束后满 3 分钟自动熄灯发星。
                    </div>
                  </div>

                  <div className="modal-grid-2">
                    <div>
                      <label htmlFor="admin-bed-start" className="form-label">
                        晚间开放时间（最早）
                      </label>
                      <input
                        id="admin-bed-start"
                        type="time"
                        className="form-input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={bedStartDraft}
                        onChange={(e) => handleBedtimeClockChange('start', e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-bed-target" className="form-label">
                        目标上床睡觉点
                      </label>
                      <input
                        id="admin-bed-target"
                        type="time"
                        className="form-input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={bedTargetDraft}
                        onChange={(e) => handleBedtimeClockChange('target', e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-bed-end" className="form-label">
                        晚间开放时间（最晚）
                      </label>
                      <input
                        id="admin-bed-end"
                        type="time"
                        className="form-input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={bedEndDraft}
                        onChange={(e) => handleBedtimeClockChange('end', e.target.value)}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                      <div className="ui-section-desc">
                        洗漱绝不压缩催赶；若已近或过了目标睡觉点，只温和收短睡前故事/过家家（最少保留 6 分钟）。
                      </div>
                    </div>
                  </div>

                  {bedTimeError && (
                    <div className="inline-error-banner">
                      <AlertCircleIcon size={16} />
                      <span>{bedTimeError}</span>
                    </div>
                  )}

                  {dinnerFlow.enabled &&
                    bedtimeFlow.enabled &&
                    clockToMins(dinnerFlow.windowEndClock) > clockToMins(bedtimeFlow.targetSleepClock) && (
                      <div className="ui-section-card is-amber" style={{ padding: '9px 14px' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--orange-700)' }}>
                          提醒：晚饭最晚时间（{dinnerFlow.windowEndClock}）晚于目标睡觉点（
                          {bedtimeFlow.targetSleepClock}），可按家里真实作息微调。
                        </div>
                      </div>
                    )}

                  <div className="ui-section-card" style={{ gap: 8 }}>
                    <div className="form-label">适用日期</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={bedtimeFlow.scheduleMode === 'every_day' ? 'btn-primary-sm' : 'btn-secondary'}
                        onClick={() => {
                          handleUpdateBedtimeField({ scheduleMode: 'every_day' });
                          flash('晚间洗漱已设为每天开启（含周末与节假日）');
                        }}
                      >
                        每天开启（含周末节假日）
                      </button>
                      <button
                        type="button"
                        className={
                          bedtimeFlow.scheduleMode === 'school_days_only' ? 'btn-primary-sm' : 'btn-secondary'
                        }
                        onClick={() => {
                          handleUpdateBedtimeField({ scheduleMode: 'school_days_only' });
                          flash('晚间洗漱已设为仅上学日开启');
                        }}
                      >
                        仅上学日开启
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[
                      {
                        key: 'brushMin' as const,
                        iconId: 'toothbrush_wash' as const,
                        title: '刷牙洗脸',
                        roleNote: '三种模式共用',
                        min: 1,
                        max: 15,
                        val: bedtimeFlow.brushMin,
                      },
                      {
                        key: 'footbathMin' as const,
                        iconId: 'footbath_tub' as const,
                        title: '暖暖泡脚',
                        roleNote: '不洗澡模式专属',
                        min: 1,
                        max: 20,
                        val: bedtimeFlow.footbathMin,
                      },
                      {
                        key: 'washBumMin' as const,
                        iconId: 'bubbles_bum' as const,
                        title: '洗小屁股',
                        roleNote: '不洗澡模式专属',
                        min: 1,
                        max: 15,
                        val: bedtimeFlow.washBumMin,
                      },
                      {
                        key: 'bathMin' as const,
                        iconId: 'bathtub_duck' as const,
                        title: '温水洗澡',
                        roleNote: '洗澡不洗头专属',
                        min: 3,
                        max: 30,
                        val: bedtimeFlow.bathMin,
                      },
                      {
                        key: 'bathHairMin' as const,
                        iconId: 'shampoo_bath' as const,
                        title: '洗澡洗头',
                        roleNote: '洗澡又洗头专属',
                        min: 5,
                        max: 35,
                        val: bedtimeFlow.bathHairMin,
                      },
                      {
                        key: 'blowdryMin' as const,
                        iconId: 'hair_dryer' as const,
                        title: '吹干头发',
                        roleNote: '洗澡又洗头专属',
                        min: 1,
                        max: 15,
                        val: bedtimeFlow.blowdryMin,
                      },
                      {
                        key: 'lotionMin' as const,
                        iconId: 'lotion_jar' as const,
                        title: '涂香香穿睡衣',
                        roleNote: '三种模式共用',
                        min: 1,
                        max: 15,
                        val: bedtimeFlow.lotionMin,
                      },
                      {
                        key: 'activityMin' as const,
                        iconId: 'storybook_night' as const,
                        title: '听睡前故事 / 床上过家家',
                        roleNote: '睡前二选一 · 满 3 分钟未拍自动熄灯',
                        min: 6,
                        max: 30,
                        val: bedtimeFlow.activityMin,
                      },
                    ].map((step) => (
                      <div key={step.key} className="admin-event-card">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                            <SoftEventIcon iconId={step.iconId} size={22} />
                            <span>{step.title}</span>
                            <span style={{ fontSize: 12, color: 'var(--text-soft)', fontWeight: 500 }}>
                              {step.roleNote}
                            </span>
                          </div>
                          <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                            参考
                            <input
                              type="number"
                              min={step.min}
                              max={step.max}
                              className="form-input-compact"
                              value={step.val}
                              onChange={(e) => {
                                const safe = Math.max(
                                  step.min,
                                  Math.min(step.max, Math.round(Number(e.target.value) || step.min))
                                );
                                handleUpdateBedtimeField({ [step.key]: safe });
                              }}
                              style={{ width: 52, margin: '0 4px' }}
                            />
                            分
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : routineSubTab === 'dinner' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="ui-section-card" style={{ gap: 10 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <label className="admin-inline-checkbox">
                        <input
                          type="checkbox"
                          checked={dinnerFlow.enabled}
                          onChange={(e) => {
                            const nextEnabled = e.target.checked;
                            handleUpdateDinnerField({ enabled: nextEnabled });
                            flash(nextEnabled ? '已开启香香晚饭流程' : '已暂时关闭香香晚饭流程');
                          }}
                        />
                        <span style={{ fontWeight: 700, fontSize: 14.5 }}>
                          开启晚饭三步流程（完成奖励 1 颗星星）
                        </span>
                      </label>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={handleLaunchDinnerRehearsal}
                      >
                        试跑晚饭彩排
                      </button>
                    </div>
                    <div className="ui-section-desc">
                      按固定顺序完成「饭前洗手 → 专心吃晚饭 → 饭后漱口」即发 1 颗星星；吃饭页支持随时手动点「提醒专心吃」。
                    </div>
                  </div>

                  <div className="modal-grid-2">
                    <div>
                      <label htmlFor="admin-dinner-start" className="form-label">
                        晚饭可开局时间（最早）
                      </label>
                      <input
                        id="admin-dinner-start"
                        type="time"
                        className="form-input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={dinnerStartDraft}
                        onChange={(e) => handleDinnerClockChange('start', e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-dinner-end" className="form-label">
                        晚饭可开局时间（最晚）
                      </label>
                      <input
                        id="admin-dinner-end"
                        type="time"
                        className="form-input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={dinnerEndDraft}
                        onChange={(e) => handleDinnerClockChange('end', e.target.value)}
                      />
                    </div>
                  </div>

                  {dinnerTimeError && (
                    <div className="inline-error-banner">
                      <AlertCircleIcon size={16} />
                      <span>{dinnerTimeError}</span>
                    </div>
                  )}

                  <div className="ui-section-card" style={{ gap: 8 }}>
                    <div className="form-label">适用日期</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={dinnerFlow.scheduleMode === 'every_day' ? 'btn-primary-sm' : 'btn-secondary'}
                        onClick={() => {
                          handleUpdateDinnerField({ scheduleMode: 'every_day' });
                          flash('晚饭已设为每天开启（含周末与节假日）');
                        }}
                      >
                        每天开启（含周末节假日）
                      </button>
                      <button
                        type="button"
                        className={
                          dinnerFlow.scheduleMode === 'school_days_only' ? 'btn-primary-sm' : 'btn-secondary'
                        }
                        onClick={() => {
                          handleUpdateDinnerField({ scheduleMode: 'school_days_only' });
                          flash('晚饭已设为仅上学日开启');
                        }}
                      >
                        仅上学日开启
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[
                      {
                        key: 'washMin' as const,
                        iconId: 'soap_handwash' as const,
                        title: '1. 饭前洗手',
                        roleNote: '固定第 1 步',
                        min: 1,
                        max: 15,
                        val: dinnerFlow.washMin,
                      },
                      {
                        key: 'eatMin' as const,
                        iconId: 'bowl_dinner' as const,
                        title: '2. 专心吃晚饭',
                        roleNote: '参考时长 · 不催吞不扣星',
                        min: 5,
                        max: 45,
                        val: dinnerFlow.eatMin,
                      },
                      {
                        key: 'rinseMin' as const,
                        iconId: 'cup_rinse' as const,
                        title: '3. 饭后漱口',
                        roleNote: '固定收尾 · 领 1 颗星星',
                        min: 1,
                        max: 15,
                        val: dinnerFlow.rinseMin,
                      },
                    ].map((step) => (
                      <div key={step.key} className="admin-event-card">
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                            <SoftEventIcon iconId={step.iconId} size={22} />
                            <span>{step.title}</span>
                            <span style={{ fontSize: 12, color: 'var(--text-soft)', fontWeight: 500 }}>
                              {step.roleNote}
                            </span>
                          </div>
                          <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                            参考
                            <input
                              type="number"
                              min={step.min}
                              max={step.max}
                              className="form-input-compact"
                              value={step.val}
                              onChange={(e) => {
                                const safe = Math.max(
                                  step.min,
                                  Math.min(step.max, Math.round(Number(e.target.value) || step.min))
                                );
                                handleUpdateDinnerField({ [step.key]: safe });
                              }}
                              style={{ width: 52, margin: '0 4px' }}
                            />
                            分
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="modal-grid-2">
                <div>
                  <label htmlFor="admin-start-clock" className="form-label">
                    开局时间
                  </label>
                  <input
                    id="admin-start-clock"
                    type="time"
                    className="form-input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={startClockDraft}
                    onChange={(e) => handleClockChange('start', e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="admin-deadline-clock" className="form-label">
                    最晚出门时间
                  </label>
                  <input
                    id="admin-deadline-clock"
                    type="time"
                    className="form-input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={deadlineClockDraft}
                    onChange={(e) => handleClockChange('deadline', e.target.value)}
                  />
                </div>
              </div>

              {timeError && (
                <div className="inline-error-banner">
                  <AlertCircleIcon size={16} />
                  <span>{timeError}</span>
                </div>
              )}

              <div
                className={`ui-section-card ${bufferCheck.hasEnoughBuffer ? 'is-sage' : 'is-amber'}`}
                style={{ padding: '10px 14px', gap: 4 }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: bufferCheck.hasEnoughBuffer ? 'var(--sage-700)' : 'var(--orange-700)',
                  }}
                >
                  早起共 {bufferCheck.windowMinutes} 分钟 · 必做 {bufferCheck.requiredPlannedMinutes}{' '}
                  分钟 · 留出 {bufferCheck.bufferMinutes} 分钟机动时间
                </div>
                {bufferCheck.warningMessage && (
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--orange-700)' }}>
                    {bufferCheck.warningMessage}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {flow.items.map((item) => {
                  const ev = eventsMap[item.eventId];
                  if (!ev) return null;
                  const enabled = isFlowItemEnabled(item);
                  const isMiddle = item.position === 'flexible_middle';
                  const midIdx = isMiddle ? middleItems.findIndex((m) => m.eventId === item.eventId) : -1;
                  const isWakeup = ev.id === 'wakeup';

                  return (
                    <div
                      key={ev.id}
                      className={`admin-event-card ${enabled ? '' : 'is-disabled-item'}`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                          <SoftEventIcon iconId={ev.iconId} size={22} />
                          <span>{ev.title}</span>
                          <span style={{ fontSize: 12, color: 'var(--text-soft)', fontWeight: 500 }}>
                            {!enabled
                              ? '已隐藏'
                              : ev.role === 'on_demand'
                              ? '按需随时点'
                              : item.position === 'fixed_first'
                              ? '固定首步'
                              : item.position === 'fixed_last'
                              ? '固定收尾'
                              : '自由顺序'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                            预计
                            <input
                              type="number"
                              min={1}
                              max={30}
                              className="form-input-compact"
                              value={ev.plannedMin}
                              onChange={(e) => handleUpdateEventMinutes(ev.id, Number(e.target.value))}
                              style={{ width: 52, margin: '0 4px' }}
                            />
                            分
                          </label>
                          {isMiddle && (
                            <>
                              <button
                                type="button"
                                className="btn-mini"
                                disabled={midIdx <= 0}
                                onClick={() => handleMoveMiddleItem(ev.id, -1)}
                                title="上移顺序"
                              >
                                上移
                              </button>
                              <button
                                type="button"
                                className="btn-mini"
                                disabled={midIdx < 0 || midIdx >= middleItems.length - 1}
                                onClick={() => handleMoveMiddleItem(ev.id, 1)}
                                title="下移顺序"
                              >
                                下移
                              </button>
                              <button
                                type="button"
                                className="btn-mini"
                                onClick={() => handleToggleItemEnabled(ev.id)}
                              >
                                {enabled ? '隐藏' : '启用'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isWakeup && (
                        <div className="admin-wakeup-music-row">
                          <label className="admin-inline-checkbox">
                            <input
                              type="checkbox"
                              checked={flow.wakeupMusicEnabled}
                              onChange={(e) => {
                                const enabledNext = e.target.checked;
                                if (!enabledNext && previewingWakeupMusic) {
                                  soundPlayer.stopCurrent();
                                }
                                handleUpdateFlowField({ wakeupMusicEnabled: enabledNext });
                                flash(enabledNext ? '已开启起床歌' : '已关闭起床歌');
                              }}
                            />
                            <SoftMusicNoteIcon size={14} />
                            <span>起床播放《{WAKEUP_MUSIC_TRACK.title}》</span>
                          </label>
                          {flow.wakeupMusicEnabled && (
                            <button
                              type="button"
                              className={`btn-mini ${previewingWakeupMusic ? 'is-playing-mini' : ''}`}
                              onClick={handleToggleWakeupMusicPreview}
                            >
                              {previewingWakeupMusic ? '停止试听' : '试听'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <details className="admin-collapse-card">
                <summary className="admin-collapse-summary">更多提醒设置</summary>
                <div className="admin-collapse-body">
                  <label className="admin-inline-checkbox">
                    <input
                      type="checkbox"
                      checked={flow.liteReminderMode}
                      onChange={(e) => {
                        handleUpdateFlowField({ liteReminderMode: e.target.checked });
                        flash(e.target.checked ? '已开启熟练少提醒模式' : '已恢复完整陪伴提醒');
                      }}
                    />
                    <span>孩子熟练后少提醒（仅在开局、剩 10 分钟和出门时出声）</span>
                  </label>
                </div>
              </details>
                </>
              )}
            </div>
          )}

          {/* TAB 2: REST DAYS & HOLIDAYS */}
          {tab === 'schedule' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="modal-grid-2">
                {[
                  { label: '今天', info: todayToggle },
                  { label: '明天', info: tomorrowToggle },
                ].map(({ label, info }) => (
                  <div key={info.dateKey} className="ui-section-card" style={{ gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 14.5 }}>
                        {label}（{info.dateKey.slice(5)}）
                      </span>
                      <span
                        className={`schedule-status-pill ${info.effectiveIsSchoolDay ? 'is-school' : 'is-rest'}`}
                      >
                        {info.effectiveIsSchoolDay ? '上学日' : '休息日'}
                      </span>
                    </div>
                    <div className="ui-section-desc">当前状态：{info.reason}</div>
                    <div>
                      <button
                        type="button"
                        className={info.effectiveIsSchoolDay ? 'btn-secondary' : 'btn-primary-sm'}
                        onClick={() => setDateOverride(info.dateKey, info.nextMode, info.toastText)}
                      >
                        {info.actionLabel}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <label className="ui-section-card admin-checkbox-card">
                <input
                  type="checkbox"
                  checked={schedule.respectChinaHolidays}
                  onChange={(e) => {
                    const next = { ...schedule, respectChinaHolidays: e.target.checked };
                    setSchedule(next);
                    onSaveSchedule(next);
                  }}
                />
                <span>
                  自动跳过中国法定节假日，并自动开启周末调休补班上学（内置 2026–{SUPPORTED_CALENDAR_MAX_YEAR} 年日历）
                </span>
              </label>

              <div className="ui-section-card" style={{ gap: 12 }}>
                <div className="ui-section-title">更多请假日期</div>

                <div>
                  <div className="ui-section-desc" style={{ marginBottom: 6 }}>
                    指定某一天休息或临时上学
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="date"
                      className="form-input"
                      value={customDateDraft}
                      onChange={(e) => setCustomDateDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={!customDateDraft}
                      onClick={() => customDateDraft && setDateOverride(customDateDraft, 'rest')}
                    >
                      设为休息日
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={!customDateDraft}
                      onClick={() => customDateDraft && setDateOverride(customDateDraft, 'school')}
                    >
                      设为上学日
                    </button>
                  </div>
                  {(schedule.manualRestDates.length > 0 || schedule.manualSchoolDates.length > 0) && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                      {schedule.manualRestDates.map((d) => (
                        <button
                          key={`r-${d}`}
                          type="button"
                          className="date-chip rest"
                          onClick={() => setDateOverride(d, 'clear')}
                          title="点此移除"
                        >
                          {d} 休息 ×
                        </button>
                      ))}
                      {schedule.manualSchoolDates.map((d) => (
                        <button
                          key={`s-${d}`}
                          type="button"
                          className="date-chip school"
                          onClick={() => setDateOverride(d, 'clear')}
                          title="点此移除"
                        >
                          {d} 上学 ×
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                  <div className="ui-section-desc" style={{ marginBottom: 6 }}>
                    寒暑假或连续请假免打扰区间
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="date"
                      className="form-input"
                      value={vacStartDraft}
                      onChange={(e) => handleVacationChange('start', e.target.value)}
                    />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>至</span>
                    <input
                      type="date"
                      className="form-input"
                      value={vacEndDraft}
                      onChange={(e) => handleVacationChange('end', e.target.value)}
                    />
                    {(schedule.vacationRange || vacStartDraft || vacEndDraft) && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          setVacStartDraft('');
                          setVacEndDraft('');
                          setVacationError(null);
                          const next = { ...schedule, vacationRange: null };
                          setSchedule(next);
                          onSaveSchedule(next);
                          flash('已清除假期区间');
                        }}
                      >
                        清除区间
                      </button>
                    )}
                  </div>
                  {vacationError && (
                    <div className="inline-error-banner" style={{ marginTop: 10 }}>
                      <AlertCircleIcon size={16} />
                      <span>{vacationError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: STARS & WISHES */}
          {tab === 'wishes' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 800, flexWrap: 'wrap' }}>
                  <span>当前可用星星：</span>
                  <PlumpStarIcon size={20} />
                  <span style={{ color: '#c87e12', fontSize: 20 }}>{ledger.availableStars}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600 }}>
                    （累计 {ledger.totalEarnedStars} 颗 · 准点 {ledger.onTimeDaysCount} 天）
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn-mini" onClick={() => handleAdjustStars(1)}>
                    +1 颗星
                  </button>
                  <button
                    type="button"
                    className="btn-mini"
                    disabled={ledger.availableStars <= 0}
                    onClick={() => handleAdjustStars(-1)}
                  >
                    -1 颗星
                  </button>
                </div>
              </div>

              {(dinnerFlow.enabled || bedtimeFlow.enabled) && (() => {
                const dinnerWeekly = dinnerFlow.enabled
                  ? dinnerFlow.scheduleMode === 'every_day'
                    ? 7
                    : 5
                  : 0;
                const bedtimeWeekly = bedtimeFlow.enabled
                  ? bedtimeFlow.scheduleMode === 'every_day'
                    ? 7
                    : 5
                  : 0;
                const weeklyMaxStars = 5 + dinnerWeekly + bedtimeWeekly;
                const label =
                  dinnerFlow.enabled && bedtimeFlow.enabled
                    ? '早起、晚饭与晚间洗漱'
                    : dinnerFlow.enabled
                    ? '早起与晚饭'
                    : '早起与晚间洗漱';
                return (
                  <div className="ui-section-card" style={{ padding: '9px 14px', gap: 2 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      已开启{label}打卡，每周满勤约可得 {weeklyMaxStars} 颗星（早起、晚饭、晚间各 1 颗/次），可按需微调下方周末愿望的目标星数。
                    </div>
                  </div>
                );
              })()}

              <div className="ui-section-card is-sage" style={{ padding: '10px 14px', gap: 4 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--sage-700)' }}>
                  小花园做客小伙伴（每准点 1 天解锁 1 位）：已解锁 {unlockedGuests.length} / {GARDEN_GUESTS.length} 位
                </div>
                <div style={{ fontSize: 12.5, color: '#5f7651', lineHeight: 1.5 }}>
                  {unlockedGuests.length > 0
                    ? `已认识：${unlockedGuests.map((g) => g.label).join('、')}${
                        unlockedGuests.length < GARDEN_GUESTS.length
                          ? `（下次解锁：${GARDEN_GUESTS[unlockedGuests.length].label}）`
                          : '（全部集齐啦！）'
                      }`
                    : `首次准点出门解锁「${GARDEN_GUESTS[0].label}」，点右上角「试跑彩排」可随时预览全部 7 位。`}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {wishes.map((w, idx) => (
                  <div key={w.id} className="admin-wish-row">
                    <div style={{ flex: 1, minWidth: 200, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        className="form-input"
                        style={{ flex: 1 }}
                        value={w.title}
                        placeholder="愿望名称"
                        onChange={(e) => {
                          const rawVal = e.target.value;
                          const next = wishes.map((item, i) => (i === idx ? { ...item, title: rawVal } : item));
                          setWishes(next);
                          if (rawVal.trim()) {
                            lastValidWishTitlesRef.current[w.id] = rawVal.trim();
                            onSaveWishesAndLedger(next, ledger);
                          }
                        }}
                        onBlur={() => {
                          if (!w.title.trim()) {
                            const fallback = lastValidWishTitlesRef.current[w.id] || '周末小愿望';
                            const next = wishes.map((item, i) => (i === idx ? { ...item, title: fallback } : item));
                            setWishes(next);
                            onSaveWishesAndLedger(next, ledger);
                            flash('愿望名称不能为空，已恢复原名称');
                          }
                        }}
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        className="form-input"
                        style={{ width: 66 }}
                        value={w.targetStars}
                        onChange={(e) => {
                          const next = wishes.map((item, i) =>
                            i === idx ? { ...item, targetStars: Math.max(1, Number(e.target.value) || 5) } : item
                          );
                          setWishes(next);
                          onSaveWishesAndLedger(next, ledger);
                        }}
                      />
                      <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>颗星</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn-primary-sm"
                        disabled={ledger.availableStars < w.targetStars}
                        onClick={() => handleRedeemWish(w.id)}
                      >
                        核销兑现 {w.redeemedCount > 0 ? `(已兑${w.redeemedCount}次)` : ''}
                      </button>
                      <button type="button" className="btn-mini danger" onClick={() => handleDeleteWish(w.id)}>
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ui-section-card" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <input
                  className="form-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="新增周末家庭愿望（如：去动物园看长颈鹿）"
                  value={newWishTitle}
                  onChange={(e) => setNewWishTitle(e.target.value)}
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  className="form-input"
                  style={{ width: 68 }}
                  value={newWishStars}
                  onChange={(e) => setNewWishStars(Math.max(1, Number(e.target.value) || 6))}
                />
                <span style={{ fontSize: 13, fontWeight: 700 }}>颗星</span>
                <button type="button" className="btn-primary-sm" onClick={handleAddWish}>
                  新增愿望
                </button>
              </div>

              <details className="admin-collapse-card">
                <summary className="admin-collapse-summary">
                  查看最近打卡记录（共 {ledger.history.length} 条）
                </summary>
                <div className="admin-collapse-body">
                  {ledger.history.length === 0 ? (
                    <div className="ui-section-desc">完成第一次早起、晚饭或晚间洗漱后会记录在这里。</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
                      {ledger.history.map((item, idx) => {
                        const isDinnerEntry = item.source === 'dinner';
                        const isBedtimeEntry = item.source === 'bedtime';
                        return (
                          <div
                            key={`${item.dateKey}-${item.source ?? 'morning'}-${idx}`}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: 13,
                              fontWeight: 600,
                              padding: '6px 10px',
                              borderRadius: 10,
                              background: '#ffffff',
                            }}
                          >
                            <span>
                              {item.dateKey} · {item.departedClock}{' '}
                              {isBedtimeEntry ? '晚安' : isDinnerEntry ? '晚饭' : '出发'}
                            </span>
                            <span
                              style={{
                                color: isBedtimeEntry
                                  ? '#525d9e'
                                  : isDinnerEntry
                                  ? '#c86a2b'
                                  : item.onTimeStar
                                  ? '#2d7d4b'
                                  : '#9c681c',
                              }}
                            >
                              {isBedtimeEntry
                                ? '+1 颗星（晚间洗漱）'
                                : isDinnerEntry
                                ? '+1 颗星（晚饭三步）'
                                : item.onTimeStar
                                ? '+1 颗星（准时出发）'
                                : '+1 颗星（完成鼓励）'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}

          {/* TAB 4: BUNNY & VOICE */}
          {tab === 'companion' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="ui-section-card">
                <div className="modal-grid-2" style={{ alignItems: 'end' }}>
                  <div>
                    <label htmlFor="admin-child-nickname" className="form-label">
                      孩子小名
                    </label>
                    <input
                      id="admin-child-nickname"
                      className="form-input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={profile.childNickname}
                      onChange={(e) => {
                        const next = { ...profile, childNickname: e.target.value };
                        setProfile(next);
                        if (e.target.value.trim()) {
                          onSaveProfile(next);
                        }
                      }}
                      onBlur={() => {
                        if (!profile.childNickname.trim()) {
                          const next = { ...profile, childNickname: DEFAULT_CHILD_NICKNAME };
                          setProfile(next);
                          onSaveProfile(next);
                          flash(`小名不能为空，已恢复「${DEFAULT_CHILD_NICKNAME}」`);
                        }
                      }}
                      placeholder={`例如：${DEFAULT_CHILD_NICKNAME}`}
                    />
                  </div>
                  <div>
                    <span className="form-label">
                      乖乖兔毛色：
                      {BUNNY_COAT_OPTIONS.find((c) => c.id === (profile.bunnyCoatId || DEFAULT_BUNNY_COAT_ID))?.label ??
                        '樱花粉'}
                    </span>
                    <div className="coat-swatch-row" style={{ marginTop: 4 }}>
                      <div className="coat-swatch-pill" role="radiogroup" aria-label="选择乖乖兔毛色">
                        {BUNNY_COAT_OPTIONS.map((coat) => {
                          const isActive = (profile.bunnyCoatId || DEFAULT_BUNNY_COAT_ID) === coat.id;
                          return (
                            <button
                              key={coat.id}
                              type="button"
                              role="radio"
                              aria-checked={isActive}
                              aria-label={coat.label}
                              title={coat.label}
                              className={`coat-swatch-btn ${isActive ? 'is-active' : ''}`}
                              onClick={() => handleSelectBunnyCoat(coat.id)}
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

              <div className="ui-section-card">
                <div className="ui-section-title">乖乖兔语音（点一下立刻切换并试听）</div>
                <div className="voice-pack-grid">
                  {VOICE_PACKS.map((vp) => {
                    const isSelected = (profile.voicePackId || DEFAULT_VOICE_PACK_ID) === vp.id;
                    const isPlaying = previewingVoiceId === vp.id;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        className={`voice-pack-card ${isSelected ? 'is-active' : ''} ${
                          isPlaying ? 'is-playing' : ''
                        }`}
                        onClick={() => handleSelectVoicePack(vp.id)}
                      >
                        <div className="voice-pack-card-head">
                          <span className="voice-pack-card-title">{vp.label}</span>
                          <span className="voice-pack-card-state">
                            {isPlaying ? '试听中…' : isSelected ? '当前使用' : '点此切换'}
                          </span>
                        </div>
                        <div className="voice-pack-card-desc">{vp.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
