import { EventEmitter } from 'events';
import db from '../../database/connection';
import HostScheduleModel from '../../models/HostSchedule';
import logger from '../../utils/logger';
import { CommandRouter } from '../commandRouter';
import { HostAggregator } from '../hostAggregator';
import type { NodeManager } from '../nodeManager';
import { processDueWakeSchedules } from '../wakeScheduleWorker';

const nodeId = 'node-1';
const mac = '00:11:22:33:44:55';
const replacement = '00:11:22:33:44:66';
const input = {
  nodeId,
  hostFqn: 'PC@Home-node-1',
  hostName: 'PC',
  hostMac: mac,
  scheduledTime: '2026-03-10T09:00:00.000Z',
  frequency: 'once' as const,
  enabled: true,
  notifyOnWake: true,
  timezone: 'UTC',
};

describe('scheduled wakes with SQLite and mocked command dispatch', () => {
  let hosts: HostAggregator;
  let commandRouter: CommandRouter;
  const dispatch = jest.fn().mockResolvedValue({ success: true, commandId: 'wake-1' });

  function discover(name: string, address: string, node = nodeId, secondaryMacs: string[] = []) {
    return hosts.onHostDiscovered({
      nodeId: node,
      location: 'Home',
      host: {
        name, mac: address, secondaryMacs, ip: '192.0.2.1', status: 'asleep',
        lastSeen: null, discovered: 1, pingResponsive: 1,
      },
    });
  }

  beforeAll(async () => {
    await HostScheduleModel.ensureTable();
    await db.query("INSERT INTO nodes (id, name, location) VALUES ('node-1','A','Home'),('node-2','B','Home')");
  });

  beforeEach(async () => {
    jest.useFakeTimers({ now: Date.parse('2026-03-10T08:00:00Z') });
    await db.query('DELETE FROM host_wake_schedules');
    await db.query('DELETE FROM aggregated_hosts');
    hosts = new HostAggregator();
    commandRouter = new CommandRouter(new EventEmitter() as NodeManager, hosts);
    dispatch.mockClear();
    jest.spyOn(commandRouter as unknown as { executeCommand: typeof dispatch }, 'executeCommand')
      .mockImplementation(dispatch);
    await discover('PC', mac);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { renamed: false, reused: false, legacy: false },
    { renamed: true, reused: false, legacy: false },
    { renamed: true, reused: true, legacy: false },
    { renamed: true, reused: true, legacy: true },
  ])('binds to node and MAC ($renamed, $reused, $legacy)', async ({ renamed, reused, legacy }) => {
    const schedule = await HostScheduleModel.create({ ...input, nodeId: legacy ? undefined : nodeId });
    await discover('PC', mac, 'node-2');
    if (renamed) await discover('PC-NEW', mac);
    if (reused) await discover('PC', replacement);
    const hostName = renamed ? 'PC-NEW' : 'PC';
    const currentFqn = `${hostName}@Home-node-1`;
    expect(await HostScheduleModel.findById(schedule.id)).toMatchObject({ hostFqn: currentFqn, hostName });
    expect(await HostScheduleModel.listByHostFqn(currentFqn, mac)).toHaveLength(1);
    if (reused) expect(await HostScheduleModel.listByHostFqn(input.hostFqn, replacement)).toEqual([]);

    jest.setSystemTime(new Date(input.scheduledTime));
    await processDueWakeSchedules({ commandRouter });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(nodeId, expect.objectContaining({
      type: 'wake', data: expect.objectContaining({ hostName, mac }),
    }), expect.anything());
  });

  it('follows a renamed host when its original primary MAC becomes a secondary MAC', async () => {
    const promoted = '00:11:22:33:44:77';
    await discover('PC', mac, nodeId, [promoted]);
    const schedule = await HostScheduleModel.create(input);
    await discover('PC-NEW', promoted, nodeId, [mac]);
    await discover('PC', replacement);
    await discover('PC', mac, 'node-2');

    expect(await HostScheduleModel.findById(schedule.id)).toMatchObject({
      hostFqn: 'PC-NEW@Home-node-1', hostMac: mac,
    });
    expect(await HostScheduleModel.listByHostFqn('PC-NEW@Home-node-1', promoted)).toHaveLength(1);
    jest.setSystemTime(new Date(input.scheduledTime));
    await processDueWakeSchedules({ commandRouter });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(nodeId, expect.objectContaining({
      type: 'wake', data: expect.objectContaining({ hostName: 'PC-NEW', mac: promoted }),
    }), expect.anything());
  });

  it('refuses to dispatch when two hosts on the same node claim the saved MAC', async () => {
    await HostScheduleModel.create(input);
    await discover('Other', replacement, nodeId, [mac]);
    jest.setSystemTime(new Date(input.scheduledTime));
    await processDueWakeSchedules({ commandRouter });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('skips B deleted and C moved to 2039 while dispatching A', async () => {
    const a = await HostScheduleModel.create(input);
    const b = await HostScheduleModel.create({ ...input, scheduledTime: '2026-03-10T09:01:00.000Z' });
    const c = await HostScheduleModel.create({ ...input, scheduledTime: '2026-03-10T09:02:00.000Z' });
    jest.setSystemTime(new Date('2026-03-10T09:03:00Z'));
    const future = '2039-01-01T10:00:00.000Z';
    dispatch.mockImplementationOnce(async () => {
      await HostScheduleModel.delete(b.id);
      await HostScheduleModel.update(c.id, { scheduledTime: future });
      return { success: true };
    });

    expect(await processDueWakeSchedules({ commandRouter })).toBe(1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][2].correlationId).toContain(a.id);
    expect(await HostScheduleModel.findById(a.id)).toMatchObject({ enabled: false });
    expect(await HostScheduleModel.findById(b.id)).toBeNull();
    expect(await HostScheduleModel.findById(c.id)).toMatchObject({ enabled: true, nextTrigger: future });
  });

  it('does not overwrite a new occurrence edited during its own dispatch', async () => {
    const a = await HostScheduleModel.create(input);
    jest.setSystemTime(new Date(input.scheduledTime));
    const future = '2039-01-01T10:00:00.000Z';
    dispatch.mockImplementationOnce(async () => {
      await HostScheduleModel.update(a.id, { scheduledTime: future });
      return { success: true };
    });

    await processDueWakeSchedules({ commandRouter });
    expect(await HostScheduleModel.findById(a.id)).toMatchObject({ enabled: true, nextTrigger: future });
  });

  it('rejects a stale revision even when the trigger is identical and the clock has not ticked', async () => {
    const a = await HostScheduleModel.create(input);
    const [stale] = await HostScheduleModel.listDue(1, input.scheduledTime);
    await HostScheduleModel.update(a.id, { notifyOnWake: false });
    jest.setSystemTime(new Date(input.scheduledTime));
    expect(await HostScheduleModel.claimDueOccurrence(stale)).toBe(false);
    expect(await processDueWakeSchedules({ commandRouter })).toBe(1);
  });

  it('recovers abandoned claims and rejects a late completion from the old worker', async () => {
    await HostScheduleModel.create(input);
    jest.setSystemTime(new Date(input.scheduledTime));
    const [first] = await HostScheduleModel.listDue();
    expect(await HostScheduleModel.claimDueOccurrence(first)).toBe(true);
    expect(await HostScheduleModel.listDue()).toHaveLength(0);
    jest.advanceTimersByTime(60_001);
    const [second] = await HostScheduleModel.listDue();
    expect(await HostScheduleModel.claimDueOccurrence(second)).toBe(true);
    expect(await HostScheduleModel.completeOccurrence(first, input.scheduledTime)).toBe(false);
    expect(await HostScheduleModel.completeOccurrence(second, new Date().toISOString())).toBe(true);
  });

  it('allows only one worker to claim the occurrence', async () => {
    await HostScheduleModel.create(input);
    jest.setSystemTime(new Date(input.scheduledTime));
    const results = await Promise.all([
      processDueWakeSchedules({ commandRouter }),
      processDueWakeSchedules({ commandRouter }),
    ]);
    expect(results.sort()).toEqual([0, 1]);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('surfaces an unresolved original target and never dispatches to a replacement', async () => {
    await HostScheduleModel.create(input);
    await discover('PC', replacement);
    await discover('PC', mac, 'node-2');
    const warn = jest.spyOn(logger, 'warn');
    jest.setSystemTime(new Date(input.scheduledTime));
    await processDueWakeSchedules({ commandRouter });
    expect(dispatch).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('Wake schedule execution failed', expect.objectContaining({
      error: expect.stringContaining('target missing or ambiguous'),
    }));
  });

  it('checks identity again if a name is reused during routing', async () => {
    await discover('PC', replacement);
    await expect(commandRouter.routeWakeCommand(input.hostFqn, {
      expectedTarget: { nodeId, mac },
    })).rejects.toThrow('Scheduled wake target changed');
    expect(dispatch).not.toHaveBeenCalled();
  });
});
