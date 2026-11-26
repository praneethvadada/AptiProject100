/**
 * This server passes browser requests on to the API, so the API would see only this server's address. These headers tell it who the
 * visitor is, so request limits count each visitor separately. The API believes them only together with the shared PROXY_KEY.
 */
export function visitorHeaders(incoming: { get(name: string): string | null }): Record<string, string> {
  // TRUSTED_HOPS is the number of load balancers or proxies in front of this server.
  //   0 (none): use the connection's own address, recorded by socket-address.js. X-Forwarded-For is ignored: the visitor can type it.
  //   1 or more: each of them adds the address it saw to the end of X-Forwarded-For, so count back from the end.
  const hops = Math.max(0, Math.floor(Number(process.env.TRUSTED_HOPS) || 0));
  const chain = (incoming.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const address = hops === 0 ? incoming.get('x-socket-address') ?? '' : chain[chain.length - hops] ?? '';
  return address ? { 'x-client-ip': address, 'x-proxy-key': process.env.PROXY_KEY ?? 'dev-proxy-key' } : {};
}
