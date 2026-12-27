import { parseReservedHosts } from '../reservedHosts';

const host = { mac: '02:AA:BB:CC:DD:EE', ip: '192.0.2.10' };

describe('WOL_RESERVED_HOSTS', () => {
  it('defaults off and normalizes a unicast MAC', () => {
    expect(parseReservedHosts()).toEqual([]);
    expect(parseReservedHosts('  ')).toEqual([]);
    expect(parseReservedHosts('[]')).toEqual([]);
    expect(parseReservedHosts(JSON.stringify([{ ...host, mac: '02-aa-bb-cc-dd-ee' }]))).toEqual([host]);
  });

  it.each([
    '{',
    JSON.stringify(host),
    JSON.stringify([host, { ...host, ip: '192.0.2.11' }]),
    JSON.stringify([host, { ...host, mac: '02:00:00:00:00:02' }]),
    JSON.stringify([{ ...host, unknown: true }]),
    ...['', '00:00:00:00:00:00', 'FF:FF:FF:FF:FF:FF', 'ab:cd:ef:12:34:56', '02-00:00:00:00:01']
      .map((mac) => JSON.stringify([{ ...host, mac }])),
    ...['192.0.2.0/24', 'localhost', '192.0.2.999', '::1', '127.0.0.1', '224.0.0.1', '192.0.2.255']
      .map((ip) => JSON.stringify([{ ...host, ip }])),
  ])('rejects invalid or ambiguous reservations without exposing the input (%#)', (raw) => {
    expect(() => parseReservedHosts(raw)).toThrow(
      'WOL_RESERVED_HOSTS must be a JSON array of unique unicast {mac, ip} pairs'
    );
  });
});
