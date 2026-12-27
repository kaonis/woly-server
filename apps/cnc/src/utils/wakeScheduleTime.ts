import { Temporal } from '@js-temporal/polyfill';
import type { HostWakeSchedule } from '../types';
import logger from './logger';

type ScheduleTime = Pick<HostWakeSchedule, 'scheduledTime' | 'frequency' | 'enabled' | 'timezone'>;

export function isScheduleTimezone(zone: string): boolean {
  try {
    Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(zone);
    return true;
  } catch {
    return false;
  }
}

export function computeNextTrigger(schedule: ScheduleTime, now = new Date()): string | null {
  const { scheduledTime, frequency, enabled, timezone } = schedule;
  if (!enabled) return null;
  const anchor = new Date(scheduledTime);
  if (!Number.isFinite(anchor.getTime())) return null;
  if (frequency === 'once') return anchor > now ? anchor.toISOString() : null;

  // Older clients could save arbitrary zone names. Preserve their previous
  // UTC behavior instead of repeatedly failing to advance a due occurrence.
  const zone = isScheduleTimezone(timezone) ? timezone : 'UTC';
  if (zone !== timezone) logger.warn('Invalid stored wake timezone, using UTC', { timezone });

  const localAnchor = Temporal.Instant.fromEpochMilliseconds(anchor.getTime()).toZonedDateTimeISO(zone);
  const localTime = localAnchor.toPlainTime().with({ millisecond: 0 });
  const today = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(zone).toPlainDate();

  for (let offset = 0; offset <= 7; offset += 1) {
    const date = today.add({ days: offset });
    if (frequency === 'weekly' && date.dayOfWeek !== localAnchor.dayOfWeek) continue;
    if (frequency === 'weekdays' && date.dayOfWeek > 5) continue;
    if (frequency === 'weekends' && date.dayOfWeek <= 5) continue;

    // Compatible disambiguation moves a nonexistent time forward by the gap
    // and chooses only the first occurrence of a repeated local time.
    const candidate = date.toPlainDateTime(localTime).toZonedDateTime(zone, {
      disambiguation: 'compatible',
    });
    if (candidate.epochMilliseconds > now.getTime()) {
      return new Date(candidate.epochMilliseconds).toISOString();
    }
  }
  return null;
}
