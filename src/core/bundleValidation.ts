import {
  BREAKFAST_VARIANTS,
  BUILT_IN_MUSIC_TRACKS,
  BUNNY_COAT_OPTIONS,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_VOICE_PACK_ID,
  DEFAULT_WISHES,
  GARDEN_GUESTS,
  getDefaultEventMusic,
  OUTFIT_VARIANTS,
  VOICE_PACKS,
} from './defaults';
import { pickDailyVariantsForDate } from './sessionEngine';
import type {
  BreakfastVariantId,
  BuiltInMusicId,
  BunnyCoatId,
  ChildProfile,
  DailySessionState,
  EventDefinition,
  EventIconId,
  EventMusicConfig,
  FlowDefinition,
  FlowItem,
  FlowPosition,
  GardenGuestId,
  OutfitVariantId,
  SceneId,
  ScheduleOverrideConfig,
  SessionStatus,
  StarLedger,
  VoicePackId,
  WishItem,
} from './types';
import { isFlowItemEnabled } from './timeEngine';

export interface PersistedAppBundle {
  profile: ChildProfile;
  events: EventDefinition[];
  flow: FlowDefinition;
  schedule: ScheduleOverrideConfig;
  ledger: StarLedger;
  wishes: WishItem[];
  dailySession: DailySessionState | null;
}

export interface RawBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  bundle: PersistedAppBundle;
  audioBlobsBase64?: Record<string, { mimeType: string; base64: string }>;
}

const VALID_SCENE_IDS = new Set<SceneId>([
  'bed_wakeup',
  'wardrobe_dress',
  'sink_wash',
  'toilet_sit',
  'table_breakfast',
  'door_shoes',
]);

const VALID_POSITIONS = new Set<FlowPosition>([
  'fixed_first',
  'flexible_middle',
  'fixed_last',
]);

const VALID_SESSION_STATUSES = new Set<SessionStatus>([
  'idle',
  'board',
  'running_event',
  'celebrating',
  'finished',
]);

const VALID_VOICE_PACK_IDS = new Set<VoicePackId>(VOICE_PACKS.map((v) => v.id));
const VALID_BUNNY_COAT_IDS = new Set<BunnyCoatId>(BUNNY_COAT_OPTIONS.map((c) => c.id));
const VALID_BUILTIN_MUSIC_IDS = new Set<BuiltInMusicId>(BUILT_IN_MUSIC_TRACKS.map((m) => m.id));
const VALID_OUTFIT_IDS = new Set<OutfitVariantId>(OUTFIT_VARIANTS.map((o) => o.id));
const VALID_BREAKFAST_IDS = new Set<BreakfastVariantId>(BREAKFAST_VARIANTS.map((b) => b.id));
const VALID_GARDEN_GUEST_IDS = new Set<GardenGuestId>(GARDEN_GUESTS.map((g) => g.id));

export function normalizeEventMusic(
  raw: unknown,
  eventId: string,
  isBuiltIn: boolean
): EventMusicConfig {
  if (raw === undefined || raw === null) {
    return getDefaultEventMusic(eventId, isBuiltIn);
  }
  if (!isPlainObject(raw)) {
    return getDefaultEventMusic(eventId, isBuiltIn);
  }
  if (raw.kind === 'none') {
    return { kind: 'none' };
  }
  if (
    raw.kind === 'builtin' &&
    typeof raw.trackId === 'string' &&
    VALID_BUILTIN_MUSIC_IDS.has(raw.trackId as BuiltInMusicId)
  ) {
    return { kind: 'builtin', trackId: raw.trackId as BuiltInMusicId };
  }
  if (
    raw.kind === 'custom' &&
    typeof raw.blobId === 'string' &&
    raw.blobId.trim() &&
    typeof raw.fileName === 'string' &&
    raw.fileName.trim()
  ) {
    return {
      kind: 'custom',
      blobId: raw.blobId.trim(),
      fileName: raw.fileName.trim(),
    };
  }
  return getDefaultEventMusic(eventId, isBuiltIn);
}

export function normalizeVoicePackId(raw: unknown): VoicePackId {
  if (typeof raw === 'string' && VALID_VOICE_PACK_IDS.has(raw as VoicePackId)) {
    return raw as VoicePackId;
  }
  return DEFAULT_VOICE_PACK_ID;
}

export function normalizeBunnyCoatId(raw: unknown): BunnyCoatId {
  if (typeof raw === 'string' && VALID_BUNNY_COAT_IDS.has(raw as BunnyCoatId)) {
    return raw as BunnyCoatId;
  }
  return DEFAULT_BUNNY_COAT_ID;
}

const CLOCK_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function inferEventIconId(ev: Partial<EventDefinition>): EventIconId {
  if (ev.iconId) return ev.iconId;
  switch (ev.sceneId) {
    case 'bed_wakeup':
      return 'sun_wake';
    case 'wardrobe_dress':
      return 'cardigan_dress';
    case 'sink_wash':
      return 'toothbrush_wash';
    case 'toilet_sit':
      return 'waterdrop_toilet';
    case 'table_breakfast':
      return 'porridge_breakfast';
    case 'door_shoes':
      return 'backpack_shoes';
    default:
      return 'sparkle_custom';
  }
}

export function normalizeProfile(raw: Partial<ChildProfile>): ChildProfile {
  return {
    childNickname:
      typeof raw.childNickname === 'string' && raw.childNickname.trim()
        ? raw.childNickname.trim()
        : DEFAULT_PROFILE.childNickname,
    bunnyName: '乖乖兔',
    bunnyCoatId: normalizeBunnyCoatId(raw.bunnyCoatId),
    hasCompletedOnboarding: Boolean(raw.hasCompletedOnboarding),
    hasConfirmedSoundTest: Boolean(raw.hasConfirmedSoundTest),
    nicknameAudioId: typeof raw.nicknameAudioId === 'string' ? raw.nicknameAudioId : null,
    voicePackId: normalizeVoicePackId(raw.voicePackId),
  };
}

function migrateLegacyBunnyName(text: string): string {
  return text.replace(/豆豆兔/g, '乖乖兔');
}

export function normalizeEvents(list: EventDefinition[]): EventDefinition[] {
  return list.map((ev) => {
    const isBuiltIn = Boolean(ev.isBuiltIn);
    const prompts = { ...ev.prompts };
    // Repair legacy saved custom events that mistakenly borrowed dress_start / dress_done
    if (!isBuiltIn) {
      if (prompts.startKey === 'dress_start') delete prompts.startKey;
      if (prompts.doneKey === 'dress_done') delete prompts.doneKey;
    } else {
      prompts.startText = migrateLegacyBunnyName(prompts.startText);
      prompts.doneText = migrateLegacyBunnyName(prompts.doneText);
      if (typeof prompts.midText === 'string') {
        prompts.midText = migrateLegacyBunnyName(prompts.midText);
      }
      if (typeof prompts.lastMinText === 'string') {
        prompts.lastMinText = migrateLegacyBunnyName(prompts.lastMinText);
      }
    }
    const stageCaptions = ev.stageCaptions.map((cap) =>
      isBuiltIn ? migrateLegacyBunnyName(cap) : cap.replace(/^豆豆兔正在陪你/, '乖乖兔正在陪你')
    );
    const plannedMin = Math.max(1, Math.round(Number(ev.plannedMin) || 1));
    const minFloorMin = Math.max(1, Math.min(plannedMin, Math.round(Number(ev.minFloorMin) || 1)));
    return {
      ...ev,
      title: ev.title.trim() || '早起任务',
      actionButtonLabel: ev.actionButtonLabel.trim() || `${ev.title.trim() || '任务'}完成啦`,
      iconId: inferEventIconId(ev),
      plannedMin,
      minFloorMin,
      stageCount: ev.stageCount === 3 ? 3 : 2,
      stageCaptions,
      prompts,
      music: normalizeEventMusic(ev.music, ev.id, isBuiltIn),
      isBuiltIn,
    };
  });
}

export function normalizeWishes(list: WishItem[]): WishItem[] {
  return list.map((w, idx) => ({
    id: typeof w.id === 'string' && w.id.trim() ? w.id : `wish_${idx + 1}`,
    title: typeof w.title === 'string' && w.title.trim() ? w.title.trim() : '周末小愿望',
    targetStars: Math.max(1, Math.round(Number(w.targetStars) || 6)),
    redeemedCount: Math.max(0, Math.round(Number(w.redeemedCount) || 0)),
    lastRedeemedAt: typeof w.lastRedeemedAt === 'string' ? w.lastRedeemedAt : null,
  }));
}

export function adjustStarLedger(
  ledger: StarLedger,
  delta: number
): { ledger: StarLedger; actualDelta: number } {
  const nextAvailable = Math.max(0, ledger.availableStars + delta);
  const actualDelta = nextAvailable - ledger.availableStars;
  if (actualDelta === 0) {
    return { ledger, actualDelta: 0 };
  }
  const nextTotal = Math.max(nextAvailable, ledger.totalEarnedStars + actualDelta);
  return {
    actualDelta,
    ledger: {
      ...ledger,
      availableStars: nextAvailable,
      totalEarnedStars: nextTotal,
    },
  };
}

function assertClock(val: unknown, label: string): string {
  if (typeof val !== 'string' || !CLOCK_REGEX.test(val)) {
    throw new Error(`备份文件损坏：${label}格式无效`);
  }
  return val;
}

function validateEvent(raw: unknown, index: number): EventDefinition {
  if (!isPlainObject(raw)) {
    throw new Error(`备份文件损坏：第 ${index + 1} 条事件格式无效`);
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error(`备份文件损坏：第 ${index + 1} 条事件缺少标识`);
  }
  if (typeof raw.title !== 'string' || !raw.title.trim()) {
    throw new Error(`备份文件损坏：事件「${raw.id}」缺少名称`);
  }
  if (typeof raw.actionButtonLabel !== 'string' || !raw.actionButtonLabel.trim()) {
    throw new Error(`备份文件损坏：事件「${raw.title}」缺少按钮文案`);
  }
  if (typeof raw.sceneId !== 'string' || !VALID_SCENE_IDS.has(raw.sceneId as SceneId)) {
    throw new Error(`备份文件损坏：事件「${raw.title}」场景配置无效`);
  }
  if (raw.role !== 'required' && raw.role !== 'on_demand') {
    throw new Error(`备份文件损坏：事件「${raw.title}」类型无效`);
  }
  if (raw.audioMode !== 'companion' && raw.audioMode !== 'gentle_no_rush' && raw.audioMode !== 'silent') {
    throw new Error(`备份文件损坏：事件「${raw.title}」语音模式无效`);
  }
  if (typeof raw.plannedMin !== 'number' || !Number.isFinite(raw.plannedMin) || raw.plannedMin < 1) {
    throw new Error(`备份文件损坏：事件「${raw.title}」预计时长无效`);
  }
  if (typeof raw.minFloorMin !== 'number' || !Number.isFinite(raw.minFloorMin) || raw.minFloorMin < 1) {
    throw new Error(`备份文件损坏：事件「${raw.title}」保底时长无效`);
  }
  if (!Array.isArray(raw.stageCaptions) || !raw.stageCaptions.every((c) => typeof c === 'string')) {
    throw new Error(`备份文件损坏：事件「${raw.title}」阶段文案缺失`);
  }
  if (
    !isPlainObject(raw.prompts) ||
    typeof raw.prompts.startText !== 'string' ||
    typeof raw.prompts.doneText !== 'string'
  ) {
    throw new Error(`备份文件损坏：事件「${raw.title}」提示文案缺失`);
  }
  if (raw.music !== undefined && raw.music !== null) {
    if (!isPlainObject(raw.music)) {
      throw new Error(`备份文件损坏：事件「${raw.title}」音乐配置无效`);
    }
    const kind = raw.music.kind;
    if (kind === 'none') {
      // valid
    } else if (kind === 'builtin') {
      if (
        typeof raw.music.trackId !== 'string' ||
        !VALID_BUILTIN_MUSIC_IDS.has(raw.music.trackId as BuiltInMusicId)
      ) {
        throw new Error(`备份文件损坏：事件「${raw.title}」内置音乐编号无效`);
      }
    } else if (kind === 'custom') {
      if (
        typeof raw.music.blobId !== 'string' ||
        !raw.music.blobId.trim() ||
        typeof raw.music.fileName !== 'string' ||
        !raw.music.fileName.trim()
      ) {
        throw new Error(`备份文件损坏：事件「${raw.title}」自定义音乐信息不完整`);
      }
    } else {
      throw new Error(`备份文件损坏：事件「${raw.title}」音乐类型无效`);
    }
  }
  return raw as unknown as EventDefinition;
}

function validateFlow(raw: unknown, eventsById: Set<string>): FlowDefinition {
  if (!isPlainObject(raw)) {
    throw new Error('备份文件损坏：缺少早起流程配置');
  }
  const startClock = assertClock(raw.startClock, '开局时间');
  const deadlineClock = assertClock(raw.deadlineClock, '出门死线');
  const morningWindowStartClock = assertClock(raw.morningWindowStartClock, '早安时段起点');
  const morningWindowEndClock = assertClock(raw.morningWindowEndClock, '早安时段终点');
  const storyWindowStartClock = assertClock(raw.storyWindowStartClock, '故事时段起点');
  const storyWindowEndClock = assertClock(raw.storyWindowEndClock, '故事时段终点');

  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    throw new Error('备份文件损坏：早起流程任务列表为空');
  }
  const items: FlowItem[] = raw.items.map((item, idx) => {
    if (!isPlainObject(item)) {
      throw new Error(`备份文件损坏：流程第 ${idx + 1} 项格式无效`);
    }
    if (typeof item.eventId !== 'string' || !eventsById.has(item.eventId)) {
      throw new Error(`备份文件损坏：流程引用了不存在的事件`);
    }
    if (typeof item.position !== 'string' || !VALID_POSITIONS.has(item.position as FlowPosition)) {
      throw new Error(`备份文件损坏：流程第 ${idx + 1} 项位置配置无效`);
    }
    return {
      eventId: item.eventId,
      position: item.position as FlowPosition,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : idx,
      enabled: item.enabled === false ? false : true,
    };
  });

  if (!items.some((i) => isFlowItemEnabled(i))) {
    throw new Error('备份文件损坏：早起流程没有已启用的任务');
  }

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : DEFAULT_MORNING_FLOW.id,
    title: typeof raw.title === 'string' && raw.title ? raw.title : DEFAULT_MORNING_FLOW.title,
    startClock,
    deadlineClock,
    morningWindowStartClock,
    morningWindowEndClock,
    storyWindowStartClock,
    storyWindowEndClock,
    liteReminderMode: Boolean(raw.liteReminderMode),
    items,
  };
}

function validateSchedule(raw: unknown): ScheduleOverrideConfig {
  if (!isPlainObject(raw)) {
    throw new Error('备份文件损坏：缺少节假日与请假配置');
  }
  if (
    !Array.isArray(raw.manualRestDates) ||
    !raw.manualRestDates.every((d) => typeof d === 'string' && DATE_KEY_REGEX.test(d))
  ) {
    throw new Error('备份文件损坏：手动休息日期列表无效');
  }
  if (
    !Array.isArray(raw.manualSchoolDates) ||
    !raw.manualSchoolDates.every((d) => typeof d === 'string' && DATE_KEY_REGEX.test(d))
  ) {
    throw new Error('备份文件损坏：手动上学日期列表无效');
  }
  let vacationRange: ScheduleOverrideConfig['vacationRange'] = null;
  if (raw.vacationRange !== null && raw.vacationRange !== undefined) {
    if (
      !isPlainObject(raw.vacationRange) ||
      typeof raw.vacationRange.startDate !== 'string' ||
      typeof raw.vacationRange.endDate !== 'string' ||
      !DATE_KEY_REGEX.test(raw.vacationRange.startDate) ||
      !DATE_KEY_REGEX.test(raw.vacationRange.endDate)
    ) {
      throw new Error('备份文件损坏：假期免打扰区间格式无效');
    }
    vacationRange = {
      startDate: raw.vacationRange.startDate,
      endDate: raw.vacationRange.endDate,
    };
  }
  return {
    respectChinaHolidays: Boolean(raw.respectChinaHolidays),
    manualRestDates: [...raw.manualRestDates],
    manualSchoolDates: [...raw.manualSchoolDates],
    vacationRange,
  };
}

function validateLedger(raw: unknown): StarLedger {
  if (!isPlainObject(raw)) {
    throw new Error('备份文件损坏：缺少星星账本数据');
  }
  const fields = [
    'totalEarnedStars',
    'availableStars',
    'completedDaysCount',
    'onTimeDaysCount',
  ] as const;
  for (const field of fields) {
    const val = raw[field];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      throw new Error(`备份文件损坏：星星统计字段无效`);
    }
  }
  if (!Array.isArray(raw.history)) {
    throw new Error('备份文件损坏：打卡历史记录格式无效');
  }
  const history = raw.history.map((entry, idx) => {
    if (
      !isPlainObject(entry) ||
      typeof entry.dateKey !== 'string' ||
      typeof entry.departedClock !== 'string'
    ) {
      throw new Error(`备份文件损坏：第 ${idx + 1} 条打卡记录格式无效`);
    }
    return {
      dateKey: entry.dateKey,
      completionStar: Boolean(entry.completionStar),
      onTimeStar: Boolean(entry.onTimeStar),
      departedClock: entry.departedClock,
    };
  });

  const availableStars = Math.round(raw.availableStars as number);
  const totalEarnedStars = Math.max(availableStars, Math.round(raw.totalEarnedStars as number));
  return {
    totalEarnedStars,
    availableStars,
    completedDaysCount: Math.round(raw.completedDaysCount as number),
    onTimeDaysCount: Math.round(raw.onTimeDaysCount as number),
    history,
  };
}

function validateWishes(raw: unknown): WishItem[] {
  if (!Array.isArray(raw)) {
    throw new Error('备份文件损坏：缺少周末愿望列表');
  }
  const items = raw.map((w, idx) => {
    if (!isPlainObject(w)) {
      throw new Error(`备份文件损坏：第 ${idx + 1} 条愿望格式无效`);
    }
    if (typeof w.id !== 'string' || !w.id.trim()) {
      throw new Error(`备份文件损坏：第 ${idx + 1} 条愿望缺少标识`);
    }
    if (typeof w.title !== 'string') {
      throw new Error(`备份文件损坏：第 ${idx + 1} 条愿望标题格式无效`);
    }
    if (typeof w.targetStars !== 'number' || !Number.isFinite(w.targetStars) || w.targetStars < 1) {
      throw new Error(`备份文件损坏：第 ${idx + 1} 条愿望所需星星数无效`);
    }
    return w as unknown as WishItem;
  });
  return normalizeWishes(items);
}

function validateDailySession(raw: unknown): DailySessionState | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) {
    throw new Error('备份文件损坏：当日进度数据格式无效');
  }
  if (typeof raw.dateKey !== 'string' || !DATE_KEY_REGEX.test(raw.dateKey)) {
    throw new Error('备份文件损坏：当日进度日期无效');
  }
  if (typeof raw.status !== 'string' || !VALID_SESSION_STATUSES.has(raw.status as SessionStatus)) {
    throw new Error('备份文件损坏：当日进度状态无效');
  }
  if (
    !Array.isArray(raw.completedRequiredIds) ||
    !Array.isArray(raw.parentSkippedRequiredIds) ||
    !isPlainObject(raw.onDemandRunCount) ||
    !isPlainObject(raw.pausedProgressMap)
  ) {
    throw new Error('备份文件损坏：当日进度明细缺失');
  }
  const fallbackVariants = pickDailyVariantsForDate(raw.dateKey);
  const assignedOutfitId: OutfitVariantId =
    typeof raw.assignedOutfitId === 'string' && VALID_OUTFIT_IDS.has(raw.assignedOutfitId as OutfitVariantId)
      ? (raw.assignedOutfitId as OutfitVariantId)
      : fallbackVariants.outfitId;
  const assignedBreakfastId: BreakfastVariantId =
    typeof raw.assignedBreakfastId === 'string' &&
    VALID_BREAKFAST_IDS.has(raw.assignedBreakfastId as BreakfastVariantId)
      ? (raw.assignedBreakfastId as BreakfastVariantId)
      : fallbackVariants.breakfastId;

  const assignedGuestId: GardenGuestId | undefined =
    typeof raw.assignedGuestId === 'string' &&
    VALID_GARDEN_GUEST_IDS.has(raw.assignedGuestId as GardenGuestId)
      ? (raw.assignedGuestId as GardenGuestId)
      : undefined;

  return {
    ...(raw as unknown as DailySessionState),
    assignedOutfitId,
    assignedBreakfastId,
    rewardPlayCompleted: Boolean(raw.rewardPlayCompleted),
    ...(assignedGuestId ? { assignedGuestId } : {}),
  };
}

export function validateAndNormalizeBundle(rawBundle: unknown): PersistedAppBundle {
  if (!isPlainObject(rawBundle)) {
    throw new Error('备份文件损坏：缺少核心数据内容');
  }
  if (!isPlainObject(rawBundle.profile)) {
    throw new Error('备份文件损坏：缺少孩子资料信息');
  }
  if (!Array.isArray(rawBundle.events) || rawBundle.events.length === 0) {
    throw new Error('备份文件损坏：缺少早起事件列表');
  }

  const validatedEvents = rawBundle.events.map((ev, idx) => validateEvent(ev, idx));
  const normalizedEvents = normalizeEvents(validatedEvents);
  const eventIds = new Set(normalizedEvents.map((e) => e.id));

  const flow = validateFlow(rawBundle.flow, eventIds);
  const schedule = validateSchedule(rawBundle.schedule);
  const ledger = validateLedger(rawBundle.ledger);
  const wishes = validateWishes(rawBundle.wishes);
  const dailySession = validateDailySession(rawBundle.dailySession);
  const profile = normalizeProfile(rawBundle.profile as Partial<ChildProfile>);

  return {
    profile,
    events: normalizedEvents,
    flow,
    schedule,
    ledger,
    wishes,
    dailySession,
  };
}

export function parseAndValidateBackupJson(rawJson: string): {
  bundle: PersistedAppBundle;
  audioBlobsBase64: Record<string, { mimeType: string; base64: string }>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('备份文件不是有效的 JSON 文件');
  }
  if (!isPlainObject(parsed) || parsed.schemaVersion !== 1 || !isPlainObject(parsed.bundle)) {
    throw new Error('备份文件格式不正确或版本不兼容');
  }

  const bundle = validateAndNormalizeBundle(parsed.bundle);
  const audioBlobsBase64: Record<string, { mimeType: string; base64: string }> = {};

  if (parsed.audioBlobsBase64 !== undefined && parsed.audioBlobsBase64 !== null) {
    if (!isPlainObject(parsed.audioBlobsBase64)) {
      throw new Error('备份文件损坏：语音附件数据格式无效');
    }
    for (const [id, item] of Object.entries(parsed.audioBlobsBase64)) {
      if (
        !isPlainObject(item) ||
        typeof item.mimeType !== 'string' ||
        !item.mimeType.trim() ||
        typeof item.base64 !== 'string'
      ) {
        throw new Error(`备份文件损坏：语音附件「${id}」格式无效`);
      }
      audioBlobsBase64[id] = {
        mimeType: item.mimeType,
        base64: item.base64,
      };
    }
  }

  return { bundle, audioBlobsBase64 };
}

export function reconcileImportedEventMusicBlobs(
  bundle: PersistedAppBundle,
  availableBlobIds: Set<string>
): { bundle: PersistedAppBundle; warnings: string[] } {
  const warnings: string[] = [];
  let changed = false;
  const events = bundle.events.map((ev) => {
    if (ev.music?.kind === 'custom' && !availableBlobIds.has(ev.music.blobId)) {
      changed = true;
      warnings.push(
        `事件「${ev.title}」的自定义音乐「${ev.music.fileName}」未包含在备份音频中，已恢复默认音乐设置`
      );
      return {
        ...ev,
        music: getDefaultEventMusic(ev.id, ev.isBuiltIn),
      };
    }
    return ev;
  });
  return {
    bundle: changed ? { ...bundle, events } : bundle,
    warnings,
  };
}

export function createSafeFallbackBundle(): PersistedAppBundle {
  return {
    profile: DEFAULT_PROFILE,
    events: DEFAULT_EVENTS,
    flow: DEFAULT_MORNING_FLOW,
    schedule: DEFAULT_SCHEDULE_OVERRIDE,
    ledger: DEFAULT_STAR_LEDGER,
    wishes: DEFAULT_WISHES,
    dailySession: null,
  };
}
