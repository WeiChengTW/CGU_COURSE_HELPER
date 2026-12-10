/* global chrome */
"use strict";

const statusEl = document.getElementById("cache-status");
const detailEl = document.getElementById("cache-detail");
const statusDot = document.getElementById("status-dot");
const versionBadge = document.getElementById("version-badge");
const refreshBtn = document.getElementById("refresh-btn");
const clearBtn = document.getElementById("clear-btn");
const showPanelBtn = document.getElementById("show-panel-btn");
const STORAGE_KEY = "cgu-course-overlay-v1";

function applyPopupTheme(theme) {
  const mode = theme === "light" || theme === "dark" ? theme : "system";
  if (mode === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = mode;
}

chrome.storage?.local?.get(STORAGE_KEY).then((stored) => {
  applyPopupTheme(stored?.[STORAGE_KEY]?.theme);
}).catch(() => {});

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName === "local" && changes[STORAGE_KEY]) {
    applyPopupTheme(changes[STORAGE_KEY].newValue?.theme);
  }
});

if (versionBadge && chrome?.runtime?.getManifest) {
  const version = chrome.runtime.getManifest()?.version;
  if (version) versionBadge.textContent = `v${version}`;
}

function formatTime(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setStatus(state, title, detail = "") {
  if (statusDot) statusDot.dataset.state = state;
  statusEl.textContent = title;
  detailEl.textContent = detail;
}

function setBusy(busy) {
  refreshBtn.disabled = busy;
  clearBtn.disabled = busy;
}

async function renderStatus() {
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_CACHE_STATUS" });
    if (!res?.ok) throw new Error(res?.error || "讀取失敗");
    const s = res.status;
    if (!s.cached) {
      setStatus(
        "idle",
        "尚未建立本機快取",
        "開啟課程預選或查詢頁時會自動下載並快取。",
      );
      return;
    }
    const parts = [
      `資料更新：${formatTime(s.cachedAt)}`,
      `上次檢查：${formatTime(s.checkedAt)}`,
      s.dbSize ? `原始 DB：${formatSize(s.dbSize)}` : "",
    ].filter(Boolean);
    setStatus(
      s.expired ? "warn" : "ok",
      s.expired ? "快取已過期（下次開啟自動檢查）" : "已快取（有效）",
      parts.join(" ｜ "),
    );
  } catch (error) {
    setStatus("error", "無法取得快取狀態", error?.message || String(error));
  }
}

refreshBtn.addEventListener("click", async () => {
  setBusy(true);
  setStatus("warn", "正在檢查並更新資料庫…", "首次下載約 36 MB，請稍候。");
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_RULES", forceRefresh: true });
    if (!res?.ok) throw new Error(res?.error || "更新失敗");
    await renderStatus();
    if (res.revalidated) {
      statusEl.textContent = "已是最新版本（ETag 304）";
    } else if (res.stale) {
      setStatus("warn", "連線失敗，沿用舊快取", res.error || "目前離線");
    }
  } catch (error) {
    setStatus("error", "更新失敗", error?.message || String(error));
  } finally {
    setBusy(false);
  }
});

clearBtn.addEventListener("click", async () => {
  setBusy(true);
  try {
    const res = await chrome.runtime.sendMessage({ type: "CLEAR_CACHE" });
    if (!res?.ok) throw new Error(res?.error || "清除失敗");
    await renderStatus();
  } catch (error) {
    setStatus("error", "清除失敗", error?.message || String(error));
  } finally {
    setBusy(false);
  }
});

showPanelBtn?.addEventListener("click", async () => {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    const current = stored?.[STORAGE_KEY] || {};
    await chrome.storage.local.set({ [STORAGE_KEY]: { ...current, open: true } });
    showPanelBtn.textContent = "✓ 已展開頁面輔助面板";
    setTimeout(() => {
      showPanelBtn.textContent = "重新展開頁面輔助面板";
    }, 1500);
  } catch (_) {
    // Ignore storage error.
  }
});

void renderStatus();
