import { randomUUID } from 'crypto';
import db from '../database/connection';
import type { HostWakeSchedule, ScheduleFrequency } from '../types';

interface HostScheduleRow {
  id: string;
  host_fqn: string;
  current_fqn: string | null;
  current_name: string | null;
  target_node_id: string | null;
  revision: number;
  host_name: string;
  host_mac: string;
  scheduled_time: string | Date;
  frequency: ScheduleFrequency;
  enabled: boolean | number;
  notify_on_wake: boolean | number;
  timezone: string;
  last_triggered: string | Date | null;
  next_trigger: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

interface CreateHostScheduleInput {
  nodeId?: string;
  hostFqn: string;
  hostName: string;
  hostMac: string;
  scheduledTime: string;
  frequency: ScheduleFrequency;
  enabled: boolean;
  notifyOnWake: boolean;
  timezone: string;
}

interface UpdateHostScheduleInput {
  scheduledTime?: string;
  frequency?: ScheduleFrequency;
  enabled?: boolean;
  notifyOnWake?: boolean;
  timezone?: string;
}

const isSqlite = db.isSqlite;

const SQLITE_CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS host_wake_schedules (
    id TEXT PRIMARY KEY,
    host_fqn TEXT NOT NULL,
    host_name TEXT NOT NULL,
    host_mac TEXT NOT NULL,
    scheduled_time DATETIME NOT NULL,
    frequency TEXT NOT NULL CHECK(frequency IN ('once', 'daily', 'weekly', 'weekdays', 'weekends')),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
    notify_on_wake INTEGER NOT NULL DEFAULT 1 CHECK(notify_on_wake IN (0, 1)),
    timezone TEXT NOT NULL DEFAULT 'UTC',
    last_triggered DATETIME,
    next_trigger DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

const POSTGRES_CREATE_TABLE = `
  CREATE TABLE IF NOT EXISTS host_wake_schedules (
    id VARCHAR(64) PRIMARY KEY,
    host_fqn VARCHAR(512) NOT NULL,
    host_name VARCHAR(255) NOT NULL,
    host_mac VARCHAR(17) NOT NULL,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
    frequency VARCHAR(16) NOT NULL CHECK(frequency IN ('once', 'daily', 'weekly', 'weekdays', 'weekends')),
    enabled BOOLEAN NOT NULL DEFAULT true,
    notify_on_wake BOOLEAN NOT NULL DEFAULT true,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    last_triggered TIMESTAMP WITH TIME ZONE,
    next_trigger TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
  )
`;

// A legacy schedule has no node_id. Compare the complete @location-node suffix
// without trying to split hyphens in either location or node ID. Fail closed
// when more than one host matches. Never fall back to a reused name.
const SELECT_SCHEDULES = `
  SELECT s.*, h.fully_qualified_name AS current_fqn, h.name AS current_name,
         h.node_id AS target_node_id
  FROM host_wake_schedules s
  LEFT JOIN aggregated_hosts h ON h.id = (
    SELECT MIN(candidate.id) FROM aggregated_hosts candidate
    WHERE candidate.mac = s.host_mac
      AND (candidate.node_id = s.node_id OR (
        s.node_id IS NULL AND
        substr(candidate.fully_qualified_name, length(candidate.name) + 1)
          = substr(s.host_fqn, length(s.host_name) + 1)
      ))
    HAVING COUNT(*) = 1
  )`;

const CREATE_INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_host_wake_schedules_host_fqn ON host_wake_schedules(host_fqn)',
  'CREATE INDEX IF NOT EXISTS idx_host_wake_schedules_next_trigger ON host_wake_schedules(next_trigger)',
  'CREATE INDEX IF NOT EXISTS idx_host_wake_schedules_enabled ON host_wake_schedules(enabled)',
];

function toIsoString(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function toBoolean(value: boolean | number): boolean {
  if (typeof value === 'boolean') return value;
  return value === 1;
}

function mapRow(row: HostScheduleRow): HostWakeSchedule {
  return {
    id: row.id,
    hostFqn: row.current_fqn ?? row.host_fqn,
    hostName: row.current_name ?? row.host_name,
    hostMac: row.host_mac,
    scheduledTime: toIsoString(row.scheduled_time) ?? new Date(row.scheduled_time).toISOString(),
    frequency: row.frequency,
    enabled: toBoolean(row.enabled),
    notifyOnWake: toBoolean(row.notify_on_wake),
    timezone: row.timezone,
    createdAt: toIsoString(row.created_at) ?? new Date(row.created_at).toISOString(),
    updatedAt: toIsoString(row.updated_at) ?? new Date(row.updated_at).toISOString(),
    ...(toIsoString(row.last_triggered) ? { lastTriggered: toIsoString(row.last_triggered) } : {}),
    ...(toIsoString(row.next_trigger) ? { nextTrigger: toIsoString(row.next_trigger) } : {}),
  };
}

function normalizeFrequency(raw: string): ScheduleFrequency {
  return raw as ScheduleFrequency;
}

function computeNextTrigger(
  scheduledTimeIso: string,
  frequency: ScheduleFrequency,
  enabled: boolean,
  referenceNow: Date = new Date(),
): string | null {
  if (!enabled) return null;

  const scheduledTime = new Date(scheduledTimeIso);
  if (Number.isNaN(scheduledTime.getTime())) {
    return null;
  }

  const now = referenceNow;

  if (frequency === 'once') {
    return scheduledTime > now ? scheduledTime.toISOString() : null;
  }

  const buildCandidate = (base: Date): Date => {
    const candidate = new Date(base);
    candidate.setUTCHours(
      scheduledTime.getUTCHours(),
      scheduledTime.getUTCMinutes(),
      scheduledTime.getUTCSeconds(),
      0,
    );
    return candidate;
  };

  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);

  if (frequency === 'daily') {
    const candidate = buildCandidate(today);
    if (candidate <= now) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
    return candidate.toISOString();
  }

  if (frequency === 'weekly') {
    const targetDay = scheduledTime.getUTCDay();
    const candidate = buildCandidate(today);
    const currentDay = candidate.getUTCDay();
    let deltaDays = (targetDay - currentDay + 7) % 7;
    if (deltaDays === 0 && candidate <= now) {
      deltaDays = 7;
    }
    candidate.setUTCDate(candidate.getUTCDate() + deltaDays);
    return candidate.toISOString();
  }

  const weekdaySet = frequency === 'weekdays'
    ? new Set([1, 2, 3, 4, 5])
    : new Set([0, 6]);

  const candidate = buildCandidate(today);
  for (let i = 0; i < 8; i += 1) {
    const day = candidate.getUTCDay();
    const isTargetDay = weekdaySet.has(day);
    if (isTargetDay && candidate > now) {
      return candidate.toISOString();
    }
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  }

  return null;
}

async function ensureColumn(name: string, definition: string): Promise<void> {
  if (isSqlite) {
    const existing = await db.query(
      "SELECT name FROM pragma_table_info('host_wake_schedules') WHERE name = $1", [name],
    );
    if (existing.rowCount) return;
  }
  try {
    await db.query(`ALTER TABLE host_wake_schedules ADD COLUMN ${isSqlite ? '' : 'IF NOT EXISTS '}${name} ${definition}`);
  } catch (error) {
    // Another SQLite worker can add the column between the check and ALTER.
    if (!isSqlite || !(error instanceof Error && /duplicate column name/i.test(error.message))) throw error;
  }
}

interface DueSchedule extends HostWakeSchedule {
  targetNodeId: string | null;
  revision: number;
}

export class HostScheduleModel {
  private static tableReady: Promise<void> | null = null;

  static async ensureTable(): Promise<void> {
    if (!this.tableReady) {
      this.tableReady = this.createTable().catch((error) => {
        this.tableReady = null;
        throw error;
      });
    }

    await this.tableReady;
  }

  private static async createTable(): Promise<void> {
    const createTableStatement = isSqlite ? SQLITE_CREATE_TABLE : POSTGRES_CREATE_TABLE;
    await db.query(createTableStatement);
    await ensureColumn('node_id', 'TEXT');
    await ensureColumn('revision', 'INTEGER NOT NULL DEFAULT 0');
    await ensureColumn('claim_until', isSqlite ? 'DATETIME' : 'TIMESTAMP WITH TIME ZONE');

    for (const statement of CREATE_INDEXES) {
      await db.query(statement);
    }
  }

  static async listAll(options: { enabled?: boolean } = {}): Promise<HostWakeSchedule[]> {
    await this.ensureTable();

    const { enabled } = options;
    const result = await db.query<HostScheduleRow>(
      `${SELECT_SCHEDULES}
       ${enabled === undefined ? '' : 'WHERE s.enabled = $1'}
       ORDER BY s.created_at DESC`,
      enabled === undefined ? [] : [isSqlite ? Number(enabled) : enabled],
    );
    return result.rows.map(mapRow);
  }

  static async listByHostFqn(hostFqn: string, hostMac?: string): Promise<HostWakeSchedule[]> {
    await this.ensureTable();
    const result = await db.query<HostScheduleRow>(
      `${SELECT_SCHEDULES}
       WHERE COALESCE(h.fully_qualified_name, s.host_fqn) = $1
       ${hostMac ? 'AND h.mac = $2' : ''}
       ORDER BY s.created_at DESC`,
      hostMac ? [hostFqn, hostMac] : [hostFqn],
    );

    return result.rows.map(mapRow);
  }

  static async listDue(limit = 25, nowIso = new Date().toISOString()): Promise<DueSchedule[]> {
    await this.ensureTable();
    const enabledPredicate = isSqlite ? 'enabled = 1' : 'enabled = true';
    const result = await db.query<HostScheduleRow>(
      `${SELECT_SCHEDULES}
       WHERE ${enabledPredicate}
         AND next_trigger IS NOT NULL
         AND next_trigger <= $1
         AND (claim_until IS NULL OR claim_until <= $1)
       ORDER BY next_trigger ASC
       LIMIT $2`,
      [nowIso, limit],
    );

    return result.rows.map((row) => ({
      ...mapRow(row),
      targetNodeId: row.target_node_id,
      revision: row.revision,
    }));
  }

  static async findById(id: string): Promise<HostWakeSchedule | null> {
    await this.ensureTable();
    const result = await db.query<HostScheduleRow>(
      `${SELECT_SCHEDULES} WHERE s.id = $1`,
      [id],
    );

    if (!result.rows.length) {
      return null;
    }

    return mapRow(result.rows[0]);
  }

  static async create(input: CreateHostScheduleInput): Promise<HostWakeSchedule> {
    await this.ensureTable();

    const id = randomUUID();
    const frequency = normalizeFrequency(input.frequency);
    const nextTrigger = computeNextTrigger(input.scheduledTime, frequency, input.enabled);

    await db.query(
      `INSERT INTO host_wake_schedules
        (id, host_fqn, host_name, host_mac, scheduled_time, frequency, enabled, notify_on_wake, timezone, next_trigger, node_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        input.hostFqn,
        input.hostName,
        input.hostMac,
        input.scheduledTime,
        frequency,
        isSqlite ? Number(input.enabled) : input.enabled,
        isSqlite ? Number(input.notifyOnWake) : input.notifyOnWake,
        input.timezone,
        nextTrigger,
        input.nodeId ?? null,
      ],
    );

    const created = await this.findById(id);
    if (!created) {
      throw new Error('Failed to create schedule');
    }

    return created;
  }

  static async update(id: string, updates: UpdateHostScheduleInput): Promise<HostWakeSchedule | null> {
    await this.ensureTable();

    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    const nextValues = {
      scheduledTime: updates.scheduledTime ?? existing.scheduledTime,
      frequency: updates.frequency ?? existing.frequency,
      enabled: updates.enabled ?? existing.enabled,
      notifyOnWake: updates.notifyOnWake ?? existing.notifyOnWake,
      timezone: updates.timezone ?? existing.timezone,
    };

    const nextTrigger = computeNextTrigger(
      nextValues.scheduledTime,
      nextValues.frequency,
      nextValues.enabled,
    );

    await db.query(
      `UPDATE host_wake_schedules
       SET scheduled_time = $2,
           frequency = $3,
           enabled = $4,
           notify_on_wake = $5,
           timezone = $6,
           next_trigger = $7,
           claim_until = NULL,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [
        id,
        nextValues.scheduledTime,
        nextValues.frequency,
        isSqlite ? Number(nextValues.enabled) : nextValues.enabled,
        isSqlite ? Number(nextValues.notifyOnWake) : nextValues.notifyOnWake,
        nextValues.timezone,
        nextTrigger,
      ],
    );

    return this.findById(id);
  }

  static async delete(id: string): Promise<boolean> {
    await this.ensureTable();
    const result = await db.query('DELETE FROM host_wake_schedules WHERE id = $1', [id]);
    return result.rowCount > 0;
  }

  // The incremented revision owns the claim. An edit or a worker recovering
  // an abandoned lease invalidates the previous worker's completion.
  static async claimDueOccurrence(
    schedule: DueSchedule,
    attemptedAt = new Date().toISOString(),
    leaseMs = 60_000,
  ): Promise<boolean> {
    await this.ensureTable();
    const until = new Date(Date.parse(attemptedAt) + leaseMs).toISOString();
    const result = await db.query(
      `UPDATE host_wake_schedules
       SET claim_until = $5, revision = revision + 1
       WHERE id = $1 AND enabled = ${isSqlite ? '1' : 'true'}
         AND next_trigger = $2 AND next_trigger <= $3 AND revision = $4
         AND (claim_until IS NULL OR claim_until <= $3)`,
      [schedule.id, schedule.nextTrigger, attemptedAt, schedule.revision, until],
    );
    return result.rowCount === 1;
  }

  static async completeOccurrence(schedule: DueSchedule, attemptedAt: string): Promise<boolean> {
    const recurring = schedule.frequency !== 'once';
    const nextTrigger = computeNextTrigger(
      schedule.scheduledTime,
      schedule.frequency,
      recurring,
      new Date(attemptedAt),
    );
    const result = await db.query(
      `UPDATE host_wake_schedules
       SET enabled = $2,
           last_triggered = $3,
           next_trigger = $4,
           claim_until = NULL,
           revision = revision + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND enabled = ${isSqlite ? '1' : 'true'}
         AND next_trigger = $5 AND claim_until IS NOT NULL AND revision = $6`,
      [
        schedule.id,
        isSqlite ? Number(recurring) : recurring,
        attemptedAt,
        nextTrigger,
        schedule.nextTrigger,
        schedule.revision + 1,
      ],
    );
    return result.rowCount === 1;
  }
}

export default HostScheduleModel;
