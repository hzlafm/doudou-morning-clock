import React, { useEffect, useRef, useState } from 'react';
import type {
  BunnyCoatId,
  ChildProfile,
  EventDefinition,
  FlowDefinition,
  PromptSlot,
  SceneId,
  ScheduleOverrideConfig,
  StarLedger,
  VoicePackId,
  WishItem,
} from '../core/types';
import { isFlowItemEnabled, validateFlowBuffer } from '../core/timeEngine';
import { adjustStarLedger } from '../core/bundleValidation';
import {
  ADVENTURE_STORIES,
  BUNNY_COAT_OPTIONS,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_VOICE_PACK_ID,
  DEFAULT_WAKEUP_MUSIC_ID,
  GARDEN_GUESTS,
  getEventMusicTitle,
  VOICE_PACKS,
} from '../core/defaults';
import { getUnlockedGardenGuests } from '../core/sessionEngine';
import { formatDateKey, getTomorrowDateKey } from '../core/holidayCalendar';
import {
  compressAndStripPhotoExif,
  deleteAudioBlob,
  estimateStorageUsageKb,
  exportBackupPayload,
  importBackupPayload,
  saveAudioBlob,
  validateCustomMusicFile,
  type AppPersistedBundle,
} from '../storage/localDb';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { soundPlayer } from '../audio/soundPlayer';
import { AlertCircleIcon, PlumpStarIcon, SoftEventIcon, SoftMusicNoteIcon } from './SoftIcons';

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

  // Draft validation states
  const [startClockDraft, setStartClockDraft] = useState(bundle.flow.startClock);
  const [deadlineClockDraft, setDeadlineClockDraft] = useState(bundle.flow.deadlineClock);
  const [timeError, setTimeError] = useState<string | null>(null);

  const [vacStartDraft, setVacStartDraft] = useState(bundle.schedule.vacationRange?.startDate ?? '');
  const [vacEndDraft, setVacEndDraft] = useState(bundle.schedule.vacationRange?.endDate ?? '');
  const [vacationError, setVacationError] = useState<string | null>(null);
  const [customDateDraft, setCustomDateDraft] = useState(() => getTomorrowDateKey(now));

  // Custom event creation & editing
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventBtnLabel, setNewEventBtnLabel] = useState('');
  const [newEventMin, setNewEventMin] = useState(3);
  const [newEventScene, setNewEventScene] = useState<SceneId>('wardrobe_dress');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBtnLabel, setEditBtnLabel] = useState('');
  const [editScene, setEditScene] = useState<SceneId>('wardrobe_dress');

  // Wishes creation
  const [newWishTitle, setNewWishTitle] = useState('');
  const [newWishStars, setNewWishStars] = useState(8);

  // Story preview & audio state
  const [selectedStoryIdx, setSelectedStoryIdx] = useState(0);
  const [activeStoryKey, setActiveStoryKey] = useState<string | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<VoicePackId | null>(null);
  const [previewingMusicKey, setPreviewingMusicKey] = useState<string | null>(null);
  const [uploadingMusicEventId, setUploadingMusicEventId] = useState<string | null>(null);

  // Recorders & toast
  const [recordingTarget, setRecordingTarget] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const slotRecorder = useVoiceRecorder(15000);
  const nicknameRecorder = useVoiceRecorder(3000);

  // Keep refs to latest events/flow/profile/wishes so auto-stop and blur callbacks stay accurate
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
    void estimateStorageUsageKb().then(setStorageKb);
    const unsub = soundPlayer.subscribe((st) => {
      setActiveStoryKey(st.activeStoryKey);
      setPreviewingVoiceId(st.previewingVoiceId);
      setPreviewingMusicKey(st.previewingMusicKey);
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
    toastTimerRef.current = window.setTimeout(() => setStatusToast(null), 2800);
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

  const switchTab = (nextTab: 'flow' | 'schedule' | 'wishes' | 'rehearsal' | 'backup') => {
    restoreBlankDraftWishes();
    setTab(nextTab);
  };

  const handleCloseClean = () => {
    restoreBlankDraftWishes();
    soundPlayer.stopCurrent();
    onClose();
  };

  const eventsMap = Object.fromEntries(events.map((e) => [e.id, e]));
  const bufferCheck = validateFlowBuffer(flow, eventsMap);
  const todayKey = formatDateKey(now);
  const tomorrowKey = getTomorrowDateKey(now);
  const isTodayManualRest = schedule.manualRestDates.includes(todayKey);
  const isTomorrowManualRest = schedule.manualRestDates.includes(tomorrowKey);
  const isTomorrowManualSchool = schedule.manualSchoolDates.includes(tomorrowKey);

  const handleUpdateEventField = (id: string, patch: Partial<EventDefinition>) => {
    const next = eventsRef.current.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev));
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
      setTimeError('开局时间必须早于最晚出门死线，请重新调整（当前未保存该无效时间）');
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
    flash(toggled && isFlowItemEnabled(toggled) ? `已重新启用「${title}」` : `已从早起流程隐藏「${title}」`);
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
    flash('已调整早起任务顺序');
  };

  const handlePhotoUpload = async (eventId: string, file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await compressAndStripPhotoExif(file);
      handleUpdateEventField(eventId, { referencePhotoDataUrl: dataUrl });
      setStorageKb(await estimateStorageUsageKb());
      flash('已自动清除照片定位信息并压缩保存在本机');
    } catch {
      flash('图片处理失败，请换一张试试');
    }
  };

  const handleRecordSlot = async (eventId: string, slot: PromptSlot) => {
    const key = `${eventId}_${slot}`;
    if (slotRecorder.isRecording && recordingTarget === key) {
      await slotRecorder.stopRecording();
      return;
    }
    if (slotRecorder.isRecording) {
      await slotRecorder.stopRecording();
    }
    soundPlayer.stopCurrent();
    setRecordingTarget(key);
    const ok = await slotRecorder.startRecording(async (blob, autoStopped) => {
      setRecordingTarget((cur) => (cur === key ? null : cur));
      if (blob) {
        const blobId = `custom_${key}`;
        await saveAudioBlob(blobId, blob);
        const target = eventsRef.current.find((e) => e.id === eventId);
        if (target) {
          handleUpdateEventField(eventId, {
            customAudioIds: { ...(target.customAudioIds ?? {}), [slot]: blobId },
          });
        }
        setStorageKb(await estimateStorageUsageKb());
        flash(autoStopped ? '已满 15 秒上限，爸妈语音已自动保存' : '爸妈专属语音已保存');
      } else {
        flash('未录到有效声音，请重试');
      }
    });
    if (!ok) {
      setRecordingTarget(null);
    }
  };

  const handleClearSlotAudio = async (eventId: string, slot: PromptSlot) => {
    const target = events.find((e) => e.id === eventId);
    const blobId = target?.customAudioIds?.[slot];
    if (blobId) {
      soundPlayer.stopCurrent();
      await deleteAudioBlob(blobId);
      const nextCustom = { ...(target?.customAudioIds ?? {}) };
      delete nextCustom[slot];
      handleUpdateEventField(eventId, { customAudioIds: nextCustom });
      setStorageKb(await estimateStorageUsageKb());
      flash(target.isBuiltIn ? '已恢复预置语音' : '已删除自定义语音（将播柔和提示音）');
    }
  };

  const handleUploadEventMusic = async (eventId: string, file: File | undefined) => {
    if (!file) return;
    const target = eventsRef.current.find((e) => e.id === eventId);
    if (!target) return;
    setUploadingMusicEventId(eventId);
    try {
      const { blob, fileName } = await validateCustomMusicFile(file);
      const oldBlobId = target.music?.kind === 'custom' ? target.music.blobId : null;
      const newBlobId = `music_${eventId}_${Date.now()}`;
      await saveAudioBlob(newBlobId, blob);
      if (oldBlobId) {
        await deleteAudioBlob(oldBlobId);
      }
      if (previewingMusicKey === eventId) {
        soundPlayer.stopCurrent();
      }
      handleUpdateEventField(eventId, {
        music: { kind: 'custom', blobId: newBlobId, fileName },
      });
      setStorageKb(await estimateStorageUsageKb());
      flash(`已为「${target.title}」插入音乐「${fileName}」`);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '音乐导入失败，请换一首 MP3 或 M4A 文件试试';
      flash(msg);
    } finally {
      setUploadingMusicEventId((cur) => (cur === eventId ? null : cur));
    }
  };

  const handlePreviewEventMusic = async (ev: EventDefinition) => {
    const music = ev.music;
    if (!music || music.kind === 'none') return;
    if (previewingMusicKey === ev.id) {
      soundPlayer.stopCurrent();
      return;
    }
    const ok = await soundPlayer.previewEventMusic(ev.id, music);
    if (!ok && soundPlayer.getState().previewingMusicKey === null) {
      // Only show error if not manually interrupted while playing another item
      if (music.kind === 'custom') {
        flash(`「${ev.title}」的音乐未能播放，请检查音量或重新选择音频文件`);
      }
    }
  };

  const handleDisableOrRemoveEventMusic = async (ev: EventDefinition) => {
    if (previewingMusicKey === ev.id) {
      soundPlayer.stopCurrent();
    }
    if (ev.music?.kind === 'custom') {
      await deleteAudioBlob(ev.music.blobId);
    }
    handleUpdateEventField(ev.id, { music: { kind: 'none' } });
    setStorageKb(await estimateStorageUsageKb());
    flash(
      ev.id === 'wakeup' && ev.isBuiltIn
        ? '已关闭起床音乐（随时可一键恢复内置幼儿园起床歌）'
        : `已移除「${ev.title}」的音乐`
    );
  };

  const handleRestoreWakeupBuiltInMusic = async (ev: EventDefinition) => {
    if (previewingMusicKey === ev.id) {
      soundPlayer.stopCurrent();
    }
    if (ev.music?.kind === 'custom') {
      await deleteAudioBlob(ev.music.blobId);
    }
    handleUpdateEventField(ev.id, {
      music: { kind: 'builtin', trackId: DEFAULT_WAKEUP_MUSIC_ID },
    });
    setStorageKb(await estimateStorageUsageKb());
    flash('已恢复内置「幼儿园起床歌」');
  };

  const handleAddCustomEvent = () => {
    const title = newEventTitle.trim();
    if (!title) return;
    const id = `custom_${Date.now()}`;
    const btnLabel = newEventBtnLabel.trim() || `${title}完成啦`;
    const newEv: EventDefinition = {
      id,
      title,
      actionButtonLabel: btnLabel,
      iconId: 'sparkle_custom',
      sceneId: newEventScene,
      role: 'required',
      audioMode: 'companion',
      plannedMin: Math.max(1, newEventMin),
      minFloorMin: Math.max(1, Math.min(newEventMin, 2)),
      stageCount: 2,
      stageCaptions: [`豆豆兔正在陪你${title}…`, `快要完成${title}啦～`],
      prompts: {
        // Custom events intentionally have no built-in prepackaged key so they play gentle chimes unless recorded
        startText: `现在我们开始${title}吧`,
        doneText: `${title}完成得真棒！`,
      },
      music: { kind: 'none' },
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
      enabled: true,
    });
    const nextFlow = {
      ...flow,
      items: nextItems.map((it, idx) => ({ ...it, order: idx })),
    };
    setEvents(nextEvents);
    setFlow(nextFlow);
    onSaveEventsAndFlow(nextEvents, nextFlow);
    setNewEventTitle('');
    setNewEventBtnLabel('');
    flash(`已把「${title}」加入早起流程（不录音时播放轻柔提示音）`);
  };

  const startEditCustomEvent = (ev: EventDefinition) => {
    setEditingEventId(ev.id);
    setEditTitle(ev.title);
    setEditBtnLabel(ev.actionButtonLabel);
    setEditScene(ev.sceneId);
  };

  const saveEditCustomEvent = (eventId: string) => {
    const title = editTitle.trim();
    if (!title) return;
    const btnLabel = editBtnLabel.trim() || `${title}完成啦`;
    handleUpdateEventField(eventId, {
      title,
      actionButtonLabel: btnLabel,
      sceneId: editScene,
      stageCaptions: [`豆豆兔正在陪你${title}…`, `快要完成${title}啦～`],
      prompts: {
        ...eventsMap[eventId]?.prompts,
        startText: `现在我们开始${title}吧`,
        doneText: `${title}完成得真棒！`,
      },
    });
    setEditingEventId(null);
    flash(`已保存「${title}」的修改`);
  };

  const handleRemoveCustomEvent = (eventId: string) => {
    const target = eventsMap[eventId];
    const title = target?.title ?? '';
    if (previewingMusicKey === eventId) {
      soundPlayer.stopCurrent();
    }
    if (target?.customAudioIds) {
      for (const blobId of Object.values(target.customAudioIds)) {
        if (blobId) void deleteAudioBlob(blobId);
      }
    }
    if (target?.music?.kind === 'custom') {
      void deleteAudioBlob(target.music.blobId);
    }
    const nextEvents = events.filter((e) => e.id !== eventId);
    const nextFlow = {
      ...flow,
      items: flow.items.filter((i) => i.eventId !== eventId).map((it, idx) => ({ ...it, order: idx })),
    };
    setEvents(nextEvents);
    setFlow(nextFlow);
    onSaveEventsAndFlow(nextEvents, nextFlow);
    if (editingEventId === eventId) setEditingEventId(null);
    flash(`已删除自定义事件「${title}」`);
  };

  // Schedule handlers
  const setDateOverride = (dateKey: string, mode: 'rest' | 'school' | 'clear') => {
    const nextRest = schedule.manualRestDates.filter((d) => d !== dateKey);
    const nextSchool = schedule.manualSchoolDates.filter((d) => d !== dateKey);
    if (mode === 'rest') nextRest.push(dateKey);
    if (mode === 'school') nextSchool.push(dateKey);
    nextRest.sort();
    nextSchool.sort();
    const next = { ...schedule, manualRestDates: nextRest, manualSchoolDates: nextSchool };
    setSchedule(next);
    onSaveSchedule(next);
    if (mode === 'rest') flash(`已设 ${dateKey} 为休息日（跳过早起）`);
    else if (mode === 'school') flash(`已设 ${dateKey} 为临时上学日`);
    else flash(`已取消 ${dateKey} 的特殊日程标记`);
  };

  const toggleTodayRest = () => {
    setDateOverride(todayKey, isTodayManualRest ? 'clear' : 'rest');
  };

  const toggleTomorrowRest = () => {
    setDateOverride(tomorrowKey, isTomorrowManualRest ? 'clear' : 'rest');
  };

  const toggleTomorrowMakeupSchool = () => {
    setDateOverride(tomorrowKey, isTomorrowManualSchool ? 'clear' : 'school');
  };

  const handleVacationChange = (kind: 'start' | 'end', value: string) => {
    let nextStart = kind === 'start' ? value : vacStartDraft;
    let nextEnd = kind === 'end' ? value : vacEndDraft;
    if (kind === 'start' && value && !nextEnd) {
      nextEnd = value;
    }
    if (kind === 'end' && value && !nextStart) {
      nextStart = value;
    }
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
      setVacationError('开始日期不能晚于结束日期，请重新选择（当前未保存该无效区间）');
      return;
    }
    setVacationError(null);
    if (nextStart && nextEnd) {
      const next = { ...schedule, vacationRange: { startDate: nextStart, endDate: nextEnd } };
      setSchedule(next);
      onSaveSchedule(next);
      flash(`已保存假期免打扰：${nextStart} 至 ${nextEnd}`);
    }
  };

  // Wishes & Stars handlers
  const handleAdjustStars = (delta: number) => {
    const { ledger: nextLedger, actualDelta } = adjustStarLedger(ledger, delta);
    if (actualDelta === 0) return;
    setLedger(nextLedger);
    onSaveWishesAndLedger(wishes, nextLedger);
    flash(actualDelta > 0 ? `已手动补发 ${actualDelta} 颗星星` : `已手动调整减少 ${Math.abs(actualDelta)} 颗星星`);
  };

  const handleAddWish = () => {
    const title = newWishTitle.trim();
    if (!title) {
      flash('请先填写愿望名称再添加');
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
        lastRedeemedAt: null,
      },
    ];
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, ledger);
    setNewWishTitle('');
    flash(`已添加周末愿望「${title}」`);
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
      w.id === wishId
        ? { ...w, redeemedCount: w.redeemedCount + 1, lastRedeemedAt: new Date().toLocaleDateString('zh-CN') }
        : w
    );
    setLedger(nextLedger);
    setWishes(nextWishes);
    onSaveWishesAndLedger(nextWishes, nextLedger);
    flash(`已核销兑现「${wish.title}」！`);
  };

  const handleSelectBunnyCoat = (nextCoatId: BunnyCoatId) => {
    const label = BUNNY_COAT_OPTIONS.find((c) => c.id === nextCoatId)?.label ?? nextCoatId;
    const nextProfile: ChildProfile = {
      ...profileRef.current,
      bunnyName: '豆豆兔',
      bunnyCoatId: nextCoatId,
    };
    setProfile(nextProfile);
    onSaveProfile(nextProfile);
    flash(`已将豆豆兔毛色切换为「${label}」`);
  };

  const handleSelectVoicePack = (nextVoiceId: VoicePackId, options?: { replayStoryKey?: string }) => {
    const currentVoice = profileRef.current.voicePackId || DEFAULT_VOICE_PACK_ID;
    const label = VOICE_PACKS.find((v) => v.id === nextVoiceId)?.label ?? nextVoiceId;
    if (currentVoice !== nextVoiceId) {
      const nextProfile: ChildProfile = {
        ...profileRef.current,
        bunnyName: '豆豆兔',
        voicePackId: nextVoiceId,
      };
      setProfile(nextProfile);
      onSaveProfile(nextProfile);
      flash(`已切换豆豆兔语音为「${label}」`);
    }
    if (options?.replayStoryKey) {
      void soundPlayer.playStoryTrack(options.replayStoryKey, nextVoiceId);
      return;
    }
    if (previewingVoiceId === nextVoiceId && currentVoice === nextVoiceId) {
      soundPlayer.stopCurrent();
      return;
    }
    void soundPlayer.playVoicePackPreview(nextVoiceId);
  };

  // Nickname recording in Backup tab
  const handleRecordNicknameInAdmin = async () => {
    if (nicknameRecorder.isRecording) {
      await nicknameRecorder.stopRecording();
      return;
    }
    soundPlayer.stopCurrent();
    await nicknameRecorder.startRecording(async (blob, autoStopped) => {
      if (blob) {
        const id = 'nickname_call_v1';
        await saveAudioBlob(id, blob);
        const nextProfile = { ...profileRef.current, nicknameAudioId: id };
        setProfile(nextProfile);
        onSaveProfile(nextProfile);
        setStorageKb(await estimateStorageUsageKb());
        flash(autoStopped ? '已到时间上限，小名呼唤录音已自动保存' : '小名呼唤录音已保存');
      } else {
        flash('未录到有效声音，请重试');
      }
    });
  };

  const handleDeleteNicknameAudioInAdmin = async () => {
    if (!profile.nicknameAudioId) return;
    soundPlayer.stopCurrent();
    await deleteAudioBlob(profile.nicknameAudioId);
    const nextProfile = { ...profile, nicknameAudioId: null };
    setProfile(nextProfile);
    onSaveProfile(nextProfile);
    setStorageKb(await estimateStorageUsageKb());
    flash('已删除小名呼唤录音');
  };

  // Export & Import backup (refreshes ALL local modal states immediately!)
  const handleExportBackup = async () => {
    const json = await exportBackupPayload({
      profile: {
        ...profile,
        childNickname: profile.childNickname.trim() || '宝贝',
        bunnyName: '豆豆兔',
      },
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
      // importBackupPayload validates structure and normalizes legacy events/wishes/profile/music before persisting
      const { bundle: restored, warnings } = await importBackupPayload(text);
      // Sync ALL modal local states immediately with the normalized bundle so subsequent edits never re-save legacy data
      setProfile(restored.profile);
      setEvents(restored.events);
      setFlow(restored.flow);
      setSchedule(restored.schedule);
      setWishes(restored.wishes);
      setLedger(restored.ledger);
      lastValidWishTitlesRef.current = Object.fromEntries(
        restored.wishes.map((w) => [w.id, w.title.trim() || '周末小愿望'])
      );
      setStartClockDraft(restored.flow.startClock);
      setDeadlineClockDraft(restored.flow.deadlineClock);
      setTimeError(null);
      setVacStartDraft(restored.schedule.vacationRange?.startDate ?? '');
      setVacEndDraft(restored.schedule.vacationRange?.endDate ?? '');
      setVacationError(null);

      onImportBundle(restored);
      setStorageKb(await estimateStorageUsageKb());
      if (warnings.length > 0) {
        flash(`家庭备份已恢复（注意：${warnings.join('；')}）`);
      } else {
        flash('家庭备份已完整恢复并同步刷新当前界面！');
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '备份文件读取失败，请确认文件完整正确';
      flash(msg);
    }
  };

  const middleItems = flow.items.filter((i) => i.position === 'flexible_middle');
  const selectedStory = ADVENTURE_STORIES[selectedStoryIdx] ?? ADVENTURE_STORIES[0];
  const playingStoryObj = activeStoryKey
    ? ADVENTURE_STORIES.find((st) => st.audioKey === activeStoryKey) ?? null
    : null;

  return (
    <div className="modal-backdrop" onClick={handleCloseClean}>
      <div
        className="modal-box modal-frame admin-modal"
        role="dialog"
        aria-modal="true"
        aria-label="家长设置后台"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-top-fixed">
          <div className="modal-header">
            <h3 className="modal-title">家长设置后台（纯本机离线存储）</h3>
            <button type="button" className="btn-secondary" onClick={handleCloseClean}>
              关闭返回
            </button>
          </div>

          <div className="tabs-bar admin-tabs-bar">
            <button type="button" className={`tab-btn ${tab === 'flow' ? 'active' : ''}`} onClick={() => switchTab('flow')}>
              早起流程与事件库
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'schedule' ? 'active' : ''}`}
              onClick={() => switchTab('schedule')}
            >
              请假与节假日
            </button>
            <button type="button" className={`tab-btn ${tab === 'wishes' ? 'active' : ''}`} onClick={() => switchTab('wishes')}>
              星星与愿望 ({ledger.availableStars})
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'rehearsal' ? 'active' : ''}`}
              onClick={() => switchTab('rehearsal')}
            >
              彩排与故事试听
            </button>
            <button type="button" className={`tab-btn ${tab === 'backup' ? 'active' : ''}`} onClick={() => switchTab('backup')}>
              毛色与声音
            </button>
          </div>
        </div>

        <div className="modal-scroll-body admin-scroll-body">
          {statusToast && <div className="modal-sticky-toast">{statusToast}</div>}

        {/* TAB 1: FLOW & EVENTS */}
        {tab === 'flow' && (
          <div>
            <div className="admin-time-grid" style={{ marginBottom: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 800 }}>开局时间</label>
                <input
                  type="time"
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={startClockDraft}
                  onChange={(e) => handleClockChange('start', e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 800 }}>最晚出门硬死线</label>
                <input
                  type="time"
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={deadlineClockDraft}
                  onChange={(e) => handleClockChange('deadline', e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 800, cursor: 'pointer', paddingBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={flow.liteReminderMode}
                    onChange={(e) => handleUpdateFlowField({ liteReminderMode: e.target.checked })}
                  />
                  精简提醒档（熟练后少提醒）
                </label>
              </div>
            </div>

            {timeError && (
              <div className="inline-error-banner" style={{ marginBottom: 12 }}>
                <AlertCircleIcon size={16} />
                <span>{timeError}</span>
              </div>
            )}

            <div
              className={`ui-section-card ${bufferCheck.hasEnoughBuffer ? 'is-sage' : 'is-amber'}`}
              style={{ marginBottom: 14, padding: '11px 14px', gap: 4 }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: bufferCheck.hasEnoughBuffer ? 'var(--sage-700)' : 'var(--orange-700)' }}>
                总窗口 {bufferCheck.windowMinutes} 分钟 · 已启用必消事件合计 {bufferCheck.requiredPlannedMinutes} 分钟 · 天然机动余量{' '}
                {bufferCheck.bufferMinutes} 分钟（优先吸收走动与如厕耗时）
              </div>
              {bufferCheck.warningMessage && (
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--orange-700)' }}>
                  提示：{bufferCheck.warningMessage}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {flow.items.map((item) => {
                const ev = eventsMap[item.eventId];
                if (!ev) return null;
                const enabled = isFlowItemEnabled(item);
                const isMiddle = item.position === 'flexible_middle';
                const midIdx = isMiddle ? middleItems.findIndex((m) => m.eventId === item.eventId) : -1;
                const isEditing = editingEventId === ev.id;
                const music = ev.music ?? { kind: 'none' as const };
                const musicTitle = getEventMusicTitle(music);
                const isBuiltInWakeupEvent = ev.id === 'wakeup' && ev.isBuiltIn;
                const isPreviewingThisMusic = previewingMusicKey === ev.id;
                const isUploadingThisMusic = uploadingMusicEventId === ev.id;

                return (
                  <div
                    key={ev.id}
                    className={`admin-event-card ${enabled ? '' : 'is-disabled-item'}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15.5, flexWrap: 'wrap' }}>
                        <SoftEventIcon iconId={ev.iconId} size={23} />
                        <span>{ev.title}</span>
                        {ev.customAudioIds?.start && (
                          <span className="custom-audio-badge">已录爸妈原声</span>
                        )}
                        {musicTitle && (
                          <span
                            className={`event-music-badge ${music.kind === 'builtin' ? 'is-builtin' : 'is-custom'}`}
                            title={music.kind === 'custom' ? music.fileName : musicTitle}
                          >
                            <SoftMusicNoteIcon size={12} />
                            <span className="event-music-badge-text">
                              {music.kind === 'builtin' ? `内置：${musicTitle}` : `音乐：${musicTitle}`}
                            </span>
                          </span>
                        )}
                        <span style={{ fontSize: 12, color: 'var(--text-soft)', fontWeight: 500 }}>
                          ({!enabled
                            ? '已隐藏 · 不参与流程'
                            : ev.role === 'on_demand'
                            ? '按需可重复·不占必消总长'
                            : item.position === 'fixed_first'
                            ? '固定首步'
                            : item.position === 'fixed_last'
                            ? '固定收尾'
                            : '自由顺序必消'})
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
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              handleUpdateEventField(ev.id, {
                                plannedMin: v,
                                minFloorMin: Math.min(ev.minFloorMin, v),
                              });
                            }}
                            style={{ width: 52, margin: '0 4px' }}
                          />
                          分
                        </label>
                        {ev.role === 'required' && (
                          <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                            保底
                            <input
                              type="number"
                              min={1}
                              max={ev.plannedMin}
                              className="form-input-compact"
                              value={ev.minFloorMin}
                              onChange={(e) =>
                                handleUpdateEventField(ev.id, {
                                  minFloorMin: Math.max(1, Math.min(ev.plannedMin, Number(e.target.value) || 1)),
                                })
                              }
                              style={{ width: 48, margin: '0 4px' }}
                            />
                            分
                          </label>
                        )}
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
                              {enabled ? '隐藏' : '重新启用'}
                            </button>
                          </>
                        )}
                        {!ev.isBuiltIn && (
                          <>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() => (isEditing ? setEditingEventId(null) : startEditCustomEvent(ev))}
                            >
                              {isEditing ? '取消' : '编辑'}
                            </button>
                            <button type="button" className="btn-mini danger" onClick={() => handleRemoveCustomEvent(ev.id)}>
                              删除
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing && !ev.isBuiltIn && (
                      <div className="custom-edit-panel">
                        <input
                          className="form-input"
                          placeholder="事件名称"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                        />
                        <input
                          className="form-input"
                          placeholder="完成按钮文案（如：梳好小辫子啦）"
                          value={editBtnLabel}
                          onChange={(e) => setEditBtnLabel(e.target.value)}
                        />
                        <select
                          className="form-input"
                          value={editScene}
                          onChange={(e) => setEditScene(e.target.value as SceneId)}
                        >
                          <option value="wardrobe_dress">衣柜镜前场景</option>
                          <option value="sink_wash">洗漱台场景</option>
                          <option value="table_breakfast">餐桌场景</option>
                          <option value="door_shoes">玄关鞋柜场景</option>
                        </select>
                        <button type="button" className="btn-primary-sm" onClick={() => saveEditCustomEvent(ev.id)}>
                          保存修改
                        </button>
                      </div>
                    )}

                    {enabled && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn-secondary ${
                            slotRecorder.isRecording && recordingTarget === `${ev.id}_start` ? 'is-recording-btn' : ''
                          }`}
                          disabled={slotRecorder.isRequestingPermission}
                          onClick={() => void handleRecordSlot(ev.id, 'start')}
                        >
                          {slotRecorder.isRequestingPermission && recordingTarget === `${ev.id}_start`
                            ? '正在请求麦克风权限…'
                            : slotRecorder.isRecording && recordingTarget === `${ev.id}_start`
                            ? `录音中（剩余 ${slotRecorder.remainingSeconds} 秒）· 点此停止`
                            : ev.customAudioIds?.start
                            ? '重录开场原声'
                            : '录爸妈开场语音'}
                        </button>
                        {ev.customAudioIds?.start && (
                          <>
                            <button
                              type="button"
                              className="btn-secondary has-custom-audio"
                              onClick={() => void soundPlayer.playSavedBlob(ev.customAudioIds!.start!)}
                            >
                              试听原声
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => void handleClearSlotAudio(ev.id, 'start')}
                            >
                              {ev.isBuiltIn ? '恢复预置语音' : '删录音'}
                            </button>
                          </>
                        )}

                        <label className="btn-secondary" style={{ display: 'inline-block' }}>
                          {ev.referencePhotoDataUrl ? '更换实拍对照图' : '添加家里实拍对照图'}
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              void handlePhotoUpload(ev.id, f);
                            }}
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
                    )}

                    {enabled && (
                      <div className="admin-event-music-row">
                        <div className="admin-event-music-meta">
                          <SoftMusicNoteIcon size={15} />
                          <span className="admin-event-music-label">
                            {music.kind === 'builtin'
                              ? `事件音乐：${musicTitle}（幼儿园内置曲）`
                              : music.kind === 'custom'
                              ? `事件音乐：${music.fileName}`
                              : isBuiltInWakeupEvent
                              ? '事件音乐：已关闭（可随时恢复内置起床歌）'
                              : '事件音乐：未插入（支持 MP3 / M4A / WAV，10 MB 内）'}
                          </span>
                        </div>
                        <div className="admin-event-music-actions">
                          {music.kind !== 'none' && (
                            <button
                              type="button"
                              className={`btn-secondary ${isPreviewingThisMusic ? 'is-playing-chip' : 'has-custom-audio'}`}
                              onClick={() => void handlePreviewEventMusic(ev)}
                            >
                              {isPreviewingThisMusic ? '停止试听' : '试听音乐'}
                            </button>
                          )}
                          <label
                            className={`btn-secondary ${isUploadingThisMusic ? 'is-disabled-label' : ''}`}
                            style={{ display: 'inline-block' }}
                          >
                            {isUploadingThisMusic
                              ? '读取音乐中…'
                              : music.kind === 'none'
                              ? '插入音乐'
                              : '更换音乐'}
                            <input
                              type="file"
                              accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*"
                              disabled={isUploadingThisMusic}
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                void handleUploadEventMusic(ev.id, f);
                              }}
                            />
                          </label>
                          {music.kind === 'builtin' && (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => void handleDisableOrRemoveEventMusic(ev)}
                            >
                              关闭音乐
                            </button>
                          )}
                          {music.kind === 'custom' && (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => void handleDisableOrRemoveEventMusic(ev)}
                            >
                              移除音乐
                            </button>
                          )}
                          {isBuiltInWakeupEvent && music.kind !== 'builtin' && (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => void handleRestoreWakeupBuiltInMusic(ev)}
                            >
                              恢复内置起床歌
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {slotRecorder.errorMsg && (
              <div className="inline-error-banner" style={{ marginTop: 10 }}>
                <AlertCircleIcon size={16} />
                <span>{slotRecorder.errorMsg}</span>
              </div>
            )}

            <div className="ui-section-card" style={{ marginTop: 16 }}>
              <div className="ui-section-title">新增自定义早起事件（未录音时播放柔和提示音，绝不串播其他任务语音）</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="form-input"
                  placeholder="事件名（如：梳小辫子）"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  style={{ flex: 1, minWidth: 150 }}
                />
                <input
                  className="form-input"
                  placeholder="完成按钮字（可选，默认：XX完成啦）"
                  value={newEventBtnLabel}
                  onChange={(e) => setNewEventBtnLabel(e.target.value)}
                  style={{ flex: 1, minWidth: 180 }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="form-input"
                  value={newEventMin}
                  onChange={(e) => setNewEventMin(Number(e.target.value) || 3)}
                  style={{ width: 76 }}
                />
                <span style={{ fontSize: 13, fontWeight: 700 }}>分钟</span>
                <select
                  className="form-input"
                  value={newEventScene}
                  onChange={(e) => setNewEventScene(e.target.value as SceneId)}
                >
                  <option value="wardrobe_dress">衣柜镜前场景</option>
                  <option value="sink_wash">洗漱台场景</option>
                  <option value="table_breakfast">餐桌场景</option>
                  <option value="door_shoes">玄关鞋柜场景</option>
                </select>
                <button type="button" className="btn-primary-sm" onClick={handleAddCustomEvent}>
                  加入流程
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SCHEDULE & HOLIDAYS */}
        {tab === 'schedule' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary-sm" onClick={toggleTodayRest}>
                {isTodayManualRest ? `取消今天（${todayKey}）休息` : `今天（${todayKey}）临时请假休息`}
              </button>
              <button type="button" className="btn-secondary" onClick={toggleTomorrowRest}>
                {isTomorrowManualRest ? `取消明天（${tomorrowKey}）休息` : `明天（${tomorrowKey}）休息一天`}
              </button>
              <button type="button" className="btn-secondary" onClick={toggleTomorrowMakeupSchool}>
                {isTomorrowManualSchool ? '取消明天临时上学' : `设明天（${tomorrowKey}）为临时上学日`}
              </button>
            </div>

            <div style={{ padding: 14, borderRadius: 18, background: '#fffaf5', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 900, marginBottom: 8 }}>按日历提前指定某一天休息或上学</div>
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

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800 }}>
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

            <div style={{ padding: 14, borderRadius: 18, background: '#faf3ec', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 900, marginBottom: 8 }}>寒暑假 / 连续请假免打扰区间</div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  className="form-input"
                  value={vacStartDraft}
                  onChange={(e) => handleVacationChange('start', e.target.value)}
                />
                <span>至</span>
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
                      flash('已清除假期免打扰区间');
                    }}
                  >
                    清除假期区间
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
        )}

        {/* TAB 3: WISHES & STARS */}
        {tab === 'wishes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 800, flexWrap: 'wrap' }}>
                <span>当前可用星星：</span>
                <PlumpStarIcon size={20} />
                <span style={{ color: '#c87e12', fontSize: 20 }}>{ledger.availableStars}</span>
                <span style={{ color: '#7d695e', fontSize: 13 }}>
                  （累计 {ledger.totalEarnedStars} 颗 · 准点 {ledger.onTimeDaysCount} 天，迟到请假绝不扣星）
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn-mini" onClick={() => handleAdjustStars(1)}>
                  手动 +1 颗星
                </button>
                <button
                  type="button"
                  className="btn-mini"
                  disabled={ledger.availableStars <= 0}
                  onClick={() => handleAdjustStars(-1)}
                >
                  手动 -1 颗星
                </button>
              </div>
            </div>

            <div
              style={{
                padding: '10px 14px',
                borderRadius: 12,
                background: '#f5faee',
                border: '1px solid #d5e8c2',
                fontSize: 13,
                color: '#466138',
                lineHeight: 1.55,
              }}
            >
              <strong>
                小花园做客小伙伴（每准点出门 1 天解锁 1 位）：已解锁{' '}
                {getUnlockedGardenGuests(ledger.onTimeDaysCount).length} / {GARDEN_GUESTS.length} 位
              </strong>
              <div style={{ marginTop: 4, color: '#5f7651' }}>
                {getUnlockedGardenGuests(ledger.onTimeDaysCount).length > 0
                  ? `已认识：${getUnlockedGardenGuests(ledger.onTimeDaysCount)
                      .map((g) => g.label)
                      .join('、')}${
                      getUnlockedGardenGuests(ledger.onTimeDaysCount).length < GARDEN_GUESTS.length
                        ? `（下次准点解锁：${
                            GARDEN_GUESTS[getUnlockedGardenGuests(ledger.onTimeDaysCount).length].label
                          }）`
                        : '（全部 7 位森林幼儿园小伙伴都集齐啦！）'
                    }`
                  : `首次准点出门即可解锁第 1 位来花园玩毛线球的小伙伴「${GARDEN_GUESTS[0].label}」，可在“彩排与故事试听”里随时提前预览全部 7 位。`}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {wishes.map((w, idx) => (
                <div
                  key={w.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 18,
                    background: '#fffaf5',
                    border: '1.5px solid #eadad0',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 200, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      className="form-input"
                      style={{ flex: 1 }}
                      value={w.title}
                      placeholder="愿望名称（不能为空）"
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
                      style={{ width: 68 }}
                      value={w.targetStars}
                      onChange={(e) => {
                        const next = wishes.map((item, i) =>
                          i === idx ? { ...item, targetStars: Math.max(1, Number(e.target.value) || 5) } : item
                        );
                        setWishes(next);
                        onSaveWishesAndLedger(next, ledger);
                      }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>颗星</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      disabled={ledger.availableStars < w.targetStars}
                      style={{ opacity: ledger.availableStars >= w.targetStars ? 1 : 0.45 }}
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

            <div style={{ padding: 12, borderRadius: 16, background: '#f8f1eb', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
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
                style={{ width: 70 }}
                value={newWishStars}
                onChange={(e) => setNewWishStars(Math.max(1, Number(e.target.value) || 6))}
              />
              <span style={{ fontSize: 13, fontWeight: 800 }}>颗星</span>
              <button type="button" className="btn-primary-sm" onClick={handleAddWish}>
                新增愿望
              </button>
            </div>

            <div style={{ padding: 14, borderRadius: 18, background: '#faf5ef', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 900, fontSize: 14, marginBottom: 8 }}>最近早起星星打卡记录</div>
              {ledger.history.length === 0 ? (
                <div style={{ fontSize: 13, color: '#8a756d' }}>
                  还没有打卡记录，完成第一次早起流程后会自动记录在这里。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                  {ledger.history.map((item) => (
                    <div
                      key={item.dateKey}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        fontWeight: 700,
                        padding: '6px 10px',
                        borderRadius: 10,
                        background: '#ffffff',
                      }}
                    >
                      <span>
                        {item.dateKey} · {item.departedClock} 出发
                      </span>
                      <span style={{ color: item.onTimeStar ? '#2d7d4b' : '#9c681c' }}>
                        {item.onTimeStar ? '+2 颗星（完成 + 准时）' : '+1 颗星（完成鼓励）'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: REHEARSAL & STORIES */}
        {tab === 'rehearsal' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="ui-section-card is-amber">
              <div className="ui-section-title" style={{ fontSize: 15.5 }}>随时试跑彩排模式（不计入真实打卡与星星）</div>
              <p className="ui-section-desc">
                平时非早起时段屏幕保持安静护眼。点下方按钮可立即开启一次完整早起演练（顶部带「+1分 / +3分」快进与「换装/早点」预览按钮，准点完成后还能直接彩排预览下午 30 秒探险故事与 2 分钟毛线球奖励）。
              </p>
              <div>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    startingRehearsalRef.current = true;
                    soundPlayer.stopAll();
                    onStartRehearsal();
                    onClose();
                  }}
                >
                  立即开启早起试跑彩排
                </button>
              </div>
            </div>

            <div className="ui-section-card is-sage">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div style={{ fontWeight: 900, fontSize: 15 }}>
                  内置 20 篇离线森林幼儿园探险故事试听
                </div>
                {playingStoryObj && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#2b784a' }}>
                      正在播放：《{playingStoryObj.title}》
                    </span>
                    <button type="button" className="btn-mini danger" onClick={() => soundPlayer.stopCurrent()}>
                      停止播放
                    </button>
                  </div>
                )}
              </div>

              <div className="voice-pack-pill-row" style={{ marginBottom: 10 }}>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: '#4f6e5b' }}>当前音色：</span>
                {VOICE_PACKS.map((vp) => {
                  const isSelected = (profile.voicePackId || DEFAULT_VOICE_PACK_ID) === vp.id;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      className={`voice-pack-pill ${isSelected ? 'is-active' : ''}`}
                      onClick={() =>
                        handleSelectVoicePack(vp.id, {
                          replayStoryKey: activeStoryKey ?? undefined,
                        })
                      }
                    >
                      {vp.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxHeight: 145, overflowY: 'auto', marginBottom: 12 }}>
                {ADVENTURE_STORIES.map((st) => {
                  const isPlayingThis = activeStoryKey === st.audioKey;
                  const isSelected = selectedStoryIdx === st.index;
                  return (
                    <button
                      key={st.audioKey}
                      type="button"
                      className={`btn-secondary ${isPlayingThis ? 'is-playing-chip' : isSelected ? 'is-selected-chip' : ''}`}
                      onClick={() => {
                        setSelectedStoryIdx(st.index);
                        if (isPlayingThis) {
                          soundPlayer.stopCurrent();
                        } else {
                          void soundPlayer.playStoryTrack(st.audioKey, profile.voicePackId);
                        }
                      }}
                    >
                      {isPlayingThis ? '播放中 · ' : ''}第{st.index + 1}篇 · {st.title}
                    </button>
                  );
                })}
              </div>

              <div style={{ padding: '11px 14px', borderRadius: 14, background: '#ffffff', border: '1px solid #d5e8dc' }}>
                <div style={{ fontWeight: 900, fontSize: 14, color: '#2f5f43', marginBottom: 4 }}>
                  第 {selectedStory.index + 1} 篇《{selectedStory.title}》故事全文
                </div>
                <div style={{ fontSize: 13.5, lineHeight: 1.65, color: '#554740' }}>
                  {selectedStory.transcript}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: APPEARANCE, VOICE, NICKNAME & BACKUP */}
        {tab === 'backup' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="ui-section-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div className="ui-section-title">豆豆兔毛色（4 款可选，点一下立刻换色）</div>
                  <div className="ui-section-desc" style={{ marginTop: 2 }}>
                    当前毛色：{BUNNY_COAT_OPTIONS.find((c) => c.id === (profile.bunnyCoatId || DEFAULT_BUNNY_COAT_ID))?.label ?? '樱花粉'}
                  </div>
                </div>
                <div className="coat-swatch-pill" role="radiogroup" aria-label="选择豆豆兔毛色">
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

            <div className="ui-section-card">
              <div className="ui-section-title">
                语音音色（6 套离线自然人声，含龙泡泡 / 知颖两套可爱卡通全流程语音包，点一下即切换并试听）
              </div>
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

            <div style={{ padding: 14, borderRadius: 18, background: '#fffaf5', border: '1px solid #ead8c9', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 800 }}>女儿小名（不能为空，用于界面亲切问候）</label>
                <input
                  className="form-input"
                  style={{ width: '100%', marginTop: 4 }}
                  value={profile.childNickname}
                  onChange={(e) => {
                    const next = { ...profile, childNickname: e.target.value, bunnyName: '豆豆兔' };
                    setProfile(next);
                    if (e.target.value.trim()) {
                      onSaveProfile(next);
                    }
                  }}
                  onBlur={() => {
                    if (!profile.childNickname.trim()) {
                      const next = { ...profile, childNickname: '宝贝', bunnyName: '豆豆兔' };
                      setProfile(next);
                      onSaveProfile(next);
                      flash('小名不能为空，已恢复默认称呼「宝贝」');
                    }
                  }}
                  placeholder="例如：朵朵"
                />
                <div style={{ fontSize: 12.5, color: '#8a756d', marginTop: 6 }}>
                  已内置 6 套离线自然人声语音包（龙泡泡与知颖含全套 184 条随机互动台词与 20 篇故事），随时可切。
                </div>
              </div>

              <div style={{ borderTop: '1px solid #efe2d6', paddingTop: 12 }}>
                <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>
                  约 3 秒小名呼唤录音（每次提醒前自动用爸妈原声亲切喊她，到点自动停）
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn-secondary ${nicknameRecorder.isRecording ? 'is-recording-btn' : ''}`}
                    disabled={nicknameRecorder.isRequestingPermission}
                    onClick={() => void handleRecordNicknameInAdmin()}
                  >
                    {nicknameRecorder.isRequestingPermission
                      ? '正在请求麦克风权限…'
                      : nicknameRecorder.isRecording
                      ? `录音中（剩余 ${nicknameRecorder.remainingSeconds} 秒）· 点此结束`
                      : profile.nicknameAudioId
                      ? '重新录一声小名'
                      : '录一声小名（约 3 秒）'}
                  </button>
                  {profile.nicknameAudioId && !nicknameRecorder.isRecording && !nicknameRecorder.isRequestingPermission && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary has-custom-audio"
                        onClick={() => void soundPlayer.playSavedBlob(profile.nicknameAudioId!)}
                      >
                        试听小名
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void handleDeleteNicknameAudioInAdmin()}
                      >
                        删除录音
                      </button>
                    </>
                  )}
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: nicknameRecorder.isRequestingPermission
                        ? '#9c6e2f'
                        : profile.nicknameAudioId
                        ? '#388352'
                        : '#8a756d',
                    }}
                  >
                    {nicknameRecorder.isRequestingPermission
                      ? '请在浏览器弹出的提示中允许使用麦克风…'
                      : profile.nicknameAudioId
                      ? '已录好专属呼唤'
                      : '尚未录制小名声音'}
                  </span>
                </div>
                {nicknameRecorder.errorMsg && (
                  <div className="inline-error-banner" style={{ marginTop: 8 }}>
                    {nicknameRecorder.errorMsg}
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 18, background: '#faf4ee', border: '1px solid #ead8c9' }}>
              <div style={{ fontWeight: 900, marginBottom: 6 }}>
                本地离线空间占用：约 {storageKb} KB（全部数据仅存本机，零网络上传）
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
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleImportBackup(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
