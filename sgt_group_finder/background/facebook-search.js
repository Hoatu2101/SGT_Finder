// Only close our own inactive search tab while it still shows the requested query.
async function collectFacebook(query, signal, limit, job = {}) {
  signal.throwIfAborted();
  const url = "https://www.facebook.com/search/groups/?q=" + encodeURIComponent(query);
  const { id } = await openFacebookPage(url, signal);
  let owned = true, ready = false;
  // Leave room for duplicates and cards that fail verification.
  const target = Math.min(100, limit * 2);
  const rows = new Map();
  try {
    for (let attempt = 0; attempt < 24; attempt++) {
      await pauseRetry(800, signal);
      const tab = await chrome.tabs.get(id);
      if (tab.active) owned = false;
      const result = await chrome.tabs.sendMessage(id, { type: "FB_RESULTS", query }).catch(() => null);
      await checkFacebookPage(tab, result, signal);
      if (!result?.rows) continue;
      ready = true;
      const count = rows.size;
      for (const row of result.rows) {
        const link = FeGroupUrl.facebookGroup(row.url);
        if (link && row.name) rows.set(link, { ...row, url: link });
      }
      const countMatching = job.minMembers || job.maxMembers
        ? [...rows.values()].filter(row => matchesMembers(job,row)).length : rows.size;
      if (countMatching >= target || (count && count === rows.size && attempt >= 4)) break;
    }
    if (!ready) throw new Error("Không đọc được trang tìm kiếm Facebook. Kiểm tra đăng nhập và quyền truy cập facebook.com.");
    return [...rows.values()];
  } finally {
    const tab = await chrome.tabs.get(id).catch(() => null);
    if (owned && tab && !tab.active && !tab.pinned && (tab.pendingUrl || tab.url) === url) {
      await chrome.tabs.remove(id).catch(() => {});
    }
  }
}


// Only request the About page for a canonical group link collected from Facebook.
async function groupIntroduction(link, signal) {
  signal.throwIfAborted();
  if (!link || FeGroupUrl.facebookGroup(link) !== link) return "";
  const url = link.replace("https://facebook.com/", "https://www.facebook.com/") + "/about/";
  const { id } = await openFacebookPage(url, signal);
  let owned = true;
  try {
    for (let n=0; n<6; n++) {
      await pauseRetry(700, signal);
      const tab = await chrome.tabs.get(id).catch(() => null);
      if (!tab) return "";
      if (tab.active) owned = false;
      const result = await chrome.tabs.sendMessage(id,{type:"FB_ABOUT",url:link}).catch(()=>null);
      await checkFacebookPage(tab, result, signal);
      if (result?.introduction) return result.introduction;
    }
    return "";
  } finally {
    const tab = await chrome.tabs.get(id).catch(()=>null);
    if (owned && tab && !tab.active && !tab.pinned && (tab.pendingUrl || tab.url) === url)
      await chrome.tabs.remove(id).catch(()=>{});
  }
}
