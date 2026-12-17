const DEFAULT_MODEL = "gemini-3.6-flash";

// Only expose quota metadata to the popup. Never log the request or raw API error.
async function apiError(response, model) {
  const prefix = "Gemini HTTP " + response.status + " · " + model + " · ";
  if (response.status !== 429) {
    const hint = { 400: "Kiểm tra key và tham số tìm kiếm.", 403: "Kiểm tra quyền của key.",
      404: "Kiểm tra tên mô hình." }[response.status] || "Dịch vụ báo lỗi. Thử lại sau.";
    return new Error(prefix + hint);
  }
  const body = await response.json().catch(() => ({}));
  const { message = "", details = [] } = body?.error || {};
  const violations = details.flatMap(d => d.violations || []);
  const metrics = violations.map(v => [v.quotaId, v.quotaMetric].join(" ")).join(" ") + " " + message;
  const limit = violations.find(v => v.quotaValue != null)?.quotaValue ??
    message.match(/\blimit\s*[:=]\s*(\d+)/i)?.[1];
  const zero = violations.some(v => String(v.quotaValue) === "0") || /\blimit\s*[:=]\s*0\b/i.test(message);
  const daily = /per[_ ]?day|daily|\bRPD\b/i.test(metrics);
  const minute = /per[_ ]?minute|\b[RT]PM\b/i.test(metrics);
  const tokens = /token/i.test(metrics);
  const unit = tokens ? "token" : "yêu cầu";
  const header = response.headers?.get("Retry-After");
  const delay = details.find(d => d.retryDelay)?.retryDelay;
  const seconds = Math.ceil(Math.max(0,
    Number.isFinite(Number(header)) ? Number(header) : (Date.parse(header) - Date.now()) / 1000 || 0,
    parseFloat(delay) || 0, Number(message.match(/retry in ([\d.]+)s/i)?.[1]) || 0));
  const reason = zero ? "Hạn mức bằng 0. Chọn mô hình còn hạn mức hoặc kiểm tra dự án trong AI Studio."
    : daily ? "Đã hết hạn mức " + unit + " trong ngày. Chờ đặt lại hoặc đổi mô hình."
    : minute ? "Vượt hạn mức " + unit + " mỗi phút."
    : "Google đang giới hạn yêu cầu. Kiểm tra quota trong AI Studio.";
  const err = new Error(prefix + reason + (!zero && /^\d+$/.test(limit) ? " Giới hạn: " + limit + "." : ""));
  err.quota = true;
  if (!zero && !daily && (seconds || minute)) err.wait = seconds || 60;
  return err;
}

function pauseRetry(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}
