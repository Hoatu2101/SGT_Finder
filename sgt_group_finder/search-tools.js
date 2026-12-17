// Concurrency is bounded per phase. A cancelled or failed wave drains before the next one.
const SEARCH_MODES = {
  fast: { queries: 2, workers: 2, about: 4 },
  balanced: { queries: 4, workers: 3, about: 30 },
  deep: { queries: 6, workers: 3, about: 50 }
};

async function searchWaves(values, width, signal, task, consume, enough) {
  for (let i = 0; i < values.length && !enough(); i += width) {
    signal.throwIfAborted();
    const wave = values.slice(i, i + width);
    const results = await Promise.allSettled(wave.map(value => task(value)));
    signal.throwIfAborted();
    const failure = results.find(r => r.status === "rejected");
    if (failure) throw failure.reason;
    for (const result of results) await consume(result.value);
  }
}

async function searchTools(job, mode, useCache, industryId, keyword, industries) {
  const preset = SEARCH_MODES[mode] || SEARCH_MODES.balanced;
  const stats = job.stats = { calls:0, searches:0, about:0, hits:0, keywordHit:false, times:{} };
  const scope = JSON.stringify([job.uid, job.countryId, industryId, job.model, keyword, job.industry]);
  const key = "feSearchCache1";
  const store = useCache ? (await chrome.storage.local.get(key))[key] || {} : {};
  const now = Date.now();
  const cache = new Map(Object.entries(store).filter(([,v])=>v.expires > now));
  let dirty = cache.size !== Object.keys(store).length;
  const remember = (id, data, hours) => {
    if (!useCache) return;
    cache.delete(id);
    cache.set(id, { expires: Date.now()+hours*3600000, data });
    dirty = true;
  };
  const verdictKey = row => JSON.stringify([scope, row.url, row.name, row.countryId, row.locationHint, row.privacy]);
  const aboutKey = row => JSON.stringify(["about", job.uid, row.url, row.name]);
  return {
    ...preset, stats,
    async terms(prompt, request) {
      const id = JSON.stringify(["terms",scope,mode]);
      const cached = cache.get(id)?.data;
      if (cached) {
        stats.keywordHit = true;
        return cached;
      }
      const terms = await request(prompt);
      if (terms.some(t=>typeof t==="string" && t.trim())) remember(id, terms.filter(t=>typeof t==="string").slice(0,6), 168);
      return terms;
    },
    async collect(q, signal, limit) {
      stats.searches++;
      return collectFacebook(q,signal,limit);
    },
    intro(row) { return cache.get(aboutKey(row))?.data; },
    rememberIntro(row, hint) { remember(aboutKey(row),hint,24); },
    verdict(row) {
      const hit = cache.get(verdictKey(row))?.data;
      if (!hit || !industries.some(([id,name]) => id===hit.industryId && name===hit.industryName)) return null;
      return hit;
    },
    rememberVerdict(row,v) {
      if (v.status !== "approved" || !v.countryMatch || !v.place) return;
      const industryName = industries.find(([id])=>id===v.industryId)?.[1];
      remember(verdictKey(row), {...v, industryName, reason:String(v.reason || "").slice(0,240)},24);
    },
    async flush() {
      if (!dirty) return;
      // Best effort. A full local store must not discard a completed search.
      try { await chrome.storage.local.set({[key]:Object.fromEntries([...cache].slice(-750))}); }
      catch { stats.cacheWriteFailed = true; }
    }
  };
}

function jobPreview(job, rows, verified = []) {
  const ready = new Set(verified.map(v=>v.url));
  job.preview = [...rows].slice(0,50).map(r=>({ name:r.name, countryId:r.countryId || job.countryId, verified:ready.has(r.url) }));
}
