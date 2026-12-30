import {
  BEDTIME_ACTIVITY_IDS,
  BEDTIME_MODES,
  BREAKFAST_VARIANTS,
  BUNNY_COAT_OPTIONS,
  DEFAULT_BEDTIME_FLOW,
  DEFAULT_BUNNY_COAT_ID,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_DINNER_FLOW,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_VOICE_PACK_ID,
  DEFAULT_WISHES,
  DINNER_VARIANTS,
  GARDEN_GUESTS,
  OUTFIT_VARIANTS,
  VOICE_PACKS,
} from './defaults';
import { pickDailyVariantsForDate } from './sessionEngine';
import { pickDailyDinnerVariantForDate } from './dinnerEngine';
import type {
  BedtimeActivityId,
  BedtimeFlowConfig,
  BedtimeModeId,
  BedtimeSessionState,
  BreakfastVariantId,
  BunnyCoatId,
  ChildProfile,
  DailySessionState,
  DinnerFlowConfig,
  DinnerSessionState,
  DinnerVariantId,
  EventDefinition,
  FlowDefinition,
  FlowItem,
  FlowPosition,
  GardenGuestId,
  OutfitVariantId,
  ScheduleOverrideConfig,
  SessionStatus,
  StarHistorySource,
  StarLedger,
  VoicePackId,
  WishItem,
} from './types';
import { computeAutoMinFloorMin, isFlowItemEnabled } from './timeEngine';

export interface PersistedAppBundle {
  profile: ChildProfile;
  events: EventDefinition[];
  flow: FlowDefinition;
  dinnerFlow?: DinnerFlowConfig;
  bedtimeFlow?: BedtimeFlowConfig;
  schedule: ScheduleOverrideConfig;
  ledger: StarLedger;
  wishes: WishItem[];
  dailySession: DailySessionState | null;
  dinnerSession?: DinnerSessionState | null;
  bedtimeSession?: BedtimeSessionState | null;
}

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
const VALID_OUTFIT_IDS = new Set<OutfitVariantId>(OUTFIT_VARIANTS.map((o) => o.id));
const VALID_BREAKFAST_IDS = new Set<BreakfastVariantId>(BREAKFAST_VARIANTS.map((b) => b.id));
const VALID_DINNER_VARIANT_IDS = new Set<DinnerVariantId>(DINNER_VARIANTS.map((d) => d.id));
const VALID_GARDEN_GUEST_IDS = new Set<GardenGuestId>(GARDEN_GUESTS.map((g) => g.id));
const VALID_BEDTIME_MODE_IDS = new Set<BedtimeModeId>(BEDTIME_MODES.map((m) => m.id));
const VALID_BEDTIME_ACTIVITY_IDS = new Set<BedtimeActivityId>(BEDTIME_ACTIVITY_IDS);
const BUILT_IN_EVENT_BY_ID = new Map<string, EventDefinition>(
  DEFAULT_EVENTS.map((ev) => [ev.id, ev])
);

const CLOCK_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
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

export function normalizeProfile(raw: Partial<ChildProfile>): ChildProfile {
  return {
    childNickname:
      typeof raw.childNickname === 'string' && raw.childNickname.trim()
        ? raw.childNickname.trim()
        : DEFAULT_CHILD_NICKNAME,
    bunnyCoatId: normalizeBunnyCoatId(raw.bunnyCoatId),
    hasCompletedOnboarding: Boolean(raw.hasCompletedOnboarding),
    voicePackId: normalizeVoicePackId(raw.voicePackId),
  };
}

export function normalizeEvents(list: EventDefinition[]): EventDefinition[] {
  const byId = new Map<string, EventDefinition>();
  for (const ev of list) {
    if (ev && typeof ev.id === 'string' && BUILT_IN_EVENT_BY_ID.has(ev.id)) {
      byId.set(ev.id, ev);
    }
  }
  return DEFAULT_EVENTS.map((base) => {
    const saved = byId.get(base.id);
    const plannedMin = saved
      ? Math.max(1, Math.min(30, Math.round(Number(saved.plannedMin) || base.plannedMin)))
      : base.plannedMin;
    return {
      ...base,
      plannedMin,
      minFloorMin: computeAutoMinFloorMin(plannedMin),
    };
  });
}

export function normalizeWishes(list: WishItem[]): WishItem[] {
  return list.map((w, idx) => ({
    id: typeof w.id === 'string' && w.id.trim() ? w.id : `wish_${idx + 1}`,
    title: typeof w.title === 'string' && w.title.trim() ? w.title.trim() : '周末小愿望',
    targetStars: Math.max(1, Math.round(Number(w.targetStars) || 6)),
    redeemedCount: Math.max(0, Math.round(Number(w.redeemedCount) || 0)),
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

function readValidClock(val: unknown, fallback: string): string {
  return typeof val === 'string' && CLOCK_REGEX.test(val) ? val : fallback;
}

function normalizeFlow(raw: unknown): FlowDefinition {
  if (!isPlainObject(raw)) {
    return DEFAULT_MORNING_FLOW;
  }
  const startClock = readValidClock(raw.startClock, DEFAULT_MORNING_FLOW.startClock);
  const deadlineClock = readValidClock(raw.deadlineClock, DEFAULT_MORNING_FLOW.deadlineClock);
  const morningWindowStartClock = readValidClock(
    raw.morningWindowStartClock,
    DEFAULT_MORNING_FLOW.morningWindowStartClock
  );
  const morningWindowEndClock = readValidClock(
    raw.morningWindowEndClock,
    DEFAULT_MORNING_FLOW.morningWindowEndClock
  );
  const storyWindowStartClock = readValidClock(
    raw.storyWindowStartClock,
    DEFAULT_MORNING_FLOW.storyWindowStartClock
  );
  const storyWindowEndClock = readValidClock(
    raw.storyWindowEndClock,
    DEFAULT_MORNING_FLOW.storyWindowEndClock
  );

  const savedMiddleOrder: FlowItem[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw.items)) {
    for (const item of raw.items) {
      if (!isPlainObject(item) || typeof item.eventId !== 'string') continue;
      if (!BUILT_IN_EVENT_BY_ID.has(item.eventId) || seen.has(item.eventId)) continue;
      if (item.eventId === 'wakeup' || item.eventId === 'shoes') continue;
      if (typeof item.position === 'string' && !VALID_POSITIONS.has(item.position as FlowPosition)) {
        continue;
      }
      seen.add(item.eventId);
      savedMiddleOrder.push({
        eventId: item.eventId,
        position: 'flexible_middle',
        order: savedMiddleOrder.length + 1,
        enabled: item.enabled === false ? false : true,
      });
    }
  }
  for (const defItem of DEFAULT_MORNING_FLOW.items) {
    if (defItem.position !== 'flexible_middle' || seen.has(defItem.eventId)) continue;
    savedMiddleOrder.push({ ...defItem, enabled: true });
  }

  const items: FlowItem[] = [
    { eventId: 'wakeup', position: 'fixed_first', order: 0, enabled: true },
    ...savedMiddleOrder.map((it, idx) => ({ ...it, order: idx + 1 })),
    { eventId: 'shoes', position: 'fixed_last', order: savedMiddleOrder.length + 1, enabled: true },
  ];

  const finalItems = items.some((i) => isFlowItemEnabled(i)) ? items : DEFAULT_MORNING_FLOW.items;

  return {
    startClock,
    deadlineClock,
    morningWindowStartClock,
    morningWindowEndClock,
    storyWindowStartClock,
    storyWindowEndClock,
    wakeupMusicEnabled: raw.wakeupMusicEnabled === false ? false : true,
    liteReminderMode: Boolean(raw.liteReminderMode),
    items: finalItems,
  };
}

export function normalizeDinnerFlow(raw: unknown): DinnerFlowConfig {
  if (!isPlainObject(raw)) {
    return DEFAULT_DINNER_FLOW;
  }
  const windowStartClock = readValidClock(raw.windowStartClock, DEFAULT_DINNER_FLOW.windowStartClock);
  const windowEndClock = readValidClock(raw.windowEndClock, DEFAULT_DINNER_FLOW.windowEndClock);
  const validWindow = windowStartClock < windowEndClock;
  const clampMin = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v)))
      : fallback;

  return {
    enabled: raw.enabled === false ? false : true,
    scheduleMode: raw.scheduleMode === 'school_days_only' ? 'school_days_only' : 'every_day',
    windowStartClock: validWindow ? windowStartClock : DEFAULT_DINNER_FLOW.windowStartClock,
    windowEndClock: validWindow ? windowEndClock : DEFAULT_DINNER_FLOW.windowEndClock,
    washMin: clampMin(raw.washMin, DEFAULT_DINNER_FLOW.washMin, 1, 15),
    eatMin: clampMin(raw.eatMin, DEFAULT_DINNER_FLOW.eatMin, 5, 45),
    rinseMin: clampMin(raw.rinseMin, DEFAULT_DINNER_FLOW.rinseMin, 1, 15),
  };
}

function validateDinnerSession(raw: unknown): DinnerSessionState | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) return null;
  if (typeof raw.dateKey !== 'string' || !DATE_KEY_REGEX.test(raw.dateKey)) return null;
  if (typeof raw.status !== 'string' || !VALID_SESSION_STATUSES.has(raw.status as SessionStatus)) {
    return null;
  }
  if (
    !Array.isArray(raw.completedRequiredIds) ||
    !Array.isArray(raw.parentSkippedRequiredIds) ||
    !isPlainObject(raw.onDemandRunCount) ||
    !isPlainObject(raw.pausedProgressMap)
  ) {
    return null;
  }
  const assignedDinnerId: DinnerVariantId =
    typeof raw.assignedDinnerId === 'string' &&
    VALID_DINNER_VARIANT_IDS.has(raw.assignedDinnerId as DinnerVariantId)
      ? (raw.assignedDinnerId as DinnerVariantId)
      : pickDailyDinnerVariantForDate(raw.dateKey);

  return {
    ...(raw as unknown as DinnerSessionState),
    earnedDinnerStar: Boolean(raw.earnedDinnerStar),
    wasAbortedByParent: Boolean(raw.wasAbortedByParent),
    assignedDinnerId,
  };
}

export function normalizeBedtimeFlow(raw: unknown): BedtimeFlowConfig {
  if (!isPlainObject(raw)) {
    return DEFAULT_BEDTIME_FLOW;
  }
  const windowStartClock = readValidClock(raw.windowStartClock, DEFAULT_BEDTIME_FLOW.windowStartClock);
  const windowEndClock = readValidClock(raw.windowEndClock, DEFAULT_BEDTIME_FLOW.windowEndClock);
  const validWindow = windowStartClock < windowEndClock;
  const finalStart = validWindow ? windowStartClock : DEFAULT_BEDTIME_FLOW.windowStartClock;
  const finalEnd = validWindow ? windowEndClock : DEFAULT_BEDTIME_FLOW.windowEndClock;
  const rawTarget = readValidClock(raw.targetSleepClock, DEFAULT_BEDTIME_FLOW.targetSleepClock);
  const targetSleepClock =
    rawTarget > finalStart && rawTarget <= finalEnd ? rawTarget : DEFAULT_BEDTIME_FLOW.targetSleepClock;
  const clampMin = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v)))
      : fallback;

  return {
    enabled: raw.enabled === false ? false : true,
    scheduleMode: raw.scheduleMode === 'school_days_only' ? 'school_days_only' : 'every_day',
    windowStartClock: finalStart,
    windowEndClock: finalEnd,
    targetSleepClock,
    brushMin: clampMin(raw.brushMin, DEFAULT_BEDTIME_FLOW.brushMin, 1, 15),
    footbathMin: clampMin(raw.footbathMin, DEFAULT_BEDTIME_FLOW.footbathMin, 1, 20),
    washBumMin: clampMin(raw.washBumMin, DEFAULT_BEDTIME_FLOW.washBumMin, 1, 15),
    bathMin: clampMin(raw.bathMin, DEFAULT_BEDTIME_FLOW.bathMin, 3, 30),
    bathHairMin: clampMin(raw.bathHairMin, DEFAULT_BEDTIME_FLOW.bathHairMin, 5, 35),
    blowdryMin: clampMin(raw.blowdryMin, DEFAULT_BEDTIME_FLOW.blowdryMin, 1, 15),
    lotionMin: clampMin(raw.lotionMin, DEFAULT_BEDTIME_FLOW.lotionMin, 1, 15),
    activityMin: clampMin(raw.activityMin, DEFAULT_BEDTIME_FLOW.activityMin, 6, 30),
  };
}

function validateBedtimeSession(raw: unknown): BedtimeSessionState | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) return null;
  if (typeof raw.dateKey !== 'string' || !DATE_KEY_REGEX.test(raw.dateKey)) return null;
  if (typeof raw.status !== 'string' || !VALID_SESSION_STATUSES.has(raw.status as SessionStatus)) {
    return null;
  }
  if (
    !Array.isArray(raw.completedRequiredIds) ||
    !Array.isArray(raw.parentSkippedRequiredIds) ||
    !isPlainObject(raw.onDemandRunCount) ||
    !isPlainObject(raw.pausedProgressMap)
  ) {
    return null;
  }
  const modeId: BedtimeModeId | null =
    typeof raw.modeId === 'string' && VALID_BEDTIME_MODE_IDS.has(raw.modeId as BedtimeModeId)
      ? (raw.modeId as BedtimeModeId)
      : null;
  const selectedActivityId: BedtimeActivityId | null =
    typeof raw.selectedActivityId === 'string' &&
    VALID_BEDTIME_ACTIVITY_IDS.has(raw.selectedActivityId as BedtimeActivityId)
      ? (raw.selectedActivityId as BedtimeActivityId)
      : null;
  const awaitingAutoGoodnightSinceMs =
    typeof raw.awaitingAutoGoodnightSinceMs === 'number' &&
    Number.isFinite(raw.awaitingAutoGoodnightSinceMs)
      ? raw.awaitingAutoGoodnightSinceMs
      : null;

  return {
    ...(raw as unknown as BedtimeSessionState),
    modeId,
    selectedActivityId,
    awaitingAutoGoodnightSinceMs,
    completedViaAutoGoodnight: Boolean(raw.completedViaAutoGoodnight),
    earnedBedtimeStar: Boolean(raw.earnedBedtimeStar),
    wasAbortedByParent: Boolean(raw.wasAbortedByParent),
  };
}

function validateSchedule(raw: unknown): ScheduleOverrideConfig {
  if (!isPlainObject(raw)) {
    return DEFAULT_SCHEDULE_OVERRIDE;
  }
  const manualRestDates = Array.isArray(raw.manualRestDates)
    ? raw.manualRestDates.filter((d): d is string => typeof d === 'string' && DATE_KEY_REGEX.test(d))
    : [];
  const manualSchoolDates = Array.isArray(raw.manualSchoolDates)
    ? raw.manualSchoolDates.filter((d): d is string => typeof d === 'string' && DATE_KEY_REGEX.test(d))
    : [];

  let vacationRange: ScheduleOverrideConfig['vacationRange'] = null;
  if (
    isPlainObject(raw.vacationRange) &&
    typeof raw.vacationRange.startDate === 'string' &&
    typeof raw.vacationRange.endDate === 'string' &&
    DATE_KEY_REGEX.test(raw.vacationRange.startDate) &&
    DATE_KEY_REGEX.test(raw.vacationRange.endDate) &&
    raw.vacationRange.startDate <= raw.vacationRange.endDate
  ) {
    vacationRange = {
      startDate: raw.vacationRange.startDate,
      endDate: raw.vacationRange.endDate,
    };
  }

  return {
    respectChinaHolidays: raw.respectChinaHolidays === false ? false : true,
    manualRestDates,
    manualSchoolDates,
    vacationRange,
  };
}

function validateLedger(raw: unknown): StarLedger {
  if (!isPlainObject(raw)) {
    return DEFAULT_STAR_LEDGER;
  }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
  const availableStars = num(raw.availableStars);
  const totalEarnedStars = Math.max(availableStars, num(raw.totalEarnedStars));
  const completedDaysCount = num(raw.completedDaysCount);
  const onTimeDaysCount = num(raw.onTimeDaysCount);

  const history = Array.isArray(raw.history)
    ? raw.history
        .filter(
          (entry): entry is Record<string, unknown> =>
            isPlainObject(entry) &&
            typeof entry.dateKey === 'string' &&
            typeof entry.departedClock === 'string'
        )
        .map((entry) => {
          const source: StarHistorySource =
            entry.source === 'dinner'
              ? 'dinner'
              : entry.source === 'bedtime'
              ? 'bedtime'
              : 'morning';
          return {
            dateKey: entry.dateKey as string,
            source,
            completionStar: Boolean(entry.completionStar),
            onTimeStar: Boolean(entry.onTimeStar),
            departedClock: entry.departedClock as string,
          };
        })
    : [];

  return {
    totalEarnedStars,
    availableStars,
    completedDaysCount,
    onTimeDaysCount,
    history,
  };
}

function validateWishes(raw: unknown): WishItem[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_WISHES;
  }
  const items = raw
    .filter((w): w is Record<string, unknown> => isPlainObject(w) && typeof w.id === 'string')
    .map((w) => ({
      id: w.id as string,
      title: typeof w.title === 'string' ? w.title : '',
      targetStars: typeof w.targetStars === 'number' ? w.targetStars : 6,
      redeemedCount: typeof w.redeemedCount === 'number' ? w.redeemedCount : 0,
    }));
  return normalizeWishes(items);
}

function validateDailySession(raw: unknown): DailySessionState | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) return null;
  if (typeof raw.dateKey !== 'string' || !DATE_KEY_REGEX.test(raw.dateKey)) return null;
  if (typeof raw.status !== 'string' || !VALID_SESSION_STATUSES.has(raw.status as SessionStatus)) {
    return null;
  }
  if (
    !Array.isArray(raw.completedRequiredIds) ||
    !Array.isArray(raw.parentSkippedRequiredIds) ||
    !isPlainObject(raw.onDemandRunCount) ||
    !isPlainObject(raw.pausedProgressMap)
  ) {
    return null;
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
  if (!isPlainObject(rawBundle) || !isPlainObject(rawBundle.profile)) {
    throw new Error('本机档案格式异常');
  }
  const rawEvents = Array.isArray(rawBundle.events) ? (rawBundle.events as EventDefinition[]) : DEFAULT_EVENTS;
  return {
    profile: normalizeProfile(rawBundle.profile as Partial<ChildProfile>),
    events: normalizeEvents(rawEvents),
    flow: normalizeFlow(rawBundle.flow),
    dinnerFlow: normalizeDinnerFlow(rawBundle.dinnerFlow),
    bedtimeFlow: normalizeBedtimeFlow(rawBundle.bedtimeFlow),
    schedule: validateSchedule(rawBundle.schedule),
    ledger: validateLedger(rawBundle.ledger),
    wishes: validateWishes(rawBundle.wishes),
    dailySession: validateDailySession(rawBundle.dailySession),
    dinnerSession: validateDinnerSession(rawBundle.dinnerSession),
    bedtimeSession: validateBedtimeSession(rawBundle.bedtimeSession),
  };
}

export function createSafeFallbackBundle(): PersistedAppBundle {
  return {
    profile: DEFAULT_PROFILE,
    events: DEFAULT_EVENTS,
    flow: DEFAULT_MORNING_FLOW,
    dinnerFlow: DEFAULT_DINNER_FLOW,
    bedtimeFlow: DEFAULT_BEDTIME_FLOW,
    schedule: DEFAULT_SCHEDULE_OVERRIDE,
    ledger: DEFAULT_STAR_LEDGER,
    wishes: DEFAULT_WISHES,
    dailySession: null,
    dinnerSession: null,
    bedtimeSession: null,
  };
}
