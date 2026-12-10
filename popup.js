/* global chrome */
"use strict";

const statusEl = document.getElementById("cache-status");
const detailEl = document.getElementById("cache-detail");
const refreshBtn = document.getElementById("refresh-btn");
const clearBtn = document.getElementById("clear-btn");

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
      statusEl.textContent = "尚未建立本機快取";
      detailEl.textContent = "開啟預選或查詢頁面時會自動從 GitHub 下載並快取。";
      return;
    }
    statusEl.textContent = s.expired ? "快取已過期（下次載入自動檢查更新）" : "已快取（有效）";
    const parts = [
      `資料更新：${formatTime(s.cachedAt)}`,
      `上次檢查：${formatTime(s.checkedAt)}`,
      s.dbSize ? `原始 DB：${formatSize(s.dbSize)}` : "",
    ].filter(Boolean);
    detailEl.textContent = parts.join(" ｜ ");
  } catch (error) {
    statusEl.textContent = "無法取得快取狀態";
    detailEl.textContent = error?.message || String(error);
  }
}

refreshBtn.addEventListener("click", async () => {
  setBusy(true);
  statusEl.textContent = "正在從 GitHub 檢查並更新資料庫…";
  detailEl.textContent = "首次下載約 36 MB，請稍候。";
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_RULES", forceRefresh: true });
    if (!res?.ok) throw new Error(res?.error || "更新失敗");
    await renderStatus();
    if (res.revalidated) {
      statusEl.textContent = "已是最新版本（ETag 304）";
    } else if (res.stale) {
      statusEl.textContent = `連線失敗，沿用舊快取（${res.error || "離線"}）`;
    }
  } catch (error) {
    statusEl.textContent = "更新失敗";
    detailEl.textContent = error?.message || String(error);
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
    statusEl.textContent = "清除失敗";
    detailEl.textContent = error?.message || String(error);
  } finally {
    setBusy(false);
  }
});

void renderStatus();
