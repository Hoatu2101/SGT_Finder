const note = text => $("notice").textContent = text;
let blocked = new Set(), industries = [], uid;

function element(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

let filterBatch = null;
async function renderBlocks() {
  const countryId = Number(ui.country.value);
  const { urls, manual, automatic } = await readBlocks(countryId, Number(ui.industry.value));
  if (countryId !== Number(ui.country.value)) return;
  blocked = urls;
  const selected = data.countries.find(c => c.id === countryId);
  const reviews = selected?.code?.toUpperCase() === "VN" ? await titleOnlyReviews(countryId, Number(ui.industry.value)) : [];
  $("recheck").hidden = !reviews.length;
  $("recheck").textContent = "Xét lại nhóm thiếu địa danh (" + reviews.length + ")";
  $("aiBlacklist").textContent = "Nhóm bị chặn (" + (manual.length + automatic.length) + ")";
  $("list").replaceChildren();
  $("allBlocks").hidden = !filterBatch;
  const count = automatic.filter(e => e.batch === filterBatch).length;
  if (filterBatch) $("feedback").textContent = count ? count + " nhóm trong lượt tìm này" : "Đã gỡ hết nhóm của lượt này.";
  for (const entry of [...automatic].reverse().concat(manual.map(url => ({ url })))) {
    if (filterBatch && entry.batch !== filterBatch) continue;
    const row = element("article", "", $("list"));
    row.className = "flex";
    const info = element("div", "", row);
    info.className = "grow";
    const label = entry.reviewIndustryId ? "Cần kiểm tra" : "Sai quốc gia";
    element("strong", entry.countryId ? label + " · " + entry.country : "Thủ công · Mọi quốc gia", info);
    if (entry.industry) element("small", "Ngành đã tìm · " + entry.industry, info);
    if (entry.name) element("div", entry.name, info);
    if (entry.locationHint) element("small", "Địa danh · " + entry.locationHint, info);
    if (entry.reason) element("small", entry.reason, info);
    element("small", entry.url, info);
    copyButton(row, "Chép link", entry.url);
    element("button", "Gỡ", row).onclick = async () => {
      if (!entry.countryId) return changeBlock(entry.url, false);
      try {
        await updateCountryBlocks(entry.countryId, [], entry.url, entry.reviewIndustryId);
        $("feedback").textContent = "Đã gỡ cho " + entry.country + ".";
      } catch (error) { $("feedback").textContent = error.message; }
    };
  }
  filterResults();
}

async function changeBlock(url, add) {
  if (!url) return $("feedback").textContent = "Cần link https://facebook.com/groups/…";
  try {
    await navigator.locks.request("feBlacklist", async () => {
      const { feBlacklist = [] } = await chrome.storage.local.get("feBlacklist");
      const entries = new Set(feBlacklist);
      if (add) entries.add(url);
      else entries.delete(url);
      await chrome.storage.local.set({ feBlacklist: [...entries] });
    });
    $("feedback").textContent = add ? "Đã chặn nhóm." : "Đã gỡ nhóm.";
    $("link").value = "";
  } catch (error) {
    $("feedback").textContent = error.message;
    note(error.message);
  }
}
$("blockForm").onsubmit = event => {
  event.preventDefault();
  changeBlock(FeGroupUrl.facebookGroup($("link").value.trim()), true);
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.fbProtection?.newValue) showProtection(changes.fbProtection.newValue);
  if (area === "local" && (changes.feBlacklist || changes.feCountryBlocks)) renderBlocks();
  if (area === "session" && changes.aiBulk) {
    bulkState = changes.aiBulk.newValue;
    updateBulk();
  }
  if (area === "session" && changes.aiJob && uid) renderJob(changes.aiJob.newValue);
});

let currentJob, bulkState, submitting = false;
let protection, resetTimer;
function showProtection(state) {
  protection = state;
  const exhausted = state.used >= state.limit;
  if (resetTimer) clearTimeout(resetTimer);
  const counter = "Đã dùng " + state.used + "/" + state.limit + " lượt mở trang Facebook.";
  function tick() {
    $("pageCount").textContent = counter;
    if (!state.resetAt) return;
    const remaining = Math.ceil((state.resetAt - Date.now()) / 1000);
    if (remaining <= 0) {
      send("AI_PROTECTION").then(showProtection).catch(error => note(error.message));
      return;
    }
    $("pageCount").textContent += " Đặt lại sau " + Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2,"0");
    resetTimer = setTimeout(tick, 1000);
  }
  tick();
  $("aiSearch").textContent = exhausted ? "Tìm trong dữ liệu có sẵn" : "Tìm tự động trên Facebook với Gemini";
  $("cacheChoice").hidden = exhausted;
  $("protection").classList.toggle("warning", Boolean(state.warning || exhausted));
  $("accountWarning").textContent = state.warning
    ? state.warning + " Đã ngừng mở trang. Hãy kiểm tra tài khoản trực tiếp trên Facebook."
    : exhausted ? "Trong lúc nghỉ, bạn vẫn có thể kiểm tra nhóm đã thu thập bằng Gemini." : "";
  $("acknowledge").hidden = !state.warning;
}
$("acknowledge").onclick = async () => {
  if (!confirm("Bạn đã kiểm tra Facebook và tài khoản không còn bị yêu cầu xác minh hoặc hạn chế truy cập?")) return;
  try { showProtection(await send("AI_PROTECTION", {acknowledge:true})); }
  catch (error) { note(error.message); }
};
const controls = [];
let selectedCountry = 0;

function countrySummary(results) {
  const counts = new Map();
  for (const { verdict } of results) {
    const id = verdict.countryId;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  $("filterBox").hidden = !results.length;
  function addRow(id, name, count) {
    const button = element("button", "", $("resultCountry"));
    button.type = "button";
    button.dataset.country = String(id);
    element("span", name, button);
    element("strong", count + " nhóm", button);
    button.onclick = () => {
      selectedCountry = id;
      filterResults();
    };
  }
  addRow(0, "Tất cả quốc gia", results.length);
  for (const [id, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    addRow(id, data.countries.find(c => c.id === id)?.name || "Quốc gia #" + id, count);
  }
}

function filterResults() {
  const filter = currentJob?.countryId === 0 ? selectedCountry : 0;
  for (const button of $("resultCountry").children) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.country) === filter));
  }
  for (const c of controls) c.row.hidden = blocked.has(c.url) || Boolean(filter && filter !== c.countryId);
  updateBulk();
}


function remaining() {
  return controls.filter(c => !c.row.hidden && !c.done && !c.pending);
}

function updateBulk() {
  const state = bulkState?.batch === currentJob?.batch && bulkState?.uid === uid ? bulkState : null;
  const busy = submitting || Boolean(state?.running);
  const entries = state?.entries || [];
  for (const c of controls) {
    const entry = entries.find(e => e.url === c.url);
    if (entry && (busy || entry.state === "saved" || entry.state === "duplicate")) c.select.value = entry.industryId;
    if (entry?.state === "saved" || entry?.state === "duplicate") {
      c.done = true;
      c.save.textContent = entry.state === "saved" ? "Đã lưu" : "Đã có trong ô";
    }
    c.error.textContent = !c.done && entry?.error || "";
    c.select.disabled = c.save.disabled = busy || c.done || c.saving;
    c.block.disabled = busy || c.saving;
  }
  const rows = remaining();
  const count = controls.filter(c => !c.row.hidden && !c.done && c.pending).length;
  $("bulkBox").hidden = !controls.length;
  const destination = currentJob?.countryId === 0 ?
    data.countries.find(c => c.id === selectedCountry)?.name || "Tất cả quốc gia" : currentJob?.country;
  for (const button of $("resultCountry").children) button.disabled = busy;
  $("bulkHint").textContent = (rows.length ? destination + " · " + rows.length + " nhóm có thể lưu." : "") +
    (count ? " Có " + count + " nhóm cần xác nhận quốc gia riêng." : "");
  $("saveAll").hidden = !rows.length && !busy;
  $("saveAll").disabled = busy || controls.some(c => c.saving);
  const filtered = currentJob?.countryId === 0 && selectedCountry;
  $("saveAll").textContent = busy ? "Đang lưu vào Odoo…" :
    (filtered ? "Xác nhận và lưu nhóm đang lọc" : "Xác nhận và lưu tất cả vào Odoo") + " (" + rows.length + ")";
  const total = type => entries.filter(e => e.state === type).length;
  $("bulkStatus").textContent = entries.length ? "Đã lưu " + total("saved") + " · Trùng " + total("duplicate") +
    " · Lỗi " + total("error") + (busy ? " · Còn " + total("waiting") : "") : "";
  if (busy || state) {
    $("aiSearch").disabled = $("recheck").disabled = busy || Boolean(currentJob?.running);
  }
}

$("saveAll").onclick = async () => {
  if ($("saveAll").disabled || !currentJob || currentJob.countryId !== Number(ui.country.value)) return;
  const rows = remaining().map(c => ({ url: c.url, industryId: Number(c.select.value) }));
  if (!rows.length || rows.some(r => !r.industryId)) {
    $("bulkStatus").textContent = "Chọn ngành cho từng nhóm trước khi lưu.";
    return;
  }
  submitting = true;
  updateBulk();
  try {
    const { entries } = await send("AI_SAVE_ALL", { uid, batch: currentJob.batch, countryId: currentJob.countryId, rows });
    bulkState = { uid, batch: currentJob.batch, entries, running: false };
    refreshCounts();
  } catch (error) {
    bulkState = null;
    note(error.message);
  } finally {
    submitting = false;
    updateBulk();
    if (!bulkState) $("aiSearch").disabled = $("recheck").disabled = false;
  }
};

function showResult(item, verdict, countryId) {
  const pending = verdict?.status === "confirmCountry";
  const assigned = verdict?.status === "assigned";
  if (!assigned && !pending && (verdict?.countryMatch !== true || verdict.status !== "approved" || !verdict.place)) return;
  const row = element("article", "", $("results"));
  row.dataset.url = item.url;
  const destination = data.countries.find(c => c.id === countryId);
  element("strong", (currentJob?.countryId === 0 ? destination?.name + " · " : "") + (item.name || "Nhóm Facebook"), row);
  element("small", [item.url, item.members ? item.members.toLocaleString("vi-VN") + " thành viên" : "", item.privacy === "private" ? "Riêng tư" : item.privacy === "public" ? "Công khai" : ""].filter(Boolean).join(" · "), row);
  const target = industries.find(i => i.id === Number(verdict?.industryId || item.industryId));
  const approved = target && (assigned || verdict?.status === "approved");
  element("p", (assigned ? "Gán thủ công · " : approved ? (item.fromAbout ? "Giới thiệu: " : "Địa điểm: ") + verdict.place + " · " : "Chờ xác nhận · ") +
    (verdict?.reason || "Chưa đủ bằng chứng"), row);
  const actions = element("div", "", row);
  actions.className = "flex";
  const select = element("select", "", actions);
  select.style.width = "auto";
  select.style.maxWidth = "100%";
  select.add(new Option("Chọn ngành sau khi kiểm tra", ""));
  for (const i of industries) select.add(new Option(i.name, i.id));
  if (target) select.value = target.id;
  select.onchange = () => note("Ô đích đã thay đổi. Kiểm tra ngành trước khi lưu.");
  const save = element("button", pending ? "Xác nhận quốc gia" : "Lưu vào Social360", actions);
  save.className = "primary";
  save.onclick = async () => {
    if (!select.value || blocked.has(item.url)) return note("Kiểm tra ngành và danh sách chặn.");
    if ((!approved || Number(select.value) !== target.id) && save.dataset.confirm !== select.value) {
      save.dataset.confirm = select.value;
      save.textContent = pending ? "Đúng thị trường " + destination.name + ", lưu nhóm" : "Đã kiểm tra, xác nhận lưu";
      return;
    }
    control.saving = true;
    updateBulk();
    try {
      const result = await send("AI_SAVE", { uid, countryId, confirmCountry: pending && save.dataset.confirm === select.value, industryId: Number(select.value), url: item.url, name: item.name, members: item.members, privacy: item.privacy });
      refreshCounts();
      control.done = true;
      save.textContent = result.duplicate ? "Đã có trong ô" : "Đã lưu";
    } catch (error) {
      note(error.message);
    } finally {
      control.saving = false;
      updateBulk();
    }
  };
  row.hidden = blocked.has(item.url);
  copyButton(actions, "Chép link", item.url);
  const block = element("button", "Chặn", actions);
  block.onclick = () => changeBlock(item.url, true);
  const control = { countryId, row, select, save, block, pending, url: item.url, done: false, saving: false, error: element("small", "", row) };
  controls.push(control);
}


function copyButton(parent, label, url) {
  const btn = element("button", label, parent);
  btn.title = url;
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = "Đã chép";
      setTimeout(() => btn.textContent = label, 1500);
    } catch { note("Không thể sao chép link."); }
  };
}

let quotaTimer;
function showWait(job) {
  if (quotaTimer) clearInterval(quotaTimer);
  function tick() {
    const seconds = Math.max(0, Math.ceil(((job?.retryAt || 0) - Date.now()) / 1000));
    const same = $("aiModel").value.trim() === job?.model;
    $("aiSearch").disabled = Boolean(job?.running || (seconds && same));
    $("countdown").textContent = seconds && same
      ? (job.running ? "Tự thử lại sau " : "Có thể bấm tìm lại sau ") + seconds + " giây." : "";
    if (!seconds && quotaTimer) clearInterval(quotaTimer);
  }
  tick();
  if (job?.retryAt > Date.now()) quotaTimer = setInterval(tick, 1000);
  $("aiModel").disabled = Boolean(job?.running);
  $("recheck").disabled = Boolean(job?.running);
  $("aiModel").oninput = tick;
}

let pendingRows = [];
function fillCountries(select) {
  select.replaceChildren();
  select.add(new Option("Chọn quốc gia…", ""));
  for (const c of data.countries) select.add(new Option(c.name, c.id));
  select.value = "";
}

function updateAssignment() {
  const count = pendingRows.filter(r => r.select.value).length;
  $("assignCountries").textContent = "Phân quốc gia (" + count + ")";
  $("assignCountries").disabled = !count;
  const checked = pendingRows.filter(r => r.check.checked).length;
  $("checkPending").checked = checked === pendingRows.length && checked > 0;
  $("checkPending").indeterminate = checked > 0 && checked < pendingRows.length;
  $("assignStatus").textContent = "";
}

function assignCommon() {
  for (const r of pendingRows) if (r.check.checked) r.select.value = $("commonCountry").value;
  updateAssignment();
}
$("commonCountry").onchange = assignCommon;
$("checkPending").onchange = () => {
  for (const r of pendingRows) r.check.checked = $("checkPending").checked;
  if ($("commonCountry").value && $("checkPending").checked) assignCommon();
  else updateAssignment();
};

function renderUnassigned(job) {
  const pending = job.unassigned || [];
  if (job.running || !pending.length) return;
  $("unassigned").hidden = false;
  $("unassigned").open = !job.results?.length;
  $("unassignedLabel").textContent = "Phân quốc gia cho " + pending.length + " nhóm chưa xếp ô";
  fillCountries($("commonCountry"));
  for (const item of pending) {
    const row = element("article", "", $("unassignedRows"));
    const label = element("label", "", row);
    label.className = "check";
    const check = element("input", "", label);
    check.type = "checkbox";
    element("strong", item.name, label);
    element("small", item.reason, row);
    const actions = element("div", "", row);
    actions.className = "flex";
    const select = element("select", "", actions);
    select.setAttribute("aria-label","Quốc gia của " + item.name);
    fillCountries(select);
    check.onchange = () => {
      if (check.checked && $("commonCountry").value) select.value = $("commonCountry").value;
      if (!check.checked && select.value === $("commonCountry").value) select.value = "";
      updateAssignment();
    };
    select.onchange = () => { check.checked = false; updateAssignment(); };
    copyButton(actions,"Chép link",item.url);
    pendingRows.push({url:item.url,select,check});
  }
  updateAssignment();
}

$("assignCountries").onclick = async () => {
  const assignments = pendingRows.filter(r=>r.select.value).map(r=>({url:r.url,countryId:Number(r.select.value)}));
  if (!assignments.length || $("assignCountries").disabled) return;
  $("assignCountries").disabled = true;
  $("assignStatus").textContent = "Đang phân nhóm…";
  try {
    await send("AI_ASSIGN", {uid,batch:currentJob.batch,assignments});
    $("filterBox").scrollIntoView?.({block:"start"});
  } catch(error) {
    $("assignStatus").textContent = error.message;
    $("assignCountries").disabled = false;
  }
};

function modeHint() {
  const mode = $("searchMode").value;
  $("modeHint").textContent = mode === "fast" ? "Tối đa 2 lượt tìm, đọc thêm 4 trang Giới thiệu."
    : mode === "deep" ? "Tối đa 6 lượt tìm, đọc thêm 50 trang Giới thiệu."
    : "Tối đa 4 lượt tìm, đọc thêm 30 trang Giới thiệu.";
}
$("searchMode").onchange = modeHint;
modeHint();
let elapsedTimer, statusTimer;
async function checkRunningJob(job) {
  try {
    const state = await send("AI_STATUS", {uid, batch:job.batch});
    if (!state.running && currentJob === job) {
      const {aiJob} = await chrome.storage.session.get("aiJob");
      if (currentJob === job) renderJob(aiJob);
    }
  } catch (error) {
    if (currentJob === job) note(error.message);
  }
}
function renderPerformance(job) {
  if (elapsedTimer) clearInterval(elapsedTimer);
  if (statusTimer) clearInterval(statusTimer);
  if (job?.running && typeof setInterval === "function") statusTimer = setInterval(() => checkRunningJob(job), 15000);
  const stats = job?.stats;
  $("metrics").hidden = !stats;
  $("livePreview").hidden = !job?.running || !job.preview?.length;
  $("liveRows").replaceChildren();
  if (!stats) return;
  const seconds = ms => (ms / 1000).toFixed(1) + "s";
  const tick = () => {
    $("elapsed").textContent = seconds(job.running ? Date.now() - job.batch : stats.elapsed)
      + " · " + stats.calls + " lần gọi Gemini · " + stats.hits + " nhóm từ kết quả đã lưu";
  };
  tick();
  if (job.running && typeof setInterval === "function") elapsedTimer = setInterval(tick,1000);
  $("metricsLine").textContent = stats.searches + " lượt tìm Facebook · " + stats.about + " trang Giới thiệu" +
    (stats.pagesReused ? " · Dùng lại " + stats.pagesReused + " trang tìm kiếm" : "") +
    (stats.scanned != null ? " · Đã đối chiếu " + stats.scanned + " mục tự động và " + (stats.saved || 0) + " nhóm đã xác minh. Dùng lại " + (stats.reused || 0) + " nhóm" : "") +
    (stats.keywordHit ? " · Dùng lại từ khóa" : "") + (stats.cacheWriteFailed ? " · Không lưu được kết quả" : "");
  $("phaseTimes").textContent = ["Từ khóa","Tìm và lọc","Phân loại","Kiểm chứng"]
    .map((label,i)=>label + " " + seconds(stats.times[i+1] || 0)).join(" · ");
  if (!$("livePreview").hidden) {
    $("liveCount").textContent = "Đang xử lý " + job.preview.length + " nhóm · Xem trước";
    for (const item of job.preview) {
      const country = data.countries.find(c=>c.id === item.countryId);
      element("div", (item.verified ? "✓ " : "") + (country ? country.name + " · " : "") + item.name, $("liveRows"));
    }
  }
}

function renderJob(job) {
  if (job?.uid !== uid) job = null;
  controls.length = 0;
  currentJob = job;
  renderPerformance(job);
  $("filterBox").hidden = $("unassigned").hidden = true;
  $("unassignedRows").replaceChildren();
  $("resultCountry").replaceChildren();
  pendingRows = [];
  selectedCountry = 0;
  $("bulkBox").hidden = true;
  $("results").replaceChildren();
  $("sources").replaceChildren();
  const active = Boolean(job?.running || job?.paused);
  $("aiSearch").disabled = $("aiSearch").hidden = active;
  $("stop").hidden = $("searchControls").hidden = !active;
  $("pause").textContent = job?.paused ? "Tiếp tục" : "Tạm dừng";
  $("acknowledge").disabled = Boolean(job?.running);
  showWait(job);
  $("recheck").disabled = active;
  $("reviewBatch").hidden = !job?.autoCount;
  if (job?.autoCount) {
    $("reviewBatch").textContent = "Xem các nhóm đã đưa vào danh sách chặn (" + job.autoCount + ")";
    $("reviewBatch").onclick = () => openBlacklist(job.batch);
  }
  note(job ? [job.country, job.industry, job.text].join(" · ") : "");
  if (job && job.countryId !== Number(ui.country.value)) {
    note("Đã đổi quốc gia. Bấm tìm để lấy kết quả cho nước đang chọn.");
    return;
  }
  if (job?.countryId === 0) {
    countrySummary(job.results || []);
    renderUnassigned(job);
  }
  for (const { item, verdict } of job?.results || []) {
    showResult(item, verdict, job.countryId || verdict.countryId);
  }
  filterResults();
  if (job?.sources?.length) {
    const sources = element("details", "", $("sources"));
    element("summary", "Sao chép nguồn kiểm chứng", sources);
    for (const source of job.sources) copyButton(sources, source.title, source.url);
  }
}

async function initSearch(userId) {
  uid = userId;
  showProtection(await send("AI_PROTECTION"));
  await renderBlocks();
  industries = data.industries;
  const { pendingUpgrade } = await chrome.storage.local.get("pendingUpgrade");
  if (pendingUpgrade?.uid === uid && !(await chrome.storage.session.get("aiJob")).aiJob) {
    const target = industries.find(i=>i.id === pendingUpgrade.industryId || industryLabel(i) === pendingUpgrade.industry);
    if (target) {
      const unassigned = pendingUpgrade.rows.filter(r => FeGroupUrl.facebookGroup(r.url) === r.url);
      await chrome.storage.session.set({ aiJob: {uid, batch:Date.now(), countryId:0, country:"Tất cả quốc gia",
        industry:pendingUpgrade.industry, industryId:target.id, running:false, results:[], unassigned,
        text:"Đã khôi phục " + unassigned.length + " nhóm chưa xếp ô."} });
      await chrome.storage.local.remove("pendingUpgrade");
    }
  }
  const { aiJob, aiBulk } = await chrome.storage.session.get(["aiJob", "aiBulk"]);
  bulkState = aiBulk;
  if (bulkState?.running && !(await send("AI_BULK_STATUS")).running) bulkState.running = false;
  if (aiJob?.uid === uid && aiJob.mode) {
    $("searchMode").value = aiJob.mode;
    $("minMembers").value = aiJob.minMembers ?? "";
    $("maxMembers").value = aiJob.maxMembers ?? "";
    $("useCache").checked = aiJob.cachePreference ?? (aiJob.useCache !== false);
    modeHint();
  }
  if (aiJob?.uid === uid && aiJob.model) $("aiModel").value = aiJob.model;
  if (aiJob?.running && aiJob.uid === uid && !(await send("AI_STATUS", {uid,batch:aiJob.batch})).running) {
    const latest = (await chrome.storage.session.get("aiJob")).aiJob;
    if (latest?.running) {
      latest.running = false;
      latest.text = "Tiến trình bị gián đoạn. Bạn có thể tìm lại.";
    }
    return renderJob(latest);
  }
  renderJob(aiJob);
}

ui.industry.addEventListener("change", renderBlocks);
ui.sector.addEventListener("change", renderBlocks);
ui.country.addEventListener("change", async () => {
  await renderBlocks();
  renderJob((await chrome.storage.session.get("aiJob")).aiJob);
});
$("stop").onclick = async () => {
  const batch = currentJob?.batch;
  if (!batch) return;
  $("stop").disabled = $("pause").disabled = true;
  $("stop").textContent = "Đang dừng…";
  try {
    const {job} = await send("AI_STOP", {uid, batch});
    const latest = job || (await chrome.storage.session.get("aiJob")).aiJob;
    if (currentJob?.batch === batch) renderJob(latest);
    if (latest?.batch === batch && latest.running) await checkRunningJob(latest);
  } catch (error) {
    note("Chưa dừng được. " + error.message);
  } finally {
    $("stop").disabled = $("pause").disabled = false;
    $("stop").textContent = "Dừng tìm";
  }
};
$("pause").onclick = () => send(currentJob?.paused ? "AI_RESUME" : "AI_PAUSE", {uid})
  .catch(error => note(error.message));
$("aiSearch").onclick = () => startSearch(false);
$("recheck").onclick = () => startSearch(true);
async function startSearch(recheck) {
  const bounds = {};
  if (!recheck) {
    for (const id of ["minMembers", "maxMembers"]) {
      const field = $(id);
      if (!field.reportValidity()) return;
      if (field.value) bounds[id] = Number(field.value);
    }
    if (bounds.minMembers > bounds.maxMembers) return note("Số thành viên tối đa phải bằng hoặc lớn hơn mức tối thiểu.");
  }
  if (!ui.country.value || !ui.industry.value) return note("Chọn quốc gia và ngành trước.");
  if (!(await chrome.storage.session.get("geminiKey")).geminiKey) {
    if ($("keyPanel").hidden) setKeyPanel(true);
    else $("keyInput").focus();
    $("keyNotice").textContent = "Hãy lưu khóa Gemini để tìm tự động.";
    return;
  }
  $("recheck").disabled = $("aiSearch").disabled = true;
  try {
    const selected = data.countries.find(c => c.id === Number(ui.country.value));
    if ($("suggestMore").disabled && !suggestedWords.length) resetSuggestions();
    await send("AI_START", {
      ...bounds,
      ...searchKeywords(),
      savedOnly: Boolean(protection && protection.used >= protection.limit && protection.resetAt > Date.now()),
      recheck, mode: $("searchMode").value || "balanced", useCache: $("useCache").checked !== false, countryCode: selected?.code, countryName: selected?.name,
      otherCountries: data.countries.filter(c => c.id !== selected?.id).map(({id,code,name}) => ({id,code,name})),
      uid, model: $("aiModel").value.trim(), countryId: Number(ui.country.value), industryId: Number(ui.industry.value),
      country: ui.country.selectedOptions[0].text, industry: ui.industry.selectedOptions[0].text,
      keyword: ui.keyword.value.trim().slice(0, 150), limit: Number($("limit").value),
      industries: industries.map(i => [i.id, i.name])
    });
  } catch (error) {
    $("recheck").disabled = $("aiSearch").disabled = false;
    note(error.message);
  }
};
function openBlacklist(batch = null) {
  filterBatch = batch;
  $("feedback").textContent = "";
  $("blocked").hidden = false;
  $("blocked").scrollIntoView?.({ block: "start" });
  if (!batch) $("link").focus();
  return renderBlocks();
}
$("aiBlacklist").onclick = () => $("blocked").hidden ? openBlacklist() : $("blocked").hidden = true;
$("allBlocks").onclick = () => openBlacklist();
$("closeBlocked").onclick = () => $("blocked").hidden = true;
renderBlocks();
