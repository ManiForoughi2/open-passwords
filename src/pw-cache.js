// a hit counts only on hosts apple tied to the login (its sites list)
export function createPwCache(now = () => Date.now()) {
  let ttlMs = 2 * 60_000;
  const byUser = new Map();

  const live = (e) => now() - e.at <= ttlMs;

  return {
    setTtl(ms) {
      ttlMs = ms;
    },
    get(host, username) {
      const list = byUser.get((username || "").toLowerCase());
      if (!list) return null;
      const hit = list.find((e) => live(e) && e.hosts.has(host));
      return hit ? hit.cred : null;
    },
    set(host, cred) {
      if (!host || !cred?.username) return;
      const key = cred.username.toLowerCase();
      const hosts = new Set([host]);
      for (const s of cred.sites || []) if (typeof s === "string") hosts.add(s.toLowerCase());
      // fresh read for any of these hosts replaces the old entry so a changed password wins
      const kept = (byUser.get(key) || []).filter((e) => live(e) && ![...hosts].some((h) => e.hosts.has(h)));
      kept.push({ cred, hosts, at: now() });
      byUser.set(key, kept);
    },
    clear() {
      byUser.clear();
    },
  };
}
