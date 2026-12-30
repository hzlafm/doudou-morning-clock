import type { ScheduleOverrideConfig } from './types';

export const SUPPORTED_CALENDAR_MAX_YEAR = 2027;
const restDates = new Set([
  '2026-01-01','2026-01-02','2026-01-03','2026-02-15','2026-02-16','2026-02-17','2026-02-18','2026-02-19','2026-02-20','2026-02-21','2026-02-22','2026-02-23','2026-04-04','2026-04-05','2026-04-06','2026-05-01','2026-05-02','2026-05-03','2026-05-04','2026-05-05','2026-06-19','2026-06-20','2026-06-21','2026-09-25','2026-09-26','2026-09-27','2026-10-01','2026-10-02','2026-10-03','2026-10-04','2026-10-05','2026-10-06','2026-10-07',
  '2027-01-01','2027-01-02','2027-01-03','2027-02-05','2027-02-06','2027-02-07','2027-02-08','2027-02-09','2027-02-10','2027-02-11','2027-02-12','2027-02-13','2027-04-03','2027-04-04','2027-04-05','2027-05-01','2027-05-02','2027-05-03','2027-05-04','2027-05-05','2027-06-09','2027-09-15','2027-10-01','2027-10-02','2027-10-03','2027-10-04','2027-10-05','2027-10-06','2027-10-07',
]);
const schoolDates = new Set(['2026-01-04','2026-02-14','2026-02-28','2026-05-09','2026-09-20','2026-10-10','2027-01-31','2027-02-14','2027-05-08','2027-09-26','2027-10-09']);

export function isSchoolDay(
  dateKey: string,
  override: ScheduleOverrideConfig
): { isSchoolDay: boolean; reason: string; calendarExpiredWarning: boolean } {
  const year = Number(dateKey.slice(0, 4));
  const calendarExpiredWarning = year > SUPPORTED_CALENDAR_MAX_YEAR;
  if (override.manualSchoolDates.includes(dateKey)) {
    return { isSchoolDay: true, reason: '家长设为上学日', calendarExpiredWarning };
  }
  if (override.manualRestDates.includes(dateKey)) {
    return { isSchoolDay: false, reason: '家长设为休息日', calendarExpiredWarning };
  }
  const range = override.vacationRange;
  if (range && range.startDate && range.endDate && range.startDate <= range.endDate && range.startDate <= dateKey && dateKey <= range.endDate) {
    return { isSchoolDay: false, reason: '假期免打扰', calendarExpiredWarning };
  }
  if (override.respectChinaHolidays) {
    if (restDates.has(dateKey)) return { isSchoolDay: false, reason: '法定节假日', calendarExpiredWarning };
    if (schoolDates.has(dateKey)) return { isSchoolDay: true, reason: '调休补班日', calendarExpiredWarning };
  }
  const day = new Date(`${dateKey}T12:00:00`).getDay();
  return { isSchoolDay: day !== 0 && day !== 6, reason: day === 0 || day === 6 ? '周末' : '工作日', calendarExpiredWarning };
}

export type DateOverrideMode = 'rest' | 'school' | 'clear';

export interface SmartDateToggleInfo {
  dateKey: string;
  effectiveIsSchoolDay: boolean;
  reason: string;
  calendarExpiredWarning: boolean;
  isManualRest: boolean;
  isManualSchool: boolean;
  nextMode: DateOverrideMode;
  actionLabel: string;
  toastText: string;
}

export function applyDateOverride(
  schedule: ScheduleOverrideConfig,
  dateKey: string,
  mode: DateOverrideMode
): ScheduleOverrideConfig {
  const nextRest = schedule.manualRestDates.filter((d) => d !== dateKey);
  const nextSchool = schedule.manualSchoolDates.filter((d) => d !== dateKey);
  if (mode === 'rest') nextRest.push(dateKey);
  if (mode === 'school') nextSchool.push(dateKey);
  nextRest.sort();
  nextSchool.sort();
  return {
    ...schedule,
    manualRestDates: nextRest,
    manualSchoolDates: nextSchool,
  };
}

/**
 * Shared smart toggle descriptor used by both the home screen and Parent Admin
 * so today/tomorrow quick actions stay 100% consistent with real calendar status.
 */
export function getSmartDateToggleInfo(
  dateKey: string,
  dayLabel: string,
  schedule: ScheduleOverrideConfig
): SmartDateToggleInfo {
  const status = isSchoolDay(dateKey, schedule);
  const isManualRest = schedule.manualRestDates.includes(dateKey);
  const isManualSchool = schedule.manualSchoolDates.includes(dateKey);

  let nextMode: DateOverrideMode;
  let actionLabel: string;
  let toastText: string;

  if (status.isSchoolDay) {
    if (isManualSchool) {
      nextMode = 'clear';
      actionLabel = `取消${dayLabel}临时上学`;
      toastText = `已取消${dayLabel}（${dateKey}）临时上学`;
    } else {
      nextMode = 'rest';
      actionLabel = `${dayLabel}休息一天`;
      toastText = `已设${dayLabel}（${dateKey}）休息一天，跳过早起`;
    }
  } else if (isManualRest) {
    nextMode = 'clear';
    actionLabel = `恢复${dayLabel}上学`;
    toastText = `已恢复${dayLabel}（${dateKey}）正常上学早起`;
  } else {
    nextMode = 'school';
    actionLabel = `设${dayLabel}为临时上学日`;
    toastText = `已设${dayLabel}（${dateKey}）为临时上学日`;
  }

  return {
    dateKey,
    effectiveIsSchoolDay: status.isSchoolDay,
    reason: status.reason,
    calendarExpiredWarning: status.calendarExpiredWarning,
    isManualRest,
    isManualSchool,
    nextMode,
    actionLabel,
    toastText,
  };
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getTomorrowDateKey(now: Date): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return formatDateKey(tomorrow);
}

export function formatChineseDateLabel(date: Date): string {
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${date.getMonth() + 1}月${date.getDate()}日 ${weekdays[date.getDay()]}`;
}

export function parseClockOnDate(dateKey: string, clock: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = clock.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

export function getDeadlineEndMs(dateKey: string, deadlineClock: string): number {
  return parseClockOnDate(dateKey, deadlineClock) + 59_999;
}
