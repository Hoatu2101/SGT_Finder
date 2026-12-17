// Link nhóm Facebook / LinkedIn: nhận diện và chuẩn hoá giống hệt Odoo (s360_gb_submit, _fe_normalize_url) để
// so trùng: https, bỏ www. / m. / mobile., bỏ query và #, bỏ dấu / cuối, đường dẫn chữ thường.
// Dùng chung cho content script (trang mạng xã hội) và service worker (importScripts).
(function (root) {
  "use strict";

  const SKIP_FB = new Set(["feed", "discover", "joins", "create", "search", "category", "notifications", "you"]);

  function socialOfHost(host) {
    const h = String(host || "").toLowerCase();
    if (h === "facebook.com" || h.endsWith(".facebook.com")) return "facebook";
    if (h === "linkedin.com" || h.endsWith(".linkedin.com")) return "linkedin";
    return "";
  }

  // Khoá nhóm trong link: Facebook = tên hoặc ID trong /groups/<khoá> (hoặc ?gid=), LinkedIn = ID số trong /groups/<id>.
  function groupKey(href, base) {
    let url;
    try {
      url = new URL(href, base || "https://www.facebook.com");
    } catch {
      return null;
    }
    const social = socialOfHost(url.hostname);
    if (social === "facebook") {
      const gid = url.searchParams.get("gid");
      if (/^\d+$/.test(gid || "")) return { social, key: gid };
      const m = url.pathname.match(/^\/groups\/([^/?#]+)/i);
      if (!m) return null;
      let key = "";
      try { key = decodeURIComponent(m[1]).trim().toLowerCase(); } catch { key = m[1].toLowerCase(); }
      return key && !SKIP_FB.has(key) ? { social, key } : null;
    }
    if (social === "linkedin") {
      const m = url.pathname.match(/^\/groups\/(\d+)/i);
      return m ? { social, key: m[1] } : null;
    }
    return null;
  }

  function canonicalGroupUrl(href, base) {
    const g = groupKey(href, base);
    if (!g) return "";
    return g.social === "facebook"
      ? `https://facebook.com/groups/${encodeURIComponent(g.key).toLowerCase()}`
      : `https://linkedin.com/groups/${g.key}`;
  }

  // Giống _fe_normalize_url bên Odoo, cho link bất kỳ đã lưu trong kho.
  function normalizeUrl(value) {
    let url = String(value || "").trim();
    if (!url) return "";
    if (!url.includes("://")) url = "https://" + url;
    let parts;
    try { parts = new URL(url); } catch { return url; }
    let host = parts.host.toLowerCase();
    for (const prefix of ["www.", "m.", "mobile."]) {
      if (host.startsWith(prefix)) { host = host.slice(prefix.length); break; }
    }
    let path = parts.pathname.replace(/\/+$/, "");
    if (host === "facebook.com" || host === "linkedin.com") path = path.toLowerCase();
    return `https://${host}${path}`;
  }

  // "12K members", "1,2 N thành viên", "3.456 members" -> số; 0 khi không đọc được.
  function parseMembers(text) {
    const t = String(text || "").replace(/ /g, " ");
    const m = t.match(/(\d[\d.,\s]*)\s*(k|m|n|tr|nghìn|ngàn|triệu)?\s*(?:members|member|thành viên)/i);
    if (!m) return 0;
    const unit = (m[2] || "").toLowerCase();
    let raw = m[1].replace(/\s/g, "");
    let num;
    if (unit) {
      num = parseFloat(raw.replace(",", "."));
    } else {
      num = parseInt(raw.replace(/[.,]/g, ""), 10);
    }
    if (!Number.isFinite(num)) return 0;
    const mult = { k: 1e3, n: 1e3, "nghìn": 1e3, "ngàn": 1e3, m: 1e6, tr: 1e6, "triệu": 1e6 }[unit] || 1;
    return Math.round(num * mult);
  }

  function parsePrivacy(text) {
    const t = String(text || "").toLowerCase();
    if (/\b(private|riêng tư)\b/.test(t) || t.includes("riêng tư")) return "private";
    if (/\b(public|công khai)\b/.test(t) || t.includes("công khai")) return "public";
    return "";
  }

  function facebookGroup(raw) {
    if (!/^https?:\/\/(?:[\w-]+\.)*facebook\.com\/groups\/[\w.-]+(?:[/?#]|$)/i.test(raw)) return "";
    return canonicalGroupUrl(raw);
  }

  root.FeGroupUrl = { facebookGroup, socialOfHost, groupKey, canonicalGroupUrl, normalizeUrl, parseMembers, parsePrivacy };
})(typeof self !== "undefined" ? self : globalThis);
