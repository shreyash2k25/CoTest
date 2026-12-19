import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { HttpError } from "../../errors.js";

// Addresses the crawler must never fetch (loopback, private, link-local incl. cloud metadata, multicast, reserved).
// shortcut: not exhaustive (e.g. NAT64/6to4 ranges), and DNS is checked before the browser resolves again.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

export function isBlockedIp(ip: string): boolean {
  // IPv4-mapped IPv6 (::ffff:127.0.0.1, or ::ffff:7f00:1 as URLs normalise it) is checked as the IPv4 it wraps.
  const mapped = ip.toLowerCase().match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
  if (mapped) {
    const [, dotted, hi, lo] = mapped;
    const [h, l] = [parseInt(hi ?? "0", 16), parseInt(lo ?? "0", 16)];
    return isBlockedIp(dotted ?? `${h >> 8}.${h & 255}.${l >> 8}.${l & 255}`);
  }
  const family = isIP(ip);
  return family === 0 ? true : blocked.check(ip, family === 4 ? "ipv4" : "ipv6");
}

export type Resolver = (host: string) => Promise<string[]>;
export const defaultResolver: Resolver = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

type Options = { allowPrivate?: boolean; resolve?: Resolver };

// Throws HttpError(400) unless the URL is http(s), has no credentials, and every address it resolves to is public.
export async function assertPublicUrl(raw: string, options: Options = {}): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, "Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new HttpError(400, "Only http and https URLs are allowed");
  if (url.username || url.password) throw new HttpError(400, "URLs with credentials are not allowed");
  if (options.allowPrivate) return url;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : await (options.resolve ?? defaultResolver)(host).catch(() => {
        throw new HttpError(400, "Could not resolve that host");
      });
  if (addresses.length === 0 || addresses.some(isBlockedIp)) throw new HttpError(400, "That address is not allowed");
  return url;
}
