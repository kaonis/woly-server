import { z } from 'zod';

const reservation = z.strictObject({
  mac: z.string()
    .regex(/^[0-9a-f]{2}([:-])[0-9a-f]{2}(?:\1[0-9a-f]{2}){4}$/i)
    .transform((value) => value.toUpperCase().replace(/-/g, ':'))
    .refine((value) => value !== '00:00:00:00:00:00' && !(parseInt(value.slice(0, 2), 16) & 1)),
  ip: z.ipv4().refine((value) => {
    const first = Number(value.split('.')[0]);
    return first > 0 && first !== 127 && first < 224 && !value.endsWith('.255');
  }),
});

export function parseReservedHosts(raw?: string): Array<z.infer<typeof reservation>> {
  if (!raw?.trim()) return [];
  try {
    const hosts = z.array(reservation).parse(JSON.parse(raw));
    if (new Set(hosts.map((host) => host.mac)).size !== hosts.length ||
        new Set(hosts.map((host) => host.ip)).size !== hosts.length) {
      throw new Error('Duplicate reservation');
    }
    return hosts;
  } catch {
    // Do not include private addresses or the JSON input in startup errors.
    throw new Error('WOL_RESERVED_HOSTS must be a JSON array of unique unicast {mac, ip} pairs');
  }
}
