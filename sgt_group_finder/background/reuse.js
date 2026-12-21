// Resolve only unique Odoo markets. Never infer a country from the search itself.
function destinationLookup(countries) {
  let markets;
  const destinations = new Map();
  return place => {
    if (!place) return undefined;
    if (!markets) markets = countries.filter(c => c.id && c.name)
      .map(c => ({id:c.id, matcher:targetMarket(c.code,c.name)}));
    if (!destinations.has(place)) {
      const matches = markets.filter(m => m.matcher.evidence(place));
      destinations.set(place, matches.length === 1 ? matches[0].id : null);
    }
    return destinations.get(place);
  };
}

// Scan all automatic records locally. A search label is weaker than an actual classification.
function scanBlacklist(entries, blocked, job, industryId, keyword, seeds, tools, locate) {
  const ranked = new Map();
  const terms = [keyword, ...(seeds || []), job.industry?.replace(/^\d+\.\s*/, "")]
    .filter(Boolean).map(placeText).filter(t => t.trim().length >= 3);
  for (const e of [...entries].reverse()) {
    if (!matchesMembers(job,e)) continue;
    if ((e.uid && e.uid !== job.uid) || !e.name || blocked.has(e.url)) continue;
    if (!e.url || FeGroupUrl.facebookGroup(e.url) !== e.url) continue;
    const category = e.detectedIndustryId || e.sourceIndustryId || e.reviewIndustryId;
    const same = category ? category === industryId : !e.industry || placeText(e.industry.replace(/^\d+\.\s*/, "")) === placeText(job.industry?.replace(/^\d+\.\s*/, ""));
    const title = placeText(e.name);
    const relevant = terms.some(term => title.includes(term));
    if (!same && !relevant) continue;
    const hint = e.locationHint || e.reason?.match(/^Địa danh trên thẻ nhóm: (.+)$/)?.[1] || tools.intro(e) || "";
    const location = locate(e, [e.name,hint].join(" "));
    if (!location) continue;
    const score = Number(relevant)*4 + Number(same)*2 + Number(!!e.detectedIndustryId);
    if ((ranked.get(e.url)?.score ?? -1) >= score) continue;
    ranked.set(e.url, {score,row:{url:e.url,name:e.name,members:e.members,fromBlacklist:true,...location}});
  }
  tools.stats.scanned = entries.length;
  tools.stats.candidates = ranked.size;
  return [...ranked.values()].sort((a,b)=>b.score-a.score).map(v=>v.row);
}

async function existingGroups(countryId, urls, signal) {
  const rows = [];
  for (let i=0; i<urls.length; i+=200) {
    signal.throwIfAborted();
    rows.push(...(await handlers.AI_EXISTING({countryId,urls:urls.slice(i,i+200)})).rows);
  }
  return rows;
}
