// Concurrency is bounded per phase. A cancelled or failed wave drains before the next one.
const SEARCH_MODES = {
  fast: { queries: 2, workers: 2, about: 4 },
  balanced: { queries: 4, workers: 3, about: 30 },
  deep: { queries: 6, workers: 3, about: 50 }
};

async function searchWaves(values, width, signal, task, consume, enough, afterWave) {
  for (let i = 0; i < values.length && !enough(); i += width) {
    signal.throwIfAborted();
    const wave = values.slice(i, i + width);
    const results = await Promise.allSettled(wave.map(value => task(value)));
    signal.throwIfAborted();
    const failure = results.find(r => r.status === "rejected");
    if (failure) throw failure.reason;
    for (const result of results) await consume(result.value);
    if (afterWave) await afterWave();
  }
}

function matchesMembers({minMembers,maxMembers}, {members}) {
  if (!minMembers && !maxMembers) return true;
  return members > 0 && (!minMembers || members >= minMembers) && (!maxMembers || members <= maxMembers);
}

async function searchTools(job, mode, useCache, industryId, keyword, industries) {
  const preset = SEARCH_MODES[mode] || SEARCH_MODES.balanced;
  const stats = job.stats = { calls:0, searches:0, about:0, hits:0, keywordHit:false, times:{} };
  const scope = JSON.stringify([job.uid, job.countryId, industryId, job.model, keyword, job.industry]);
  const key = "feSearchCache1";
  const store = useCache ? (await chrome.storage.local.get(key))[key] || {} : {};
  const now = Date.now();
  const recentKey = "fbRecentSearches";
  const recent = useCache ? (await chrome.storage.session.get(recentKey))[recentKey] || [] : [];
  const pages = recent.filter(page => page.uid === job.uid && page.expires > now);
  let pagesChanged = false;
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
    // Rebuild candidates from the existing verdict index, including earlier versions.
    savedGroups() {
      const groups = new Map();
      for (const [id, {data: verdict}] of cache) {
        if (verdict?.status !== "approved" || !verdict.countryMatch || !verdict.place ||
            verdict.industryId !== industryId || !industries.some(([i,n]) => i === industryId && n === verdict.industryName)) continue;
        let parts, source;
        try {
          parts = JSON.parse(id);
          source = JSON.parse(parts[0]);
        } catch { continue; }
        if (!Array.isArray(source) || source[0] !== job.uid) continue;
        const [,url,name,countryId,locationHint,privacy] = parts;
        const destination = countryId || source[1];
        if (!destination || (job.countryId && destination !== job.countryId) ||
            !url || FeGroupUrl.facebookGroup(url) !== url || url !== verdict.url || !name) continue;
        const exact = parts[0] === scope;
        if (!exact && groups.get(url)?.exact) continue;
        if (!matchesMembers(job,verdict)) continue;
        groups.set(url, {url, name, privacy, members:verdict.members, exact,
          countryId:destination, locationHint:locationHint || verdict.place,
          searchQuery:verdict.searchQuery, originalHint:locationHint});
      }
      stats.saved = groups.size;
      return [...groups.values()];
    },
    async terms(prompt, request) {
      const id = JSON.stringify(["local-terms",scope,mode]);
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
      const page = pages.find(p => p.q === q && p.limit >= limit &&
        ((!job.minMembers && !job.maxMembers) || p.rows.filter(row => matchesMembers(job,row)).length >= limit));
      if (page) {
        stats.pagesReused = (stats.pagesReused || 0) + 1;
        return page.rows.filter(row => matchesMembers(job,row)).map(row => ({ ...row, searchQuery: q }));
      }
      const rows = await collectFacebook(q,signal,limit,job);
      stats.searches++;
      if (useCache && rows.length) {
        pages.unshift({ uid:job.uid, q, limit, rows:rows.slice(0,50), expires:Date.now()+600000 });
        pagesChanged = true;
      }
      return rows.filter(row => matchesMembers(job,row)).map(row => ({ ...row, searchQuery: q }));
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
      remember(verdictKey(row), {...v, industryName, members:row.members, searchQuery:row.searchQuery,
        reason:String(v.reason || "").slice(0,240)},24);
    },
    async flush() {
      if (pagesChanged) {
        try { await chrome.storage.session.set({[recentKey]:pages.slice(0,12)}); }
        catch { stats.cacheWriteFailed = true; }
      }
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
