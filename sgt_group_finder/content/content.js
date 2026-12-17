// Trang tìm nhóm / trang nhóm của Facebook và LinkedIn: đánh dấu nhóm đã có trong ô đang chọn của ma trận
// Frontier Expansion, nhóm chưa có thì hiện nút "+ Thêm vào ô". Theo luồng "Find new groups" của GB Submit.
(() => {
  "use strict";
  if (window.__feGroupFinder) return;
  window.__feGroupFinder = true;

  const U = window.FeGroupUrl;
  const SOCIAL = U.socialOfHost(location.hostname);
  if (!SOCIAL) return;

  const MARK = "fegf-mark";
  const CARD = "fegf-existing-card";
  const HEADER = "fegf-header";
  const FLOAT = "fegf-float";
  const CHECKED = "fegfChecked";

  const state = { active: false, label: "", urls: new Set(), timer: null, lastUrl: location.href, error: "" };

  async function load(force = false) {
    try {
      const res = await chrome.runtime.sendMessage({ type: "CELL_INDEX", social: SOCIAL, force });
      state.active = Boolean(res?.ok && res.active);
      state.label = res?.label || "";
      state.urls = new Set(res?.urls || []);
      state.error = res?.error || (res?.ok ? "" : res?.error || "");
    } catch (error) {
      state.active = false;
      state.error = error.message;
    }
    clearMarks();
    updateHint();
    if (state.active) scan();
  }

  // ----- Trang

  function isSearchPage() {
    const p = location.pathname;
    return SOCIAL === "facebook"
      ? /^\/search\/groups\/?$/i.test(p) || /^\/groups\/(discover|search)\/?$/i.test(p)
      // LinkedIn: kết quả tìm group, tìm "Tất cả" (có mục Groups), danh sách "Groups" của mình.
      : /^\/search\/results\/(groups|all)\/?$/i.test(p) || /^\/groups\/?$/i.test(p);
  }

  function isGroupPage() {
    const p = location.pathname;
    // LinkedIn: trang group và các tab của nó (/groups/123/, /groups/123/about/, /groups/123/members/...).
    if (SOCIAL === "linkedin") return /^\/groups\/\d+(\/[\w-]+)*\/?$/i.test(p);
    if (!/^\/groups\/[^/?#]+\/?$/i.test(p)) return false;
    const q = new URLSearchParams(location.search);
    return !["multi_permalinks", "post_id", "story_fbid", "fbid"].some((k) => q.has(k)) && Boolean(U.groupKey(location.href));
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  // Tên group trong link: LinkedIn để tên trong <span aria-hidden="true">, phần chữ ẩn ("View group page"...) bỏ đi.
  function anchorName(anchor) {
    const visible = anchor.querySelector('span[aria-hidden="true"]');
    return cleanText(visible ? visible.textContent : anchor.textContent);
  }

  function isTitleAnchor(anchor) {
    const text = cleanText(anchor.textContent);
    if (text.length < 3 || text.length > 180) return false;
    if (/^(join|visit|view group|open|request to join|tham gia|truy cập|ghé thăm|xem nhóm|yêu cầu tham gia)$/i.test(text)) return false;
    if (/^\d[\d.,]*\s*(k|m)?\s*(members|thành viên)/i.test(text)) return false;
    return !anchor.closest('[role="button"], button');
  }

  // Khung kết quả chứa link: LinkedIn là <li>; Facebook lấy khối rộng, cao vừa phải gần nhất (như GB Submit).
  function resultCard(anchor) {
    if (SOCIAL === "linkedin") {
      return anchor.closest("li") || anchor.parentElement;
    }
    let node = anchor;
    const minWidth = Math.min(400, window.innerWidth * 0.55);
    const own = U.canonicalGroupUrl(anchor.href, location.origin);
    // Khung chứa link của group khác là khung của cả danh sách, không phải 1 kết quả.
    const onlyThisGroup = (box) => [...box.querySelectorAll('a[href*="/groups/"]')]
      .every((a) => { const u = U.canonicalGroupUrl(a.href, location.origin); return !u || u === own; });
    const found = [];
    for (let depth = 0; node && depth < 14; depth += 1, node = node.parentElement) {
      if (!(node instanceof HTMLElement)) continue;
      if (!onlyThisGroup(node)) break;
      const r = node.getBoundingClientRect();
      if (r.width > minWidth && r.height >= 70 && r.height <= 340) found.push({ node, w: r.width, h: r.height });
    }
    found.sort((a, b) => b.w - a.w || a.h - b.h);
    return found[0]?.node || anchor.parentElement;
  }

  // Read only group search cards, independently of manual tagging.
  if (SOCIAL === "facebook") chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !["FB_RESULTS", "FB_ABOUT"].includes(msg.type)) return;
    const notice = [document.title, ...Array.from(document.querySelectorAll(
      '[role="dialog"],[role="alert"],main h1,main h2,[role="main"] [role="heading"]'
    )).filter(el => !el.closest('[role="article"],[role="feed"]') && el.getClientRects().length)
      .map(el => el.innerText?.slice(0, 1200))].join(" ");
    if (/^\/(checkpoint|two_step_verification|challenge|captcha|auth_platform)/i.test(location.pathname) ||
        /confirm your identity|security check required|xác nhận danh tính|xác minh danh tính|kiểm tra bảo mật/i.test(notice)) {
      reply({ warning: "checkpoint" });
      return;
    }
    if (/temporarily blocked|we limit how often|you're restricted|try again later|tạm thời bị chặn|bị chặn tạm thời|chúng tôi giới hạn tần suất|bạn đang bị hạn chế|vui lòng thử lại sau/i.test(notice)) {
      reply({ warning: "limited" });
      return;
    }
    if (document.querySelector('input[name="pass"]') || /^\/login/.test(location.pathname)) {
      reply({ login: true });
      return;
    }
    if (msg.type === "FB_ABOUT") {
      if (!/^\/groups\/[^/]+\/about\/?$/.test(location.pathname) || U.canonicalGroupUrl(location.href) !== msg.url) return;
      const root = document.querySelector('[role="main"], main');
      if (!root) return;
      // Restrict evidence to the group introduction, excluding posts, sidebars and extension labels.
      const parts = [];
      for (const h of root.querySelectorAll('h2,h3,[role="heading"],[dir="auto"]')) {
        if (!/^(about|about this group|description|location|giới thiệu|giới thiệu về nhóm này|mô tả|vị trí)$/i.test(cleanText(h.textContent))) continue;
        let box = h.parentElement;
        for (let i=0; box && box !== root && i<5; i++, box=box.parentElement) {
          if (box.querySelector('[role="feed"],[role="article"],.fegf-mark')) break;
          const text = cleanText(box.innerText);
          if (text.length > 2400) break;
          if (text.length > cleanText(h.textContent).length + 3) {
            parts.push(text);
            break;
          }
        }
      }
      reply({ introduction: [...new Set(parts)].join(" ").slice(0,2400) });
      return;
    }
    if (!isSearchPage() || new URLSearchParams(location.search).get("q") !== msg.query) return;
    const root = document.querySelector('[role="main"], main') || document;
    const rows = new Map();
    for (const anchor of root.querySelectorAll('a[href*="/groups/"]')) {
      if (!isTitleAnchor(anchor) || anchor.closest('[role="navigation"],[role="banner"]')) continue;
      if (!/^\/groups\/[^/]+\/?$/.test(new URL(anchor.href).pathname)) continue;
      const url = U.facebookGroup(anchor.href);
      if (!url || rows.has(url)) continue;
      const card = resultCard(anchor);
      // Exclude our own injected country/industry labels from location evidence.
      let text = card?.innerText || anchor.textContent;
      for (const badge of card?.querySelectorAll?.("." + MARK) || []) text = text.replace(badge.textContent, "");
      text = cleanText(text);
      rows.set(url, { url, cardText: text.slice(0, 600), name: anchorName(anchor), members: U.parseMembers(text), privacy: U.parsePrivacy(text) });
      if (rows.size >= 40) break;
    }
    reply({ rows: [...rows.values()] });
  });

  function scan() {
    if (!state.active) return;
    if (isSearchPage()) {
      scanResults();
    } else if (isGroupPage()) {
      if (SOCIAL === "linkedin") scanFloat();
      else scanHeader();
    } else {
      document.querySelectorAll(`.${HEADER}, .${FLOAT}`).forEach((n) => n.remove());
    }
  }

  // LinkedIn bản mới (12/2026): cả thẻ kết quả là MỘT link <a href="/groups/<id>/"> chứa các <p>
  // (tên, "Nhóm riêng tư/công khai", "139.288 thành viên", mô tả) và nút "Tham gia".
  function isLinkedinCardAnchor(anchor) {
    return SOCIAL === "linkedin" && Boolean(anchor.querySelector('p, [role="listitem"]'));
  }

  function scanLinkedinCard(anchor) {
    const url = U.canonicalGroupUrl(anchor.href, location.origin);
    if (!url) return;
    const holder = anchor.parentElement;
    if (!holder || holder.querySelector(`:scope > .fegf-row[data-url="${url}"]`)) return;
    const lines = [...anchor.querySelectorAll("p")].map((p) => cleanText(p.textContent)).filter(Boolean);
    const meta = lines.slice(1, 4).join(" · ");
    const info = {
      url,
      name: lines[0] || anchorName(anchor),
      members: U.parseMembers(meta),
      privacy: U.parsePrivacy(lines[1] || meta),
      source: "linkedin search",
    };
    const row = document.createElement("div");
    row.className = "fegf-row";
    row.dataset.url = url;
    if (state.urls.has(U.normalizeUrl(url))) {
      anchor.classList.add(CARD);
      row.append(existingBadge());
    } else {
      row.append(addButton(info));
    }
    // Chèn sau link (không lồng nút vào trong link để bấm không mở trang group).
    anchor.insertAdjacentElement("afterend", row);
  }

  function scanResults() {
    for (const anchor of document.querySelectorAll('a[href*="/groups/"]')) {
      // Thẻ LinkedIn: quét lại mỗi lần (LinkedIn vẽ lại danh sách có thể xoá dòng nút), chống trùng bằng data-url.
      if (isLinkedinCardAnchor(anchor)) {
        scanLinkedinCard(anchor);
        continue;
      }
      if (anchor.dataset[CHECKED]) continue;
      anchor.dataset[CHECKED] = "1";
      if (!isTitleAnchor(anchor)) continue;
      const url = U.canonicalGroupUrl(anchor.href, location.origin);
      if (!url) continue;
      const card = resultCard(anchor);
      if (!card || card.querySelector(`.${MARK}`)) continue;
      const text = card.innerText || "";
      const info = {
        url,
        name: anchorName(anchor),
        members: U.parseMembers(text),
        privacy: U.parsePrivacy(text),
        source: `${SOCIAL} search`,
      };
      const target = anchor.closest("span") || anchor.parentElement || card;
      if (state.urls.has(U.normalizeUrl(url))) {
        card.classList.add(CARD);
        target.append(existingBadge());
      } else {
        target.append(addButton(info));
      }
    }
  }

  function groupHeading() {
    const nodes = [...document.querySelectorAll('h1, [role="heading"][aria-level="1"], h2, [role="heading"][aria-level="2"]')];
    const limit = Math.max(500, window.innerHeight * 0.7);
    return nodes
      .map((node) => {
        const r = node.getBoundingClientRect();
        const text = cleanText(node.textContent);
        if (text.length < 2 || text.length > 220 || r.width <= 0 || r.height < 16 || r.bottom <= 0 || r.top > limit) return null;
        const level = node.getAttribute("aria-level");
        const semantic = node.tagName === "H1" || level === "1" ? 500 : 260;
        const size = parseFloat(getComputedStyle(node).fontSize) || 0;
        return { node, score: semantic + (node.closest('[role="main"], main') ? 120 : 0) + size * 10 - Math.max(r.top, 0) };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)[0]?.node || null;
  }

  function scanHeader() {
    const url = U.canonicalGroupUrl(location.href);
    const shown = [...document.querySelectorAll(`.${HEADER}`)];
    if (shown.some((n) => n.dataset.url === url && n.getClientRects().length)) return;
    shown.forEach((n) => n.remove());
    const heading = groupHeading();
    if (!heading || !url) return;
    const main = heading.closest('[role="main"], main') || document.body;
    const text = (main.innerText || "").slice(0, 4000);
    const wrap = document.createElement("div");
    wrap.className = HEADER;
    wrap.dataset.url = url;
    if (state.urls.has(U.normalizeUrl(url))) {
      wrap.append(existingBadge());
    } else {
      wrap.append(addButton({
        url,
        name: cleanText(heading.textContent),
        members: U.parseMembers(text),
        privacy: U.parsePrivacy(text),
        source: `${SOCIAL} group page`,
      }));
    }
    heading.insertAdjacentElement("afterend", wrap);
  }

  // LinkedIn đổi giao diện trang group thường xuyên: nút nằm cố định ở góc dưới phải, không phụ thuộc vị trí tiêu đề.
  function scanFloat() {
    const url = U.canonicalGroupUrl(location.href);
    const shown = document.querySelector(`.${FLOAT}`);
    if (shown && shown.dataset.url === url) return;
    shown?.remove();
    if (!url) return;
    const heading = groupHeading();
    const name = heading ? cleanText(heading.textContent) : cleanText(document.title.replace(/\|\s*LinkedIn.*$/i, ""));
    const main = document.querySelector('main, [role="main"]') || document.body;
    const text = (main.innerText || "").slice(0, 4000);
    const box = document.createElement("div");
    box.className = FLOAT;
    box.dataset.url = url;
    const title = document.createElement("span");
    title.className = "fegf-float-title";
    title.textContent = name || "Nhóm LinkedIn";
    box.append(title);
    if (state.urls.has(U.normalizeUrl(url))) {
      box.append(existingBadge());
    } else {
      box.append(addButton({
        url,
        name,
        members: U.parseMembers(text),
        privacy: U.parsePrivacy(text),
        source: "linkedin group page",
      }));
    }
    document.body.append(box);
  }

  // ----- Nút / nhãn

  function existingBadge() {
    const el = document.createElement("span");
    el.className = `${MARK} fegf-existing`;
    el.textContent = `Đã lưu · ${state.label}`;
    el.title = "Nhóm này đã được lưu cho quốc gia và ngành đang chọn.";
    return el;
  }

  function addButton(info) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `${MARK} fegf-add`;
    btn.textContent = `+ Thêm nhóm · ${state.label}`;
    btn.title = info.members ? `${info.members.toLocaleString("vi-VN")} thành viên` : "";
    btn.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      await submit(btn, info);
    });
    return btn;
  }

  async function submit(btn, info) {
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = "Đang thêm…";
    try {
      const res = await chrome.runtime.sendMessage({ type: "ADD_GROUP", ...info });
      if (!res?.ok) throw new Error(res?.error || "Không thêm được nhóm.");
      btn.classList.remove("fegf-add");
      btn.classList.add(res.duplicate ? "fegf-existing" : "fegf-added");
      if (res.duplicate) {
        btn.textContent = `Đã lưu · ${res.label}`;
        btn.title = "Nhóm này đã được lưu cho quốc gia và ngành đang chọn.";
      } else {
        btn.textContent = `Đã thêm · ${res.label}`;
        btn.title = res.alsoIn?.length ? `Nhóm này cũng được lưu tại: ${res.alsoIn.join("; ")}` : "Đã thêm vào ma trận Frontier Expansion.";
      }
      state.urls.add(U.normalizeUrl(info.url));
    } catch (error) {
      btn.disabled = false;
      btn.textContent = original;
      btn.title = error.message;
      window.alert(`Frontier Group Finder: ${error.message}`);
    }
  }

  // Đang tắt / chưa đăng nhập: báo nhỏ ở góc để người dùng biết vì sao không có nút.
  function updateHint() {
    const show = !state.active && (isSearchPage() || isGroupPage());
    let hint = document.querySelector(".fegf-hint");
    if (!show || state.hintClosed) {
      hint?.remove();
      return;
    }
    if (hint) return;
    hint = document.createElement("div");
    hint.className = "fegf-hint";
    hint.textContent = state.error
      ? `Frontier Group Finder: ${state.error}`
      : "Frontier Group Finder đang tắt: mở popup extension, chọn ô và tick \"Bật đánh dấu group\".";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.title = "Ẩn";
    close.addEventListener("click", () => {
      state.hintClosed = true;
      hint.remove();
    });
    hint.append(close);
    document.body.append(hint);
  }

  function clearMarks() {
    document.querySelectorAll(`.${MARK}, .${HEADER}, .${FLOAT}, .fegf-row`).forEach((n) => n.remove());
    document.querySelectorAll(`.${CARD}`).forEach((n) => n.classList.remove(CARD));
    document.querySelectorAll("[data-fegf-checked]").forEach((n) => delete n.dataset[CHECKED]);
  }

  function schedule() {
    if (!state.active || state.timer) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      scan();
    }, 300);
  }

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => {
    if (location.href !== state.lastUrl) {
      state.lastUrl = location.href;
      clearMarks();
    }
    updateHint();
    schedule();
  }, 900);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.feCell) load(true);
  });
  load();
})();
