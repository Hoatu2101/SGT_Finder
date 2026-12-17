// Popup: đăng nhập Social360, chọn ô (Country × Ngành nghề) của ma trận Frontier Expansion, mở trang tìm group.
"use strict";

const $ = (id) => document.getElementById(id);
const ui = {
  loginBox: $("loginBox"), mainBox: $("mainBox"), loginForm: $("loginForm"), login: $("login"),
  password: $("password"), loginButton: $("loginButton"), who: $("who"), logout: $("logoutButton"),
  country: $("country"), sector: $("sector"), industry: $("industry"), active: $("active"), counts: $("counts"),
  keyword: $("keyword"), chips: $("chips"), withCountry: $("withCountry"),
  searchFacebook: $("searchFacebook"), searchLinkedin: $("searchLinkedin"), status: $("status"),
};
const data = { countries: [], groups: [], industries: [], socials: {} };

async function send(type, extra = {}) {
  let res;
  try {
    res = await chrome.runtime.sendMessage({ type, ...extra });
  } catch {
    res = null;
  }
  if (typeof res?.ok !== "boolean") {
    $("updatePanel").hidden = false;
    throw new Error("Tiện ích nền không phản hồi. Bấm Tải lại tiện ích rồi mở lại cửa sổ này.");
  }
  if (!res.ok) {
    const error = new Error(res.error || "Social360 chưa xử lý được yêu cầu. Vui lòng thử lại.");
    error.expired = res?.expired;
    throw error;
  }
  return res;
}

function status(text, error = false) {
  ui.status.textContent = text || "";
  ui.status.classList.toggle("is-error", Boolean(error));
}

function option(value, label) {
  const o = document.createElement("option");
  o.value = String(value);
  o.textContent = label;
  return o;
}

function industryLabel(i) {
  return i.code ? `${i.code}. ${i.name}` : i.name;
}

async function getCell() {
  const { feCell } = await chrome.storage.local.get("feCell");
  return feCell || {};
}

async function saveCell() {
  const country = data.countries.find((c) => String(c.id) === ui.country.value);
  const industry = data.industries.find((i) => String(i.id) === ui.industry.value);
  ui.active.disabled = !country;
  ui.withCountry.disabled = !country;
  const cell = {
    allCountries: ui.country.value === "0",
    markerPreference: ui.active.checked,
    active: ui.active.checked && Boolean(country && industry),
    countryId: country?.id || 0,
    countryCode: country?.code || "",
    countryName: country?.name || "",
    industryId: industry?.id || 0,
    industryName: industry?.name || "",
    sectorId: Number(ui.sector.value || 0),
  };
  renderChips(industry);
  await chrome.storage.local.set({ feCell: cell });
  await refreshCounts();
}

function sectorIndustries() {
  const sector = Number(ui.sector.value || 0);
  return data.industries.filter(i => !sector || i.group_id?.[0] === sector);
}

function fillIndustries(selectedId) {
  const list = sectorIndustries();
  ui.industry.replaceChildren(...list.map((i) => option(i.id, industryLabel(i))));
  if (list.some((i) => String(i.id) === String(selectedId))) ui.industry.value = String(selectedId);
}

function keywordsOf(industry) {
  return String(industry?.keywords || "")
    .split(/[,;\n]/)
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 8);
}

let suggestionTimer, suggestionVersion = 0, suggestionOwner, suggestionScope = "", suggestedWords = [];
function keywordContext() {
  const i = data.industries.find(row => row.id === Number(ui.industry.value));
  if (!i) return null;
  const groupId = i.group_id?.[0] || Number(ui.sector.value);
  const parent = data.groups.find(row => row.id === groupId);
  const country = data.countries.find(row => row.id === Number(ui.country.value));
  return {
    uid: suggestionOwner, industryId:i.id, industry:i.name, code:i.code || "",
    industryGroup: parent?.name || i.group_id?.[1] || "", groupId,
    seeds: keywordsOf(i), country:country?.name || "", countryCode:country?.code || ""
  };
}

function highlightKeyword() {
  for (const button of $("aiChips").children) {
    button.setAttribute("aria-pressed", String(button.textContent === ui.keyword.value));
  }
}

function chooseKeyword(word) {
  delete ui.keyword.dataset.history;
  ui.keyword.value = word;
  ui.keyword.dataset.auto = "";
  highlightKeyword();
}

function resetSuggestions() {
  clearTimeout(suggestionTimer);
  suggestionVersion++;
  suggestionScope = "";
  suggestedWords = [];
  $("aiChips").replaceChildren();
  $("suggestMore").disabled = false;
  $("suggestMore").textContent = "Gợi ý AI";
  $("suggestNote").textContent = "Chọn một gợi ý để điền từ khóa";
}

function queueSuggestions(refresh = false) {
  const context = keywordContext();
  if (!context || !suggestionOwner) return resetSuggestions();
  const scope = JSON.stringify(context);
  if (!refresh && suggestionScope === scope) return;
  resetSuggestions();
  suggestionScope = scope;
  const version = suggestionVersion;
  $("suggestNote").textContent = "Gemini đang gợi ý…";
  $("suggestMore").disabled = true;
  suggestionTimer = setTimeout(async () => {
    try {
      const { words } = await send("AI_SUGGEST", {context, refresh});
      if (version !== suggestionVersion || JSON.stringify(keywordContext()) !== scope) return;
      suggestedWords = words;
      $("suggestNote").textContent = "Gemini · " + (context.industryGroup || context.industry);
      $("suggestMore").textContent = "Gợi ý khác";
      for (const word of words) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = word;
        button.onclick = () => chooseKeyword(word);
        $("aiChips").append(button);
      }
      highlightKeyword();
    } catch (error) {
      if (version !== suggestionVersion) return;
      $("suggestNote").textContent = error.message;
    } finally {
      if (version === suggestionVersion) $("suggestMore").disabled = false;
    }
  }, refresh ? 0 : 500);
}

function searchKeywords() {
  const context = keywordContext();
  const word = ui.keyword.value.trim();
  return {
    keywordContext: context,
    suggested: JSON.stringify(context) === suggestionScope && suggestedWords.includes(word)
      ? [word, ...suggestedWords.filter(w => w !== word)] : []
  };
}

$("suggestMore").onclick = () => queueSuggestions(true);
ui.keyword.addEventListener("focus", () => queueSuggestions());
for (const field of [ui.country, ui.industry, ui.sector]) {
  field.addEventListener("change", () => {
    resetSuggestions();
    // The sector listener repopulates industries synchronously.
    queueMicrotask(() => queueSuggestions());
  });
}

function sectorKeywords(industry) {
  const words = keywordsOf(industry);
  if (!industry || !Number(ui.sector.value)) return words;
  const seen = new Set(words.map(word => word.toLowerCase()));
  for (const sibling of sectorIndustries()) {
    if (words.length >= 8) break;
    if (sibling.id === industry.id) continue;
    const word = keywordsOf(sibling).find(term => !seen.has(term.toLowerCase()));
    if (word) {
      words.push(word);
      seen.add(word.toLowerCase());
    }
  }
  return words;
}

let historyVersion = 0;
$("clearHistory").onclick = async () => {
  if (!suggestionOwner || !confirm("Xóa lịch sử từ khóa của bạn cho mọi quốc gia và ngành trên trình duyệt này?")) return;
  try {
    await KeywordHistory.clear(suggestionOwner);
    $("historyStatus").textContent = "Đã xóa lịch sử từ khóa. Các nhóm trên Social360 vẫn được giữ nguyên.";
  } catch {
    $("historyStatus").textContent = "Chưa xóa được lịch sử. Hãy thử lại.";
  }
};
async function renderHistory() {
  const version = ++historyVersion;
  $("history").hidden = true;
  $("historyWords").replaceChildren();
  const rows = await KeywordHistory.best(suggestionOwner, Number(ui.country.value), Number(ui.industry.value))
    .catch(() => []);
  if (version !== historyVersion) return;
  for (const { query, count } of rows) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = query + " · " + count + " nhóm";
    button.onclick = () => {
      chooseKeyword(query);
      ui.keyword.dataset.history = query;
    };
    $("historyWords").append(button);
  }
  $("history").hidden = !rows.length;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[KeywordHistory.key(suggestionOwner)]) renderHistory();
});

function renderChips(industry) {
  renderHistory();
  const words = sectorKeywords(industry);
  ui.chips.replaceChildren(...words.map((word) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = word;
    b.addEventListener("click", () => chooseKeyword(word));
    return b;
  }));
  if (!ui.keyword.value || ui.keyword.dataset.auto === "1") {
    delete ui.keyword.dataset.history;
    ui.keyword.value = keywordsOf(industry)[0] || industry?.name || "";
    ui.keyword.dataset.auto = "1";
  }
}

async function refreshCounts() {
  if (ui.country.value === "0") {
    ui.counts.textContent = "AI tự phân quốc gia theo từng nhóm. Đánh dấu thủ công cần chọn một nước.";
    return;
  }
  ui.counts.textContent = "";
  try {
    const { counts } = await send("CELL_COUNTS");
    const parts = [];
    if ("facebook" in counts) parts.push(`Facebook ${counts.facebook}`);
    if ("linkedin" in counts) parts.push(`LinkedIn ${counts.linkedin}`);
    ui.counts.textContent = parts.length ? `Nhóm đã lưu: ${parts.join(" · ")} nhóm.` : "";
    if (!data.socials.facebook || !data.socials.linkedin) {
      ui.counts.textContent += " Social360 thiếu Social Media Facebook hoặc LinkedIn (Configuration → Social Media).";
    }
  } catch (error) {
    ui.counts.textContent = error.message;
  }
}

function searchQuery() {
  const word = ui.keyword.value.trim();
  const country = data.countries.find((c) => String(c.id) === ui.country.value);
  const name = country?.name;
  const append = ui.withCountry.checked && name && !word.toLowerCase().includes(name.toLowerCase());
  return [word, append ? name : ""].filter(Boolean).join(" ");
}

function openSearch(social) {
  const q = searchQuery();
  if (!q) {
    status("Nhập từ khóa trước.", true);
    return;
  }
  if (!ui.active.checked) {
    status("Đang tắt đánh dấu: bật lên để thấy nút thêm nhóm trên trang.", true);
  }
  const url = social === "facebook"
    ? `https://www.facebook.com/search/groups/?q=${encodeURIComponent(q)}`
    : `https://www.linkedin.com/search/results/groups/?keywords=${encodeURIComponent(q)}`;
  navigator.clipboard.writeText(url).then(() => status("Đã sao chép link tìm kiếm."), () => status("Không thể sao chép.", true));
}

async function showMain(session) {
  suggestionOwner = session.uid;
  ui.loginBox.hidden = true;
  ui.mainBox.hidden = true;
  ui.who.textContent = `Social360: ${session.name || session.login || session.uid}`;
  status("Đang tải danh mục…");
  try {
    Object.assign(data, await send("OPTIONS"));
  } catch (error) {
    if (error.expired) throw error;
    status("Đã đăng nhập nhưng chưa tải được danh mục. " + error.message, true);
    $("retrySession").hidden = false;
    return;
  }
  const cell = await getCell();
  ui.country.replaceChildren(option(0, "Tất cả quốc gia"), ...data.countries.map((c) => option(c.id, c.code ? `${c.code} · ${c.name}` : c.name)));
  ui.country.value = cell.allCountries ? "0" : String(data.countries.find(c => c.id === cell.countryId)?.id || data.countries[0]?.id || 0);
  ui.sector.replaceChildren(option("", "Tất cả"), ...data.groups.map((g) => option(g.id, g.name)));
  if (data.groups.some((g) => g.id === cell.sectorId)) ui.sector.value = String(cell.sectorId);
  fillIndustries(cell.industryId);
  ui.active.checked = Boolean(cell.allCountries ? cell.markerPreference : cell.active);
  status(data.countries.length ? "" : "Social360 chưa có quốc gia để chọn.");
  await saveCell();
  ui.mainBox.hidden = false;
  try {
    await initSearch(session.uid);
  } catch (error) {
    if (error.expired) throw error;
    $("aiSearch").disabled = $("recheck").disabled = $("pageLimit").disabled = true;
    $("accountWarning").textContent = "Chưa thể bật tìm tự động. " + error.message;
    $("protection").classList.add("warning");
  }
}

function showLogin() {
  suggestionOwner = null;
  ui.keyword.value = "";
  delete ui.keyword.dataset.history;
  $("historyStatus").textContent = "";
  renderHistory();
  resetSuggestions();
  ui.mainBox.hidden = true;
  ui.loginBox.hidden = false;
  ui.login.focus();
}

ui.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  ui.loginButton.disabled = true;
  status("Đang đăng nhập…");
  try {
    const { session } = await send("LOGIN", { login: ui.login.value.trim(), password: ui.password.value });
    ui.password.value = "";
    await showMain(session);
  } catch (error) {
    if (error.expired) showLogin();
    else if (suggestionOwner) $("retrySession").hidden = false;
    status(error.message, true);
  } finally {
    ui.loginButton.disabled = false;
  }
});

ui.logout.addEventListener("click", async () => {
  await send("LOGOUT").catch(() => null);
  await chrome.storage.local.set({ feCell: { ...(await getCell()), active: false } });
  showLogin();
});

ui.country.addEventListener("change", () => {
  if (ui.keyword.value === ui.keyword.dataset.history) ui.keyword.dataset.auto = "1";
  saveCell();
});
ui.industry.addEventListener("change", () => { ui.keyword.dataset.auto = "1"; saveCell(); });
ui.sector.addEventListener("change", () => { fillIndustries(ui.industry.value); ui.keyword.dataset.auto = "1"; saveCell(); });
ui.active.addEventListener("change", saveCell);
ui.keyword.addEventListener("input", () => { delete ui.keyword.dataset.history; ui.keyword.dataset.auto = ""; highlightKeyword(); });
ui.searchFacebook.addEventListener("click", () => openSearch("facebook"));
ui.searchLinkedin.addEventListener("click", () => openSearch("linkedin"));

async function loadSession() {
  $("retrySession").hidden = true;
  status("Đang kiểm tra phiên Social360…");
  try {
    const { session } = await send("SESSION");
    if (session) await showMain(session);
    else {
      showLogin();
      status("");
    }
  } catch (error) {
    if (error.expired) showLogin();
    else $("retrySession").hidden = false;
    status(error.message, true);
  }
}
document.addEventListener("DOMContentLoaded", loadSession);
$("retrySession").onclick = loadSession;

function setKeyPanel(open) {
  $("keyPanel").hidden = !open;
  $("aiKey").setAttribute("aria-expanded", String(open));
  $("keyInput").value = "";
  $("keyNotice").textContent = "";
  if (open) $("keyInput").focus();
  else $("aiKey").focus();
}

function showKeyState(saved) {
  $("aiKey").textContent = saved ? "Đã lưu khóa Gemini" : "Kết nối Gemini";
  $("keyRemove").hidden = !saved;
  $("keyInput").placeholder = saved ? "Dán khóa mới để thay thế" : "Dán khóa vào đây";
}

async function updateKey(remove) {
  const geminiKey = $("keyInput").value.trim();
  if (!remove && (!geminiKey || /\s/.test(geminiKey))) {
    $("keyNotice").textContent = "Kiểm tra lại khóa, không để khoảng trắng bên trong.";
    return;
  }
  try {
    if (remove) await chrome.storage.session.remove("geminiKey");
    else await chrome.storage.session.set({ geminiKey });
    showKeyState(!remove);
    $("keyInput").value = "";
    $("keyNotice").textContent = remove ? "Đã xóa khóa." : "Đã lưu khóa trong phiên này.";
  } catch {
    $("keyNotice").textContent = "Không thể cập nhật khóa. Vui lòng thử lại.";
  }
}

$("aiKey").onclick = () => setKeyPanel($("keyPanel").hidden);
$("keyClose").onclick = () => setKeyPanel(false);
$("keyPanel").onsubmit = event => {
  event.preventDefault();
  return updateKey(false);
};
$("keyRemove").onclick = () => updateKey(true);
chrome.storage.session.get("geminiKey").then(({ geminiKey }) => showKeyState(Boolean(geminiKey)));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.geminiKey) {
    showKeyState(Boolean(changes.geminiKey.newValue));
    resetSuggestions();
    if (changes.geminiKey.newValue && suggestionOwner) queueSuggestions();
  }
});

const [major, minor, patch] = chrome.runtime.getManifest().version.split(".").map(Number);
if (major === 1 && (minor < 6 || (minor === 6 && !patch))) $("updatePanel").hidden = false;
$("reloadExtension").onclick = async () => {
    try {
      const { aiJob } = await chrome.storage.session.get("aiJob");
      if (aiJob?.countryId === 0 && aiJob.unassigned?.length && !aiJob.running) {
        const industryId = aiJob.industryId || data.industries.find(i => industryLabel(i) === aiJob.industry)?.id;
        await chrome.storage.local.set({ pendingUpgrade: {
          uid: aiJob.uid, industry: aiJob.industry, industryId: industryId || 0,
          rows: aiJob.unassigned.map(({url,name,reason}) => ({url,name,reason}))
        } });
      }
      chrome.runtime.reload();
    } catch {
      $("updatePanel").querySelector("p").textContent = "Chưa sao lưu được nhóm chưa xếp. Hãy thử lại.";
    }
};
