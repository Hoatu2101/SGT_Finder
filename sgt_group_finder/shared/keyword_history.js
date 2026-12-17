"use strict";

// Only count the first query that found a newly saved group.
const KeywordHistory = {
  key(uid) { return "feKeywords:" + uid; },
  rank(queries, history, selected) {
    const weights = new Map(history.map(e => [e.query.toLowerCase(), e.count]));
    const score = q => q === selected ? Infinity : weights.get(q.toLowerCase()) || 0;
    return [...new Set(queries)].sort((a, b) => score(b) - score(a));
  },
  async clear(uid) {
    const key = this.key(uid);
    await navigator.locks.request(key, () => chrome.storage.local.remove(key));
  },
  async best(uid, countryId, industryId) {
    if (!uid || !countryId || !industryId) return [];
    const key = this.key(uid);
    const entries = (await chrome.storage.local.get(key))[key] || [];
    return entries.filter(e => e.countryId === countryId && e.industryId === industryId)
      .sort((a, b) => b.count - a.count).slice(0, 4);
  },
  async record(uid, countryId, industryId, query) {
    if (!uid || !countryId || !industryId || !query) return;
    const key = this.key(uid);
    await navigator.locks.request(key, async () => {
      const entries = (await chrome.storage.local.get(key))[key] || [];
      const index = entries.findIndex(e => e.countryId === countryId && e.industryId === industryId &&
        e.query.toLowerCase() === query.toLowerCase());
      const count = index < 0 ? 1 : entries.splice(index, 1)[0].count + 1;
      entries.unshift({ countryId, industryId, query, count });
      await chrome.storage.local.set({ [key]: entries.slice(0, 300) });
    });
  }
};
