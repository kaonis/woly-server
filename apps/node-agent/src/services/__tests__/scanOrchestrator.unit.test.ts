import { config } from '../../config';
import HostDatabase from '../hostDatabase';
import * as networkDiscovery from '../networkDiscovery';
import ScanOrchestrator from '../scanOrchestrator';
import { logger } from '../../utils/logger';

jest.mock('../networkDiscovery');
jest.mock('../../utils/logger');
jest.mock('../../config', () => ({
  config: {
    server: {
      env: 'test',
    },
    network: {
      scanInterval: 300000,
      scanDelay: 5000,
      pingTimeout: 2000,
      pingConcurrency: 10,
      usePingValidation: false,
    },
    logging: {
      level: 'info',
    },
  },
}));

describe('ScanOrchestrator', () => {
  let db: HostDatabase;
  let scanOrchestrator: ScanOrchestrator;

  beforeEach(async () => {
    jest.clearAllMocks();
    config.network.reservedHosts = [];
    db = new HostDatabase(':memory:');
    await db.initialize();
    scanOrchestrator = new ScanOrchestrator(db);
    (networkDiscovery.formatMAC as jest.Mock).mockImplementation((mac: string) =>
      mac.toUpperCase().replace(/-/g, ':')
    );
  });

  afterEach(async () => {
    scanOrchestrator.stopPeriodicSync();
    await db.close();
  });

  it('tracks scan state and updates last scan timestamp', async () => {
    let resolveScan: ((hosts: unknown[]) => void) | undefined;
    (networkDiscovery.scanNetworkARP as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveScan = resolve;
        })
    );

    const scanPromise = scanOrchestrator.syncWithNetwork();
    expect(scanOrchestrator.isScanInProgress()).toBe(true);

    resolveScan?.([]);
    const result = await scanPromise;

    expect(scanOrchestrator.isScanInProgress()).toBe(false);
    expect(scanOrchestrator.getLastScanTime()).not.toBeNull();
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.discoveredHosts).toBe(0);
    }
  });

  describe('reserved host fallback', () => {
    const target = { mac: '02:00:00:00:00:01', ip: '192.0.2.10' };
    const other = { mac: '02:00:00:00:00:02', ip: '192.0.2.11' };
    const alias = '02:00:00:00:00:03';

    beforeEach(async () => {
      await db.addHost('target', target.mac, target.ip, { secondaryMacs: [alias] });
      await db.addHost('other', other.mac, other.ip);
      jest.mocked(networkDiscovery.scanNetworkARP).mockResolvedValue([]);
      jest.mocked(networkDiscovery.isHostAlive).mockResolvedValue(true);
    });

    it('never pings arbitrary records, secondary MACs or mismatched pairs', async () => {
      await scanOrchestrator.syncWithNetwork();
      config.network.reservedHosts = [
        { mac: alias, ip: target.ip },
        { mac: target.mac, ip: other.ip },
        { mac: '02:00:00:00:00:04', ip: '192.0.2.12' },
      ];
      await scanOrchestrator.syncWithNetwork();
      expect(networkDiscovery.isHostAlive).not.toHaveBeenCalled();
      expect(await db.getAllHosts()).toHaveLength(2);
    });

    it('only refreshes the matching record and emits the existing sync events', async () => {
      config.network.reservedHosts = [target];
      const untouched = await db.getHost('other');
      const updated = jest.fn();
      const completed = jest.fn();
      db.on('host-updated', updated);
      db.on('scan-complete', completed);
      const result = await scanOrchestrator.syncWithNetwork();
      expect(networkDiscovery.isHostAlive).toHaveBeenCalledTimes(1);
      expect(networkDiscovery.isHostAlive).toHaveBeenCalledWith(target.ip);
      expect(result).toEqual({
        success: true, hostCount: 2, discoveredHosts: 0, updatedHosts: 1, awakeHosts: 1, newHosts: 0,
      });
      const saved = await db.getHost('target');
      expect(saved).toMatchObject({
        ...target, lastSeen: expect.any(String), status: 'awake', pingResponsive: 1, discovered: 1,
        secondaryMacs: [alias],
      });
      expect(await db.getHost('other')).toEqual(untouched);
      expect(updated).toHaveBeenCalledTimes(1);
      expect(updated).toHaveBeenCalledWith(saved, { syncLastSeen: true });
      expect(completed).toHaveBeenCalledWith(2);
    });

    it('does not refresh sightings or change status for false or rejected pings', async () => {
      config.network.reservedHosts = [target, other];
      await db.updateHostSeen(target.mac, 'awake', 1);
      const before = await db.getAllHosts();
      jest.mocked(networkDiscovery.isHostAlive).mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce(false);
      const updated = jest.fn();
      db.on('host-updated', updated);
      expect(await scanOrchestrator.syncWithNetwork()).toMatchObject({
        success: true, updatedHosts: 0, awakeHosts: 0,
      });
      expect(networkDiscovery.isHostAlive).toHaveBeenCalledTimes(2);
      expect(await db.getAllHosts()).toEqual(before);
      expect(updated).toHaveBeenCalledTimes(2);
      for (const host of before) expect(updated).toHaveBeenCalledWith(host);
    });

    it('discards a reply when the record changed during the ping', async () => {
      config.network.reservedHosts = [target];
      jest.mocked(networkDiscovery.isHostAlive).mockImplementationOnce(async () => {
        await db.updateHost('target', { ip: '192.0.2.12' });
        return true;
      });
      expect(await scanOrchestrator.syncWithNetwork()).toMatchObject({ updatedHosts: 0 });
      expect(await db.getHost('target')).toMatchObject({ ip: '192.0.2.12', status: 'asleep' });
    });

    it('does not run the fallback on nonempty ARP scans', async () => {
      config.network.reservedHosts = [target];
      jest.mocked(networkDiscovery.scanNetworkARP).mockResolvedValue([{ ...other, hostname: 'other' }]);
      await scanOrchestrator.syncWithNetwork();
      expect(networkDiscovery.isHostAlive).not.toHaveBeenCalledWith(target.ip);
      expect((await db.getHost('target'))?.status).toBe('asleep');
    });
  });

  it('skips concurrent scans', async () => {
    let resolveScan: ((hosts: unknown[]) => void) | undefined;
    (networkDiscovery.scanNetworkARP as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveScan = resolve;
        })
    );

    const firstScan = scanOrchestrator.syncWithNetwork();
    const secondResult = await scanOrchestrator.syncWithNetwork();
    resolveScan?.([]);
    await firstScan;

    expect(networkDiscovery.scanNetworkARP).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith('Scan already in progress, skipping...');
    expect(secondResult.success).toBe(false);
    if (!secondResult.success) {
      expect(secondResult.code).toBe('SCAN_IN_PROGRESS');
    }
  });

  it('runs and cancels periodic scans', () => {
    jest.useFakeTimers();
    (networkDiscovery.scanNetworkARP as jest.Mock).mockResolvedValue([]);

    scanOrchestrator.startPeriodicSync(10000, false);
    jest.advanceTimersByTime(5000);
    expect(networkDiscovery.scanNetworkARP).toHaveBeenCalledTimes(1);

    scanOrchestrator.stopPeriodicSync();
    jest.advanceTimersByTime(20000);
    expect(networkDiscovery.scanNetworkARP).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('returns failed scan result when discovery throws', async () => {
    (networkDiscovery.scanNetworkARP as jest.Mock).mockRejectedValue(new Error('arp failed'));

    const result = await scanOrchestrator.syncWithNetwork();

    expect(result).toEqual({
      success: false,
      error: 'arp failed',
      code: 'SCAN_FAILED',
    });
  });
});
