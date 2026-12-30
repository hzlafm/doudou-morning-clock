import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BedtimeFlowConfig,
  BedtimeModeId,
  BedtimeSessionState,
  ChildProfile,
  DailySessionState,
  DinnerFlowConfig,
  DinnerSessionState,
  EventDefinition,
  FlowDefinition,
  GardenGuestId,
  ScheduleOverrideConfig,
  ScreenPhase,
  StarLedger,
  WishItem,
} from './core/types';
import {
  ADVENTURE_STORIES,
  BEDTIME_ACTIVITY_IDS,
  BEDTIME_AUTO_GOODNIGHT_GRACE_MS,
  BEDTIME_MODE_BY_ID,
  BEDTIME_MODES,
  BREAKFAST_VARIANTS,
  DEFAULT_BEDTIME_FLOW,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_DINNER_FLOW,
  DEFAULT_EVENTS,
  DEFAULT_GARDEN_GUEST_ID,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_WISHES,
  DINNER_STEP_IDS,
  DINNER_VARIANTS,
  GARDEN_GUEST_BY_ID,
  OUTFIT_VARIANTS,
  resolveEventStageCaption,
  WAKEUP_MUSIC_TRACK,
} from './core/defaults';
import {
  areBedtimeWashStepsCleared,
  buildBedtimeEventsMap,
  canStartBedtimeNow,
  completeBedtimeEvent,
  computeBedtimeActivityDurationMs,
  createInitialBedtimeSession,
  cycleRehearsalBedtimeMode,
  getBedtimeWashStepIds,
  isBedtimeActivityId,
  isBedtimeBunnyUndressed,
  isBedtimeSessionActive,
  parentAbortBedtimeSession,
  parentAddTwoMinutesBedtime,
  parentRestoreBedtimeEvent,
  parentSkipBedtimeEvent,
  parentSwitchBedtimeMode,
  parentTogglePauseBedtime,
  returnToBedtimeBoard,
  selectBedtimeEvent,
  shouldBunnyBeAwakeForBedtime,
  startBedtimeSession,
  tickBedtimeSession,
  undoLastBedtimeCompletion,
  type BedtimeTransition,
} from './core/bedtimeEngine';
import {
  buildDinnerEventsMap,
  canStartDinnerNow,
  completeDinnerEvent,
  createInitialDinnerSession,
  cycleRehearsalDinnerVariant,
  isDinnerSessionActive,
  isDinnerStepUnlocked,
  parentAbortDinnerSession,
  parentAddTwoMinutesDinner,
  parentRestoreDinnerEvent,
  parentSkipDinnerEvent,
  parentTogglePauseDinner,
  returnToDinnerBoard,
  selectDinnerEvent,
  startDinnerSession,
  tickDinnerSession,
  undoLastDinnerCompletion,
  type DinnerTransition,
} from './core/dinnerEngine';
import {
  createSafeFallbackBundle,
  validateAndNormalizeBundle,
} from './core/bundleValidation';
import {
  applyDateOverride,
  formatChineseDateLabel,
  formatDateKey,
  getDeadlineEndMs,
  getSmartDateToggleInfo,
  getTomorrowDateKey,
  parseClockOnDate,
} from './core/holidayCalendar';
import {
  computeActiveCircleSnapshot,
  computeEffectiveEventDurationMs,
  isFlowItemEnabled,
} from './core/timeEngine';
import {
  completeEvent,
  createInitialDailySession,
  cycleRehearsalGuest,
  cycleRehearsalVariants,
  markRewardPlayCompleted,
  parentAbortSession,
  parentAddTwoMinutes,
  parentRestoreCompletedEvent,
  parentSkipEvent,
  parentTogglePause,
  reconcileSessionWithFlow,
  reconcileSessionWithSchedule,
  recordStoryPlayed,
  resolveDailyGardenGuest,
  resolveScreenPhase,
  returnToBoard,
  selectEventFromBoard,
  startMorningSession,
  tickSession,
  undoLastCompletion,
  type Transition,
} from './core/sessionEngine';
import { DoudouBunnyScene } from './art/DoudouBunnyScene';
import { resolveDaytimeDormantSceneMode } from './art/bunny/allDayMapping';
import type { PatCommand, SpecialSceneMode } from './art/bunny/types';
import {
  AlertCircleIcon,
  AudioStoryIcon,
  BackBoardIcon,
  BoardDoneCheckIcon,
  BusBadgeIcon,
  ChevronRightIcon,
  MealNudgeIcon,
  MinimalLockIcon,
  PlumpStarIcon,
  SoftCheckCircleIcon,
  SoftEventIcon,
  SoftMusicNoteIcon,
} from './components/SoftIcons';
import { OnboardingModal } from './components/OnboardingModal';
import { ParentAdminModal } from './components/ParentAdminModal';
import {
  loadKv,
  requestPersistentStorage,
  saveKv,
  type AppPersistedBundle,
} from './storage/localDb';
import { MEAL_FOCUS_NUDGE_COOLDOWN_MS, soundPlayer } from './audio/soundPlayer';
import { useScreenWakeLock } from './hooks/useWakeLock';

interface MathChallenge {
  a: number;
  b: number;
  answer: number;
  options: number[];
}

function createMathChallenge(): MathChallenge {
  const a = 14 + Math.floor(Math.random() * 15);
  const b = 7 + Math.floor(Math.random() * 9);
  const answer = a + b;
  const set = new Set<number>([answer, answer - 2, answer + 2, answer + 4]);
  const options = Array.from(set).sort((x, y) => x - y);
  return { a, b, answer, options };
}

export const App: React.FC = () => {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<ChildProfile>(DEFAULT_PROFILE);
  const [events, setEvents] = useState<EventDefinition[]>(DEFAULT_EVENTS);
  const [flow, setFlow] = useState<FlowDefinition>(DEFAULT_MORNING_FLOW);
  const [dinnerFlow, setDinnerFlow] = useState<DinnerFlowConfig>(DEFAULT_DINNER_FLOW);
  const [bedtimeFlow, setBedtimeFlow] = useState<BedtimeFlowConfig>(DEFAULT_BEDTIME_FLOW);
  const [schedule, setSchedule] = useState<ScheduleOverrideConfig>(DEFAULT_SCHEDULE_OVERRIDE);
  const [ledger, setLedger] = useState<StarLedger>(DEFAULT_STAR_LEDGER);
  const [wishes, setWishes] = useState<WishItem[]>(DEFAULT_WISHES);
  const [session, setSession] = useState<DailySessionState>(() =>
    createInitialDailySession(formatDateKey(new Date()))
  );
  const [dinnerSession, setDinnerSession] = useState<DinnerSessionState>(() =>
    createInitialDinnerSession(formatDateKey(new Date()))
  );
  const [bedtimeSession, setBedtimeSession] = useState<BedtimeSessionState>(() =>
    createInitialBedtimeSession(formatDateKey(new Date()))
  );

  // Rehearsal time simulation state (supports morning, dinner, OR bedtime rehearsal)
  const [rehearsalSession, setRehearsalSession] = useState<DailySessionState | null>(null);
  const [rehearsalDinnerSession, setRehearsalDinnerSession] = useState<DinnerSessionState | null>(null);
  const [rehearsalBedtimeSession, setRehearsalBedtimeSession] = useState<BedtimeSessionState | null>(null);
  const [rehearsalVirtualNowMs, setRehearsalVirtualNowMs] = useState<number | null>(null);

  const [wallNowMs, setWallNowMs] = useState<number>(() => Date.now());
  const [mealNudgeCooldownUntilMs, setMealNudgeCooldownUntilMs] = useState<number>(0);
  const [showEmergencyBar, setShowEmergencyBar] = useState(false);
  const [showBedtimeModePicker, setShowBedtimeModePicker] = useState(false);
  const [showWishProgress, setShowWishProgress] = useState(false);
  const [mathGatePurpose, setMathGatePurpose] = useState<'admin' | 'tomorrow_toggle' | 'rehearsal' | null>(null);
  const [mathChallenge, setMathChallenge] = useState<MathChallenge>(() => createMathChallenge());
  const [mathError, setMathError] = useState<string | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [activeStoryKey, setActiveStoryKey] = useState<string | null>(null);
  const [isHoldingLock, setIsHoldingLock] = useState(false);
  const [isEventMusicMuted, setIsEventMusicMuted] = useState(false);
  const [homeToast, setHomeToast] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [patCommand, setPatCommand] = useState<PatCommand | null>(null);
  const [alertPulseId, setAlertPulseId] = useState(0);
  const [rewardPlayPhase, setRewardPlayPhase] = useState<'idle' | 'entering' | 'playing'>('idle');
  const [rewardPlaySecLeft, setRewardPlaySecLeft] = useState(0);
  const [rehearsalGuestId, setRehearsalGuestId] = useState<GardenGuestId>(DEFAULT_GARDEN_GUEST_ID);
  const [rehearsalReturnedHome, setRehearsalReturnedHome] = useState(false);

  const longPressTimerRef = useRef<number | null>(null);
  const homeToastTimerRef = useRef<number | null>(null);
  const patSeqRef = useRef(0);
  const patHandToggleRef = useRef(false);

  const isMorningRehearsalActive = rehearsalSession !== null && rehearsalVirtualNowMs !== null;
  const isDinnerRehearsalActive = rehearsalDinnerSession !== null && rehearsalVirtualNowMs !== null;
  const isBedtimeRehearsalActive = rehearsalBedtimeSession !== null && rehearsalVirtualNowMs !== null;
  const isRehearsalActive = isMorningRehearsalActive || isDinnerRehearsalActive || isBedtimeRehearsalActive;
  const effectiveNowMs = isRehearsalActive ? rehearsalVirtualNowMs! : wallNowMs;
  const effectiveNowDate = useMemo(() => new Date(effectiveNowMs), [effectiveNowMs]);
  const activeSession = isMorningRehearsalActive ? rehearsalSession! : session;
  const activeDinnerSession = isDinnerRehearsalActive ? rehearsalDinnerSession! : dinnerSession;
  const activeBedtimeSession = isBedtimeRehearsalActive ? rehearsalBedtimeSession! : bedtimeSession;

  const eventsMap = useMemo(
    () => Object.fromEntries(events.map((e) => [e.id, e])),
    [events]
  );

  const dinnerEventsMap = useMemo(
    () => buildDinnerEventsMap(dinnerFlow, events),
    [dinnerFlow, events]
  );

  const bedtimeEventsMap = useMemo(
    () => buildBedtimeEventsMap(bedtimeFlow, events),
    [bedtimeFlow, events]
  );

  const allEventsMap = useMemo(
    () => ({ ...eventsMap, ...dinnerEventsMap, ...bedtimeEventsMap }),
    [eventsMap, dinnerEventsMap, bedtimeEventsMap]
  );

  const enabledFlowItems = useMemo(
    () => flow.items.filter(isFlowItemEnabled),
    [flow.items]
  );

  const baseScreenPhase = resolveScreenPhase(effectiveNowDate, activeSession, flow, schedule);
  const screenPhase: ScreenPhase = isBedtimeRehearsalActive
    ? rehearsalBedtimeSession!.status === 'finished'
      ? 'daytime_dormant'
      : 'bedtime_active'
    : isDinnerRehearsalActive
    ? rehearsalDinnerSession!.status === 'finished'
      ? 'daytime_dormant'
      : 'dinner_active'
    : !isMorningRehearsalActive && isBedtimeSessionActive(bedtimeSession)
    ? 'bedtime_active'
    : !isMorningRehearsalActive && isDinnerSessionActive(dinnerSession)
    ? 'dinner_active'
    : baseScreenPhase;

  const isActiveFlowPhase =
    screenPhase === 'morning_active' ||
    screenPhase === 'dinner_active' ||
    screenPhase === 'bedtime_active';
  const wakeLock = useScreenWakeLock(isActiveFlowPhase);
  const displayNickname = profile.childNickname.trim() || DEFAULT_CHILD_NICKNAME;
  const mealNudgeCooldownSec = Math.max(0, Math.ceil((mealNudgeCooldownUntilMs - wallNowMs) / 1000));
  const canStartDinner =
    !isRehearsalActive &&
    canStartDinnerNow({
      now: effectiveNowDate,
      morningSession: session,
      dinnerSession,
      dinnerFlow,
      schedule,
    });
  const dinnerCompletedToday =
    !isRehearsalActive && dinnerSession.status === 'finished' && !dinnerSession.wasAbortedByParent;
  const canStartBedtime =
    !isRehearsalActive &&
    canStartBedtimeNow({
      now: effectiveNowDate,
      morningSession: session,
      dinnerSession,
      bedtimeSession,
      bedtimeFlow,
      schedule,
    });
  const bedtimeCompletedToday =
    !isRehearsalActive && bedtimeSession.status === 'finished' && !bedtimeSession.wasAbortedByParent;
  const isBunnyAwakeForBedtime =
    !isRehearsalActive &&
    shouldBunnyBeAwakeForBedtime({
      now: effectiveNowDate,
      bedtimeSession,
      bedtimeFlow,
      schedule,
    });

  const flashHome = (msg: string) => {
    setHomeToast(msg);
    if (homeToastTimerRef.current) clearTimeout(homeToastTimerRef.current);
    homeToastTimerRef.current = window.setTimeout(() => setHomeToast(null), 2600);
  };

  const triggerButtonPat = (
    e: React.MouseEvent<HTMLElement>,
    tier: 'light' | 'wake' | 'complete' = 'light'
  ) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const clientX =
      e.clientX > 0 && rect.width > 0
        ? Math.max(rect.left + 12, Math.min(rect.right - 12, e.clientX))
        : rect.width > 0
        ? rect.left + rect.width * 0.5
        : e.clientX;
    const clientY =
      e.clientY > 0 && rect.height > 0
        ? Math.max(rect.top + 8, Math.min(rect.bottom - 8, e.clientY))
        : rect.height > 0
        ? rect.top + rect.height * 0.5
        : e.clientY;

    // Tactile spring-sheen pulse directly on the pressed button (GPU-composited, zero React re-render)
    if (el) {
      el.classList.remove('is-starlight-tap-light', 'is-starlight-tap-wake', 'is-starlight-tap-complete');
      void el.offsetWidth;
      const cls =
        tier === 'complete'
          ? 'is-starlight-tap-complete'
          : tier === 'wake'
          ? 'is-starlight-tap-wake'
          : 'is-starlight-tap-light';
      el.classList.add(cls);
      window.setTimeout(() => el.classList.remove(cls), 460);
    }

    let kind: 'left' | 'right' | 'both';
    if (tier === 'complete' || tier === 'wake') {
      kind = 'both';
    } else {
      patHandToggleRef.current = !patHandToggleRef.current;
      kind = patHandToggleRef.current ? 'left' : 'right';
    }
    patSeqRef.current += 1;
    setPatCommand({ id: patSeqRef.current, clientX, clientY, kind, tier });
  };

  const maybePulseAlertForCues = (cues: Transition['cues'], activeEventId?: string) => {
    if (activeEventId === 'toilet') return;
    const shouldPulse = cues.some(
      (c) =>
        (c.kind === 'event_prompt' && c.slot === 'lastMin' && c.eventId !== 'toilet') ||
        (c.kind === 'system_cue' &&
          (c.cueKey === 'deadline_10m' ||
            c.cueKey === 'deadline_5m' ||
            c.cueKey === 'overtime_first' ||
            c.cueKey === 'overtime_second'))
    );
    if (shouldPulse) {
      setAlertPulseId((n) => n + 1);
    }
  };

  useEffect(() => {
    const unsub = soundPlayer.subscribe((st) => {
      setActiveStoryKey(st.activeStoryKey);
    });
    return () => {
      unsub();
      soundPlayer.stopAll();
      if (homeToastTimerRef.current) clearTimeout(homeToastTimerRef.current);
    };
  }, []);

  // Load persisted bundle from IndexedDB on boot (defensively validates against corrupted storage)
  useEffect(() => {
    void (async () => {
      try {
        await requestPersistentStorage();
        const saved = await loadKv<AppPersistedBundle>('bundle');
        const nowMs = Date.now();
        const todayKey = formatDateKey(new Date(nowMs));
        if (saved) {
          let safeBundle: AppPersistedBundle;
          try {
            safeBundle = validateAndNormalizeBundle(saved);
          } catch {
            safeBundle = createSafeFallbackBundle();
            setStorageWarning('检测到本机档案异常，已使用默认配置启动。');
          }
          setProfile(safeBundle.profile);
          setEvents(safeBundle.events);
          setFlow(safeBundle.flow);
          setDinnerFlow(safeBundle.dinnerFlow ?? DEFAULT_DINNER_FLOW);
          setBedtimeFlow(safeBundle.bedtimeFlow ?? DEFAULT_BEDTIME_FLOW);
          setSchedule(safeBundle.schedule);
          setLedger(safeBundle.ledger);
          setWishes(safeBundle.wishes);
          if (safeBundle.dailySession && safeBundle.dailySession.dateKey === todayKey) {
            const map = Object.fromEntries(safeBundle.events.map((e) => [e.id, e]));
            const flowReconciled = reconcileSessionWithFlow(
              safeBundle.dailySession,
              safeBundle.flow,
              map,
              nowMs
            );
            const scheduleReconciled = reconcileSessionWithSchedule(
              flowReconciled,
              safeBundle.schedule
            );
            setSession(scheduleReconciled);
          } else {
            setSession(createInitialDailySession(todayKey));
          }
          if (safeBundle.dinnerSession && safeBundle.dinnerSession.dateKey === todayKey) {
            setDinnerSession(safeBundle.dinnerSession);
          } else {
            setDinnerSession(createInitialDinnerSession(todayKey));
          }
          if (safeBundle.bedtimeSession && safeBundle.bedtimeSession.dateKey === todayKey) {
            setBedtimeSession(safeBundle.bedtimeSession);
          } else {
            setBedtimeSession(createInitialBedtimeSession(todayKey));
          }
        }
      } catch {
        setStorageWarning('本机存储暂时不可用，已以默认早起模式运行，请检查浏览器隐私或空间设置。');
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Keyboard Escape support for secondary popups
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showBedtimeModePicker) setShowBedtimeModePicker(false);
      else if (showWishProgress) setShowWishProgress(false);
      else if (showEmergencyBar) setShowEmergencyBar(false);
      else if (mathGatePurpose) setMathGatePurpose(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showBedtimeModePicker, showWishProgress, showEmergencyBar, mathGatePurpose]);

  // Persist real state immediately on every change
  useEffect(() => {
    if (!loaded) return;
    const bundle: AppPersistedBundle = {
      profile,
      events,
      flow,
      dinnerFlow,
      bedtimeFlow,
      schedule,
      ledger,
      wishes,
      dailySession: session,
      dinnerSession,
      bedtimeSession,
    };
    void saveKv('bundle', bundle);
  }, [
    loaded,
    profile,
    events,
    flow,
    dinnerFlow,
    bedtimeFlow,
    schedule,
    ledger,
    wishes,
    session,
    dinnerSession,
    bedtimeSession,
  ]);

  const applyTransition = (tr: Transition, rehearsal: boolean, interruptPrevious = false) => {
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
        interruptPrevious,
        context: {
          outfitId: tr.state.assignedOutfitId,
          breakfastId: tr.state.assignedBreakfastId,
        },
      });
    }
    if (rehearsal) {
      setRehearsalSession(tr.state);
      return;
    }
    setSession(tr.state);
    if (tr.ledgerDelta && (tr.ledgerDelta.completionStar || tr.ledgerDelta.onTimeStar)) {
      const gained = (tr.ledgerDelta.completionStar ? 1 : 0) + (tr.ledgerDelta.onTimeStar ? 1 : 0);
      const departedClock = new Date(tr.state.departedAtMs ?? Date.now()).toTimeString().slice(0, 5);
      setLedger((prev) => {
        if (prev.history.some((h) => h.dateKey === tr.state.dateKey && (h.source ?? 'morning') === 'morning')) {
          return prev;
        }
        return {
          totalEarnedStars: prev.totalEarnedStars + gained,
          availableStars: prev.availableStars + gained,
          completedDaysCount: prev.completedDaysCount + 1,
          onTimeDaysCount: prev.onTimeDaysCount + (tr.ledgerDelta?.onTimeStar ? 1 : 0),
          history: [
            {
              dateKey: tr.state.dateKey,
              source: 'morning',
              completionStar: Boolean(tr.ledgerDelta?.completionStar),
              onTimeStar: Boolean(tr.ledgerDelta?.onTimeStar),
              departedClock,
            },
            ...prev.history.slice(0, 60),
          ],
        };
      });
    }
  };

  const applyDinnerTransition = (
    tr: DinnerTransition,
    rehearsal: boolean,
    interruptPrevious = false
  ) => {
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
        interruptPrevious,
      });
    }
    if (rehearsal) {
      setRehearsalDinnerSession(tr.state);
      return;
    }
    setDinnerSession(tr.state);
    if (tr.dinnerStarDelta) {
      const completedClock = new Date(tr.state.completedAtMs ?? Date.now()).toTimeString().slice(0, 5);
      setLedger((prev) => {
        if (prev.history.some((h) => h.dateKey === tr.state.dateKey && h.source === 'dinner')) {
          return prev;
        }
        return {
          ...prev,
          totalEarnedStars: prev.totalEarnedStars + 1,
          availableStars: prev.availableStars + 1,
          history: [
            {
              dateKey: tr.state.dateKey,
              source: 'dinner',
              completionStar: true,
              onTimeStar: false,
              departedClock: completedClock,
            },
            ...prev.history.slice(0, 60),
          ],
        };
      });
    }
  };

  const creditBedtimeStar = (dateKey: string, completedAtMs: number | null) => {
    const completedClock = new Date(completedAtMs ?? Date.now()).toTimeString().slice(0, 5);
    setLedger((prev) => {
      if (prev.history.some((h) => h.dateKey === dateKey && h.source === 'bedtime')) {
        return prev;
      }
      return {
        ...prev,
        totalEarnedStars: prev.totalEarnedStars + 1,
        availableStars: prev.availableStars + 1,
        history: [
          {
            dateKey,
            source: 'bedtime',
            completionStar: true,
            onTimeStar: false,
            departedClock: completedClock,
          },
          ...prev.history.slice(0, 60),
        ],
      };
    });
  };

  const applyBedtimeTransition = (
    tr: BedtimeTransition,
    rehearsal: boolean,
    interruptPrevious = false
  ) => {
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
        interruptPrevious,
      });
    }
    if (rehearsal) {
      setRehearsalBedtimeSession(tr.state);
      return;
    }
    setBedtimeSession(tr.state);
    if (tr.bedtimeStarDelta) {
      creditBedtimeStar(tr.state.dateKey, tr.state.completedAtMs);
    }
  };

  const isRehearsalFinished =
    (isMorningRehearsalActive && rehearsalSession?.status === 'finished') ||
    (isDinnerRehearsalActive && rehearsalDinnerSession?.status === 'finished') ||
    (isBedtimeRehearsalActive && rehearsalBedtimeSession?.status === 'finished');

  // 1-second real-time ticker (handles midnight rollover + session cues + 3-min auto-goodnight!)
  useEffect(() => {
    if (!loaded) return;
    const id = window.setInterval(() => {
      const realNow = Date.now();
      setWallNowMs(realNow);

      if (isRehearsalActive) {
        if (!isRehearsalFinished) {
          setRehearsalVirtualNowMs((prev) => {
            const nextNow = (prev ?? realNow) + 1000;
            if (isMorningRehearsalActive) {
              setRehearsalSession((cur) => {
                if (!cur || cur.status === 'finished') return cur;
                const tr = tickSession(cur, flow, eventsMap, nextNow);
                if (tr.cues.length > 0) {
                  soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
                    context: {
                      outfitId: tr.state.assignedOutfitId,
                      breakfastId: tr.state.assignedBreakfastId,
                    },
                  });
                  maybePulseAlertForCues(tr.cues, cur.activeEvent?.eventId);
                }
                return tr.state;
              });
            } else if (isDinnerRehearsalActive) {
              setRehearsalDinnerSession((cur) => {
                if (!cur || cur.status === 'finished') return cur;
                const tr = tickDinnerSession(cur, dinnerFlow, nextNow, events);
                if (tr.cues.length > 0) {
                  soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
                }
                return tr.state;
              });
            } else if (isBedtimeRehearsalActive) {
              setRehearsalBedtimeSession((cur) => {
                if (!cur || cur.status === 'finished') return cur;
                const tr = tickBedtimeSession(cur, bedtimeFlow, nextNow, events);
                if (tr.cues.length > 0) {
                  soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
                }
                return tr.state;
              });
            }
            return nextNow;
          });
        }
      } else {
        const todayKey = formatDateKey(new Date(realNow));
        setSession((cur) => {
          if (cur.dateKey !== todayKey) {
            return createInitialDailySession(todayKey);
          }
          const tr = tickSession(cur, flow, eventsMap, realNow);
          if (tr.cues.length > 0) {
            soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
              context: {
                outfitId: tr.state.assignedOutfitId,
                breakfastId: tr.state.assignedBreakfastId,
              },
            });
            maybePulseAlertForCues(tr.cues, cur.activeEvent?.eventId);
          }
          return tr.state;
        });
        setDinnerSession((cur) => {
          if (cur.dateKey !== todayKey) {
            return createInitialDinnerSession(todayKey);
          }
          const tr = tickDinnerSession(cur, dinnerFlow, realNow, events);
          if (tr.cues.length > 0) {
            soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
          }
          return tr.state;
        });
        setBedtimeSession((cur) => {
          if (cur.dateKey !== todayKey) {
            return createInitialBedtimeSession(todayKey);
          }
          const tr = tickBedtimeSession(cur, bedtimeFlow, realNow, events);
          if (tr.cues.length > 0) {
            soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
          }
          if (tr.bedtimeStarDelta) {
            creditBedtimeStar(tr.state.dateKey, tr.state.completedAtMs);
          }
          return tr.state;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [
    loaded,
    isRehearsalActive,
    isMorningRehearsalActive,
    isDinnerRehearsalActive,
    isBedtimeRehearsalActive,
    isRehearsalFinished,
    flow,
    dinnerFlow,
    bedtimeFlow,
    events,
    eventsMap,
    allEventsMap,
    profile,
  ]);

  // Afternoon 2-minute on-time courtyard garden countdown (ticks ONLY after Doudou steps onto garden grass!)
  useEffect(() => {
    if (rewardPlayPhase !== 'playing' || rewardPlaySecLeft <= 0) return;
    const timer = window.setInterval(() => {
      setRewardPlaySecLeft((prev) => {
        if (prev <= 1) {
          soundPlayer.playRewardInteraction('end', profile.voicePackId);
          setRewardPlayPhase('idle');
          flashHome('2 分钟花园毛线球时间到啦，乖乖兔和小伙伴道别回屋休息咯');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rewardPlayPhase, rewardPlaySecLeft > 0, profile.voicePackId]);

  useEffect(() => {
    const canRewardPlay =
      screenPhase === 'afternoon_story_ready' ||
      (screenPhase === 'daytime_dormant' && activeSession.isRehearsal && activeSession.storyUnlocked);
    if ((!canRewardPlay || showAdminModal) && rewardPlayPhase !== 'idle') {
      setRewardPlayPhase('idle');
      setRewardPlaySecLeft(0);
    }
  }, [screenPhase, activeSession.isRehearsal, activeSession.storyUnlocked, showAdminModal, rewardPlayPhase]);

  const clockStr = `${String(effectiveNowDate.getHours()).padStart(2, '0')}:${String(
    effectiveNowDate.getMinutes()
  ).padStart(2, '0')}`;
  const isNightHours = effectiveNowDate.getHours() >= 20 || effectiveNowDate.getHours() < 5;
  const isNightShell =
    (screenPhase === 'evening_or_rest_dormant' || screenPhase === 'bedtime_active') && isNightHours;

  const startMs = parseClockOnDate(activeSession.dateKey, flow.startClock);
  const deadlineMs = parseClockOnDate(activeSession.dateKey, flow.deadlineClock);
  const totalWindowMs = Math.max(60_000, deadlineMs - startMs);
  const remainToDeadlineMin = Math.ceil((deadlineMs - effectiveNowMs) / 60_000);
  const departureRatio = Math.max(0, Math.min(1, (effectiveNowMs - startMs) / totalWindowMs));

  const tomorrowKey = getTomorrowDateKey(effectiveNowDate);
  const tomorrowToggle = getSmartDateToggleInfo(tomorrowKey, '明天', schedule);

  const allNonLastRequiredDone = enabledFlowItems.every((i) => {
    if (i.position === 'fixed_last') return true;
    const ev = eventsMap[i.eventId];
    if (!ev || ev.role !== 'required') return true;
    return (
      activeSession.completedRequiredIds.includes(i.eventId) ||
      activeSession.parentSkippedRequiredIds.includes(i.eventId)
    );
  });

  const tightWarningForParent = useMemo(() => {
    if (screenPhase !== 'morning_active') return false;
    const firstPending = enabledFlowItems.find((i) => {
      const ev = eventsMap[i.eventId];
      return (
        ev?.role === 'required' &&
        !activeSession.completedRequiredIds.includes(i.eventId) &&
        !activeSession.parentSkippedRequiredIds.includes(i.eventId)
      );
    });
    if (!firstPending) return false;
    return computeEffectiveEventDurationMs({
      targetEventId: firstPending.eventId,
      nowMs: effectiveNowMs,
      dateKey: activeSession.dateKey,
      flow,
      eventsMap,
      completedRequiredIds: activeSession.completedRequiredIds,
      parentSkippedRequiredIds: activeSession.parentSkippedRequiredIds,
    }).tightBeyondFloor;
  }, [screenPhase, enabledFlowItems, flow, eventsMap, activeSession, effectiveNowMs]);

  const runningEventDef =
    screenPhase === 'morning_active' &&
    activeSession.status === 'running_event' &&
    activeSession.activeEvent
      ? eventsMap[activeSession.activeEvent.eventId]
      : undefined;

  const runningEventRunKey =
    runningEventDef && activeSession.activeEvent
      ? `${activeSession.isRehearsal ? 'rehearsal' : 'real'}:${activeSession.dateKey}:${
          activeSession.activeEvent.eventId
        }:${activeSession.activeEvent.startedAtMs}`
      : null;

  useEffect(() => {
    setIsEventMusicMuted(false);
  }, [runningEventRunKey]);

  const isWakeupMusicEnabledForRun = Boolean(
    runningEventDef?.id === 'wakeup' && flow.wakeupMusicEnabled
  );
  const runningEventPaused = Boolean(
    activeSession.activeEvent?.isPausedByParent || isEventMusicMuted
  );

  useEffect(() => {
    if (!loaded || showAdminModal || !runningEventRunKey || !isWakeupMusicEnabledForRun) {
      soundPlayer.stopWakeupMusic();
      return;
    }
    soundPlayer.syncWakeupMusic({
      runKey: runningEventRunKey,
      enabled: true,
      paused: runningEventPaused,
    });
  }, [loaded, showAdminModal, runningEventRunKey, isWakeupMusicEnabledForRun, runningEventPaused]);

  if (!loaded) {
    return (
      <div className="boot-splash-shell" role="status" aria-live="polite">
        <div className="boot-splash-card">
          <div className="hero-icon-badge">
            <SoftEventIcon iconId="sun_wake" size={38} />
          </div>
          <h1 className="boot-splash-title">正在准备乖乖柚小家</h1>
          <p className="boot-splash-sub">正在读取本机离线作息与语音配置…</p>
          <div className="boot-splash-bar" aria-hidden="true">
            <div className="boot-splash-bar-fill" />
          </div>
        </div>
      </div>
    );
  }

  const handleStartMorning = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'wake');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = startMorningSession(activeSession, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleSelectEvent = (eventId: string, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopWakeupMusic();
    const tr = selectEventFromBoard(activeSession, eventId, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleReturnToBoard = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopWakeupMusic();
    const next = returnToBoard(activeSession, effectiveNowMs);
    if (isRehearsalActive) setRehearsalSession(next);
    else setSession(next);
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_switch_board' }],
      profile,
      eventsMap,
      { interruptPrevious: true }
    );
  };

  const handleCompleteEvent = (
    eventId: string,
    mode: 'from_circle' | 'quick_swipe',
    e?: React.MouseEvent<HTMLElement>
  ) => {
    if (e) triggerButtonPat(e, 'complete');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopWakeupMusic();
    const tr = completeEvent(activeSession, eventId, mode, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleUndo = () => {
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopWakeupMusic();
    const wasLastDeparted = activeSession.departedAtMs !== null && !isMorningRehearsalActive;
    const prevCompletion = activeSession.earnedCompletionStar;
    const prevOnTime = activeSession.earnedOnTimeStar;
    const restored = undoLastCompletion(activeSession, effectiveNowMs);
    if (isMorningRehearsalActive) {
      setRehearsalSession(restored);
    } else {
      setSession(restored);
      if (wasLastDeparted && restored.departedAtMs === null) {
        const deduct = (prevCompletion ? 1 : 0) + (prevOnTime ? 1 : 0);
        setLedger((prev) => ({
          totalEarnedStars: Math.max(0, prev.totalEarnedStars - deduct),
          availableStars: Math.max(0, prev.availableStars - deduct),
          completedDaysCount: Math.max(0, prev.completedDaysCount - 1),
          onTimeDaysCount: Math.max(0, prev.onTimeDaysCount - (prevOnTime ? 1 : 0)),
          history: prev.history.filter(
            (h) => !(h.dateKey === activeSession.dateKey && (h.source ?? 'morning') === 'morning')
          ),
        }));
      }
    }
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_undo' }],
      profile,
      allEventsMap,
      { interruptPrevious: true }
    );
  };

  const handleStartDinner = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'wake');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopAll();
    const tr = startDinnerSession(activeDinnerSession, dinnerFlow, effectiveNowMs, events);
    applyDinnerTransition(tr, isDinnerRehearsalActive, true);
  };

  const handleSelectDinnerEvent = (eventId: string, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = selectDinnerEvent(activeDinnerSession, eventId, dinnerFlow, effectiveNowMs, events);
    applyDinnerTransition(tr, isDinnerRehearsalActive, true);
  };

  const handleReturnToDinnerBoard = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    const next = returnToDinnerBoard(activeDinnerSession, effectiveNowMs);
    if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
    else setDinnerSession(next);
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_switch_board' }],
      profile,
      allEventsMap,
      { interruptPrevious: true }
    );
  };

  const handleCompleteDinnerEvent = (
    eventId: string,
    mode: 'from_circle' | 'quick_swipe',
    e?: React.MouseEvent<HTMLElement>
  ) => {
    if (e) triggerButtonPat(e, 'complete');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = completeDinnerEvent(
      activeDinnerSession,
      eventId,
      mode,
      dinnerFlow,
      effectiveNowMs,
      events
    );
    applyDinnerTransition(tr, isDinnerRehearsalActive, true);
  };

  const handleUndoDinner = () => {
    soundPlayer.unlockAudioOnUserGesture();
    const wasCompletedWithStar =
      activeDinnerSession.completedAtMs !== null &&
      !isDinnerRehearsalActive &&
      activeDinnerSession.earnedDinnerStar;
    const restored = undoLastDinnerCompletion(activeDinnerSession, effectiveNowMs);
    if (isDinnerRehearsalActive) {
      setRehearsalDinnerSession(restored);
    } else {
      setDinnerSession(restored);
      if (wasCompletedWithStar && restored.completedAtMs === null) {
        setLedger((prev) => ({
          ...prev,
          totalEarnedStars: Math.max(0, prev.totalEarnedStars - 1),
          availableStars: Math.max(0, prev.availableStars - 1),
          history: prev.history.filter(
            (h) => !(h.dateKey === activeDinnerSession.dateKey && h.source === 'dinner')
          ),
        }));
      }
    }
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_undo' }],
      profile,
      allEventsMap,
      { interruptPrevious: true }
    );
  };

  const handleStartBedtime = (modeId: BedtimeModeId, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'wake');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopAll();
    setShowBedtimeModePicker(false);
    const tr = startBedtimeSession(activeBedtimeSession, modeId, bedtimeFlow, effectiveNowMs);
    applyBedtimeTransition(tr, isBedtimeRehearsalActive, true);
  };

  const handleSelectBedtimeEvent = (eventId: string, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = selectBedtimeEvent(activeBedtimeSession, eventId, bedtimeFlow, effectiveNowMs, events);
    applyBedtimeTransition(tr, isBedtimeRehearsalActive, true);
  };

  const handleReturnToBedtimeBoard = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    soundPlayer.unlockAudioOnUserGesture();
    const next = returnToBedtimeBoard(activeBedtimeSession, effectiveNowMs);
    if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
    else setBedtimeSession(next);
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_switch_board' }],
      profile,
      allEventsMap,
      { interruptPrevious: true }
    );
  };

  const handleCompleteBedtimeEvent = (
    eventId: string,
    mode: 'from_circle' | 'quick_swipe',
    e?: React.MouseEvent<HTMLElement>
  ) => {
    if (e) triggerButtonPat(e, 'complete');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = completeBedtimeEvent(
      activeBedtimeSession,
      eventId,
      mode,
      bedtimeFlow,
      effectiveNowMs,
      events
    );
    applyBedtimeTransition(tr, isBedtimeRehearsalActive, true);
  };

  const handleUndoBedtime = () => {
    soundPlayer.unlockAudioOnUserGesture();
    const wasCompletedWithStar =
      activeBedtimeSession.completedAtMs !== null &&
      !isBedtimeRehearsalActive &&
      activeBedtimeSession.earnedBedtimeStar;
    const restored = undoLastBedtimeCompletion(activeBedtimeSession, effectiveNowMs);
    if (isBedtimeRehearsalActive) {
      setRehearsalBedtimeSession(restored);
    } else {
      setBedtimeSession(restored);
      if (wasCompletedWithStar && restored.completedAtMs === null) {
        setLedger((prev) => ({
          ...prev,
          totalEarnedStars: Math.max(0, prev.totalEarnedStars - 1),
          availableStars: Math.max(0, prev.availableStars - 1),
          history: prev.history.filter(
            (h) => !(h.dateKey === activeBedtimeSession.dateKey && h.source === 'bedtime')
          ),
        }));
      }
    }
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_undo' }],
      profile,
      allEventsMap,
      { interruptPrevious: true }
    );
  };

  const handleMealFocusNudge = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'light');
    const ok = soundPlayer.playMealFocusNudge(profile.voicePackId);
    if (ok) {
      setMealNudgeCooldownUntilMs(Date.now() + MEAL_FOCUS_NUDGE_COOLDOWN_MS);
    }
  };

  const startLongPress = () => {
    if (!isActiveFlowPhase) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    setIsHoldingLock(true);
    longPressTimerRef.current = window.setTimeout(() => {
      setIsHoldingLock(false);
      longPressTimerRef.current = null;
      setShowEmergencyBar(true);
    }, 1800);
  };

  const cancelLongPress = () => {
    setIsHoldingLock(false);
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const openAdultGate = (purpose: 'admin' | 'tomorrow_toggle' | 'rehearsal') => {
    setMathChallenge(createMathChallenge());
    setMathError(null);
    setMathGatePurpose(purpose);
  };

  const handleStartRehearsal = () => {
    soundPlayer.stopAll();
    soundPlayer.unlockAudioOnUserGesture();
    const todayKey = formatDateKey(new Date());
    const simStartMs = parseClockOnDate(todayKey, flow.startClock);
    const simSession = createInitialDailySession(todayKey, true);
    const tr = startMorningSession(simSession, flow, eventsMap, simStartMs);
    setRehearsalDinnerSession(null);
    setRehearsalBedtimeSession(null);
    setRehearsalReturnedHome(false);
    setRehearsalVirtualNowMs(simStartMs);
    setRehearsalSession(tr.state);
    soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
      interruptPrevious: true,
      context: {
        outfitId: tr.state.assignedOutfitId,
        breakfastId: tr.state.assignedBreakfastId,
      },
    });
  };

  const handleStartDinnerRehearsal = () => {
    soundPlayer.stopAll();
    soundPlayer.unlockAudioOnUserGesture();
    const todayKey = formatDateKey(new Date());
    const simStartMs = parseClockOnDate(todayKey, dinnerFlow.windowStartClock);
    const simDinner = createInitialDinnerSession(todayKey, true);
    const tr = startDinnerSession(simDinner, dinnerFlow, simStartMs, events);
    setRehearsalSession(null);
    setRehearsalBedtimeSession(null);
    setRehearsalReturnedHome(false);
    setRehearsalVirtualNowMs(simStartMs);
    setRehearsalDinnerSession(tr.state);
    soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
      interruptPrevious: true,
    });
  };

  const handleStartBedtimeRehearsal = (modeId: BedtimeModeId = 'bath_and_hair') => {
    soundPlayer.stopAll();
    soundPlayer.unlockAudioOnUserGesture();
    const todayKey = formatDateKey(new Date());
    const simStartMs = parseClockOnDate(todayKey, '20:30');
    const simBedtime = createInitialBedtimeSession(todayKey, true);
    const tr = startBedtimeSession(simBedtime, modeId, bedtimeFlow, simStartMs);
    setRehearsalSession(null);
    setRehearsalDinnerSession(null);
    setRehearsalReturnedHome(false);
    setRehearsalVirtualNowMs(simStartMs);
    setRehearsalBedtimeSession(tr.state);
    soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
      interruptPrevious: true,
    });
  };

  const handleCycleRehearsalBedtimeMode = () => {
    if (!isBedtimeRehearsalActive || !rehearsalBedtimeSession || rehearsalVirtualNowMs === null) {
      return;
    }
    const tr = cycleRehearsalBedtimeMode(rehearsalBedtimeSession, bedtimeFlow, rehearsalVirtualNowMs);
    applyBedtimeTransition(tr, true, true);
    const modeLabel = tr.state.modeId ? BEDTIME_MODE_BY_ID[tr.state.modeId].shortLabel : '';
    flashHome(`晚间洗漱模式已切换：${modeLabel}`);
  };

  const handleCycleRehearsalVariants = () => {
    if (!isMorningRehearsalActive || !rehearsalSession) return;
    const next = cycleRehearsalVariants(rehearsalSession);
    setRehearsalSession(next);
    const outfitLabel =
      OUTFIT_VARIANTS.find((o) => o.id === next.assignedOutfitId)?.label ?? '';
    const breakfastLabel =
      BREAKFAST_VARIANTS.find((b) => b.id === next.assignedBreakfastId)?.label ?? '';
    flashHome(`彩排预览已切换：${outfitLabel} · ${breakfastLabel}`);
  };

  const handleCycleRehearsalDinnerVariant = () => {
    if (!isDinnerRehearsalActive || !rehearsalDinnerSession) return;
    const next = cycleRehearsalDinnerVariant(rehearsalDinnerSession);
    setRehearsalDinnerSession(next);
    const dinnerLabel =
      DINNER_VARIANTS.find((d) => d.id === next.assignedDinnerId)?.label ?? '';
    flashHome(`晚饭菜色已切换：${dinnerLabel}`);
  };

  const handleExitRehearsal = () => {
    soundPlayer.stopAll();
    setRewardPlayPhase('idle');
    setRewardPlaySecLeft(0);
    setRehearsalSession(null);
    setRehearsalDinnerSession(null);
    setRehearsalBedtimeSession(null);
    setRehearsalReturnedHome(false);
    setRehearsalVirtualNowMs(null);
  };

  const realGuestAssignment = resolveDailyGardenGuest(
    activeSession.dateKey,
    ledger.onTimeDaysCount,
    Boolean(activeSession.earnedOnTimeStar)
  );

  const activeGardenGuest = activeSession.isRehearsal
    ? GARDEN_GUEST_BY_ID[rehearsalGuestId] ?? GARDEN_GUEST_BY_ID[DEFAULT_GARDEN_GUEST_ID]
    : activeSession.assignedGuestId
    ? GARDEN_GUEST_BY_ID[activeSession.assignedGuestId] ?? realGuestAssignment.guest
    : realGuestAssignment.guest;

  const handleCycleRehearsalGuest = () => {
    if (!isRehearsalActive) return;
    const nextId = cycleRehearsalGuest(rehearsalGuestId);
    setRehearsalGuestId(nextId);
    const nextGuest = GARDEN_GUEST_BY_ID[nextId];
    if (nextGuest) {
      flashHome(`花园做客小伙伴已切换：${nextGuest.label}`);
      if (rewardPlayPhase === 'playing') {
        soundPlayer.playGuestPetSound(nextId);
      }
    }
  };

  const handleStartRewardPlay = () => {
    soundPlayer.unlockAudioOnUserGesture();
    if (activeSession.isRehearsal) {
      setRehearsalReturnedHome(true);
    } else {
      setSession((prev) => markRewardPlayCompleted(prev, activeGardenGuest.id));
    }
    setRewardPlaySecLeft(120);
    setRewardPlayPhase('entering');
    soundPlayer.playRewardInteraction('start', profile.voicePackId);
  };

  const handleGardenArrived = () => {
    setRewardPlayPhase((cur) => (cur === 'entering' ? 'playing' : cur));
  };

  const handleStopRewardPlay = () => {
    setRewardPlayPhase('idle');
    setRewardPlaySecLeft(0);
    soundPlayer.playRewardInteraction('end', profile.voicePackId);
  };

  const handleFastForwardRehearsal = (minutes: number) => {
    if (!isRehearsalActive || rehearsalVirtualNowMs === null) {
      return;
    }
    if (isMorningRehearsalActive && rehearsalSession && rehearsalSession.status !== 'finished') {
      const targetMs = rehearsalVirtualNowMs + minutes * 60_000;
      const tr = tickSession(rehearsalSession, flow, eventsMap, targetMs);
      setRehearsalVirtualNowMs(targetMs);
      setRehearsalSession(tr.state);
      if (tr.cues.length > 0) {
        soundPlayer.enqueueCues(tr.cues, profile, allEventsMap, {
          context: {
            outfitId: tr.state.assignedOutfitId,
            breakfastId: tr.state.assignedBreakfastId,
          },
        });
        maybePulseAlertForCues(tr.cues, rehearsalSession.activeEvent?.eventId);
      }
      return;
    }
    if (
      isDinnerRehearsalActive &&
      rehearsalDinnerSession &&
      rehearsalDinnerSession.status !== 'finished'
    ) {
      const targetMs = rehearsalVirtualNowMs + minutes * 60_000;
      const tr = tickDinnerSession(rehearsalDinnerSession, dinnerFlow, targetMs, events);
      setRehearsalVirtualNowMs(targetMs);
      setRehearsalDinnerSession(tr.state);
      if (tr.cues.length > 0) {
        soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
      }
      return;
    }
    if (
      isBedtimeRehearsalActive &&
      rehearsalBedtimeSession &&
      rehearsalBedtimeSession.status !== 'finished'
    ) {
      const targetMs = rehearsalVirtualNowMs + minutes * 60_000;
      const tr = tickBedtimeSession(rehearsalBedtimeSession, bedtimeFlow, targetMs, events);
      setRehearsalVirtualNowMs(targetMs);
      setRehearsalBedtimeSession(tr.state);
      if (tr.cues.length > 0) {
        soundPlayer.enqueueCues(tr.cues, profile, allEventsMap);
      }
    }
  };

  const currentStory = ADVENTURE_STORIES[activeSession.assignedStoryIndex] ?? ADVENTURE_STORIES[0];
  const isPlayingCurrentStory = activeStoryKey === currentStory.audioKey;

  const handleToggleAfternoonStory = async () => {
    if (isPlayingCurrentStory) {
      soundPlayer.stopCurrent();
      return;
    }
    if (activeSession.isRehearsal) {
      setRehearsalReturnedHome(true);
    }
    const willBeSecondPlay = !isRehearsalActive && activeSession.storyPlayCount + 1 >= 2;
    await soundPlayer.playStoryTrack(currentStory.audioKey, profile.voicePackId, () => {
      if (!isRehearsalActive) {
        setSession((prev) => recordStoryPlayed(prev));
        if (willBeSecondPlay) {
          soundPlayer.playStoryEndFarewell(profile.voicePackId);
        }
      }
    });
  };

  const undoAvailable =
    activeSession.undoSnapshot !== null && effectiveNowMs <= activeSession.undoSnapshot.expiresAtMs;
  const dinnerUndoAvailable =
    activeDinnerSession.undoSnapshot !== null &&
    effectiveNowMs <= activeDinnerSession.undoSnapshot.expiresAtMs;
  const bedtimeUndoAvailable =
    activeBedtimeSession.undoSnapshot !== null &&
    effectiveNowMs <= activeBedtimeSession.undoSnapshot.expiresAtMs;

  // Compute running event data once so full-bleed backdrop and right island stay perfectly synced
  const isRunningOrCelebrating =
    screenPhase === 'morning_active' &&
    (activeSession.status === 'running_event' || activeSession.status === 'celebrating');
  const isCelebrating = activeSession.status === 'celebrating';
  const currentEventId = isCelebrating
    ? activeSession.celebratingEventId
    : activeSession.activeEvent?.eventId;
  const currentEventDef = currentEventId ? eventsMap[currentEventId] : undefined;
  const currentEventMusicTitle =
    currentEventDef?.id === 'wakeup' && flow.wakeupMusicEnabled ? WAKEUP_MUSIC_TRACK.title : null;
  const currentFlowItem = currentEventId
    ? enabledFlowItems.find((i) => i.eventId === currentEventId)
    : undefined;

  const runningSnap =
    isRunningOrCelebrating && !isCelebrating && activeSession.activeEvent && currentEventDef
      ? computeActiveCircleSnapshot(activeSession.activeEvent, currentEventDef, effectiveNowMs)
      : currentEventDef
      ? {
          elapsedMs: 0,
          totalMs: 1,
          remainingMs: 0,
          progressRatio: 1,
          isOvertime: false,
          colorState: 'calm_green' as const,
          stageIndex: currentEventDef.stageCount - 1,
        }
      : null;

  const isLastDeparture = Boolean(currentFlowItem && currentFlowItem.position === 'fixed_last');
  const hasValidRunningEvent = Boolean(isRunningOrCelebrating && currentEventDef && currentFlowItem && runningSnap);
  const showBoardPanel =
    screenPhase === 'morning_active' && (activeSession.status === 'board' || !hasValidRunningEvent);
  const isLateDeparture =
    isLastDeparture &&
    activeSession.departedAtMs !== null &&
    (activeSession.departedAtMs > getDeadlineEndMs(activeSession.dateKey, flow.deadlineClock) ||
      activeSession.parentSkippedRequiredIds.length > 0);

  // Dinner active running / celebrating / board derived state
  const isDinnerRunningOrCelebrating =
    screenPhase === 'dinner_active' &&
    (activeDinnerSession.status === 'running_event' || activeDinnerSession.status === 'celebrating');
  const isDinnerCelebrating =
    screenPhase === 'dinner_active' && activeDinnerSession.status === 'celebrating';
  const dinnerCurrentEventId = isDinnerCelebrating
    ? activeDinnerSession.celebratingEventId
    : activeDinnerSession.activeEvent?.eventId;
  const dinnerCurrentEventDef = dinnerCurrentEventId
    ? dinnerEventsMap[dinnerCurrentEventId]
    : undefined;
  const dinnerRunningSnap =
    isDinnerRunningOrCelebrating &&
    !isDinnerCelebrating &&
    activeDinnerSession.activeEvent &&
    dinnerCurrentEventDef
      ? computeActiveCircleSnapshot(
          activeDinnerSession.activeEvent,
          dinnerCurrentEventDef,
          effectiveNowMs
        )
      : dinnerCurrentEventDef
      ? {
          elapsedMs: 0,
          totalMs: 1,
          remainingMs: 0,
          progressRatio: 1,
          isOvertime: false,
          colorState: 'calm_green' as const,
          stageIndex: dinnerCurrentEventDef.stageCount - 1,
        }
      : null;
  const hasValidDinnerRunning = Boolean(
    isDinnerRunningOrCelebrating && dinnerCurrentEventDef && dinnerRunningSnap
  );
  const showDinnerBoardPanel =
    screenPhase === 'dinner_active' &&
    (activeDinnerSession.status === 'board' || !hasValidDinnerRunning);

  // Bedtime active running / celebrating / board derived state
  const isBedtimeRunningOrCelebrating =
    screenPhase === 'bedtime_active' &&
    (activeBedtimeSession.status === 'running_event' || activeBedtimeSession.status === 'celebrating');
  const isBedtimeCelebrating =
    screenPhase === 'bedtime_active' && activeBedtimeSession.status === 'celebrating';
  const bedtimeCurrentEventId = isBedtimeCelebrating
    ? activeBedtimeSession.celebratingEventId
    : activeBedtimeSession.activeEvent?.eventId;
  const bedtimeCurrentEventDef = bedtimeCurrentEventId
    ? bedtimeEventsMap[bedtimeCurrentEventId]
    : undefined;
  const bedtimeRunningSnap =
    isBedtimeRunningOrCelebrating &&
    !isBedtimeCelebrating &&
    activeBedtimeSession.activeEvent &&
    bedtimeCurrentEventDef
      ? computeActiveCircleSnapshot(
          activeBedtimeSession.activeEvent,
          bedtimeCurrentEventDef,
          effectiveNowMs
        )
      : bedtimeCurrentEventDef
      ? {
          elapsedMs: 0,
          totalMs: 1,
          remainingMs: 0,
          progressRatio: 1,
          isOvertime: false,
          colorState: 'calm_green' as const,
          stageIndex: bedtimeCurrentEventDef.stageCount - 1,
        }
      : null;
  const hasValidBedtimeRunning = Boolean(
    isBedtimeRunningOrCelebrating && bedtimeCurrentEventDef && bedtimeRunningSnap
  );
  const showBedtimeBoardPanel =
    screenPhase === 'bedtime_active' &&
    (activeBedtimeSession.status === 'board' || !hasValidBedtimeRunning);
  const bedtimeWashCleared = areBedtimeWashStepsCleared(activeBedtimeSession);

  // Resolve full-bleed plush stage props for the current screen phase
  let specialSceneMode: SpecialSceneMode | undefined;
  if (screenPhase === 'morning_wake_ready') {
    specialSceneMode = 'wake_ready';
  } else if (showBoardPanel || showDinnerBoardPanel || showBedtimeBoardPanel) {
    specialSceneMode = 'board_waiting';
  } else if (screenPhase === 'daytime_dormant') {
    const hasReturnedHomeFromSchool = activeSession.isRehearsal
      ? rehearsalReturnedHome
      : Boolean(activeSession.rewardPlayCompleted) || activeSession.storyPlayCount >= 1;
    specialSceneMode = isBedtimeRehearsalActive
      ? activeBedtimeSession.wasAbortedByParent
        ? 'home_rest_late'
        : 'night_sleep'
      : resolveDaytimeDormantSceneMode({
          isDinnerRehearsalActive,
          wasAbortedByParent: Boolean(activeSession.wasAbortedByParent),
          dinnerCompletedToday,
          isPlayingCurrentStory,
          hasReturnedHomeFromSchool,
        });
  } else if (screenPhase === 'afternoon_story_ready') {
    specialSceneMode = 'afternoon_story';
  } else if (screenPhase === 'evening_or_rest_dormant') {
    specialSceneMode =
      bedtimeCompletedToday || (isNightHours && !isBunnyAwakeForBedtime)
        ? 'night_sleep'
        : 'home_rest_late';
  }

  // Keep running-task header super calm & uncluttered:
  // - On fixed_first (wakeup): NO quick switch pills (child must finish waking up first!)
  // - On other steps: ONLY "去上厕所" (if enabled & not already in toilet) + subtle "换别的做" back-to-board pill
  const isFirstFixedStep = currentFlowItem?.position === 'fixed_first';
  const toiletItemEnabled = enabledFlowItems.some((i) => i.eventId === 'toilet') && Boolean(eventsMap.toilet);
  const canQuickToilet =
    hasValidRunningEvent &&
    !isCelebrating &&
    !isFirstFixedStep &&
    currentEventDef?.id !== 'toilet' &&
    toiletItemEnabled;
  const canReturnToBoard = hasValidRunningEvent && !isCelebrating && !isFirstFixedStep;

  const isDressed =
    screenPhase === 'bedtime_active'
      ? !isBedtimeBunnyUndressed(activeBedtimeSession)
      : isBedtimeRehearsalActive
      ? false
      : screenPhase === 'dinner_active' ||
        isDinnerRehearsalActive ||
        activeSession.completedRequiredIds.includes('dress') ||
        activeSession.parentSkippedRequiredIds.includes('dress');
  const isTaskPaused = Boolean(
    (hasValidRunningEvent && !isCelebrating && activeSession.activeEvent?.isPausedByParent) ||
      (hasValidDinnerRunning && !isDinnerCelebrating && activeDinnerSession.activeEvent?.isPausedByParent) ||
      (hasValidBedtimeRunning && !isBedtimeCelebrating && activeBedtimeSession.activeEvent?.isPausedByParent)
  );
  const isBoardIdle = Boolean(
    (showBoardPanel &&
      activeSession.boardEnteredAtMs !== null &&
      effectiveNowMs - activeSession.boardEnteredAtMs >= 10_000) ||
      (showDinnerBoardPanel &&
        activeDinnerSession.boardEnteredAtMs !== null &&
        effectiveNowMs - activeDinnerSession.boardEnteredAtMs >= 10_000) ||
      (showBedtimeBoardPanel &&
        activeBedtimeSession.boardEnteredAtMs !== null &&
        effectiveNowMs - activeBedtimeSession.boardEnteredAtMs >= 10_000)
  );
  const isBedtimeStage2Running = Boolean(
    hasValidBedtimeRunning && bedtimeCurrentEventDef && isBedtimeActivityId(bedtimeCurrentEventDef.id)
  );
  const stageSceneId = hasValidBedtimeRunning
    ? bedtimeCurrentEventDef?.sceneId
    : hasValidDinnerRunning
    ? dinnerCurrentEventDef?.sceneId
    : currentEventDef?.sceneId;
  const stageIndexForScene = hasValidBedtimeRunning
    ? isBedtimeStage2Running && activeBedtimeSession.awaitingAutoGoodnightSinceMs !== null
      ? 2
      : bedtimeRunningSnap?.stageIndex ?? 0
    : hasValidDinnerRunning
    ? dinnerRunningSnap?.stageIndex ?? 0
    : runningSnap?.stageIndex ?? 0;
  const stageCelebrating = hasValidBedtimeRunning
    ? isBedtimeCelebrating
    : hasValidDinnerRunning
    ? isDinnerCelebrating
    : isCelebrating;
  const stageSpecialMode =
    hasValidRunningEvent || hasValidDinnerRunning || hasValidBedtimeRunning
      ? undefined
      : specialSceneMode;
  // Dim whole house (leaving Master Bed bedside lamp glowing!) ONLY when sleeping or in Stage 2 bedtime story/pretend
  const stageIsNightDim =
    screenPhase === 'bedtime_active'
      ? isBedtimeStage2Running
      : isBedtimeRehearsalActive
      ? !activeBedtimeSession.wasAbortedByParent
      : stageSpecialMode === 'night_sleep';
  const rewardPlayActive = rewardPlayPhase !== 'idle';
  const rewardPlayFormatted = `${Math.floor(rewardPlaySecLeft / 60)}:${String(
    rewardPlaySecLeft % 60
  ).padStart(2, '0')}`;

  return (
    <div className={`theater-shell ${isNightShell ? 'is-night' : ''}`}>
      {/* Full-Bleed Pure-Vector 3D Live Doudou Bunny Theater Stage */}
      <DoudouBunnyScene
        sceneId={stageSceneId}
        stageIndex={stageIndexForScene}
        isCelebrating={stageCelebrating}
        isLateDeparture={hasValidRunningEvent ? isLateDeparture : false}
        specialMode={stageSpecialMode}
        isNightDim={stageIsNightDim}
        coatId={profile.bunnyCoatId}
        outfitId={activeSession.assignedOutfitId}
        breakfastId={activeSession.assignedBreakfastId}
        dinnerVariantId={activeDinnerSession.assignedDinnerId}
        isDressed={isDressed}
        isPaused={isTaskPaused}
        isBoardIdle={isBoardIdle}
        alertPulseId={alertPulseId}
        patCommand={patCommand}
        rewardPlayActive={rewardPlayActive}
        guestId={activeGardenGuest.id}
        onGardenArrived={handleGardenArrived}
        onRewardInteraction={(kind) => soundPlayer.playRewardInteraction(kind, profile.voicePackId)}
        onGuestInteraction={(gid) => soundPlayer.playGuestPetSound(gid)}
      />

      {/* Subtle Floating Home Toast */}
      {homeToast && <div className="floating-home-toast" role="status" aria-live="polite">{homeToast}</div>}

      {/* Non-Destructive Local Storage Warning Banner */}
      {storageWarning && (
        <div className="storage-warning-banner" role="alert">
          <AlertCircleIcon size={17} />
          <span style={{ flex: 1 }}>{storageWarning}</span>
          <button
            type="button"
            className="btn-mini"
            onClick={() => setStorageWarning(null)}
          >
            知道了
          </button>
        </div>
      )}

      {/* Floating Minimal Warm-Paper Top HUD */}
      <header className="floating-top-hud">
        <div className="hud-left-cluster">
          <div className="hud-capsule">
            {screenPhase === 'bedtime_active' ? (
              <SoftEventIcon iconId="moon_sleep" size={18} />
            ) : (
              <BusBadgeIcon size={18} />
            )}
            <span className="hud-clock-num">{clockStr}</span>
            <span className="hud-divider" aria-hidden="true" />
            {screenPhase === 'morning_active' ? (
              <>
                <span className="hud-deadline-label">
                  {remainToDeadlineMin > 0 ? (
                    <>
                      <span className="hud-deadline-extra">{flow.deadlineClock} 出发 · </span>
                      <span>剩 {remainToDeadlineMin} 分</span>
                    </>
                  ) : (
                    <>
                      <span>已过 {flow.deadlineClock}</span>
                      <span className="hud-deadline-extra"> · 做完出发</span>
                    </>
                  )}
                </span>
                <div className="hud-bus-track" aria-hidden="true">
                  <div
                    className="hud-bus-fill"
                    style={{
                      width: `${Math.round((1 - departureRatio) * 100)}%`,
                      backgroundColor:
                        remainToDeadlineMin <= 5
                          ? 'var(--orange-ring)'
                          : remainToDeadlineMin <= 12
                          ? 'var(--amber-ring)'
                          : 'var(--sage-bottom)',
                    }}
                  />
                </div>
                {tightWarningForParent && (
                  <span className="hud-tight-tag">
                    <span>时间紧</span>
                    <span className="hud-tight-detail"> · 长按锁</span>
                  </span>
                )}
              </>
            ) : screenPhase === 'dinner_active' ? (
              <span className="hud-companion-label">
                香香晚饭 · 已完成{' '}
                {
                  DINNER_STEP_IDS.filter(
                    (id) =>
                      activeDinnerSession.completedRequiredIds.includes(id) ||
                      activeDinnerSession.parentSkippedRequiredIds.includes(id)
                  ).length
                }{' '}
                / 3 步
              </span>
            ) : screenPhase === 'bedtime_active' ? (
              <span className="hud-companion-label">
                {bedtimeWashCleared
                  ? `睡前时光 · 目标 ${bedtimeFlow.targetSleepClock}`
                  : `晚间洗漱 · ${
                      activeBedtimeSession.modeId
                        ? BEDTIME_MODE_BY_ID[activeBedtimeSession.modeId].shortLabel
                        : ''
                    }`}
              </span>
            ) : (
              <span className="hud-companion-label">乖乖兔陪{displayNickname}</span>
            )}
          </div>

          {isRehearsalActive && (
            <div className="rehearsal-capsule">
              <span className="rehearsal-title">
                <span className="rehearsal-dot" aria-hidden="true" />
                {isBedtimeRehearsalActive
                  ? '晚间彩排'
                  : isDinnerRehearsalActive
                  ? '晚饭彩排'
                  : '彩排'}
              </span>
              {((isMorningRehearsalActive && activeSession.status !== 'finished') ||
                (isDinnerRehearsalActive && activeDinnerSession.status !== 'finished') ||
                (isBedtimeRehearsalActive && activeBedtimeSession.status !== 'finished')) && (
                <>
                  <button
                    type="button"
                    className="rehearsal-chip-btn"
                    onClick={() => handleFastForwardRehearsal(1)}
                  >
                    +1分
                  </button>
                  <button
                    type="button"
                    className="rehearsal-chip-btn"
                    onClick={() => handleFastForwardRehearsal(3)}
                  >
                    +3分
                  </button>
                  {isMorningRehearsalActive && (
                    <button
                      type="button"
                      className="rehearsal-chip-btn"
                      onClick={handleCycleRehearsalVariants}
                      title="切换预览每日不同的衣服与早点组合"
                    >
                      换装/早点
                    </button>
                  )}
                  {isDinnerRehearsalActive && (
                    <button
                      type="button"
                      className="rehearsal-chip-btn"
                      onClick={handleCycleRehearsalDinnerVariant}
                      title="切换预览 3 款每日轮换的家常晚饭菜色"
                    >
                      换晚饭菜色
                    </button>
                  )}
                  {isBedtimeRehearsalActive && (
                    <button
                      type="button"
                      className="rehearsal-chip-btn"
                      onClick={handleCycleRehearsalBedtimeMode}
                      title="切换预览不洗澡泡脚、洗澡不洗头、洗澡又洗头三路线"
                    >
                      换洗澡模式
                    </button>
                  )}
                </>
              )}
              {isMorningRehearsalActive &&
                activeSession.status === 'finished' &&
                activeSession.storyUnlocked && (
                  <button
                    type="button"
                    className="rehearsal-chip-btn"
                    onClick={handleCycleRehearsalGuest}
                    title="切换花园里的 7 位森林幼儿园做客小伙伴"
                  >
                    换访客：{activeGardenGuest.label}
                  </button>
                )}
              <button
                type="button"
                className="rehearsal-chip-btn exit-btn"
                onClick={handleExitRehearsal}
              >
                退出
              </button>
            </div>
          )}
        </div>

        <div className="hud-right-cluster">
          <button
            type="button"
            className="star-capsule"
            onClick={() => setShowWishProgress(true)}
            aria-label={`当前共有 ${ledger.availableStars} 颗星星，点击查看周末愿望进度`}
            title="点这里看看离周末愿望还差几颗星"
          >
            <PlumpStarIcon size={17} />
            <span>{ledger.availableStars}</span>
          </button>
          <button
            type="button"
            className={`lock-orb-btn ${isHoldingLock ? 'is-holding' : ''}`}
            onPointerDown={startLongPress}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (!isActiveFlowPhase) {
                openAdultGate('admin');
              }
            }}
            title="流程进行中按住 2 秒弹出家长应急条"
          >
            <span className="lock-ring-wrap" aria-hidden="true">
              {isActiveFlowPhase && (
                <svg className="lock-hold-svg" viewBox="0 0 26 26">
                  <circle className="lock-hold-track" cx="13" cy="13" r="10.5" />
                  <circle className="lock-hold-progress" cx="13" cy="13" r="10.5" />
                </svg>
              )}
              <MinimalLockIcon size={14} />
            </span>
            <span>{isActiveFlowPhase ? (isHoldingLock ? '按住中…' : '长按2秒') : '家长'}</span>
          </button>
        </div>
      </header>

      {/* Right Warm-Paper Floating Operation Island */}
      <main className="frosted-island">
        {/* CASE 1: Morning Wake Ready */}
        {screenPhase === 'morning_wake_ready' && (
          <div className="island-phase-stage" key="phase-wake">
            <div className="quilted-dial-center">
              <div className="hero-icon-badge">
                <SoftEventIcon iconId="sun_wake" size={38} />
              </div>
              <h1 className="island-hero-title">早上好，{displayNickname}</h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                乖乖兔还在小被窝里揉眼睛呢，走过来拍拍大按钮叫醒它，一起赶 {flow.deadlineClock} 的幼儿园校车吧。
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                type="button"
                className="tactile-silicone-btn rose-btn"
                onClick={(e) => handleStartMorning(e)}
              >
                <SoftEventIcon iconId="sun_wake" size={25} />
                <span>叫醒乖乖兔开局</span>
              </button>
              <div style={{ fontSize: 12, color: 'var(--text-soft)', textAlign: 'center', fontWeight: 500 }}>
                若未听到声音，请检查平板侧边静音键并调大音量
              </div>
            </div>
          </div>
        )}

        {/* CASE 2A: Active Morning -> Board Page */}
        {showBoardPanel && (() => {
          const requiredFlowItems = enabledFlowItems.filter(
            (item) => eventsMap[item.eventId]?.role === 'required'
          );
          const doneRequiredCount = requiredFlowItems.filter(
            (item) =>
              activeSession.completedRequiredIds.includes(item.eventId) ||
              activeSession.parentSkippedRequiredIds.includes(item.eventId)
          ).length;
          const boardProgressPct =
            requiredFlowItems.length > 0
              ? Math.round((doneRequiredCount / requiredFlowItems.length) * 100)
              : 0;

          return (
            <div className="island-phase-stage" key="phase-board">
              <div className="board-header-block">
                <div className="board-header-top">
                  <h1 className="board-heading">接下来先做哪一件？</h1>
                  {requiredFlowItems.length > 0 && (
                    <span className="board-progress-count">
                      已完成 {doneRequiredCount} / {requiredFlowItems.length}
                    </span>
                  )}
                </div>
                <div className="board-subheading">
                  点卡片陪乖乖兔一起做，顺手做完的点右边「已做好」
                </div>
                {requiredFlowItems.length > 0 && (
                  <div className="board-progress-bar" aria-hidden="true">
                    <div
                      className="board-progress-bar-fill"
                      style={{ width: `${boardProgressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {undoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚消掉了一项，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndo}>
                    点错了撤回
                  </button>
                </div>
              )}

              {enabledFlowItems.length === 0 ? (
                <div className="empty-board-state">
                  <div className="hero-icon-badge" style={{ width: 52, height: 52, borderRadius: 16 }}>
                    <SoftEventIcon iconId="sun_wake" size={28} />
                  </div>
                  <div className="empty-board-title">当前没有启用的早起任务</div>
                  <div className="empty-board-desc">
                    请长按右上角家长锁 2 秒进入家长设置，在「早起安排」中启用至少一项早起任务。
                  </div>
                </div>
              ) : (
                <div className="soft-board-list" style={{ flex: 1 }}>
                  {enabledFlowItems.map((item) => {
                    const ev = eventsMap[item.eventId];
                    if (!ev) return null;
                    const isCompleted =
                      ev.role === 'required' && activeSession.completedRequiredIds.includes(ev.id);
                    const isSkipped =
                      ev.role === 'required' && activeSession.parentSkippedRequiredIds.includes(ev.id);
                    const isDone = isCompleted || isSkipped;
                    const isLockedLast = item.position === 'fixed_last' && !allNonLastRequiredDone;
                    const pausedInfo = activeSession.pausedProgressMap[ev.id];
                    const onDemandCount = activeSession.onDemandRunCount[ev.id] ?? 0;

                    return (
                      <div
                        key={ev.id}
                        className={`soft-task-pillow ${isCompleted ? 'is-done' : ''} ${
                          isSkipped ? 'is-skipped' : ''
                        } ${isLockedLast ? 'is-locked' : ''} ${
                          !isDone && !isLockedLast && pausedInfo ? 'is-paused-task' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="pillow-main-btn"
                          disabled={isDone || isLockedLast}
                          onClick={(e) => handleSelectEvent(ev.id, e)}
                        >
                          <div className={`pillow-icon-well tone-${ev.iconId}`}>
                            <SoftEventIcon iconId={ev.iconId} size={24} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="pillow-title">{ev.title}</div>
                            <div
                              className={`pillow-sub ${
                                !isDone && !isLockedLast && pausedInfo ? 'is-paused-sub' : ''
                              }`}
                            >
                              {isCompleted
                                ? '做完啦'
                                : isSkipped
                                ? '今天已由家长跳过'
                                : isLockedLast
                                ? '前面做完后解锁出发'
                                : pausedInfo
                                ? '进行了一半 · 点此继续'
                                : ev.role === 'on_demand'
                                ? `按需随时点${onDemandCount > 0 ? ` · 已去 ${onDemandCount} 次` : ''}`
                                : `预计 ${ev.plannedMin} 分钟`}
                            </div>
                          </div>
                        </button>

                        {isCompleted && (
                          <div className="board-status-badge done-badge" aria-label="已完成">
                            <BoardDoneCheckIcon size={18} />
                            <span>已完成</span>
                          </div>
                        )}

                        {isSkipped && (
                          <div className="board-status-badge skipped-badge" aria-label="已跳过">
                            <span>已跳过</span>
                          </div>
                        )}

                        {!isDone && isLockedLast && (
                          <div className="board-status-badge locked-badge" aria-label="未解锁">
                            <MinimalLockIcon size={13} />
                            <span>未解锁</span>
                          </div>
                        )}

                        {!isDone && !isLockedLast && ev.role === 'required' && (
                          <button
                            type="button"
                            className="pillow-quick-done-btn"
                            onClick={(e) => handleCompleteEvent(ev.id, 'quick_swipe', e)}
                          >
                            已做好
                          </button>
                        )}

                        {!isDone && !isLockedLast && ev.role === 'on_demand' && (
                          <span className="pillow-chevron-hint" aria-hidden="true">
                            <ChevronRightIcon size={16} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {enabledFlowItems.length > 0 && (
                <div className="board-footer-strip">
                  <PlumpStarIcon size={15} />
                  <span>
                    {remainToDeadlineMin > 0
                      ? `${flow.deadlineClock} 前完成全部必做项，解锁 2 颗星与下午故事`
                      : `继续把剩下几件做完出发，今天一样能拿到完成鼓励星`}
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* CASE 2B: Active Morning -> Running Circle or Celebrating */}
        {hasValidRunningEvent && currentEventDef && runningSnap && (() => {
          const radius = 84;
          const circumference = 2 * Math.PI * radius;
          const remainRatio = isCelebrating ? 0 : Math.max(0, 1 - runningSnap.progressRatio);
          const strokeDashoffset = circumference * (1 - remainRatio);
          const ringColor =
            runningSnap.colorState === 'gentle_orange'
              ? 'var(--orange-ring)'
              : runningSnap.colorState === 'warm_yellow'
              ? 'var(--amber-ring)'
              : 'var(--sage-bottom)';

          const isGentleNoRush = currentEventDef.audioMode === 'gentle_no_rush';
          const remainMinsCeil = Math.max(1, Math.ceil(runningSnap.remainingMs / 60_000));
          const dialSubText = isCelebrating
            ? '这一步完成啦'
            : activeSession.activeEvent?.isPausedByParent
            ? '家长已暂停'
            : isGentleNoRush
            ? '慢慢来 · 不催促'
            : runningSnap.isOvertime
            ? '可以准备收尾啦'
            : `预计还剩 ${remainMinsCeil} 分钟`;

          const statusChipLabel = isCelebrating
            ? '这一步完成啦'
            : activeSession.activeEvent?.isPausedByParent
            ? '已暂停计时'
            : isGentleNoRush
            ? '安静陪伴中'
            : runningSnap.isOvertime
            ? '准备收尾'
            : '正在一起做';

          const statusDotClass = activeSession.activeEvent?.isPausedByParent
            ? 'is-paused'
            : runningSnap.colorState === 'gentle_orange'
            ? 'is-orange'
            : runningSnap.colorState === 'warm_yellow'
            ? 'is-warm'
            : '';

          const activeStageText = resolveEventStageCaption(
            currentEventDef,
            runningSnap.stageIndex,
            activeSession.assignedOutfitId,
            activeSession.assignedBreakfastId
          );

          const stageCaption = isCelebrating
            ? currentEventDef.prompts.doneText
            : isGentleNoRush
            ? runningSnap.elapsedMs >= 480_000
              ? '需要爸爸妈妈帮忙吗？上完记得冲水把小手洗干净哦～'
              : activeStageText
            : runningSnap.isOvertime
            ? '计划时间到啦，做好就来拍拍大按钮收尾吧～'
            : activeStageText;

          return (
            <div className="island-phase-stage" key={`phase-running-${currentEventDef.id}`}>
              {/* Calm Top Action Row: Live status chip + at most "去上厕所" + "换别的做" */}
              <div className="running-top-bar">
                <div className="running-status-chip">
                  <span className={`running-status-dot ${statusDotClass}`} aria-hidden="true" />
                  <span>{statusChipLabel}</span>
                </div>
                {!isCelebrating && (canQuickToilet || canReturnToBoard) ? (
                  <div className="soft-switch-row">
                    {canQuickToilet && (
                      <button
                        type="button"
                        className="soft-fabric-tag toilet-tag"
                        onClick={(e) => handleSelectEvent('toilet', e)}
                      >
                        <SoftEventIcon iconId="waterdrop_toilet" size={15} />
                        <span>去上厕所</span>
                      </button>
                    )}
                    {canReturnToBoard && (
                      <button
                        type="button"
                        className="soft-fabric-tag back-board-tag"
                        onClick={(e) => handleReturnToBoard(e)}
                      >
                        <BackBoardIcon size={14} />
                        <span>换别的做</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="soft-switch-spacer" />
                )}
              </div>

              {/* Quilted Tactile Desk-Clock Progress Dial & Stage Caption */}
              <div className="quilted-dial-center">
                <div className="quilted-dial-svg-wrap">
                  <svg
                    viewBox="0 0 208 208"
                    style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    {/* Subtle 12-hour nursery clock bezel dots */}
                    {Array.from({ length: 12 }, (_, idx) => {
                      const rad = (idx / 12) * Math.PI * 2;
                      const tx = 104 + Math.cos(rad) * 98;
                      const ty = 104 + Math.sin(rad) * 98;
                      return (
                        <circle
                          key={idx}
                          cx={tx}
                          cy={ty}
                          r={idx % 3 === 0 ? 2.1 : 1.3}
                          fill="rgba(164, 134, 104, 0.34)"
                        />
                      );
                    })}
                    <circle
                      cx="104"
                      cy="104"
                      r={radius}
                      fill="none"
                      stroke="rgba(196, 174, 152, 0.3)"
                      strokeWidth="13"
                    />
                    {!isCelebrating && (
                      <circle
                        cx="104"
                        cy="104"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="13"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                      />
                    )}
                  </svg>
                  <div className="dial-inner-content">
                    <div className="dial-icon-holder">
                      <SoftEventIcon iconId={currentEventDef.iconId} size={30} />
                    </div>
                    <div className="dial-title">{currentEventDef.title}</div>
                    <div className="dial-sub">{dialSubText}</div>
                  </div>
                </div>

                <div className="companion-caption">{stageCaption}</div>

                {!isCelebrating && currentEventMusicTitle && (
                  <div className={`event-music-pill ${isEventMusicMuted ? 'is-muted' : ''}`}>
                    <SoftMusicNoteIcon size={14} />
                    <span>
                      {isEventMusicMuted
                        ? '本次音乐已静音'
                        : `伴奏音乐：${currentEventMusicTitle}`}
                    </span>
                    {!isEventMusicMuted && !activeSession.activeEvent?.isPausedByParent && (
                      <span className="music-eq-bars" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </div>
                )}

                {currentEventDef.prompts.checklistNote && (
                  <div className="checklist-callout">{currentEventDef.prompts.checklistNote}</div>
                )}

                {!isCelebrating &&
                  currentEventDef.id === 'breakfast' &&
                  !activeSession.activeEvent?.isPausedByParent && (
                    <button
                      type="button"
                      className={`meal-nudge-btn ${mealNudgeCooldownSec > 0 ? 'is-cooling' : ''}`}
                      disabled={mealNudgeCooldownSec > 0}
                      onClick={handleMealFocusNudge}
                    >
                      <MealNudgeIcon size={17} />
                      <span>
                        {mealNudgeCooldownSec > 0
                          ? `乖乖兔刚提醒过啦（${mealNudgeCooldownSec}秒）`
                          : '提醒专心吃'}
                      </span>
                    </button>
                  )}
              </div>

              {/* Bottom Tactile Silicone Primary Push Button */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {undoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚拍完了，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndo}>
                      点错了撤回
                    </button>
                  </div>
                )}

                {!isCelebrating ? (
                  <button
                    type="button"
                    className="tactile-silicone-btn"
                    onClick={(e) => handleCompleteEvent(currentEventDef.id, 'from_circle', e)}
                  >
                    <SoftCheckCircleIcon size={25} />
                    <span>{currentEventDef.actionButtonLabel}</span>
                  </button>
                ) : (
                  <div className="celebrate-pill-banner">
                    <PlumpStarIcon size={23} />
                    <span>做得真棒！</span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* CASE 2C: Active Dinner -> Board Page */}
        {showDinnerBoardPanel && (() => {
          const doneDinnerCount = DINNER_STEP_IDS.filter(
            (id) =>
              activeDinnerSession.completedRequiredIds.includes(id) ||
              activeDinnerSession.parentSkippedRequiredIds.includes(id)
          ).length;
          const dinnerPct = Math.round((doneDinnerCount / DINNER_STEP_IDS.length) * 100);
          const dinnerBoardIds: string[] = [...DINNER_STEP_IDS, 'toilet'];

          return (
            <div className="island-phase-stage" key="phase-dinner-board">
              <div className="board-header-block">
                <div className="board-header-top">
                  <h1 className="board-heading">香香晚饭三步走</h1>
                  <span className="board-progress-count">已完成 {doneDinnerCount} / 3</span>
                </div>
                <div className="board-subheading">
                  按顺序洗手、专心吃晚饭、饭后漱口，全部做完奖励 1 颗星星
                </div>
                <div className="board-progress-bar" aria-hidden="true">
                  <div className="board-progress-bar-fill" style={{ width: `${dinnerPct}%` }} />
                </div>
              </div>

              {dinnerUndoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚消掉了一项，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndoDinner}>
                    点错了撤回
                  </button>
                </div>
              )}

              <div className="soft-board-list" style={{ flex: 1 }}>
                {dinnerBoardIds.map((evId) => {
                  const ev = dinnerEventsMap[evId];
                  if (!ev) return null;
                  const isCompleted =
                    ev.role === 'required' && activeDinnerSession.completedRequiredIds.includes(ev.id);
                  const isSkipped =
                    ev.role === 'required' && activeDinnerSession.parentSkippedRequiredIds.includes(ev.id);
                  const isDone = isCompleted || isSkipped;
                  const isLocked = !isDone && !isDinnerStepUnlocked(activeDinnerSession, ev.id);
                  const pausedInfo = activeDinnerSession.pausedProgressMap[ev.id];
                  const onDemandCount = activeDinnerSession.onDemandRunCount[ev.id] ?? 0;

                  const lockedHint =
                    ev.id === 'dinner_eat'
                      ? '先完成饭前洗手后解锁'
                      : '吃完晚饭后解锁漱口领星';

                  return (
                    <div
                      key={ev.id}
                      className={`soft-task-pillow ${isCompleted ? 'is-done' : ''} ${
                        isSkipped ? 'is-skipped' : ''
                      } ${isLocked ? 'is-locked' : ''} ${
                        !isDone && !isLocked && pausedInfo ? 'is-paused-task' : ''
                      }`}
                    >
                      <button
                        type="button"
                        className="pillow-main-btn"
                        disabled={isDone || isLocked}
                        onClick={(e) => handleSelectDinnerEvent(ev.id, e)}
                      >
                        <div className={`pillow-icon-well tone-${ev.iconId}`}>
                          <SoftEventIcon iconId={ev.iconId} size={24} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div className="pillow-title">{ev.title}</div>
                          <div
                            className={`pillow-sub ${
                              !isDone && !isLocked && pausedInfo ? 'is-paused-sub' : ''
                            }`}
                          >
                            {isCompleted
                              ? '做完啦'
                              : isSkipped
                              ? '今晚已由家长跳过'
                              : isLocked
                              ? lockedHint
                              : pausedInfo
                              ? '进行了一半 · 点此继续'
                              : ev.role === 'on_demand'
                              ? `按需随时点${onDemandCount > 0 ? ` · 已去 ${onDemandCount} 次` : ''}`
                              : `参考 ${ev.plannedMin} 分钟`}
                          </div>
                        </div>
                      </button>

                      {isCompleted && (
                        <div className="board-status-badge done-badge" aria-label="已完成">
                          <BoardDoneCheckIcon size={18} />
                          <span>已完成</span>
                        </div>
                      )}

                      {isSkipped && (
                        <div className="board-status-badge skipped-badge" aria-label="已跳过">
                          <span>已跳过</span>
                        </div>
                      )}

                      {!isDone && isLocked && (
                        <div className="board-status-badge locked-badge" aria-label="未解锁">
                          <MinimalLockIcon size={13} />
                          <span>未解锁</span>
                        </div>
                      )}

                      {!isDone && !isLocked && ev.role === 'required' && (
                        <button
                          type="button"
                          className="pillow-quick-done-btn"
                          onClick={(e) => handleCompleteDinnerEvent(ev.id, 'quick_swipe', e)}
                        >
                          已做好
                        </button>
                      )}

                      {!isDone && !isLocked && ev.role === 'on_demand' && (
                        <span className="pillow-chevron-hint" aria-hidden="true">
                          <ChevronRightIcon size={16} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="board-footer-strip">
                <PlumpStarIcon size={15} />
                <span>
                  {activeDinnerSession.parentSkippedRequiredIds.length === 0
                    ? '按顺序完成洗手、吃晚饭、漱口三步，即可获得 1 颗晚饭小星星'
                    : '把剩下步骤顺顺当当做完就好，吃饱擦嘴最棒啦'}
                </span>
              </div>
            </div>
          );
        })()}

        {/* CASE 2D: Active Dinner -> Running Circle or Celebrating */}
        {hasValidDinnerRunning && dinnerCurrentEventDef && dinnerRunningSnap && (() => {
          const radius = 84;
          const circumference = 2 * Math.PI * radius;
          const remainRatio = isDinnerCelebrating
            ? 0
            : Math.max(0, 1 - dinnerRunningSnap.progressRatio);
          const strokeDashoffset = circumference * (1 - remainRatio);
          const isGentleNoRush = dinnerCurrentEventDef.audioMode === 'gentle_no_rush';
          const ringColor =
            isGentleNoRush
              ? 'var(--sage-bottom)'
              : dinnerRunningSnap.colorState === 'gentle_orange'
              ? 'var(--amber-ring)'
              : dinnerRunningSnap.colorState === 'warm_yellow'
              ? 'var(--amber-ring)'
              : 'var(--sage-bottom)';

          const remainMinsCeil = Math.max(1, Math.ceil(dinnerRunningSnap.remainingMs / 60_000));
          const dialSubText = isDinnerCelebrating
            ? dinnerCurrentEventDef.id === 'dinner_rinse'
              ? '晚饭通关啦'
              : '这一步完成啦'
            : activeDinnerSession.activeEvent?.isPausedByParent
            ? '家长已暂停'
            : isGentleNoRush
            ? '慢慢来 · 不催促'
            : dinnerRunningSnap.isOvertime
            ? '吃饱就来拍拍我'
            : `参考还剩 ${remainMinsCeil} 分钟`;

          const statusChipLabel = isDinnerCelebrating
            ? dinnerCurrentEventDef.id === 'dinner_rinse'
              ? '晚饭小星星到手啦'
              : '这一步完成啦'
            : activeDinnerSession.activeEvent?.isPausedByParent
            ? '已暂停计时'
            : isGentleNoRush
            ? '安静陪伴中'
            : dinnerRunningSnap.isOvertime
            ? '慢慢收尾'
            : '晚饭陪伴中';

          const statusDotClass = activeDinnerSession.activeEvent?.isPausedByParent
            ? 'is-paused'
            : dinnerRunningSnap.colorState === 'warm_yellow' || dinnerRunningSnap.colorState === 'gentle_orange'
            ? 'is-warm'
            : '';

          const activeStageText =
            dinnerCurrentEventDef.stageCaptions[dinnerRunningSnap.stageIndex] ??
            dinnerCurrentEventDef.prompts.startText;

          const stageCaption = isDinnerCelebrating
            ? dinnerCurrentEventDef.prompts.doneText
            : isGentleNoRush
            ? dinnerRunningSnap.elapsedMs >= 480_000
              ? '需要爸爸妈妈帮忙吗？上完记得冲水把小手洗干净哦～'
              : activeStageText
            : dinnerRunningSnap.isOvertime
            ? '不用着急哦，吃饱擦擦嘴就可以来拍拍大按钮啦～'
            : activeStageText;

          const canDinnerQuickToilet =
            !isDinnerCelebrating && dinnerCurrentEventDef.id === 'dinner_eat';
          const canDinnerReturnBoard =
            !isDinnerCelebrating && dinnerCurrentEventDef.id !== 'dinner_wash';

          return (
            <div className="island-phase-stage" key={`phase-dinner-running-${dinnerCurrentEventDef.id}`}>
              <div className="running-top-bar">
                <div className="running-status-chip">
                  <span className={`running-status-dot ${statusDotClass}`} aria-hidden="true" />
                  <span>{statusChipLabel}</span>
                </div>
                {!isDinnerCelebrating && (canDinnerQuickToilet || canDinnerReturnBoard) ? (
                  <div className="soft-switch-row">
                    {canDinnerQuickToilet && (
                      <button
                        type="button"
                        className="soft-fabric-tag toilet-tag"
                        onClick={(e) => handleSelectDinnerEvent('toilet', e)}
                      >
                        <SoftEventIcon iconId="waterdrop_toilet" size={15} />
                        <span>去上厕所</span>
                      </button>
                    )}
                    {canDinnerReturnBoard && (
                      <button
                        type="button"
                        className="soft-fabric-tag back-board-tag"
                        onClick={(e) => handleReturnToDinnerBoard(e)}
                      >
                        <BackBoardIcon size={14} />
                        <span>回晚饭看板</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="soft-switch-spacer" />
                )}
              </div>

              <div className="quilted-dial-center">
                <div className="quilted-dial-svg-wrap">
                  <svg
                    viewBox="0 0 208 208"
                    style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    {Array.from({ length: 12 }, (_, idx) => {
                      const rad = (idx / 12) * Math.PI * 2;
                      const tx = 104 + Math.cos(rad) * 98;
                      const ty = 104 + Math.sin(rad) * 98;
                      return (
                        <circle
                          key={idx}
                          cx={tx}
                          cy={ty}
                          r={idx % 3 === 0 ? 2.1 : 1.3}
                          fill="rgba(164, 134, 104, 0.34)"
                        />
                      );
                    })}
                    <circle
                      cx="104"
                      cy="104"
                      r={radius}
                      fill="none"
                      stroke="rgba(196, 174, 152, 0.3)"
                      strokeWidth="13"
                    />
                    {!isDinnerCelebrating && (
                      <circle
                        cx="104"
                        cy="104"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="13"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                      />
                    )}
                  </svg>
                  <div className="dial-inner-content">
                    <div className="dial-icon-holder">
                      <SoftEventIcon iconId={dinnerCurrentEventDef.iconId} size={30} />
                    </div>
                    <div className="dial-title">{dinnerCurrentEventDef.title}</div>
                    <div className="dial-sub">{dialSubText}</div>
                  </div>
                </div>

                <div className="companion-caption">{stageCaption}</div>

                {!isDinnerCelebrating &&
                  dinnerCurrentEventDef.id === 'dinner_eat' &&
                  !activeDinnerSession.activeEvent?.isPausedByParent && (
                    <button
                      type="button"
                      className={`meal-nudge-btn ${mealNudgeCooldownSec > 0 ? 'is-cooling' : ''}`}
                      disabled={mealNudgeCooldownSec > 0}
                      onClick={handleMealFocusNudge}
                    >
                      <MealNudgeIcon size={17} />
                      <span>
                        {mealNudgeCooldownSec > 0
                          ? `乖乖兔刚提醒过啦（${mealNudgeCooldownSec}秒）`
                          : '提醒专心吃'}
                      </span>
                    </button>
                  )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {dinnerUndoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚拍完了，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndoDinner}>
                      点错了撤回
                    </button>
                  </div>
                )}

                {!isDinnerCelebrating ? (
                  <button
                    type="button"
                    className="tactile-silicone-btn"
                    onClick={(e) => handleCompleteDinnerEvent(dinnerCurrentEventDef.id, 'from_circle', e)}
                  >
                    <SoftCheckCircleIcon size={25} />
                    <span>{dinnerCurrentEventDef.actionButtonLabel}</span>
                  </button>
                ) : (
                  <div className="celebrate-pill-banner">
                    <PlumpStarIcon size={23} />
                    <span>
                      {dinnerCurrentEventDef.id === 'dinner_rinse'
                        ? activeDinnerSession.isRehearsal
                          ? '晚饭彩排通关啦！'
                          : activeDinnerSession.earnedDinnerStar
                          ? '晚饭通关 · 星星 +1！'
                          : '晚饭全部完成啦！'
                        : '做得真棒！'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* CASE 2E: Active Bedtime -> Wash Board OR Stage 2 Bedtime Choice */}
        {showBedtimeBoardPanel && (() => {
          const modeInfo = activeBedtimeSession.modeId
            ? BEDTIME_MODE_BY_ID[activeBedtimeSession.modeId]
            : BEDTIME_MODES[0];
          const washStepIds = getBedtimeWashStepIds(modeInfo.id);
          const doneWashCount = washStepIds.filter(
            (id) =>
              activeBedtimeSession.completedRequiredIds.includes(id) ||
              activeBedtimeSession.parentSkippedRequiredIds.includes(id)
          ).length;
          const washPct =
            washStepIds.length > 0 ? Math.round((doneWashCount / washStepIds.length) * 100) : 0;

          if (bedtimeWashCleared) {
            const actSpec = computeBedtimeActivityDurationMs({
              nowMs: effectiveNowMs,
              dateKey: activeBedtimeSession.dateKey,
              bedtimeFlow,
            });
            const actMins = Math.round(actSpec.durationMs / 60_000);
            return (
              <div className="island-phase-stage" key="phase-bedtime-choice">
                <div className="board-header-block">
                  <div className="board-header-top">
                    <h1 className="board-heading">洗漱大通关！挑睡前时光</h1>
                    <span className="board-progress-count">二选一</span>
                  </div>
                  <div className="board-subheading">
                    {actSpec.wasShortened
                      ? `已临近 ${bedtimeFlow.targetSleepClock} 睡点，温柔精简为 ${actMins} 分钟，拍开即可上床`
                      : `参考 ${actMins} 分钟，拍开后就能直接上床啦`}
                  </div>
                </div>

                {bedtimeUndoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚消掉了一项，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndoBedtime}>
                      点错了撤回
                    </button>
                  </div>
                )}

                <div className="bedtime-choice-grid" style={{ margin: 'auto 0' }}>
                  {BEDTIME_ACTIVITY_IDS.map((actId) => {
                    const ev = bedtimeEventsMap[actId];
                    if (!ev) return null;
                    const subDesc =
                      actId === 'bed_story'
                        ? `爸妈床边读绘本 · 全程静音零插嘴（${actMins} 分钟）`
                        : `抱玩偶温和玩 · 过半与剩 2 分收心（${actMins} 分钟）`;
                    return (
                      <button
                        key={actId}
                        type="button"
                        className="bedtime-choice-card"
                        onClick={(e) => handleSelectBedtimeEvent(actId, e)}
                      >
                        <div className={`pillow-icon-well tone-${ev.iconId}`}>
                          <SoftEventIcon iconId={ev.iconId} size={26} />
                        </div>
                        <div className="bedtime-mode-btn-body">
                          <div className="pillow-title">{ev.title}</div>
                          <div className="pillow-sub">{subDesc}</div>
                        </div>
                        <ChevronRightIcon size={18} />
                      </button>
                    );
                  })}
                </div>

                <div className="bedtime-auto-sleep-note">
                  讲完顺手拍一下晚安领星；平板放客厅没人拍，倒计时结束满 3 分钟自动熄灯发星
                </div>
              </div>
            );
          }

          const boardIds: string[] = [...washStepIds, 'toilet'];
          return (
            <div className="island-phase-stage" key={`phase-bedtime-board-${modeInfo.id}`}>
              <div className="board-header-block">
                <div className="board-header-top">
                  <h1 className="board-heading">{modeInfo.shortLabel}</h1>
                  <span className="board-progress-count">
                    已完成 {doneWashCount} / {washStepIds.length}
                  </span>
                </div>
                <div className="board-subheading">
                  洗漱不限先后顺序，卫生间顺手做完的点右边「已做好」
                </div>
                <div className="board-progress-bar" aria-hidden="true">
                  <div className="board-progress-bar-fill" style={{ width: `${washPct}%` }} />
                </div>
              </div>

              {bedtimeUndoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚消掉了一项，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndoBedtime}>
                    点错了撤回
                  </button>
                </div>
              )}

              <div className="soft-board-list" style={{ flex: 1 }}>
                {boardIds.map((evId) => {
                  const ev = bedtimeEventsMap[evId];
                  if (!ev) return null;
                  const isCompleted =
                    ev.role === 'required' && activeBedtimeSession.completedRequiredIds.includes(ev.id);
                  const isSkipped =
                    ev.role === 'required' && activeBedtimeSession.parentSkippedRequiredIds.includes(ev.id);
                  const isDone = isCompleted || isSkipped;
                  const pausedInfo = activeBedtimeSession.pausedProgressMap[ev.id];
                  const onDemandCount = activeBedtimeSession.onDemandRunCount[ev.id] ?? 0;

                  return (
                    <div
                      key={ev.id}
                      className={`soft-task-pillow ${isCompleted ? 'is-done' : ''} ${
                        isSkipped ? 'is-skipped' : ''
                      } ${!isDone && pausedInfo ? 'is-paused-task' : ''}`}
                    >
                      <button
                        type="button"
                        className="pillow-main-btn"
                        disabled={isDone}
                        onClick={(e) => handleSelectBedtimeEvent(ev.id, e)}
                      >
                        <div className={`pillow-icon-well tone-${ev.iconId}`}>
                          <SoftEventIcon iconId={ev.iconId} size={24} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div className="pillow-title">{ev.title}</div>
                          <div className={`pillow-sub ${!isDone && pausedInfo ? 'is-paused-sub' : ''}`}>
                            {isCompleted
                              ? '洗好啦'
                              : isSkipped
                              ? '今晚已由家长跳过'
                              : pausedInfo
                              ? '进行了一半 · 点此继续'
                              : ev.role === 'on_demand'
                              ? `按需随时点${onDemandCount > 0 ? ` · 已去 ${onDemandCount} 次` : ''}`
                              : `参考 ${ev.plannedMin} 分钟`}
                          </div>
                        </div>
                      </button>

                      {isCompleted && (
                        <div className="board-status-badge done-badge" aria-label="已完成">
                          <BoardDoneCheckIcon size={18} />
                          <span>已完成</span>
                        </div>
                      )}

                      {isSkipped && (
                        <div className="board-status-badge skipped-badge" aria-label="已跳过">
                          <span>已跳过</span>
                        </div>
                      )}

                      {!isDone && ev.role === 'required' && (
                        <button
                          type="button"
                          className="pillow-quick-done-btn"
                          onClick={(e) => handleCompleteBedtimeEvent(ev.id, 'quick_swipe', e)}
                        >
                          已做好
                        </button>
                      )}

                      {!isDone && ev.role === 'on_demand' && (
                        <span className="pillow-chevron-hint" aria-hidden="true">
                          <ChevronRightIcon size={16} />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="board-footer-strip">
                <PlumpStarIcon size={15} />
                <span>全部洗漱划完后解锁睡前故事或过家家，上床睡觉奖 1 颗晚安星</span>
              </div>
            </div>
          );
        })()}

        {/* CASE 2F: Active Bedtime -> Running Circle or Goodnight Celebration */}
        {hasValidBedtimeRunning && bedtimeCurrentEventDef && bedtimeRunningSnap && (() => {
          const radius = 84;
          const circumference = 2 * Math.PI * radius;
          const isActivity = isBedtimeActivityId(bedtimeCurrentEventDef.id);
          const awaitingAutoMs = activeBedtimeSession.awaitingAutoGoodnightSinceMs;
          const remainAutoSec =
            awaitingAutoMs !== null
              ? Math.max(
                  0,
                  Math.ceil(
                    (BEDTIME_AUTO_GOODNIGHT_GRACE_MS - (effectiveNowMs - awaitingAutoMs)) / 1000
                  )
                )
              : 0;
          const remainRatio = isBedtimeCelebrating
            ? 0
            : Math.max(0, 1 - bedtimeRunningSnap.progressRatio);
          const strokeDashoffset = circumference * (1 - remainRatio);
          const isGentleNoRush = bedtimeCurrentEventDef.audioMode === 'gentle_no_rush';
          const ringColor = isActivity
            ? '#7c89cc'
            : isGentleNoRush
            ? 'var(--sage-bottom)'
            : bedtimeRunningSnap.colorState === 'warm_yellow' ||
              bedtimeRunningSnap.colorState === 'gentle_orange'
            ? 'var(--amber-ring)'
            : 'var(--sage-bottom)';

          const remainMinsCeil = Math.max(1, Math.ceil(bedtimeRunningSnap.remainingMs / 60_000));
          const dialSubText = isBedtimeCelebrating
            ? isActivity
              ? '晚安，好梦哦'
              : '这一步洗好啦'
            : activeBedtimeSession.activeEvent?.isPausedByParent
            ? '家长已暂停'
            : awaitingAutoMs !== null
            ? `${remainAutoSec} 秒后自动熄灯`
            : bedtimeCurrentEventDef.id === 'bed_story'
            ? `安静陪伴 · 剩 ${remainMinsCeil} 分`
            : isGentleNoRush
            ? '慢慢来 · 不催促'
            : bedtimeRunningSnap.isOvertime
            ? '洗好就来拍拍我'
            : `参考还剩 ${remainMinsCeil} 分钟`;

          const statusChipLabel = isBedtimeCelebrating
            ? isActivity
              ? '晚安小星星到手啦'
              : '这一步做好啦'
            : activeBedtimeSession.activeEvent?.isPausedByParent
            ? '已暂停计时'
            : awaitingAutoMs !== null
            ? '乖乖兔已钻进被窝'
            : bedtimeCurrentEventDef.id === 'bed_story'
            ? '全程静音陪伴读绘本'
            : isActivity
            ? '温馨睡前时光'
            : '晚间洗漱陪伴中';

          const statusDotClass = activeBedtimeSession.activeEvent?.isPausedByParent
            ? 'is-paused'
            : bedtimeRunningSnap.colorState === 'warm_yellow' ||
              bedtimeRunningSnap.colorState === 'gentle_orange'
            ? 'is-warm'
            : '';

          const activeStageText =
            bedtimeCurrentEventDef.stageCaptions[bedtimeRunningSnap.stageIndex] ??
            bedtimeCurrentEventDef.prompts.startText;

          const stageCaption = isBedtimeCelebrating
            ? bedtimeCurrentEventDef.prompts.doneText
            : awaitingAutoMs !== null
            ? '倒计时走完啦，乖乖兔先钻进云朵窝等你。不用下床，满 3 分钟会自动轻声道晚安发星并熄灯～'
            : bedtimeCurrentEventDef.id === 'toilet' && bedtimeRunningSnap.elapsedMs >= 480_000
            ? '需要爸爸妈妈帮忙吗？上完记得冲水把小手洗干净哦～'
            : !isActivity && bedtimeRunningSnap.isOvertime
            ? '不用着急哦，洗干净擦干爽就来拍拍大按钮吧～'
            : activeStageText;

          const canBedQuickToilet =
            !isBedtimeCelebrating && bedtimeCurrentEventDef.id !== 'toilet';

          return (
            <div className="island-phase-stage" key={`phase-bedtime-running-${bedtimeCurrentEventDef.id}`}>
              <div className="running-top-bar">
                <div className="running-status-chip">
                  <span className={`running-status-dot ${statusDotClass}`} aria-hidden="true" />
                  <span>{statusChipLabel}</span>
                </div>
                {!isBedtimeCelebrating ? (
                  <div className="soft-switch-row">
                    {canBedQuickToilet && (
                      <button
                        type="button"
                        className="soft-fabric-tag toilet-tag"
                        onClick={(e) => handleSelectBedtimeEvent('toilet', e)}
                      >
                        <SoftEventIcon iconId="waterdrop_toilet" size={15} />
                        <span>去上厕所</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="soft-fabric-tag back-board-tag"
                      onClick={(e) => handleReturnToBedtimeBoard(e)}
                    >
                      <BackBoardIcon size={14} />
                      <span>{isActivity ? '换另一个' : '回洗漱看板'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="soft-switch-spacer" />
                )}
              </div>

              <div className="quilted-dial-center">
                <div className="quilted-dial-svg-wrap">
                  <svg
                    viewBox="0 0 208 208"
                    style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    {Array.from({ length: 12 }, (_, idx) => {
                      const rad = (idx / 12) * Math.PI * 2;
                      const tx = 104 + Math.cos(rad) * 98;
                      const ty = 104 + Math.sin(rad) * 98;
                      return (
                        <circle
                          key={idx}
                          cx={tx}
                          cy={ty}
                          r={idx % 3 === 0 ? 2.1 : 1.3}
                          fill="rgba(164, 154, 198, 0.34)"
                        />
                      );
                    })}
                    <circle
                      cx="104"
                      cy="104"
                      r={radius}
                      fill="none"
                      stroke="rgba(176, 174, 206, 0.26)"
                      strokeWidth="13"
                    />
                    {!isBedtimeCelebrating && (
                      <circle
                        cx="104"
                        cy="104"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="13"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                      />
                    )}
                  </svg>
                  <div className="dial-inner-content">
                    <div className="dial-icon-holder">
                      <SoftEventIcon iconId={bedtimeCurrentEventDef.iconId} size={30} />
                    </div>
                    <div className="dial-title">{bedtimeCurrentEventDef.title}</div>
                    <div className="dial-sub">{dialSubText}</div>
                  </div>
                </div>

                <div className="companion-caption">{stageCaption}</div>

                {!isBedtimeCelebrating && isActivity && awaitingAutoMs === null && (
                  <div className="bedtime-auto-sleep-note">
                    {activeBedtimeSession.activeEvent?.wasCompressed
                      ? `今晚已近 ${bedtimeFlow.targetSleepClock}，已温和精简时长 · 倒计时走完满 3 分钟自动熄灯发星`
                      : '现在就可以上床啦 · 倒计时走完满 3 分钟没人拍也会自动熄灯发星'}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {bedtimeUndoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚拍完了，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndoBedtime}>
                      点错了撤回
                    </button>
                  </div>
                )}

                {!isBedtimeCelebrating ? (
                  <button
                    type="button"
                    className={`tactile-silicone-btn ${isActivity ? 'bedtime-btn' : ''}`}
                    onClick={(e) =>
                      handleCompleteBedtimeEvent(bedtimeCurrentEventDef.id, 'from_circle', e)
                    }
                  >
                    {isActivity ? (
                      <SoftEventIcon iconId="moon_sleep" size={24} />
                    ) : (
                      <SoftCheckCircleIcon size={25} />
                    )}
                    <span>{bedtimeCurrentEventDef.actionButtonLabel}</span>
                  </button>
                ) : (
                  <div className="celebrate-pill-banner">
                    <PlumpStarIcon size={23} />
                    <span>
                      {isActivity
                        ? activeBedtimeSession.isRehearsal
                          ? '晚间彩排通关啦，晚安！'
                          : activeBedtimeSession.earnedBedtimeStar
                          ? '晚安，晚安小星星 +1！'
                          : '晚安，做个甜甜的好梦！'
                        : '洗得真干净！'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* CASE 3: Daytime Dormant OR Rehearsal Result Preview OR Parent Aborted */}
        {screenPhase === 'daytime_dormant' && (
          <div className="island-phase-stage" key="phase-daytime">
            <div className="quilted-dial-center">
              {isBedtimeRehearsalActive ? (
                <>
                  <div className="rehearsal-result-badge">本次为晚间洗漱彩排演练 · 不计入真实星星</div>
                  <div className="hero-icon-badge">
                    <SoftEventIcon iconId="moon_sleep" size={36} />
                  </div>
                </>
              ) : isDinnerRehearsalActive ? (
                <>
                  <div className="rehearsal-result-badge">本次为晚饭彩排演练 · 不计入真实星星</div>
                  <div className="hero-icon-badge">
                    <SoftEventIcon iconId="bowl_dinner" size={36} />
                  </div>
                </>
              ) : activeSession.isRehearsal ? (
                <>
                  <div className="rehearsal-result-badge">本次为彩排演练 · 不计入真实星星</div>
                  <div className="hero-icon-badge">
                    <BusBadgeIcon size={36} />
                  </div>
                </>
              ) : (
                <div className="bedside-clock-block" aria-label={`当前时间 ${clockStr}`}>
                  <div className="bedside-clock-digits">{clockStr}</div>
                  <div className="bedside-clock-date">{formatChineseDateLabel(effectiveNowDate)}</div>
                </div>
              )}

              {isBedtimeRehearsalActive ? (
                activeBedtimeSession.wasAbortedByParent ? (
                  <>
                    <h1 className="island-hero-title">本次彩排已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      已结束这次晚间洗漱试跑演练，不会影响今晚的真实打卡和星星，随时可以退出返回主屏。
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">晚间洗漱彩排通关啦！</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式晚间完成洗漱和睡前时光并道晚安（或倒计时走完满 3 分钟自动熄灯），就会奖励 1 颗晚安小星星并锁回夜间床头数字钟屏。
                    </p>
                  </>
                )
              ) : isDinnerRehearsalActive ? (
                activeDinnerSession.wasAbortedByParent ? (
                  <>
                    <h1 className="island-hero-title">本次彩排已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      已结束这次晚饭试跑演练，不会影响今天的真实晚饭打卡和星星，随时可以退出返回主屏。
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">晚饭三步彩排通关啦！</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式晚饭完成「饭前洗手 → 专心吃晚饭 → 饭后漱口」三步，就会奖励 1 颗晚饭小星星并推进周末愿望进度。
                    </p>
                  </>
                )
              ) : activeSession.wasAbortedByParent ? (
                activeSession.isRehearsal ? (
                  <>
                    <h1 className="island-hero-title">本次彩排已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      已结束这次试跑演练，不会影响今天的真实早起计划和星星，随时可以退出返回主屏。
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">今天早起流程已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      家长已提前结束今天的早起任务（本次未计入星星），明天我们再轻松出发吧。
                    </p>
                  </>
                )
              ) : activeSession.isRehearsal ? (
                activeSession.storyUnlocked ? (
                  <>
                    <h1 className="island-hero-title">彩排准时出发成功！</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式早起准时出门会拿到 2 颗星星，并解锁下午《{currentStory.title}》探险故事。现在就可以直接试听彩排预览：
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">彩排完成 · 晚了一点点</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式早起若超过 {flow.deadlineClock} 或有跳过步骤，会获得 1 颗完成鼓励星，没等到校车，乖乖兔会背好书包自己走路去幼儿园。
                    </p>
                  </>
                )
              ) : dinnerCompletedToday ? (
                <>
                  <h1 className="island-hero-title">晚饭吃饱漱好口啦</h1>
                  <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                    {dinnerSession.earnedDinnerStar
                      ? '今晚饭前洗手、专心吃晚饭、饭后漱口全部做到，已经拿到 1 颗晚饭小星星啦！乖乖兔回客厅歇会儿护护眼。'
                      : '今晚晚饭三步全部完成啦，乖乖兔回客厅小地毯消食休息咯。'}
                  </p>
                </>
              ) : activeSession.storyUnlocked ? (
                <>
                  <h1 className="island-hero-title">乖乖兔也去上幼儿园啦</h1>
                  <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                    {activeSession.storyPlayCount >= 2
                      ? '今天的森林幼儿园探险故事听完啦，明天早上准时出发还有新故事哦！'
                      : `今天早上准时出发拿到了 2 颗星星！下午放学后（${flow.storyWindowStartClock}～${flow.storyWindowEndClock}）回来听乖乖兔讲今天的探险见闻吧。`}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="island-hero-title">乖乖兔自己走路去幼儿园啦</h1>
                  <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                    今天校车先开走啦，乖乖兔勇敢背好书包自己走去学校，也拿到了 1 颗完成鼓励星，明天我们早一点一起赶校车！
                  </p>
                </>
              )}
            </div>

            {isBedtimeRehearsalActive ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button type="button" className="btn-secondary" onClick={handleExitRehearsal}>
                  结束晚间彩排，返回主屏
                </button>
              </div>
            ) : isDinnerRehearsalActive ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button type="button" className="btn-secondary" onClick={handleExitRehearsal}>
                  结束晚饭彩排，返回主屏
                </button>
              </div>
            ) : activeSession.isRehearsal ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeSession.storyUnlocked && (
                  <>
                    <button
                      type="button"
                      className="tactile-silicone-btn rose-btn"
                      onClick={() => void handleToggleAfternoonStory()}
                    >
                      <AudioStoryIcon size={24} />
                      <span style={{ fontSize: 17 }}>
                        {isPlayingCurrentStory ? '停止试听彩排故事' : '试听 30 秒探险故事（彩排）'}
                      </span>
                    </button>
                    {rewardPlayActive ? (
                      <div className="reward-play-banner">
                        <div className="reward-play-copy">
                          <strong>
                            {rewardPlayPhase === 'entering'
                              ? `放学啦！正和${activeGardenGuest.label}一起回家去花园…`
                              : `花园毛线球 ${rewardPlayFormatted} · ${activeGardenGuest.label}`}
                          </strong>
                          <span>拖一拖或晃一晃花园草坪上的毛线球，轻拍小伙伴也会开心转圈哦</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={handleCycleRehearsalGuest}
                          >
                            换访客
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={handleStopRewardPlay}
                          >
                            先收起
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ flex: 1 }}
                          onClick={handleStartRewardPlay}
                        >
                          放学和{activeGardenGuest.label}一起回花园玩 2 分钟（彩排）
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={handleCycleRehearsalGuest}
                        >
                          换访客
                        </button>
                      </div>
                    )}
                  </>
                )}
                <button type="button" className="btn-secondary" onClick={handleExitRehearsal}>
                  结束彩排，返回主屏
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {dinnerUndoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚完成晚饭，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndoDinner}>
                      点错了撤回
                    </button>
                  </div>
                )}
                {canStartDinner ? (
                  <button
                    type="button"
                    className="tactile-silicone-btn dinner-start-btn"
                    onClick={(e) => handleStartDinner(e)}
                  >
                    <SoftEventIcon iconId="bowl_dinner" size={25} />
                    <span>开饭啦 · 陪乖乖兔吃晚饭</span>
                  </button>
                ) : !canStartBedtime ? (
                  <div className="dormant-footer-note">白天休息时段，屏幕保持安静护眼</div>
                ) : null}
                {canStartBedtime && (
                  <button
                    type="button"
                    className="btn-secondary bedtime-secondary-btn"
                    onClick={() => setShowBedtimeModePicker(true)}
                  >
                    <SoftEventIcon iconId="moon_sleep" size={19} />
                    <span>去洗漱睡觉（+1 颗晚安星）</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* CASE 4: Afternoon Story Reward Window (16:30–19:30, max 2 plays) */}
        {screenPhase === 'afternoon_story_ready' && (
          <div className="island-phase-stage" key="phase-afternoon">
            <div className="quilted-dial-center">
              <div className="story-reward-badge">
                <PlumpStarIcon size={16} />
                <span>今日准时出发奖励 · 森林幼儿园来信</span>
              </div>
              <h1 className="island-hero-title">《{currentStory.title}》</h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                只用小耳朵听就好啦（还可听 {2 - activeSession.storyPlayCount} 次，听完自动休眠护眼）。
              </p>
              {dinnerCompletedToday && (
                <div className="dinner-done-banner">
                  <PlumpStarIcon size={15} />
                  <span>
                    {dinnerSession.earnedDinnerStar
                      ? '今晚晚饭三步通关，已获得 1 颗晚饭小星星！'
                      : '今晚晚饭三步已经完成啦！'}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {dinnerUndoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚完成晚饭，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndoDinner}>
                    点错了撤回
                  </button>
                </div>
              )}
              <button
                type="button"
                className="tactile-silicone-btn rose-btn"
                onClick={() => void handleToggleAfternoonStory()}
              >
                <AudioStoryIcon size={25} />
                <span>{isPlayingCurrentStory ? '正在讲探险故事…（点此停止）' : '听今天 30 秒探险故事'}</span>
              </button>

              {rewardPlayActive ? (
                <div className="reward-play-banner">
                  <div className="reward-play-copy">
                    <strong>
                      {rewardPlayPhase === 'entering'
                        ? `放学啦！正和${activeGardenGuest.label}一起走进小花园…`
                        : `花园毛线球 ${rewardPlayFormatted} · ${activeGardenGuest.label}`}
                    </strong>
                    <span>拖一拖或晃一晃花园草坪上的毛线球，到点自动告别回屋休息</span>
                  </div>
                  <button type="button" className="btn-secondary" onClick={handleStopRewardPlay}>
                    先休息啦
                  </button>
                </div>
              ) : (
                !activeSession.rewardPlayCompleted && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleStartRewardPlay}
                  >
                    {realGuestAssignment.isNewFriendToday
                      ? `新朋友${activeGardenGuest.label}来做客！去花园玩 2 分钟毛线球`
                      : `带乖乖兔和${activeGardenGuest.label}去花园玩 2 分钟毛线球`}
                  </button>
                )
              )}

              {canStartDinner && !rewardPlayActive && (
                <button
                  type="button"
                  className="btn-secondary dinner-secondary-btn"
                  onClick={(e) => handleStartDinner(e)}
                >
                  <SoftEventIcon iconId="bowl_dinner" size={19} />
                  <span>开饭啦 · 陪乖乖兔吃晚饭（+1 颗星）</span>
                </button>
              )}

              {canStartBedtime && !rewardPlayActive && (
                <button
                  type="button"
                  className="btn-secondary bedtime-secondary-btn"
                  onClick={() => setShowBedtimeModePicker(true)}
                >
                  <SoftEventIcon iconId="moon_sleep" size={19} />
                  <span>去洗漱睡觉（+1 颗晚安星）</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* CASE 5: Evening / Holiday / Weekend Dormant (True Desk & Bedside Clock Day and Night!) */}
        {screenPhase === 'evening_or_rest_dormant' && (
          <div className="island-phase-stage" key="phase-evening">
            <div className="quilted-dial-center">
              <div className="bedside-clock-block" aria-label={`当前时间 ${clockStr}`}>
                <div className="bedside-clock-digits">{clockStr}</div>
                <div className="bedside-clock-date">{formatChineseDateLabel(effectiveNowDate)}</div>
              </div>
              <h1 className="island-hero-title">
                {bedtimeCompletedToday
                  ? '嘘，乖乖兔安心睡着啦'
                  : canStartDinner
                  ? '香香晚饭时间到啦'
                  : canStartBedtime
                  ? '洗香香准备睡觉啦'
                  : isNightHours
                  ? '嘘，乖乖兔安心睡着啦'
                  : dinnerCompletedToday
                  ? '晚饭吃饱漱好口啦'
                  : '今天休息不上学'}
              </h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                {bedtimeCompletedToday
                  ? `${
                      bedtimeSession.earnedBedtimeStar
                        ? '今晚洗漱睡觉已拿到 1 颗晚安小星星！'
                        : '今晚洗漱睡觉全部完成啦！'
                    }明天（${tomorrowKey}）：${
                      tomorrowToggle.effectiveIsSchoolDay
                        ? `上学日 · ${flow.startClock} 早安开局`
                        : `休息免打扰 · 跳过早起`
                    }`
                  : canStartDinner
                  ? '做好饭拍拍我开饭：先洗小手、专心吃晚饭、饭后漱口，三步全做到就能拿到 1 颗晚饭小星星！'
                  : canStartBedtime
                  ? '选一下今晚的洗漱方式直接开局，做完洗漱和睡前故事/过家家就能拿到 1 颗晚安小星星！'
                  : dinnerCompletedToday && dinnerSession.earnedDinnerStar
                  ? `今晚晚饭已拿到 1 颗小星星！明天（${tomorrowKey}）：${
                      tomorrowToggle.effectiveIsSchoolDay
                        ? `上学日 · ${flow.startClock} 早安开局`
                        : `休息免打扰 · 跳过早起`
                    }`
                  : `明天（${tomorrowKey}）：${
                      tomorrowToggle.effectiveIsSchoolDay
                        ? `上学日 · ${flow.startClock} 早安开局（${tomorrowToggle.reason}）`
                        : `休息免打扰 · 跳过早起（${tomorrowToggle.reason}）`
                    }${tomorrowToggle.calendarExpiredWarning ? '（内置日历年份已到期，请手动确认）' : ''}`}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {bedtimeUndoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚道了晚安，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndoBedtime}>
                    点错了撤回
                  </button>
                </div>
              )}

              {dinnerUndoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚完成晚饭，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndoDinner}>
                    点错了撤回
                  </button>
                </div>
              )}

              {canStartDinner && (
                <button
                  type="button"
                  className="tactile-silicone-btn dinner-start-btn"
                  onClick={(e) => handleStartDinner(e)}
                >
                  <SoftEventIcon iconId="bowl_dinner" size={25} />
                  <span>开饭啦 · 陪乖乖兔吃晚饭</span>
                </button>
              )}

              {canStartBedtime && canStartDinner && (
                <button
                  type="button"
                  className="btn-secondary bedtime-secondary-btn"
                  onClick={() => setShowBedtimeModePicker(true)}
                >
                  <SoftEventIcon iconId="moon_sleep" size={19} />
                  <span>去洗漱睡觉（+1 颗晚安星）</span>
                </button>
              )}

              {canStartBedtime && !canStartDinner && (
                <div className="bedtime-mode-grid">
                  {BEDTIME_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="bedtime-mode-btn"
                      onClick={(e) => handleStartBedtime(m.id, e)}
                    >
                      <div className={`pillow-icon-well tone-${m.iconId}`}>
                        <SoftEventIcon iconId={m.iconId} size={23} />
                      </div>
                      <div className="bedtime-mode-btn-body">
                        <span className="bedtime-mode-btn-title">{m.label}</span>
                        <span className="bedtime-mode-btn-sub">{m.summary}</span>
                      </div>
                      <ChevronRightIcon size={16} />
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openAdultGate('tomorrow_toggle')}
                >
                  {tomorrowToggle.actionLabel}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openAdultGate('rehearsal')}
                >
                  试跑彩排
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openAdultGate('admin')}
                >
                  家长设置
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* First-Time 1-Minute Setup Modal */}
      {!profile.hasCompletedOnboarding && (
        <OnboardingModal
          profile={profile}
          flow={flow}
          wakeLockSupported={wakeLock.supported}
          onPreviewCoatChange={(coatId) => {
            setProfile((prev) => ({ ...prev, bunnyCoatId: coatId }));
          }}
          onComplete={(nextProfile, nextFlow) => {
            setProfile(nextProfile);
            setFlow(nextFlow);
          }}
        />
      )}

      {/* Kid-Friendly Wish Progress Popup (Tap top-right Star Capsule) */}
      {showWishProgress && (
        <div className="modal-backdrop" onClick={() => setShowWishProgress(false)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PlumpStarIcon size={24} />
                  <h3 style={{ margin: 0 }}>{displayNickname}的周末小愿望</h3>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setShowWishProgress(false)}>
                  关闭
                </button>
              </div>

              <div style={{ marginBottom: 14, fontSize: 15, fontWeight: 800, color: '#7b581c' }}>
                目前已经攒到 <strong style={{ fontSize: 22, color: '#c87e12' }}>{ledger.availableStars}</strong> 颗星星啦！（累计完成 {ledger.completedDaysCount} 天）
              </div>

              {wishes.length === 0 ? (
                <div style={{ padding: 14, borderRadius: 14, background: '#faf4ee', color: '#7c6a63', fontSize: 14 }}>
                  爸爸妈妈可以在家长后台添加周末家庭愿望哦。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {wishes.map((w) => {
                    const pct = Math.min(100, Math.round((ledger.availableStars / Math.max(1, w.targetStars)) * 100));
                    const remain = Math.max(0, w.targetStars - ledger.availableStars);
                    return (
                      <div key={w.id} className="wish-progress-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 900, fontSize: 16 }}>{w.title.trim() || '周末小愿望'}</span>
                          <span style={{ fontWeight: 800, fontSize: 13, color: remain === 0 ? '#2f824e' : '#9c681c', whiteSpace: 'nowrap' }}>
                            {Math.min(ledger.availableStars, w.targetStars)} / {w.targetStars} 颗星
                          </span>
                        </div>
                        <div className="wish-bar-track">
                          <div
                            className="wish-bar-fill"
                            style={{
                              width: `${pct}%`,
                              background: remain === 0 ? '#56ad74' : '#f0b649',
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: remain === 0 ? '#2f824e' : '#8a756d', marginTop: 6 }}>
                          {remain === 0
                            ? '星星攒够啦！周末可以找爸爸妈妈一起兑现～'
                            : `再攒 ${remain} 颗星星就能兑现这个愿望啦`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="board-footer-strip">
                <PlumpStarIcon size={15} />
                <span>每天早起最多 2 颗、晚饭 1 颗、晚间洗漱睡觉 1 颗，攒满就能兑现周末愿望啦</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Bedtime Mode Picker Sheet (used during 19:30–20:30 when dinner is still pending) */}
      {showBedtimeModePicker && (
        <div className="modal-backdrop" onClick={() => setShowBedtimeModePicker(false)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <SoftEventIcon iconId="moon_sleep" size={24} />
                  <h3 style={{ margin: 0 }}>选择今晚的洗漱方式</h3>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowBedtimeModePicker(false)}
                >
                  取消
                </button>
              </div>
              <div className="bedtime-mode-grid">
                {BEDTIME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="bedtime-mode-btn"
                    onClick={(e) => handleStartBedtime(m.id, e)}
                  >
                    <div className={`pillow-icon-well tone-${m.iconId}`}>
                      <SoftEventIcon iconId={m.iconId} size={23} />
                    </div>
                    <div className="bedtime-mode-btn-body">
                      <span className="bedtime-mode-btn-title">{m.label}</span>
                      <span className="bedtime-mode-btn-sub">{m.summary}</span>
                    </div>
                    <ChevronRightIcon size={16} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick 2-Second Parent Emergency Bar during active morning, dinner or bedtime */}
      {showEmergencyBar && (
        <div className="modal-backdrop" onClick={() => setShowEmergencyBar(false)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <div className="modal-header">
                <h3 style={{ margin: 0 }}>
                  {screenPhase === 'bedtime_active'
                    ? isBedtimeRehearsalActive
                      ? '家长晚间洗漱快捷应急（彩排演练中）'
                      : '家长晚间洗漱快捷应急'
                    : screenPhase === 'dinner_active'
                    ? isDinnerRehearsalActive
                      ? '家长晚饭快捷应急（彩排演练中）'
                      : '家长晚饭快捷应急'
                    : isMorningRehearsalActive
                    ? '家长早间快捷应急（彩排演练中）'
                    : '家长早间快捷应急'}
                </h3>
                <button type="button" className="btn-secondary" onClick={() => setShowEmergencyBar(false)}>
                  关闭
                </button>
              </div>
              {screenPhase === 'bedtime_active' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <div className="form-label" style={{ marginBottom: 6 }}>
                      切换今晚洗漱路线（已完成的共有步骤自动保留）
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {BEDTIME_MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={
                            activeBedtimeSession.modeId === m.id ? 'btn-primary-sm' : 'btn-secondary'
                          }
                          onClick={() => {
                            if (activeBedtimeSession.modeId === m.id) return;
                            const tr = parentSwitchBedtimeMode(
                              activeBedtimeSession,
                              m.id,
                              bedtimeFlow,
                              effectiveNowMs
                            );
                            applyBedtimeTransition(tr, isBedtimeRehearsalActive, true);
                            setShowEmergencyBar(false);
                            flashHome(`已切换今晚洗漱模式：${m.shortLabel}`);
                          }}
                        >
                          {m.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {activeBedtimeSession.status === 'running_event' && activeBedtimeSession.activeEvent && (
                      <>
                        <button
                          type="button"
                          className="btn-primary-sm"
                          onClick={() => {
                            const next = parentAddTwoMinutesBedtime(activeBedtimeSession, effectiveNowMs);
                            if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
                            else setBedtimeSession(next);
                            setShowEmergencyBar(false);
                            flashHome('已为当前晚间步骤延长 2 分钟');
                          }}
                        >
                          当前步骤 +2 分钟
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            const wasPaused = Boolean(activeBedtimeSession.activeEvent?.isPausedByParent);
                            const next = parentTogglePauseBedtime(activeBedtimeSession, effectiveNowMs);
                            if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
                            else setBedtimeSession(next);
                            if (wasPaused) {
                              soundPlayer.enqueueCues(
                                [{ kind: 'system_cue', cueKey: 'action_resume' }],
                                profile,
                                allEventsMap,
                                { interruptPrevious: true }
                              );
                            }
                            setShowEmergencyBar(false);
                          }}
                        >
                          {activeBedtimeSession.activeEvent.isPausedByParent
                            ? '继续当前计时'
                            : '暂停当前计时'}
                        </button>
                        {activeBedtimeSession.activeEvent.eventId !== 'toilet' &&
                          !isBedtimeActivityId(activeBedtimeSession.activeEvent.eventId) && (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ borderColor: '#e8b684', color: '#9c5215' }}
                              onClick={() => {
                                const tr = parentSkipBedtimeEvent(
                                  activeBedtimeSession,
                                  activeBedtimeSession.activeEvent!.eventId,
                                  bedtimeFlow,
                                  effectiveNowMs
                                );
                                applyBedtimeTransition(tr, isBedtimeRehearsalActive, true);
                                setShowEmergencyBar(false);
                                flashHome('已跳过该步（本次不发晚安星，稍后仍可恢复）');
                              }}
                            >
                              跳过当前步骤（本次不发晚安星）
                            </button>
                          )}
                      </>
                    )}

                    {activeBedtimeSession.completedRequiredIds
                      .filter((cid) => Boolean(bedtimeEventsMap[cid]))
                      .map((cid) => (
                        <button
                          key={`bed-done-${cid}`}
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            const next = parentRestoreBedtimeEvent(activeBedtimeSession, cid, effectiveNowMs);
                            if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
                            else setBedtimeSession(next);
                            setShowEmergencyBar(false);
                            flashHome(`已恢复「${bedtimeEventsMap[cid].title}」`);
                          }}
                        >
                          恢复已完成：{bedtimeEventsMap[cid].title}
                        </button>
                      ))}

                    {activeBedtimeSession.parentSkippedRequiredIds
                      .filter((sid) => Boolean(bedtimeEventsMap[sid]))
                      .map((sid) => (
                        <button
                          key={`bed-skip-${sid}`}
                          type="button"
                          className="btn-secondary"
                          style={{ borderColor: '#e8b684', color: '#9c5215' }}
                          onClick={() => {
                            const next = parentRestoreBedtimeEvent(activeBedtimeSession, sid, effectiveNowMs);
                            if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
                            else setBedtimeSession(next);
                            setShowEmergencyBar(false);
                            flashHome(`已撤销跳过，恢复「${bedtimeEventsMap[sid].title}」`);
                          }}
                        >
                          恢复已跳过：{bedtimeEventsMap[sid].title}
                        </button>
                      ))}

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        soundPlayer.stopAll();
                        const next = parentAbortBedtimeSession(activeBedtimeSession);
                        if (isBedtimeRehearsalActive) setRehearsalBedtimeSession(next);
                        else setBedtimeSession(next);
                        setShowEmergencyBar(false);
                      }}
                    >
                      {isBedtimeRehearsalActive
                        ? '提前结束本次晚间彩排'
                        : '提前结束今晚洗漱（本次不计星）'}
                    </button>

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setShowEmergencyBar(false);
                        openAdultGate('admin');
                      }}
                    >
                      打开家长完整后台…
                    </button>
                  </div>
                </div>
              ) : screenPhase === 'dinner_active' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {activeDinnerSession.status === 'running_event' && activeDinnerSession.activeEvent && (
                    <>
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={() => {
                          const next = parentAddTwoMinutesDinner(activeDinnerSession);
                          if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                          else setDinnerSession(next);
                          setShowEmergencyBar(false);
                          flashHome('已为当前晚饭步骤延长 2 分钟');
                        }}
                      >
                        当前步骤 +2 分钟
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const wasPaused = Boolean(activeDinnerSession.activeEvent?.isPausedByParent);
                          const next = parentTogglePauseDinner(activeDinnerSession, effectiveNowMs);
                          if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                          else setDinnerSession(next);
                          if (wasPaused) {
                            soundPlayer.enqueueCues(
                              [{ kind: 'system_cue', cueKey: 'action_resume' }],
                              profile,
                              allEventsMap,
                              { interruptPrevious: true }
                            );
                          }
                          setShowEmergencyBar(false);
                        }}
                      >
                        {activeDinnerSession.activeEvent.isPausedByParent ? '继续当前计时' : '暂停当前计时'}
                      </button>
                      {activeDinnerSession.activeEvent.eventId !== 'toilet' &&
                        activeDinnerSession.activeEvent.eventId !== 'dinner_rinse' && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ borderColor: '#e8b684', color: '#9c5215' }}
                            onClick={() => {
                              const next = parentSkipDinnerEvent(
                                activeDinnerSession,
                                activeDinnerSession.activeEvent!.eventId,
                                effectiveNowMs
                              );
                              if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                              else setDinnerSession(next);
                              setShowEmergencyBar(false);
                              flashHome('已跳过该步（本次不发晚饭星，稍后仍可恢复）');
                            }}
                          >
                            跳过当前步骤（本次不发晚饭星）
                          </button>
                        )}
                    </>
                  )}

                  {activeDinnerSession.completedRequiredIds
                    .filter((cid) => Boolean(dinnerEventsMap[cid]))
                    .map((cid) => (
                      <button
                        key={`dinner-done-${cid}`}
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const next = parentRestoreDinnerEvent(activeDinnerSession, cid, effectiveNowMs);
                          if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                          else setDinnerSession(next);
                          setShowEmergencyBar(false);
                          flashHome(`已恢复「${dinnerEventsMap[cid].title}」`);
                        }}
                      >
                        恢复已完成：{dinnerEventsMap[cid].title}
                      </button>
                    ))}

                  {activeDinnerSession.parentSkippedRequiredIds
                    .filter((sid) => Boolean(dinnerEventsMap[sid]))
                    .map((sid) => (
                      <button
                        key={`dinner-skip-${sid}`}
                        type="button"
                        className="btn-secondary"
                        style={{ borderColor: '#e8b684', color: '#9c5215' }}
                        onClick={() => {
                          const next = parentRestoreDinnerEvent(activeDinnerSession, sid, effectiveNowMs);
                          if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                          else setDinnerSession(next);
                          setShowEmergencyBar(false);
                          flashHome(`已撤销跳过，恢复「${dinnerEventsMap[sid].title}」`);
                        }}
                      >
                        恢复已跳过：{dinnerEventsMap[sid].title}
                      </button>
                    ))}

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      soundPlayer.stopAll();
                      const next = parentAbortDinnerSession(activeDinnerSession);
                      if (isDinnerRehearsalActive) setRehearsalDinnerSession(next);
                      else setDinnerSession(next);
                      setShowEmergencyBar(false);
                    }}
                  >
                    {isDinnerRehearsalActive
                      ? '提前结束本次晚饭彩排'
                      : '提前结束今晚晚饭（本次不计星）'}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setShowEmergencyBar(false);
                      openAdultGate('admin');
                    }}
                  >
                    打开家长完整后台…
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {activeSession.status === 'running_event' && activeSession.activeEvent && (
                    <>
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={() => {
                          const next = parentAddTwoMinutes(activeSession, effectiveNowMs);
                          if (isMorningRehearsalActive) setRehearsalSession(next);
                          else setSession(next);
                          setShowEmergencyBar(false);
                          flashHome('已为当前任务延长 2 分钟（中途上厕所也会保留）');
                        }}
                      >
                        当前事件 +2 分钟
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const wasPaused = Boolean(activeSession.activeEvent?.isPausedByParent);
                          const next = parentTogglePause(activeSession, effectiveNowMs);
                          if (isMorningRehearsalActive) setRehearsalSession(next);
                          else setSession(next);
                          if (wasPaused) {
                            soundPlayer.enqueueCues(
                              [{ kind: 'system_cue', cueKey: 'action_resume' }],
                              profile,
                              allEventsMap,
                              { interruptPrevious: true }
                            );
                          }
                          setShowEmergencyBar(false);
                        }}
                      >
                        {activeSession.activeEvent.isPausedByParent ? '继续当前计时' : '暂停当前计时'}
                      </button>
                      {currentEventMusicTitle && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            const nextMuted = !isEventMusicMuted;
                            setIsEventMusicMuted(nextMuted);
                            setShowEmergencyBar(false);
                            flashHome(nextMuted ? '已暂时静音当前事件音乐' : '已恢复播放当前事件音乐');
                          }}
                        >
                          {isEventMusicMuted ? '恢复当前音乐' : '暂时静音本次音乐'}
                        </button>
                      )}
                      {eventsMap[activeSession.activeEvent.eventId]?.role === 'required' &&
                        flow.items.find((i) => i.eventId === activeSession.activeEvent?.eventId)?.position !==
                          'fixed_last' && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ borderColor: '#e8b684', color: '#9c5215' }}
                            onClick={() => {
                              const next = parentSkipEvent(
                                activeSession,
                                activeSession.activeEvent!.eventId,
                                flow,
                                effectiveNowMs
                              );
                              if (isMorningRehearsalActive) setRehearsalSession(next);
                              else setSession(next);
                              setShowEmergencyBar(false);
                              flashHome('已跳过该任务（稍后仍可在本面板恢复）');
                            }}
                          >
                            跳过当前事件（本次只得完成星，不解锁准点星与故事）
                          </button>
                        )}
                    </>
                  )}

                  {activeSession.completedRequiredIds
                    .filter((cid) => enabledFlowItems.some((i) => i.eventId === cid) && Boolean(eventsMap[cid]))
                    .map((cid) => (
                      <button
                        key={`done-${cid}`}
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const next = parentRestoreCompletedEvent(activeSession, cid, effectiveNowMs);
                          if (isMorningRehearsalActive) setRehearsalSession(next);
                          else setSession(next);
                          setShowEmergencyBar(false);
                          flashHome(`已恢复「${eventsMap[cid].title}」回任务列表`);
                        }}
                      >
                        恢复已完成：{eventsMap[cid].title}
                      </button>
                    ))}

                  {activeSession.parentSkippedRequiredIds
                    .filter((sid) => enabledFlowItems.some((i) => i.eventId === sid) && Boolean(eventsMap[sid]))
                    .map((sid) => (
                      <button
                        key={`skip-${sid}`}
                        type="button"
                        className="btn-secondary"
                        style={{ borderColor: '#e8b684', color: '#9c5215' }}
                        onClick={() => {
                          const next = parentRestoreCompletedEvent(activeSession, sid, effectiveNowMs);
                          if (isMorningRehearsalActive) setRehearsalSession(next);
                          else setSession(next);
                          setShowEmergencyBar(false);
                          flashHome(`已撤销跳过，恢复「${eventsMap[sid].title}」`);
                        }}
                      >
                        恢复已跳过：{eventsMap[sid].title}
                      </button>
                    ))}

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      soundPlayer.stopAll();
                      const next = parentAbortSession(activeSession);
                      if (isMorningRehearsalActive) setRehearsalSession(next);
                      else setSession(next);
                      setShowEmergencyBar(false);
                    }}
                  >
                    {isMorningRehearsalActive ? '提前结束本次彩排（不影响真实早起）' : '提前结束今日流程（本次不计星）'}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setShowEmergencyBar(false);
                      openAdultGate('admin');
                    }}
                  >
                    打开家长完整后台…
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Adult 2-Digit Addition Verification Gate (blocks 5-6yo kids from editing stars/settings) */}
      {mathGatePurpose && (
        <div className="modal-backdrop" onClick={() => setMathGatePurpose(null)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 420, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <h3 style={{ marginTop: 0 }}>家长确认</h3>
              <p style={{ color: '#7c6a63', fontSize: 14, marginBottom: 8 }}>
                请点选正确结果（防止小朋友误改设置）：
              </p>
              <div style={{ fontSize: 30, fontWeight: 900, margin: '10px 0 14px' }}>
                {mathChallenge.a} + {mathChallenge.b} = ?
              </div>
              {mathError && (
                <div className="inline-error-banner" style={{ marginBottom: 12, justifyContent: 'center' }}>
                  <AlertCircleIcon size={16} />
                  <span>{mathError}</span>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                {mathChallenge.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className="math-option-btn"
                    onClick={() => {
                      if (opt === mathChallenge.answer) {
                        const purpose = mathGatePurpose;
                        setMathGatePurpose(null);
                        setMathError(null);
                        if (purpose === 'admin') {
                          setShowAdminModal(true);
                        } else if (purpose === 'rehearsal') {
                          handleStartRehearsal();
                        } else if (purpose === 'tomorrow_toggle') {
                          setSchedule(applyDateOverride(schedule, tomorrowKey, tomorrowToggle.nextMode));
                          flashHome(tomorrowToggle.toastText);
                        }
                      } else {
                        setMathError('答错啦，换一道再算算看～');
                        setMathChallenge(createMathChallenge());
                      }
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Parent Settings Modal */}
      {showAdminModal && (
        <ParentAdminModal
          bundle={{
            profile,
            events,
            flow,
            dinnerFlow,
            bedtimeFlow,
            schedule,
            ledger,
            wishes,
            dailySession: session,
            dinnerSession,
            bedtimeSession,
          }}
          now={new Date(wallNowMs)}
          onSaveProfile={(p) => setProfile(p)}
          onSaveEventsAndFlow={(nextEvents, nextFlow) => {
            const nextMap = Object.fromEntries(nextEvents.map((e) => [e.id, e]));
            setEvents(nextEvents);
            setFlow(nextFlow);

            const nextReal = reconcileSessionWithFlow(session, nextFlow, nextMap, wallNowMs);
            const realWasRunningRemoved =
              (session.status === 'running_event' || session.status === 'celebrating') &&
              nextReal.status === 'board';
            if (nextReal !== session) {
              setSession(nextReal);
            }

            let rehearsalWasRunningRemoved = false;
            if (rehearsalSession && rehearsalVirtualNowMs !== null) {
              const nextRehearsal = reconcileSessionWithFlow(
                rehearsalSession,
                nextFlow,
                nextMap,
                rehearsalVirtualNowMs
              );
              rehearsalWasRunningRemoved =
                (rehearsalSession.status === 'running_event' || rehearsalSession.status === 'celebrating') &&
                nextRehearsal.status === 'board';
              if (nextRehearsal !== rehearsalSession) {
                setRehearsalSession(nextRehearsal);
              }
            }

            if (realWasRunningRemoved || rehearsalWasRunningRemoved) {
              soundPlayer.stopAll();
              flashHome('当前进行中的任务已被调整，已自动返回任务看板');
            }
          }}
          onSaveDinnerFlow={(nextDinnerFlow) => {
            setDinnerFlow(nextDinnerFlow);
          }}
          onSaveBedtimeFlow={(nextBedtimeFlow) => {
            setBedtimeFlow(nextBedtimeFlow);
          }}
          onSaveSchedule={(nextSchedule) => {
            setSchedule(nextSchedule);
            const nextReal = reconcileSessionWithSchedule(session, nextSchedule);
            if (nextReal !== session) {
              if (!isRehearsalActive) {
                soundPlayer.stopAll();
              }
              setSession(nextReal);
              flashHome('已设为今日休息，今天的早起流程已结束');
            }
          }}
          onSaveWishesAndLedger={(nextWishes, nextLedger) => {
            setWishes(nextWishes);
            setLedger(nextLedger);
          }}
          onStartRehearsal={handleStartRehearsal}
          onStartDinnerRehearsal={handleStartDinnerRehearsal}
          onStartBedtimeRehearsal={handleStartBedtimeRehearsal}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
};
