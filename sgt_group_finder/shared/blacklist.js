// Manual exclusions apply globally. Wrong markets apply by country. Review entries apply only to the original cell.
async function readBlocks(countryId, industryId) {
  const { feBlacklist = [], feCountryBlocks = [] } =
    await chrome.storage.local.get(["feBlacklist", "feCountryBlocks"]);
  const urls = new Set(feBlacklist);
  for (const entry of feCountryBlocks) {
    if (entry.countryId === countryId && (!entry.reviewIndustryId || entry.reviewIndustryId === industryId)) urls.add(entry.url);
  }
  return { urls, manual: feBlacklist, automatic: feCountryBlocks };
}

async function updateCountryBlocks(countryId, entries, removeUrl, reviewIndustryId) {
  if (!entries.length && !removeUrl) return 0;
  return navigator.locks.request("feBlacklist", async () => {
    const { urls, automatic } = await readBlocks(countryId);
    const next = automatic.filter(e => e.countryId !== countryId || e.url !== removeUrl || e.reviewIndustryId !== reviewIndustryId);
    let added = 0;
    for (const entry of entries) {
      const url = FeGroupUrl.facebookGroup(entry.url);
      if (!url || urls.has(url)) continue;
      const prior = next.findIndex(e => e.countryId === countryId && e.url === url &&
        e.reviewIndustryId && (e.reviewIndustryId === entry.reviewIndustryId || (!entry.reviewIndustryId && e.reason?.startsWith("Tên nhóm chưa xác định rõ thị trường"))));
      if (prior >= 0) {
        if (!next[prior].reason?.startsWith("Tên nhóm chưa xác định rõ thị trường") || next[prior].batch === entry.batch) continue;
        next.splice(prior, 1);
      }
      next.push({ ...entry, countryId, url });
      if (!entry.reviewIndustryId) urls.add(url);
      added++;
    }
    if (added || next.length !== automatic.length) await chrome.storage.local.set({ feCountryBlocks: next });
    return added;
  });
}


// Only revisit the old title-only rule. Keep explicit country and manual blocks.
async function titleOnlyReviews(countryId, industryId) {
  const { urls, automatic } = await readBlocks(countryId);
  return automatic.filter(e => e.countryId === countryId && e.reviewIndustryId === industryId &&
    e.reason?.startsWith("Tên nhóm chưa xác định rõ thị trường") && !urls.has(e.url));
}

async function releaseTitleReviews(countryId, industryId, links) {
  if (!links.size) return;
  await navigator.locks.request("feBlacklist", async () => {
    const { automatic } = await readBlocks(countryId);
    const keep = automatic.filter(e => !(e.countryId === countryId && e.reviewIndustryId === industryId &&
      links.has(e.url) && e.reason?.startsWith("Tên nhóm chưa xác định rõ thị trường")));
    if (keep.length !== automatic.length) await chrome.storage.local.set({ feCountryBlocks: keep });
  });
}

// A review is provisional. Manual exclusions and country-wide blocks remain final.
function hardBlocks({manual,automatic},countryId) {
  return new Set([...manual,...automatic.filter(e=>e.countryId===countryId && !e.reviewIndustryId).map(e=>e.url)]);
}

async function releaseApprovedReviews(verdicts, countryId, industryId, uid) {
  if (!verdicts.length) return;
  await navigator.locks.request("feBlacklist",async()=>{
    const {automatic} = await readBlocks(countryId,industryId);
    const keep = automatic.filter(e=>e.reviewIndustryId !== industryId || (e.uid && e.uid !== uid) ||
      !verdicts.some(v=>v.status==="approved" && v.url===e.url && e.countryId===(v.countryId || countryId)));
    if (keep.length !== automatic.length) await chrome.storage.local.set({feCountryBlocks:keep});
  });
}
