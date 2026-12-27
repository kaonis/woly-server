import { config } from '../config';
import { Host, DiscoveredHost } from '../types';
import { logger } from '../utils/logger';
import HostDatabase from './hostDatabase';
import * as networkDiscovery from './networkDiscovery';

type NetworkDiscoveryDeps = Pick<
  typeof networkDiscovery,
  'scanNetworkARP' | 'isHostAlive' | 'formatMAC'
>;

export type ScanSyncResult =
  | {
      success: true;
      discoveredHosts: number;
      updatedHosts: number;
      newHosts: number;
      awakeHosts: number;
      hostCount: number;
    }
  | {
      success: false;
      error: string;
      code: 'SCAN_IN_PROGRESS' | 'SCAN_FAILED';
    };

/**
 * Coordinates network scans independently from database CRUD operations.
 */
class ScanOrchestrator {
  private syncInterval?: NodeJS.Timeout;
  private deferredSyncTimeout?: NodeJS.Timeout;
  private scanInProgress = false;
  private lastScanTime: Date | null = null;

  constructor(
    private readonly hostDb: HostDatabase,
    private readonly discovery: NetworkDiscoveryDeps = networkDiscovery
  ) {}

  isScanInProgress(): boolean {
    return this.scanInProgress;
  }

  getLastScanTime(): string | null {
    return this.lastScanTime ? this.lastScanTime.toISOString() : null;
  }

  private sameIpv4Subnet(leftIp: string, rightIp: string): boolean {
    const left = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/.exec(leftIp.trim());
    const right = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/.exec(rightIp.trim());
    if (!left || !right) {
      return false;
    }
    return left[1] === right[1];
  }

  private async refreshReservedHosts(): Promise<number> {
    let updated = 0;
    for (const { mac, ip } of config.network.reservedHosts ?? []) {
      const host = await this.hostDb.getHostByMAC(mac);
      // A secondary MAC or a different saved IP cannot confirm this reservation.
      if (!host || host.mac !== mac || host.ip !== ip) continue;

      const replied = await this.discovery.isHostAlive(ip).catch(() => false);
      if (replied) {
        if (this.hostDb.recordReservedHostReply(host)) updated++;
      } else {
        // Preserve the last sighting. The agent applies its normal stale threshold
        // before reporting, so one missed ping cannot put a fresh host to sleep.
        const current = await this.hostDb.getHost(host.name);
        if (current?.mac === mac && current.ip === ip) this.hostDb.emit('host-updated', current);
      }
    }
    return updated;
  }

  async syncWithNetwork(): Promise<ScanSyncResult> {
    if (this.scanInProgress) {
      logger.info('Scan already in progress, skipping...');
      return {
        success: false,
        error: 'Scan already in progress',
        code: 'SCAN_IN_PROGRESS',
      };
    }

    this.scanInProgress = true;

    try {
      logger.info('Starting network scan...');
      const discoveredHosts = await this.discovery.scanNetworkARP();

      if (discoveredHosts.length === 0) {
        const updated = await this.refreshReservedHosts();
        logger.info('Empty ARP scan', { reservedHostsUpdated: updated });
        const allHosts = await this.hostDb.getAllHosts();
        this.hostDb.emit('scan-complete', allHosts.length);
        return {
          success: true,
          discoveredHosts: 0,
          updatedHosts: updated,
          newHosts: 0,
          awakeHosts: updated,
          hostCount: allHosts.length,
        };
      }

      logger.info(`Discovered ${discoveredHosts.length} hosts on network`);

      let newHostCount = 0;
      let updatedHostCount = 0;
      let awakeCount = 0;

      const pingConcurrency = config.network.pingConcurrency;
      const hostsWithPingResults: Array<{
        host: DiscoveredHost;
        pingResponsive: number | null;
        status: Host['status'];
      }> = [];

      for (let i = 0; i < discoveredHosts.length; i += pingConcurrency) {
        const batch = discoveredHosts.slice(i, i + pingConcurrency);

        const batchResults = await Promise.all(
          batch.map(async (host) => {
            let isAlive: boolean;
            let pingResponsive: number | null = null;

            if (config.network.usePingValidation) {
              const pingResult = await this.discovery.isHostAlive(host.ip);
              pingResponsive = pingResult ? 1 : 0;
              isAlive = pingResult;
              if (!isAlive) {
                logger.debug(
                  `Host ${host.ip} found via ARP but did not respond to ping - marking as asleep`
                );
              }
            } else {
              isAlive = true;
            }

            const status: Host['status'] = isAlive ? 'awake' : 'asleep';

            return { host, pingResponsive, status };
          })
        );

        hostsWithPingResults.push(...batchResults);
      }

      for (const { host, pingResponsive, status } of hostsWithPingResults) {
        const formattedMac = this.discovery.formatMAC(host.mac);

        if (status === 'awake') {
          awakeCount++;
        }

        try {
          await this.hostDb.updateHostSeen(formattedMac, status, pingResponsive);
          updatedHostCount++;

          const hostByMac = await this.hostDb.getHostByMAC(formattedMac);
          if (hostByMac) {
            this.hostDb.emit('host-updated', hostByMac);
          }
        } catch {
          try {
            const hostName = host.hostname ?? `device-${host.ip.replace(/\./g, '-')}`;
            const existingHosts = await this.hostDb.getAllHosts();
            const duplicateCandidate = existingHosts.find((existing) => {
              if (existing.name.trim().toLowerCase() !== hostName.trim().toLowerCase()) {
                return false;
              }
              if (!this.sameIpv4Subnet(existing.ip, host.ip)) {
                return false;
              }
              if (existing.mac === formattedMac) {
                return false;
              }
              return !(existing.secondaryMacs ?? []).includes(formattedMac);
            });

            if (duplicateCandidate) {
              logger.info('Potential duplicate host discovered; merge suggestion available', {
                incomingName: hostName,
                incomingMac: formattedMac,
                incomingIp: host.ip,
                candidateName: duplicateCandidate.name,
                candidateMac: duplicateCandidate.mac,
                candidateIp: duplicateCandidate.ip,
              });
            }

            await this.hostDb.addHost(hostName, formattedMac, host.ip, undefined, {
              emitLifecycleEvent: false,
            });
            await this.hostDb.updateHostStatus(hostName, status);
            await this.hostDb.updateHostSeen(formattedMac, status, pingResponsive);
            newHostCount++;

            const newHost = await this.hostDb.getHost(hostName);
            if (newHost) {
              this.hostDb.emit('host-discovered', newHost);
            }
          } catch (addErr) {
            logger.debug(`Could not add discovered host ${formattedMac}:`, {
              error: (addErr as Error).message,
            });
          }
        }
      }

      logger.info(
        `Network sync complete: ${updatedHostCount} updated, ${newHostCount} new hosts, ${awakeCount} awake`
      );

      const allHosts = await this.hostDb.getAllHosts();
      this.hostDb.emit('scan-complete', allHosts.length);
      return {
        success: true,
        discoveredHosts: discoveredHosts.length,
        updatedHosts: updatedHostCount,
        newHosts: newHostCount,
        awakeHosts: awakeCount,
        hostCount: allHosts.length,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.error(`Network sync error: ${message}`);
      return {
        success: false,
        error: message,
        code: 'SCAN_FAILED',
      };
    } finally {
      this.scanInProgress = false;
      this.lastScanTime = new Date();
    }
  }

  startPeriodicSync(intervalMs: number = 5 * 60 * 1000, immediateSync: boolean = false): void {
    logger.info(`Starting periodic network sync every ${intervalMs / 1000}s`);

    if (immediateSync) {
      void this.syncWithNetwork().then((result) => {
        if (!result.success && result.code !== 'SCAN_IN_PROGRESS') {
          logger.warn('Initial network sync failed', { error: result.error });
        }
      });
    } else {
      logger.info(
        `Deferring initial network scan to background (${config.network.scanDelay / 1000} seconds)`
      );
      this.deferredSyncTimeout = setTimeout(() => {
        logger.info('Running deferred initial network scan...');
        void this.syncWithNetwork().then((result) => {
          if (!result.success && result.code !== 'SCAN_IN_PROGRESS') {
            logger.warn('Deferred initial network sync failed', { error: result.error });
          }
        });
      }, config.network.scanDelay);
    }

    this.syncInterval = setInterval(() => {
      void this.syncWithNetwork().then((result) => {
        if (!result.success && result.code !== 'SCAN_IN_PROGRESS') {
          logger.warn('Periodic network sync failed', { error: result.error });
        }
      });
    }, intervalMs);
  }

  stopPeriodicSync(): void {
    if (this.deferredSyncTimeout) {
      clearTimeout(this.deferredSyncTimeout);
      this.deferredSyncTimeout = undefined;
    }
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = undefined;
      logger.info('Stopped periodic network sync');
    }
  }
}

export default ScanOrchestrator;
