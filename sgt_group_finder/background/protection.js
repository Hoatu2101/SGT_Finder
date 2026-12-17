"use strict";

const protectionDefault = 30;
const facebookWarnings = {
  login: "Facebook yêu cầu đăng nhập.",
  checkpoint: "Facebook yêu cầu xác minh tài khoản.",
  limited: "Facebook đang hạn chế truy cập."
};

async function protectionState() {
  const { fbProtection = {} } = await chrome.storage.session.get("fbProtection");
  return { used: 0, limit: protectionDefault, warning: "", ...fbProtection };
}

function changeProtection(update) {
  return navigator.locks.request("fbProtection", async () => {
    const state = await protectionState();
    update(state);
    await chrome.storage.session.set({ fbProtection: state });
    return state;
  });
}

function checkProtection(state) {
  if (state.warning) throw new Error(state.warning + " Hãy kiểm tra tài khoản trên Facebook trước khi tìm tiếp.");
  if (state.used >= state.limit) throw new Error("Đã đạt giới hạn mở trang Facebook tự động trong phiên Chrome này.", {cause:"pageLimit"});
}

async function openFacebookPage(url, signal) {
  await changeProtection(state => {
    signal.throwIfAborted();
    checkProtection(state);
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
