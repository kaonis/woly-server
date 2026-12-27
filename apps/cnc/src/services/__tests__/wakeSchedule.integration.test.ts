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

  function discover(name: string, address: string, node = nodeId) {
    return hosts.onHostDiscovered({
      nodeId: node,
      location: 'Home',
      host: {
        name, mac: address, ip: '192.0.2.1', status: 'asleep',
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
