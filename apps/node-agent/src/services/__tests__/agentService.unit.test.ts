import { EventEmitter } from 'events';
import { AgentService } from '../agentService';
import { cncClient } from '../cncClient';
import { runtimeTelemetry } from '../runtimeTelemetry';
import { Host } from '../../types';
import { validateAgentConfig } from '../../config/agent';
import * as wakeOnLan from 'wake_on_lan';
import * as networkDiscovery from '../networkDiscovery';
import * as hostPowerControl from '../hostPowerControl';

type MockCncClient = {
  send: jest.Mock;
  isConnected: jest.Mock;
  connect: jest.Mock;
  disconnect: jest.Mock;
} & EventEmitter;

jest.mock('../cncClient', () => ({
  cncClient: Object.assign(new EventEmitter(), {
    send: jest.fn(),
    isConnected: jest.fn(() => true),
    connect: jest.fn(),
    disconnect: jest.fn(),
  }),
}));

jest.mock('../../config/agent', () => ({
  agentConfig: {
    nodeId: 'node-1',
    location: 'lab',
    cncUrl: 'ws://localhost:8080',
    authToken: 'token',
    reconnectInterval: 1000,
    maxReconnectAttempts: 3,
    hostUpdateDebounceMs: 50,
    maxBufferedHostEvents: 10,
    hostEventFlushBatchSize: 3,
    initialSyncChunkSize: 2,
    hostStaleAfterMs: 60_000,
  },
  validateAgentConfig: jest.fn(),
}));

jest.mock('wake_on_lan', () => ({
  wake: jest.fn(),
}));

jest.mock('../networkDiscovery', () => ({
  isHostAlive: jest.fn(),
  scanHostOpenPorts: jest.fn(),
}));

jest.mock('../hostPowerControl', () => ({
  executeHostPowerAction: jest.fn(),
}));

describe('AgentService command handlers', () => {
  let service: AgentService;
  let mockCncClient: MockCncClient;
  let hostDbMock: {
    getAllHosts: jest.Mock;
    getHost: jest.Mock;
    getHostByMAC: jest.Mock;
    updateHostSeen: jest.Mock;
    updateHostStatus: jest.Mock;
    updateHost: jest.Mock;
    deleteHost: jest.Mock;
  };
  let scanOrchestratorMock: {
    syncWithNetwork: jest.Mock;
  };

  const sampleHost: Host = {
    name: 'PHANTOM-MBP',
    mac: 'AA:BB:CC:DD:EE:FF',
    ip: '192.168.1.100',
    wolPort: 9,
    status: 'awake',
    lastSeen: null,
    discovered: 1,
    pingResponsive: 1,
  };

  const flushAsyncTasks = async (): Promise<void> => {
    await Promise.resolve();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await Promise.resolve();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    runtimeTelemetry.reset(0);
    mockCncClient = (cncClient as unknown) as MockCncClient;
    mockCncClient.removeAllListeners();
    mockCncClient.isConnected.mockReturnValue(true);
    service = new AgentService();
    hostDbMock = {
      getAllHosts: jest.fn().mockResolvedValue([sampleHost]),
      getHost: jest.fn(),
      getHostByMAC: jest.fn(),
      updateHostSeen: jest.fn().mockResolvedValue(undefined),
      updateHostStatus: jest.fn().mockResolvedValue(undefined),
      updateHost: jest.fn().mockResolvedValue(undefined),
      deleteHost: jest.fn().mockResolvedValue(undefined),
    };
    scanOrchestratorMock = {
      syncWithNetwork: jest.fn().mockResolvedValue({
        success: true,
        updated: 0,
        created: 0,
        awake: 0,
        hostCount: 0,
      }),
    };
    ((service as unknown) as { hostDb: unknown }).hostDb = hostDbMock;
    ((service as unknown) as { scanOrchestrator: unknown }).scanOrchestrator = scanOrchestratorMock;
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(
      (_mac: string, _opts: unknown, callback: (error: Error | null) => void) => callback(null)
    );
    ((networkDiscovery.isHostAlive as unknown) as jest.Mock).mockResolvedValue(true);
    ((networkDiscovery.scanHostOpenPorts as unknown) as jest.Mock).mockResolvedValue([]);
    ((hostPowerControl.executeHostPowerAction as unknown) as jest.Mock).mockResolvedValue({
      message: 'Remote sleep command executed for PHANTOM-MBP',
    });
  });

  it('starts and stops agent service lifecycle', async () => {
    await service.start();

    expect(validateAgentConfig).toHaveBeenCalledTimes(1);
    expect(mockCncClient.connect).toHaveBeenCalledTimes(1);
    expect(service.isActive()).toBe(true);

    service.stop();
    expect(mockCncClient.disconnect).toHaveBeenCalledTimes(1);
    expect(service.isActive()).toBe(false);
  });

  it('does not reconnect when already running', async () => {
    await service.start();
    await service.start();

    expect(mockCncClient.connect).toHaveBeenCalledTimes(1);
  });

  it('throws on start when config validation fails', async () => {
    ((validateAgentConfig as unknown) as jest.Mock).mockImplementationOnce(() => {
      throw new Error('bad config');
    });

    await expect(service.start()).rejects.toThrow('bad config');
    expect(mockCncClient.connect).not.toHaveBeenCalled();
  });

  it('does nothing on stop when service is not running', () => {
    service.stop();
    expect(mockCncClient.disconnect).not.toHaveBeenCalled();
  });

  it('handles successful wake command', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost);

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-ok',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    expect(wakeOnLan.wake).toHaveBeenCalledWith(sampleHost.mac, { port: 9 }, expect.any(Function));
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-ok',
          success: true,
          message: `Wake-on-LAN packet sent to ${sampleHost.name} (${sampleHost.mac})`,
        }),
      })
    );
    const snapshot = runtimeTelemetry.snapshot();
    expect(snapshot.commands.byType.wake.total).toBe(1);
    expect(snapshot.commands.byType.wake.success).toBe(1);
    expect(snapshot.commands.byType.wake.failed).toBe(0);
  });

  it('keeps the queued MAC when another host has taken the name', async () => {
    hostDbMock.getHost.mockResolvedValueOnce({ ...sampleHost, mac: '00:11:22:33:44:55', wolPort: 7 });
    hostDbMock.getHostByMAC.mockResolvedValueOnce({ ...sampleHost, name: 'renamed' });

    await (service as unknown as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-reused-name',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    expect(wakeOnLan.wake).toHaveBeenCalledTimes(1);
    expect(wakeOnLan.wake).toHaveBeenCalledWith(sampleHost.mac, { port: 9 }, expect.any(Function));
  });

  it('verifies the commanded MAC when another awake host has taken the queued name', async () => {
    hostDbMock.getHost.mockResolvedValue({
      ...sampleHost,
      mac: '00:11:22:33:44:55',
      ip: '192.168.1.101',
    });
    hostDbMock.getHostByMAC.mockResolvedValue({ ...sampleHost, name: 'renamed', status: 'asleep' });

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-verify-reused-name',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        verify: { timeoutMs: 1_000, pollIntervalMs: 500 },
      },
    });
    await flushAsyncTasks();

    expect(networkDiscovery.isHostAlive).toHaveBeenCalledTimes(1);
    expect(networkDiscovery.isHostAlive).toHaveBeenCalledWith(sampleHost.ip);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-verify-reused-name',
          wakeVerification: expect.objectContaining({ status: 'confirmed', source: 'ping' }),
        }),
      })
    );
  });

  it('honors explicit wolPort on wake command payload', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost);

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-custom-port',
      data: { hostName: sampleHost.name, mac: sampleHost.mac, wolPort: 7 },
    });

    expect(wakeOnLan.wake).toHaveBeenCalledWith(sampleHost.mac, { port: 7 }, expect.any(Function));
  });

  it('sends failure result for wake when wake-on-lan fails', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(undefined);
    hostDbMock.getHostByMAC.mockResolvedValueOnce(undefined);
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(
      (_mac: string, _opts: unknown, callback: (error: Error | null) => void) =>
        callback(new Error('WOL send failed'))
    );

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-missing',
      data: { hostName: 'UNKNOWN', mac: 'INVALID-MAC' },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-missing',
          success: false,
          error: 'WOL send failed',
        }),
      })
    );
  });

  it('sends failure result for wake when wake-on-lan fails for known host', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost);
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(
      (_mac: string, _opts: unknown, callback: (error: Error | null) => void) =>
        callback(new Error('WOL send failed'))
    );

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-error',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-error',
          success: false,
          error: 'WOL send failed',
        }),
      })
    );
  });

  it('falls back to command MAC when hostname lookup fails', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(undefined);
    hostDbMock.getHostByMAC.mockResolvedValueOnce(sampleHost);

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-fallback-mac',
      data: { hostName: 'STALE-NAME', mac: sampleHost.mac },
    });

    expect(hostDbMock.getHost).toHaveBeenCalledWith('STALE-NAME');
    expect(hostDbMock.getHostByMAC).toHaveBeenCalledWith(sampleHost.mac);
    expect(wakeOnLan.wake).toHaveBeenCalledWith(sampleHost.mac, { port: 9 }, expect.any(Function));
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-fallback-mac',
          success: true,
          message: `Wake-on-LAN packet sent to ${sampleHost.name} (${sampleHost.mac})`,
        }),
      })
    );
  });

  it('guards duplicate command delivery and replays cached result without re-executing', async () => {
    hostDbMock.getHost.mockResolvedValue(sampleHost);

    const handleWake = ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand.bind(service);

    await handleWake({
      type: 'wake',
      commandId: 'cmd-wake-duplicate',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    await handleWake({
      type: 'wake',
      commandId: 'cmd-wake-duplicate',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    expect(wakeOnLan.wake).toHaveBeenCalledTimes(1);
    expect(mockCncClient.send).toHaveBeenCalledTimes(2);
    const snapshot = runtimeTelemetry.snapshot();
    expect(snapshot.commands.byType.wake.total).toBe(1);
    expect(snapshot.commands.byType.wake.success).toBe(1);
  });

  it('emits websocket command-result when tunnel dispatch overlaps an in-flight duplicate', async () => {
    jest.useFakeTimers();
    hostDbMock.getHost.mockResolvedValue(sampleHost);
    ((service as unknown) as { isRunning: boolean }).isRunning = true;
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(
      (_mac: string, _opts: unknown, callback: (error: Error | null) => void) => {
        setTimeout(() => callback(null), 50);
      }
    );

    const command = {
      type: 'wake' as const,
      commandId: 'cmd-wake-tunnel-overlap',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    };

    mockCncClient.send.mockClear();

    const tunnelPromise = service.dispatchTunnelCommand(command);
    await Promise.resolve();

    // Simulate websocket fallback delivering the same command while tunnel execution is still running.
    await ((service as unknown) as {
      handleWakeCommand: (payload: typeof command) => Promise<void>;
    }).handleWakeCommand(command);

    await jest.advanceTimersByTimeAsync(60);
    const tunnelResult = await tunnelPromise;

    expect(tunnelResult.success).toBe(true);
    expect(mockCncClient.send).toHaveBeenCalledTimes(1);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: command.commandId,
          success: true,
        }),
      })
    );
  });

  it('applies bounded wake retries and fails deterministically after max attempts', async () => {
    jest.useFakeTimers();
    hostDbMock.getHost.mockResolvedValue(sampleHost);
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(
      (_mac: string, _opts: unknown, callback: (error: Error | null) => void) => callback(new Error('wol transient'))
    );

    const handleWakePromise = ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-retry-fail',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    await jest.runAllTimersAsync();
    await handleWakePromise;

    expect(wakeOnLan.wake).toHaveBeenCalledTimes(2);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-retry-fail',
          success: false,
          error: 'wol transient',
        }),
      })
    );
  });

  it('marks wake command as timed out after bounded timeout retries', async () => {
    jest.useFakeTimers();
    hostDbMock.getHost.mockResolvedValue(sampleHost);
    ((wakeOnLan.wake as unknown) as jest.Mock).mockImplementation(() => undefined);

    const handleWakePromise = ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-timeout',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    await jest.advanceTimersByTimeAsync(16_000);
    await handleWakePromise;

    expect(wakeOnLan.wake).toHaveBeenCalledTimes(2);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-timeout',
          success: false,
          error: expect.stringContaining('timed out'),
        }),
      })
    );
  });

  it('buffers command results while disconnected and flushes them on reconnect', async () => {
    await service.start();
    hostDbMock.getAllHosts.mockResolvedValue([]);
    hostDbMock.getHost.mockResolvedValue(sampleHost);
    mockCncClient.isConnected.mockReturnValue(false);

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-buffered',
      data: { hostName: sampleHost.name, mac: sampleHost.mac },
    });

    expect(mockCncClient.send).not.toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({ commandId: 'cmd-wake-buffered' }),
      })
    );

    mockCncClient.send.mockClear();
    mockCncClient.isConnected.mockReturnValue(true);
    mockCncClient.emit('connected');
    await flushAsyncTasks();

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-buffered',
          success: true,
        }),
      })
    );
  });

  it('returns missing-db error for commands that require host database', async () => {
    ((service as unknown) as { hostDb: unknown }).hostDb = null;

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-no-db',
      data: { hostName: 'PHANTOM-MBP', mac: 'AA:BB:CC:DD:EE:FF' },
    });

    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-scan-no-db',
      data: { immediate: true },
    });

    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-no-db',
      data: { name: 'PHANTOM-MBP' },
    });

    await ((service as unknown) as {
      handleDeleteHostCommand: (command: unknown) => Promise<void>;
    }).handleDeleteHostCommand({
      type: 'delete-host',
      commandId: 'cmd-delete-no-db',
      data: { name: 'PHANTOM-MBP' },
    });

    expect(mockCncClient.send).toHaveBeenCalledTimes(4);
    expect(mockCncClient.send).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          commandId: 'cmd-wake-no-db',
          success: false,
          error: 'Host database not initialized',
        }),
      })
    );
    expect(mockCncClient.send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          commandId: 'cmd-scan-no-db',
          success: false,
          error: 'Host database not initialized',
        }),
      })
    );
    expect(mockCncClient.send).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        data: expect.objectContaining({
          commandId: 'cmd-update-no-db',
          success: false,
          error: 'Host database not initialized',
        }),
      })
    );
    expect(mockCncClient.send).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        data: expect.objectContaining({
          commandId: 'cmd-delete-no-db',
          success: false,
          error: 'Host database not initialized',
        }),
      })
    );
    const snapshot = runtimeTelemetry.snapshot();
    expect(snapshot.commands.byType.wake.failed).toBe(1);
    expect(snapshot.commands.byType.scan.failed).toBe(1);
    expect(snapshot.commands.byType['update-host'].failed).toBe(1);
    expect(snapshot.commands.byType['delete-host'].failed).toBe(1);
  });

  it('runs scan immediately when immediate=true', async () => {
    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-immediate',
      data: { immediate: true },
    });

    expect(scanOrchestratorMock.syncWithNetwork).toHaveBeenCalledTimes(1);
    expect(hostDbMock.getAllHosts).toHaveBeenCalledTimes(1);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-immediate',
          success: true,
          message: 'Scan completed, found 1 hosts',
        }),
      })
    );
  });

  it('schedules background scan when immediate=false', async () => {
    jest.useFakeTimers();

    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-background',
      data: { immediate: false },
    });

    expect(scanOrchestratorMock.syncWithNetwork).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-background',
          success: true,
          message: 'Background scan scheduled',
        }),
      })
    );

    jest.runOnlyPendingTimers();
    await Promise.resolve();
    expect(scanOrchestratorMock.syncWithNetwork).toHaveBeenCalledTimes(1);
  });

  it('sends scan failure when immediate scan fails', async () => {
    scanOrchestratorMock.syncWithNetwork.mockResolvedValueOnce({
      success: false,
      code: 'SCAN_FAILED',
      error: 'scan failed',
    });

    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-scan-fail',
      data: { immediate: true },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-scan-fail',
          success: false,
          error: 'scan failed',
        }),
      })
    );
  });

  it('treats scan-in-progress as a successful no-op for immediate scan commands', async () => {
    scanOrchestratorMock.syncWithNetwork.mockResolvedValueOnce({
      success: false,
      code: 'SCAN_IN_PROGRESS',
      error: 'Scan already in progress',
    });

    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-scan-in-progress',
      data: { immediate: true },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-scan-in-progress',
          success: true,
          message: 'Scan already in progress',
        }),
      })
    );
  });

  it('returns scan-orchestrator error when scan dependencies are incomplete', async () => {
    ((service as unknown) as { scanOrchestrator: unknown }).scanOrchestrator = null;

    await ((service as unknown) as {
      handleScanCommand: (command: unknown) => Promise<void>;
    }).handleScanCommand({
      type: 'scan',
      commandId: 'cmd-scan-no-orchestrator',
      data: { immediate: true },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-scan-no-orchestrator',
          success: false,
          error: 'Scan orchestrator not initialized',
        }),
      })
    );
  });

  it('supports rename-safe update-host using currentName', async () => {
    const updatedHost: Host = { ...sampleHost, name: 'RENAMED-HOST', ip: '192.168.1.101' };
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost).mockResolvedValueOnce(updatedHost);
    const sendHostUpdatedSpy = jest
      .spyOn((service as unknown) as { sendHostUpdated: (host: Host) => void }, 'sendHostUpdated')
      .mockImplementation(() => {});

    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-rename',
      data: {
        currentName: 'PHANTOM-MBP',
        name: 'RENAMED-HOST',
        ip: '192.168.1.101',
      },
    });

    expect(hostDbMock.getHost).toHaveBeenNthCalledWith(1, 'PHANTOM-MBP');
    expect(hostDbMock.updateHost).toHaveBeenCalledWith('PHANTOM-MBP', {
      name: 'RENAMED-HOST',
      mac: undefined,
      ip: '192.168.1.101',
      wolPort: undefined,
      status: undefined,
      notes: undefined,
      tags: undefined,
    }, {
      emitLifecycleEvent: false,
    });
    expect(hostDbMock.getHost).toHaveBeenNthCalledWith(2, 'RENAMED-HOST');
    expect(sendHostUpdatedSpy).toHaveBeenCalledWith(updatedHost);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-rename',
          success: true,
          message: 'Host PHANTOM-MBP renamed to RENAMED-HOST and updated successfully',
        }),
      })
    );
  });

  it('returns update failure when host does not exist', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(undefined);

    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-missing',
      data: { name: 'MISSING-HOST' },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-missing',
          success: false,
          error: 'Host MISSING-HOST not found',
        }),
      })
    );
  });

  it('supports update-host metadata fields notes/tags', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost).mockResolvedValueOnce({
      ...sampleHost,
      notes: 'Rack 9',
      tags: ['lab', 'primary'],
    } as Host);

    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-metadata',
      data: {
        name: 'PHANTOM-MBP',
        notes: 'Rack 9',
        tags: ['lab', 'primary'],
      },
    });

    expect(hostDbMock.updateHost).toHaveBeenCalledWith('PHANTOM-MBP', {
      name: 'PHANTOM-MBP',
      mac: undefined,
      ip: undefined,
      wolPort: undefined,
      status: undefined,
      notes: 'Rack 9',
      tags: ['lab', 'primary'],
    }, {
      emitLifecycleEvent: false,
    });
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-metadata',
          success: true,
        }),
      })
    );
  });

  it('rejects update-host payload with invalid status', async () => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-invalid-status',
      data: {
        name: 'PHANTOM-MBP',
        status: 'offline',
      },
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-invalid-status',
          success: false,
          error: 'Invalid update-host payload: status must be awake or asleep',
        }),
      })
    );
  });

  it('rejects update-host payload with invalid ip format', async () => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-invalid-ip',
      data: {
        name: 'PHANTOM-MBP',
        ip: 'not-an-ip',
      },
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-invalid-ip',
          success: false,
          error: 'Invalid update-host payload: ip must be a valid IPv4 address',
        }),
      })
    );
  });

  it('rejects update-host payload with invalid mac format', async () => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-invalid-mac',
      data: {
        name: 'PHANTOM-MBP',
        mac: 'INVALID-MAC',
      },
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-invalid-mac',
          success: false,
          error: 'Invalid update-host payload: mac has invalid format',
        }),
      })
    );
  });

  it('rejects update-host payload with invalid tags metadata', async () => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-invalid-tags',
      data: {
        name: 'PHANTOM-MBP',
        tags: [''],
      },
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-invalid-tags',
          success: false,
          error: 'Invalid update-host payload: each tag must be between 1 and 64 characters',
        }),
      })
    );
  });

  it('rejects update-host payload with invalid wolPort', async () => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: 'cmd-update-invalid-wol-port',
      data: {
        name: 'PHANTOM-MBP',
        wolPort: 65536,
      },
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-update-invalid-wol-port',
          success: false,
          error: 'Invalid update-host payload: wolPort must be between 1 and 65535',
        }),
      })
    );
  });

  it.each([
    ['data is not an object', null, 'Invalid update-host payload: data must be an object'],
    ['name is missing', {}, 'Invalid update-host payload: name is required'],
    [
      'name exceeds 255 characters',
      { name: 'x'.repeat(256) },
      'Invalid update-host payload: name must be at most 255 characters',
    ],
    [
      'currentName is empty',
      { name: 'PHANTOM-MBP', currentName: '' },
      'Invalid update-host payload: currentName must be a non-empty string',
    ],
    [
      'mac is not a string',
      { name: 'PHANTOM-MBP', mac: 123 },
      'Invalid update-host payload: mac must be a string',
    ],
    [
      'ip is not a string',
      { name: 'PHANTOM-MBP', ip: 42 },
      'Invalid update-host payload: ip must be a string',
    ],
    [
      'notes is neither string nor null',
      { name: 'PHANTOM-MBP', notes: { foo: 'bar' } },
      'Invalid update-host payload: notes must be a string or null',
    ],
    [
      'notes exceed max length',
      { name: 'PHANTOM-MBP', notes: 'n'.repeat(2001) },
      'Invalid update-host payload: notes must be at most 2000 characters',
    ],
    [
      'tags is not an array',
      { name: 'PHANTOM-MBP', tags: 'lab' },
      'Invalid update-host payload: tags must be an array of strings',
    ],
    [
      'tags has too many entries',
      { name: 'PHANTOM-MBP', tags: Array.from({ length: 33 }, (_, i) => `tag-${i}`) },
      'Invalid update-host payload: tags must contain at most 32 entries',
    ],
    [
      'tags has non-string entries',
      { name: 'PHANTOM-MBP', tags: ['lab', 1] },
      'Invalid update-host payload: tags must be an array of strings',
    ],
  ])('rejects update-host payload when %s', async (_reason, data, expectedError) => {
    await ((service as unknown) as {
      handleUpdateHostCommand: (command: unknown) => Promise<void>;
    }).handleUpdateHostCommand({
      type: 'update-host',
      commandId: `cmd-update-invalid-${_reason.replace(/\s+/g, '-')}`,
      data,
    });

    expect(hostDbMock.getHost).not.toHaveBeenCalled();
    expect(hostDbMock.updateHost).not.toHaveBeenCalled();
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          success: false,
          error: expectedError,
        }),
      })
    );
  });

  it('deletes host and sends removal event', async () => {
    const sendHostRemovedSpy = jest
      .spyOn((service as unknown) as { sendHostRemoved: (name: string) => void }, 'sendHostRemoved')
      .mockImplementation(() => {});

    await ((service as unknown) as {
      handleDeleteHostCommand: (command: unknown) => Promise<void>;
    }).handleDeleteHostCommand({
      type: 'delete-host',
      commandId: 'cmd-delete-ok',
      data: { name: 'PHANTOM-MBP' },
    });

    expect(hostDbMock.deleteHost).toHaveBeenCalledWith('PHANTOM-MBP', {
      emitLifecycleEvent: false,
    });
    expect(sendHostRemovedSpy).toHaveBeenCalledWith('PHANTOM-MBP');
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-delete-ok',
          success: true,
          message: 'Host PHANTOM-MBP deleted successfully',
        }),
      })
    );
  });

  it('returns delete failure when deletion throws', async () => {
    hostDbMock.deleteHost.mockRejectedValue(new Error('delete failed'));

    await ((service as unknown) as {
      handleDeleteHostCommand: (command: unknown) => Promise<void>;
    }).handleDeleteHostCommand({
      type: 'delete-host',
      commandId: 'cmd-delete-fail',
      data: { name: 'PHANTOM-MBP' },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-delete-fail',
          success: false,
          error: 'delete failed',
        }),
      })
    );
  });

  it('handles ping-host command by probing from node-agent', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost);
    hostDbMock.getHostByMAC.mockResolvedValueOnce(sampleHost);
    ((networkDiscovery.isHostAlive as unknown) as jest.Mock).mockResolvedValueOnce(true);

    await ((service as unknown) as {
      handlePingHostCommand: (command: unknown) => Promise<void>;
    }).handlePingHostCommand({
      type: 'ping-host',
      commandId: 'cmd-ping-host',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: sampleHost.ip,
      },
    });

    expect(networkDiscovery.isHostAlive).toHaveBeenCalledWith(sampleHost.ip);
    expect(hostDbMock.updateHostSeen).toHaveBeenCalledWith(sampleHost.mac, 'awake', 1);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-ping-host',
          success: true,
          hostPing: expect.objectContaining({
            hostName: sampleHost.name,
            mac: sampleHost.mac,
            ip: sampleHost.ip,
            reachable: true,
            status: 'awake',
          }),
        }),
      })
    );
  });

  it('handles sleep-host command using host power control settings', async () => {
    const hostWithPowerControl: Host = {
      ...sampleHost,
      powerControl: {
        enabled: true,
        transport: 'ssh',
        platform: 'linux',
        ssh: {
          username: 'ops',
        },
      },
    };
    hostDbMock.getHost
      .mockResolvedValueOnce(hostWithPowerControl)
      .mockResolvedValueOnce({ ...hostWithPowerControl, status: 'asleep' });

    await ((service as unknown) as {
      handleSleepHostCommand: (command: unknown) => Promise<void>;
    }).handleSleepHostCommand({
      type: 'sleep-host',
      commandId: 'cmd-sleep-host',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: sampleHost.ip,
        confirmation: 'sleep',
      },
    });

    expect(hostPowerControl.executeHostPowerAction).toHaveBeenCalledWith(
      expect.objectContaining({ name: sampleHost.name }),
      'sleep'
    );
    expect(hostDbMock.updateHostStatus).toHaveBeenCalledWith(sampleHost.name, 'asleep');
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-sleep-host',
          success: true,
        }),
      })
    );
  });

  it('rejects shutdown-host command when confirmation token does not match action', async () => {
    await ((service as unknown) as {
      handleShutdownHostCommand: (command: unknown) => Promise<void>;
    }).handleShutdownHostCommand({
      type: 'shutdown-host',
      commandId: 'cmd-shutdown-host-invalid',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: sampleHost.ip,
        confirmation: 'sleep',
      },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-shutdown-host-invalid',
          success: false,
          error: "Invalid shutdown-host payload: confirmation must be 'shutdown'",
        }),
      })
    );
  });

  it('returns failure when wake target has no resolvable mac address', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(undefined);
    hostDbMock.getHostByMAC.mockResolvedValueOnce(undefined);

    await ((service as unknown) as {
      handleWakeCommand: (command: unknown) => Promise<void>;
    }).handleWakeCommand({
      type: 'wake',
      commandId: 'cmd-wake-no-target',
      data: {
        hostName: 'UNKNOWN',
        mac: '',
      },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-wake-no-target',
          success: false,
          error: 'Host UNKNOWN not found',
        }),
      })
    );
  });

  it('handles ping-host guard branches for missing database and invalid fallback ip', async () => {
    ((service as unknown) as { hostDb: unknown }).hostDb = null;

    await ((service as unknown) as {
      handlePingHostCommand: (command: unknown) => Promise<void>;
    }).handlePingHostCommand({
      type: 'ping-host',
      commandId: 'cmd-ping-no-db',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: sampleHost.ip,
      },
    });

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-ping-no-db',
          success: false,
          error: 'Host database not initialized',
        }),
      })
    );

    ((service as unknown) as { hostDb: unknown }).hostDb = hostDbMock;
    hostDbMock.getHost.mockResolvedValueOnce(undefined);
    hostDbMock.getHostByMAC.mockResolvedValueOnce(undefined);

    await ((service as unknown) as {
      handlePingHostCommand: (command: unknown) => Promise<void>;
    }).handlePingHostCommand({
      type: 'ping-host',
      commandId: 'cmd-ping-invalid-ip',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: 'not-an-ip',
      },
    });

    expect(hostDbMock.getHostByMAC).toHaveBeenCalledWith(sampleHost.mac);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-ping-invalid-ip',
          success: false,
          error: `Host ${sampleHost.name} has no valid IP to ping`,
        }),
      })
    );
  });

  it('handles scan-host-ports command by probing TCP ports from node-agent', async () => {
    hostDbMock.getHost.mockResolvedValueOnce(sampleHost);
    ((networkDiscovery.scanHostOpenPorts as unknown) as jest.Mock).mockResolvedValueOnce([
      { port: 22, protocol: 'tcp', service: 'SSH' },
      { port: 443, protocol: 'tcp', service: 'HTTPS' },
    ]);

    await ((service as unknown) as {
      handleScanHostPortsCommand: (command: unknown) => Promise<void>;
    }).handleScanHostPortsCommand({
      type: 'scan-host-ports',
      commandId: 'cmd-scan-ports',
      data: {
        hostName: sampleHost.name,
        mac: sampleHost.mac,
        ip: sampleHost.ip,
        ports: [22, 443],
        timeoutMs: 250,
      },
    });

    expect(networkDiscovery.scanHostOpenPorts).toHaveBeenCalledWith(sampleHost.ip, {
      ports: [22, 443],
      timeoutMs: 250,
    });
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'command-result',
        data: expect.objectContaining({
          commandId: 'cmd-scan-ports',
          success: true,
          hostPortScan: expect.objectContaining({
            hostName: sampleHost.name,
            mac: sampleHost.mac,
            ip: sampleHost.ip,
            openPorts: [
              { port: 22, protocol: 'tcp', service: 'SSH' },
              { port: 443, protocol: 'tcp', service: 'HTTPS' },
            ],
          }),
        }),
      })
    );
  });

  it('forwards host database events when active', async () => {
    jest.useFakeTimers();
    await service.start();
    const dbEmitter = Object.assign(new EventEmitter(), {
      getAllHosts: jest.fn().mockResolvedValue([]),
    });
    const removedHostName = 'REMOVED-HOST';
    const updatedHost: Host = {
      ...sampleHost,
      name: 'UPDATED-HOST',
      ip: '192.168.1.101',
    };

    service.setHostDatabase((dbEmitter as unknown) as any);
    dbEmitter.emit('host-discovered', sampleHost);
    dbEmitter.emit('host-updated', updatedHost);
    dbEmitter.emit('host-removed', removedHostName);
    dbEmitter.emit('scan-complete', 9);
    jest.advanceTimersByTime(50);

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-discovered' })
    );
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-updated' })
    );
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'host-removed',
        data: expect.objectContaining({ name: removedHostName }),
      })
    );
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'scan-complete',
        data: expect.objectContaining({ hostCount: 9 }),
      })
    );
  });

  it('buffers host events while disconnected and flushes after reconnect', async () => {
    await service.start();
    mockCncClient.isConnected.mockReturnValue(false);

    service.sendHostDiscovered(sampleHost);
    service.sendHostRemoved(sampleHost.name);

    expect(mockCncClient.send).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-discovered' })
    );
    expect(mockCncClient.send).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-removed' })
    );

    mockCncClient.isConnected.mockReturnValue(true);
    mockCncClient.emit('connected');
    await flushAsyncTasks();

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-discovered' })
    );
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-removed' })
    );
  });

  it('debounces host-updated events and emits only the latest state', async () => {
    jest.useFakeTimers();
    await service.start();

    const firstUpdate: Host = { ...sampleHost, ip: '192.168.1.100' };
    const secondUpdate: Host = { ...sampleHost, ip: '192.168.1.123' };

    service.sendHostUpdated(firstUpdate);
    service.sendHostUpdated(secondUpdate);

    expect(mockCncClient.send).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'host-updated' })
    );

    jest.advanceTimersByTime(50);

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'host-updated',
        data: expect.objectContaining({ ip: '192.168.1.123' }),
      })
    );
  });

  it('reports the latest alias-only update and clears aliases when they are removed', async () => {
    jest.useFakeTimers();
    await service.start();

    const host: Host = { ...sampleHost, lastSeen: new Date().toISOString() };
    const firstAlias = 'AA:BB:CC:DD:EE:01';
    const secondAlias = 'AA:BB:CC:DD:EE:02';
    const hostWithAliases: Host = { ...host, secondaryMacs: [firstAlias, secondAlias] };
    const hostUpdates = () =>
      mockCncClient.send.mock.calls
        .map(([message]) => message as { type: string })
        .filter((message) => message.type === 'host-updated');

    service.sendHostDiscovered(host);
    service.sendHostUpdated({ ...host, secondaryMacs: [firstAlias] });
    service.sendHostUpdated(hostWithAliases);
    expect(hostUpdates()).toHaveLength(0);

    jest.advanceTimersByTime(50);
    expect(hostUpdates()).toEqual([
      { type: 'host-updated', data: { nodeId: 'node-1', ...hostWithAliases } },
    ]);

    service.sendHostUpdated({
      ...hostWithAliases,
      secondaryMacs: [firstAlias, secondAlias],
      lastSeen: new Date().toISOString(),
    });
    jest.advanceTimersByTime(50);
    expect(hostUpdates()).toHaveLength(1);

    service.sendHostUpdated(host);
    jest.advanceTimersByTime(50);
    expect(hostUpdates()).toHaveLength(2);
    expect(hostUpdates()[1]).toEqual({
      type: 'host-updated',
      data: { nodeId: 'node-1', ...host },
    });

    service.sendHostUpdated({ ...host, secondaryMacs: [] });
    jest.advanceTimersByTime(50);
    expect(hostUpdates()).toHaveLength(2);
  });

  it('syncs fresh reserved host sightings even when only lastSeen changes', async () => {
    jest.useFakeTimers();
    await service.start();
    const db = Object.assign(new EventEmitter(), { getAllHosts: jest.fn().mockResolvedValue([]) });
    service.setHostDatabase(db as unknown as Parameters<typeof service.setHostDatabase>[0]);
    service.sendHostDiscovered({ ...sampleHost, lastSeen: new Date(Date.now() - 5000).toISOString() });
    const refreshed = { ...sampleHost, lastSeen: new Date().toISOString() };
    db.emit('host-updated', refreshed, { syncLastSeen: true });
    jest.advanceTimersByTime(50);
    expect(mockCncClient.send).toHaveBeenCalledWith({
      type: 'host-updated',
      data: { nodeId: 'node-1', ...refreshed },
    });
  });

  it('reports an unchanged missed reservation as asleep only once it becomes stale', async () => {
    jest.useFakeTimers();
    await service.start();
    const db = Object.assign(new EventEmitter(), { getAllHosts: jest.fn().mockResolvedValue([]) });
    service.setHostDatabase(db as unknown as Parameters<typeof service.setHostDatabase>[0]);
    const host = { ...sampleHost, lastSeen: new Date().toISOString() };
    service.sendHostDiscovered(host);
    jest.advanceTimersByTime(30_000);
    db.emit('host-updated', host);
    jest.advanceTimersByTime(50);
    expect(mockCncClient.send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'host-updated' }));
    jest.advanceTimersByTime(30_000);
    db.emit('host-updated', host);
    jest.advanceTimersByTime(50);
    expect(mockCncClient.send).toHaveBeenCalledWith({
      type: 'host-updated',
      data: { nodeId: 'node-1', ...host, status: 'asleep', pingResponsive: 0 },
    });
    expect(host.status).toBe('awake');
  });

  it('suppresses host-updated events when only lastSeen changes', async () => {
    jest.useFakeTimers();
    await service.start();

    const firstUpdate: Host = {
      ...sampleHost,
      status: 'awake',
      pingResponsive: 1,
      lastSeen: '2026-02-18T10:00:00.000Z',
    };
    const secondUpdate: Host = {
      ...sampleHost,
      status: 'awake',
      pingResponsive: 1,
      lastSeen: '2026-02-18T10:05:00.000Z',
    };

    service.sendHostUpdated(firstUpdate);
    jest.advanceTimersByTime(50);

    service.sendHostUpdated(secondUpdate);
    jest.advanceTimersByTime(50);

    const hostUpdatedEvents = mockCncClient.send.mock.calls.filter(
      ([message]) => (message as { type?: string })?.type === 'host-updated'
    );

    expect(hostUpdatedEvents).toHaveLength(1);
  });

  it('flags stale hosts as asleep before sending to C&C', async () => {
    await service.start();

    const staleHost: Host = {
      ...sampleHost,
      status: 'awake',
      pingResponsive: 1,
      lastSeen: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    };

    service.sendHostDiscovered(staleHost);

    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'host-discovered',
        data: expect.objectContaining({
          name: staleHost.name,
          status: 'asleep',
          pingResponsive: 0,
        }),
      })
    );
  });

  it('sends initial hosts on connected event', async () => {
    await service.start();
    const dbEmitter = Object.assign(new EventEmitter(), {
      getAllHosts: jest.fn().mockResolvedValue([sampleHost]),
    });
    service.setHostDatabase((dbEmitter as unknown) as any);

    mockCncClient.emit('connected');
    await flushAsyncTasks();

    expect(scanOrchestratorMock.syncWithNetwork).toHaveBeenCalledTimes(1);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'host-discovered',
        data: expect.objectContaining({ name: sampleHost.name }),
      })
    );
  });

  it('continues initial host sync when pre-sync scan fails', async () => {
    scanOrchestratorMock.syncWithNetwork.mockResolvedValueOnce({
      success: false,
      code: 'SCAN_FAILED',
      error: 'arp failed',
    });

    await service.start();
    const dbEmitter = Object.assign(new EventEmitter(), {
      getAllHosts: jest.fn().mockResolvedValue([sampleHost]),
    });
    service.setHostDatabase((dbEmitter as unknown) as any);

    mockCncClient.emit('connected');
    await flushAsyncTasks();

    expect(scanOrchestratorMock.syncWithNetwork).toHaveBeenCalledTimes(1);
    expect(mockCncClient.send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'host-discovered',
        data: expect.objectContaining({ name: sampleHost.name }),
      })
    );
  });

  it('handles cnc lifecycle events, including reconnect-failed stop behavior', async () => {
    const stopSpy = jest.spyOn(service, 'stop');
    ((service as unknown) as { hostDb: unknown }).hostDb = null;
    await service.start();

    mockCncClient.emit('connected');
    await flushAsyncTasks();
    mockCncClient.emit('disconnected');
    mockCncClient.emit('error', new Error('socket closed'));
    mockCncClient.emit('auth-expired');
    mockCncClient.emit('auth-revoked');
    mockCncClient.emit('auth-unavailable');
    mockCncClient.emit('reconnect-failed');

    expect(stopSpy).toHaveBeenCalledTimes(1);
  });

  it('confirms wake verification via host database state', async () => {
    const startedAt = new Date().toISOString();
    const sendCommandResultSpy = jest
      .spyOn((service as unknown) as {
        sendCommandResult: (
          commandType: string,
          commandId: string,
          payload: { success: boolean; wakeVerification?: { status: string; source?: string } }
        ) => void;
      }, 'sendCommandResult')
      .mockImplementation(() => undefined);
    hostDbMock.getHostByMAC.mockResolvedValueOnce({ ...sampleHost, status: 'awake' });

    await ((service as unknown) as {
      runWakeVerificationLoop: (
        commandId: string,
        hostName: string,
        targetMac: string,
        opts: { timeoutMs: number; pollIntervalMs: number; startedAt: string }
      ) => Promise<void>;
    }).runWakeVerificationLoop('cmd-verify-db', sampleHost.name, sampleHost.mac, {
      timeoutMs: 200,
      pollIntervalMs: 50,
      startedAt,
    });

    expect(networkDiscovery.isHostAlive).not.toHaveBeenCalled();
    expect(sendCommandResultSpy).toHaveBeenCalledWith(
      'wake',
      'cmd-verify-db',
      expect.objectContaining({
        success: true,
        wakeVerification: expect.objectContaining({
          status: 'confirmed',
          source: 'arp',
        }),
      }),
    );
  });

  it('verifies against the current MAC record and skips a poll when it is missing', async () => {
    jest.useFakeTimers();
    const startedAt = new Date().toISOString();
    const sendCommandResultSpy = jest
      .spyOn((service as unknown) as {
        sendCommandResult: (
          commandType: string,
          commandId: string,
          payload: { success: boolean; wakeVerification?: { status: string; source?: string } }
        ) => void;
      }, 'sendCommandResult')
      .mockImplementation(() => undefined);
    const changedIp = '192.168.1.102';
    const asleepHost: Host = { ...sampleHost, status: 'asleep' };
    hostDbMock.getHostByMAC
      .mockResolvedValueOnce(asleepHost)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ ...asleepHost, ip: changedIp });
    ((networkDiscovery.isHostAlive as unknown) as jest.Mock)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const verification = ((service as unknown) as {
      runWakeVerificationLoop: (
        commandId: string,
        hostName: string,
        targetMac: string,
        opts: { timeoutMs: number; pollIntervalMs: number; startedAt: string }
      ) => Promise<void>;
    }).runWakeVerificationLoop('cmd-verify-ping', sampleHost.name, sampleHost.mac, {
      timeoutMs: 200,
      pollIntervalMs: 50,
      startedAt,
    });

    await jest.advanceTimersByTimeAsync(200);
    await verification;

    expect(hostDbMock.getHostByMAC).toHaveBeenCalledTimes(3);
    expect(networkDiscovery.isHostAlive).toHaveBeenCalledTimes(2);
    expect(networkDiscovery.isHostAlive).toHaveBeenNthCalledWith(1, sampleHost.ip);
    expect(networkDiscovery.isHostAlive).toHaveBeenNthCalledWith(2, changedIp);
    expect(sendCommandResultSpy).toHaveBeenCalledWith(
      'wake',
      'cmd-verify-ping',
      expect.objectContaining({
        success: true,
        wakeVerification: expect.objectContaining({
          status: 'confirmed',
          source: 'ping',
        }),
      }),
    );
  });

  it('handles wake verification poll errors and emits timeout result', async () => {
    jest.useFakeTimers();
    const startedAt = new Date().toISOString();
    const sendCommandResultSpy = jest
      .spyOn((service as unknown) as {
        sendCommandResult: (
          commandType: string,
          commandId: string,
          payload: { success: boolean; wakeVerification?: { status: string } }
        ) => void;
      }, 'sendCommandResult')
      .mockImplementation(() => undefined);
    hostDbMock.getHostByMAC
      .mockRejectedValueOnce('db temporarily unavailable')
      .mockRejectedValueOnce(new Error('db unavailable'))
      .mockResolvedValue({ ...sampleHost, status: 'asleep', ip: sampleHost.ip });
    ((networkDiscovery.isHostAlive as unknown) as jest.Mock).mockResolvedValue(false);

    const verificationPromise = ((service as unknown) as {
      runWakeVerificationLoop: (
        commandId: string,
        hostName: string,
        targetMac: string,
        opts: { timeoutMs: number; pollIntervalMs: number; startedAt: string }
      ) => Promise<void>;
    }).runWakeVerificationLoop('cmd-verify-timeout', sampleHost.name, sampleHost.mac, {
      timeoutMs: 60,
      pollIntervalMs: 20,
      startedAt,
    });

    await jest.advanceTimersByTimeAsync(250);
    await verificationPromise;

    expect(sendCommandResultSpy).toHaveBeenCalledWith(
      'wake',
      'cmd-verify-timeout',
      expect.objectContaining({
        success: false,
        wakeVerification: expect.objectContaining({
          status: 'timeout',
        }),
      }),
    );
  });

  it('does not schedule duplicate wake verification for the same command id', () => {
    jest.useFakeTimers();
    const runWakeVerificationLoopSpy = jest
      .spyOn((service as unknown) as {
        runWakeVerificationLoop: (...args: unknown[]) => Promise<void>;
      }, 'runWakeVerificationLoop')
      .mockResolvedValue(undefined);
    const existingTimer = setTimeout(() => undefined, 1_000);
    ((service as unknown) as { activeWakeVerifications: Map<string, { timer: NodeJS.Timeout }> })
      .activeWakeVerifications
      .set('cmd-verify-dup', { timer: existingTimer });

    ((service as unknown) as {
      scheduleWakeVerification: (
        commandId: string,
        hostName: string,
        targetMac: string,
        options: { timeoutMs: number; pollIntervalMs: number },
        startedAt: string
      ) => void;
    }).scheduleWakeVerification(
      'cmd-verify-dup',
      sampleHost.name,
      sampleHost.mac,
      { timeoutMs: 1_500, pollIntervalMs: 500 },
      new Date().toISOString(),
    );

    expect(runWakeVerificationLoopSpy).not.toHaveBeenCalled();
    clearTimeout(existingTimer);
    ((service as unknown) as { activeWakeVerifications: Map<string, { timer: NodeJS.Timeout }> })
      .activeWakeVerifications
      .clear();
  });

  it('cleans up active wake verification registry after loop completion', async () => {
    jest.useFakeTimers();
    const runWakeVerificationLoopSpy = jest
      .spyOn((service as unknown) as {
        runWakeVerificationLoop: (...args: unknown[]) => Promise<void>;
      }, 'runWakeVerificationLoop')
      .mockResolvedValue(undefined);

    ((service as unknown) as {
      scheduleWakeVerification: (
        commandId: string,
        hostName: string,
        targetMac: string,
        options: { timeoutMs: number; pollIntervalMs: number },
        startedAt: string
      ) => void;
    }).scheduleWakeVerification(
      'cmd-verify-cleanup',
      sampleHost.name,
      sampleHost.mac,
      { timeoutMs: 1_500, pollIntervalMs: 500 },
      new Date().toISOString(),
    );

    await Promise.resolve();
    await Promise.resolve();

    expect(runWakeVerificationLoopSpy).toHaveBeenCalledTimes(1);
    expect(
      ((service as unknown) as { activeWakeVerifications: Map<string, { timer: NodeJS.Timeout }> })
        .activeWakeVerifications
        .has('cmd-verify-cleanup'),
    ).toBe(false);
  });

  it('cancels all active wake verification timers on shutdown helper', () => {
    const firstTimer = setTimeout(() => undefined, 1_000);
    const secondTimer = setTimeout(() => undefined, 1_000);
    const activeWakeVerifications = ((service as unknown) as {
      activeWakeVerifications: Map<string, { timer: NodeJS.Timeout }>;
    }).activeWakeVerifications;

    activeWakeVerifications.set('cmd-one', { timer: firstTimer });
    activeWakeVerifications.set('cmd-two', { timer: secondTimer });

    service.cancelAllWakeVerifications();

    expect(activeWakeVerifications.size).toBe(0);
  });
});
