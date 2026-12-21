"use strict";

const pageBudget = 30;
const windowDuration = 10 * 60 * 1000;
const facebookWarnings = {
  login: "Facebook yêu cầu đăng nhập.",
  checkpoint: "Facebook yêu cầu xác minh tài khoản.",
  limited: "Facebook đang hạn chế truy cập."
};

function changeProtection(update) {
  return navigator.locks.request("fbProtection", async () => {
    const {fbProtection: saved = {}} = await chrome.storage.local.get("fbProtection");
    const now = Date.now();
    const state = {used: Math.min(saved.used || 0, pageBudget), limit:pageBudget,
      resetAt:saved.resetAt || saved.restUntil || 0, warning:saved.warning || ""};
    // Carry over today's usage once when upgrading from the daily counter.
    if (saved.day && saved.day !== new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Ho_Chi_Minh"}).format(now)) state.used = 0;
    if (state.resetAt && state.resetAt <= now) {
      state.used = 0;
      state.resetAt = 0;
    }
    update?.(state);
    if (state.used && !state.resetAt) state.resetAt = now + windowDuration;
    if (update || saved.day || saved.restUntil !== undefined || (saved.resetAt || 0) !== state.resetAt) {
      await chrome.storage.local.set({ fbProtection: state });
    }
    return state;
  });
}

function protectionState() {
  return changeProtection();
}

function checkAccount(state) {
  if (state.warning) throw new Error(state.warning + " Hãy kiểm tra tài khoản trên Facebook trước khi tìm tiếp.");
}

async function openFacebookPage(url, signal) {
  await changeProtection(state => {
    signal.throwIfAborted();
    checkAccount(state);
    if (state.used >= state.limit) throw new Error("Đã hết lượt mở trang. Hãy chờ đến khi bộ đếm đặt lại.", {cause:"pageLimit"});
    state.used++;
  });
  signal.throwIfAborted();
  return chrome.tabs.create({ active: false, url });
}

async function checkFacebookPage(tab, result, signal) {
  const url = tab.pendingUrl || tab.url || "";
  const path = /^https:\/\/(?:[\w-]+\.)*facebook\.com\//i.test(url) ? new URL(url).pathname : "";
  const reason = /^\/(checkpoint|two_step_verification|challenge|recover|captcha|auth_platform)(\/|$)/i.test(path)
    ? "checkpoint" : /^\/login(?:\.php|\/|$)/i.test(path) || result?.login ? "login" : result?.warning;
  if (!Object.hasOwn(facebookWarnings, reason)) return;
  const warning = facebookWarnings[reason];
  const error = new Error(warning + " Đã dừng tìm. Hãy kiểm tra Facebook.");
  if (aiController?.signal === signal) aiController.abort(error);
  await changeProtection(state => { state.warning = warning; });
  throw error;
}
