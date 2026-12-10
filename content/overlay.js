/* global chrome, initSqlJs */
(function () {
  "use strict";

  const REPOSITORY = "WeiChengTW/CodexCGU";
  const DATABASE_BRANCH = "main";
  const DATABASE_PATH = "cgu_courses.db";
  const DOCUMENT_BRANCH = "Hanson";
  const SOURCE_ROOT = `https://github.com/${REPOSITORY}/blob/${DOCUMENT_BRANCH}/${encodeURIComponent("CGU_112起課程資料")}/`;
  const CATALOG_API = "https://catalog.cgu.edu.tw/IsService/api/";
  const STORAGE_KEY = "cgu-course-overlay-v1";
  const TRANSCRIPT_KEY = "cgu-course-overlay-transcript-v1";
  const DETECTED_COHORT_KEY = "cgu-course-overlay-detected-cohort-v1";
  const PERIOD_START = ["", "08:10", "09:10", "10:10", "11:10", "13:10", "14:10", "15:10", "16:10", "17:10", "18:10", "19:10", "20:10", "21:10"];
  const PERIOD_END = ["", "09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"];
  const DAYS = ["一", "二", "三", "四", "五", "六", "日"];
  const DOMAIN_FIELDS = {
    whole_person: "全人領域",
    english: "英文領域",
    core_arts_humanities: "核心・藝術與人文思維",
    core_civic_social: "核心・公民與社會探究",
    multi_humanities_arts: "多元・人文藝術",
    multi_social_sciences: "多元・社會科學",
    multi_natural_sciences: "多元・自然科學",
    multi_computing: "多元・運算思維",
    cross_domain: "多元・跨域學習與實踐",
  };
  const CREDIT_FIELDS = { total: "總學分", required: "系必修", elective: "選修", general: "通識總學分" };
  const DASHBOARD_ID = "cgu-overlay-panel";
  const COURSE_PATH = /^\/course\/?$/i;
  const BOOKING_PATH = /^\/booking\/?$/i;
  const GRADE_PATH = /^\/stugrade\/?$/i;
  const STUCOURSE_PATH = /^\/stucourse\/?$/i;
  const isBooking = () => BOOKING_PATH.test(location.pathname);
  const isGrade = () => GRADE_PATH.test(location.pathname);
  const isStuCourse = () => STUCOURSE_PATH.test(location.pathname);
  const isSupportedPage = () => isGrade() || isBooking() || COURSE_PATH.test(location.pathname);
  const schedule = globalThis.CGUCourseSchedule;
  const graduation = globalThis.CGUGraduation;
  const transcriptReader = globalThis.CGUTranscript;
  const sqliteRules = globalThis.CGUSqliteRules;
  const profileDetect = globalThis.CGUProfileDetect;

  let profileData = { departmentId: "", entryYear: "", programName: "", records: {} };
  let detectedCohort = null;
  let transcript = null;
  let transcriptAnalysis;
  let rulesLoading = false;
  let courseAdvice;
  let importInProgress = false;
  let transcriptNotice = "";
  const state = {
    rules: null,
    rulesMeta: null,
    rulesError: "",
    selected: new Map(),
    booked: new Map(),
    open: true,
    detailsOpen: new Set(),
    detailsCache: new Map(),
    term: "",
    fromRecommendation: false,
    hideConflicts: false,
    onlyNeeded: false,
  };

  function normalize(value) {
    return String(value || "").replace(/\s+/g, "").trim();
  }

  function text(value) {
    return String(value ?? "").trim();
  }

  function amount(value) {
    if (value == null || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function button(label, className, action) {
    const node = el("button", className, label);
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function profileKey() {
    return JSON.stringify([profileData.departmentId, profileData.entryYear, profileData.programName]);
  }

  function currentProfile() {
    const profile = { ...profileData, ...profileData.records[profileKey()] };
    if (!transcript || !cohortReady() || transcript.cohort !== profileKey()) return profile;
    const keys = { rules: state.rules, transcript, cohort: profileKey(), allocations: profile.domainAllocations,
      track: profile.trackName, honors: profile.honors };
    if (Object.entries(keys).some(([key, value]) => transcriptAnalysis?.[key] !== value)) {
      transcriptAnalysis = { ...keys, result: graduation.analyzeTranscript(state.rules, profile, transcript) };
    }
    const { completed, completedCourses, completedLowerBounds, specialization } = transcriptAnalysis.result;
    return { ...profile, completed: { ...profile.completed, ...Object.fromEntries(
      Object.entries(completed).filter(([, value]) => value != null)
    ) }, completedCourses, completedLowerBounds, transcriptSpecialization: specialization, analysis: transcriptAnalysis.result };
  }

  const hasChromeStorage = () => Boolean(typeof chrome !== "undefined" && chrome.storage?.local);

  async function readSavedTranscript() {
    try {
      let value = null;
      if (hasChromeStorage()) {
        const stored = await chrome.storage.local.get(TRANSCRIPT_KEY);
        value = stored?.[TRANSCRIPT_KEY] ?? null;
      }
      if (!value) {
        value = JSON.parse(sessionStorage.getItem(TRANSCRIPT_KEY) || "null");
      }
      transcript = Array.isArray(value?.rows) ? value : null;
    } catch (_) {
      transcript = null;
    }
  }

  function saveTranscript(value) {
    transcript = value;
    if (hasChromeStorage()) {
      const task = value
        ? chrome.storage.local.set({ [TRANSCRIPT_KEY]: value })
        : chrome.storage.local.remove(TRANSCRIPT_KEY);
      void task.catch(() => {});
    } else if (value) sessionStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(TRANSCRIPT_KEY);
  }

  function saveProgress(field, key, value) {
    const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
    record[field][key] = value;
    persist();
  }

  function courseKey(course) {
    return `${course.term}:${course.sectionId}`;
  }

  function persist() {
    const payload = {
      selected: [...state.selected.values()].map(({ loading, error, ...course }) => course),
      profile: profileData,
      open: state.open,
    };
    if (hasChromeStorage()) {
      void chrome.storage.local.set({ [STORAGE_KEY]: payload }).catch(() => {});
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // The overlay can still be used if the browser disables site storage.
    }
  }

  async function restore() {
    try {
      let saved = null;
      if (hasChromeStorage()) {
        const stored = await chrome.storage.local.get(STORAGE_KEY);
        saved = stored?.[STORAGE_KEY] ?? null;
      }
      if (!saved) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          saved = JSON.parse(raw);
          if (hasChromeStorage() && saved) {
            void chrome.storage.local.set({ [STORAGE_KEY]: saved }).catch(() => {});
          }
        }
      }
      saved ||= {};
      if (saved.profile) profileData = { ...profileData, ...saved.profile };
      else if (saved.departmentId && saved.entryYear) {
        profileData.departmentId = String(saved.departmentId);
        profileData.entryYear = String(saved.entryYear);
        profileData.records[profileKey()] = { completed: saved.completed || {}, confirmations: {} };
      }
      state.open = saved.open !== false;
      for (const course of saved.selected || []) {
        if (course.sectionId && course.term) {
          course.code ??= course.callId;
          state.selected.set(courseKey(course), course);
        }
      }
    } catch (_) {
      // An invalid saved profile leaves the overlay on its defaults.
    }
  }

  function injectStyle(targetDocument = document) {
    if (targetDocument.getElementById("cgu-overlay-style")) return;
    const style = targetDocument.createElement("style");
    style.id = "cgu-overlay-style";
    style.textContent = `
      .cgu-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(350px, 29vw, 420px); align-items: start; gap: 0 20px; }
      .cgu-layout:not(.cgu-hidden) { max-width: min(1720px, calc(100vw - 32px)) !important; width: 100%; }
      .cgu-layout.cgu-hidden { grid-template-columns: minmax(0, 1fr); }
      .cgu-layout > :is(.row, .card) { grid-column: 1; min-width: 0; }
      .cgu-layout .card-body { min-width: 0; overflow-x: auto; }
      #cgu-overlay-panel {
        color-scheme: light dark;
        --cgu-bg: #fbf7f0;
        --cgu-surface: #ffffff;
        --cgu-surface-soft: #f3ece1;
        --cgu-border: #e2d6c3;
        --cgu-border-strong: #d1bfa3;
        --cgu-ink: #2c231c;
        --cgu-muted: #6e6052;
        --cgu-primary: #5b2b86;
        --cgu-primary-hover: #4a216f;
        --cgu-primary-soft: #f0e7f7;
        --cgu-primary-btn-bg: #5b2b86;
        --cgu-primary-btn-hover: #4a216f;
        --cgu-accent: #e08200;
        --cgu-accent-soft: #ffe4b3;
        --cgu-accent-ink: #4a2a00;
        --cgu-accent-preview: #e7a448;
        --cgu-tab-bg: #fff2db;
        --cgu-tab-border: #f0c988;
        --cgu-tab-ink: #7a4400;
        --cgu-success: #236b38;
        --cgu-danger: #b82e35;
        --cgu-shadow: 0 4px 18px rgba(44, 35, 28, 0.08);
        grid-column: 2; grid-row: 1 / span 2; align-self: start; min-width: 0;
        position: sticky; top: 14px; max-height: calc(100vh - 28px); overflow-y: auto; overflow-x: hidden;
        padding: 18px 16px 16px; margin-top: 12px;
        border: 1px solid var(--cgu-border); border-radius: 14px;
        background: var(--cgu-bg); color: var(--cgu-ink);
        box-shadow: var(--cgu-shadow);
        font: 14px/1.6 "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
      }
      @media (prefers-color-scheme: dark) {
        #cgu-overlay-panel {
          --cgu-bg: #1b1822;
          --cgu-surface: #25212f;
          --cgu-surface-soft: #2f2a3b;
          --cgu-border: #3d364d;
          --cgu-border-strong: #524866;
          --cgu-ink: #f3eee8;
          --cgu-muted: #b8aec4;
          --cgu-primary: #c49cff;
          --cgu-primary-hover: #d8beff;
          --cgu-primary-soft: #34284a;
          --cgu-primary-btn-bg: #7a3db3;
          --cgu-primary-btn-hover: #8f52c7;
          --cgu-accent: #f59e0b;
          --cgu-accent-soft: #4a3518;
          --cgu-accent-ink: #fde68a;
          --cgu-accent-preview: #b87420;
          --cgu-tab-bg: #3d2c12;
          --cgu-tab-border: #785216;
          --cgu-tab-ink: #fde68a;
          --cgu-success: #5cd685;
          --cgu-danger: #f87171;
          --cgu-shadow: 0 8px 28px rgba(0, 0, 0, 0.42);
        }
        #cgu-overlay-toggle {
          border-color: #c49cff;
          background: linear-gradient(135deg, #34284a 0%, #6d35a3 100%);
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
        }
      }
      #cgu-overlay-panel::before {
        content: ""; position: absolute; top: 0; left: 0; right: 0; height: 4px;
        background: linear-gradient(90deg, var(--cgu-primary) 0%, var(--cgu-accent) 100%);
      }
      #cgu-overlay-panel[hidden], #cgu-overlay-toggle[hidden] { display: none; }
      #cgu-overlay-panel .cgu-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-head-brand { display: flex; align-items: center; gap: 8px; }
      #cgu-overlay-panel .cgu-tab { padding: 2px 9px; border-radius: 999px; background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); font-size: 11.5px; font-weight: 700; }
      #cgu-overlay-panel h2, #cgu-overlay-panel h3, #cgu-overlay-panel p { margin: 0; color: inherit; }
      #cgu-overlay-panel h2 { font-size: 16px; font-weight: 700; }
      #cgu-overlay-panel h3 { font-size: 14px; font-weight: 700; }
      #cgu-overlay-panel small, #cgu-overlay-panel .cgu-muted { color: var(--cgu-muted); font-size: 12.5px; line-height: 1.55; }
      #cgu-overlay-panel .cgu-section { margin-top: 16px; }
      #cgu-overlay-panel .cgu-section + .cgu-section { padding-top: 15px; border-top: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-title { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
      #cgu-overlay-panel .cgu-title > :last-child { text-align: right; }
      #cgu-overlay-panel details { margin-top: 10px; }
      #cgu-overlay-panel summary { color: var(--cgu-primary); cursor: pointer; font-weight: 600; font-size: 13.5px; padding: 3px 0; }
      #cgu-overlay-panel summary:hover { color: var(--cgu-primary-hover); }
      #cgu-overlay-panel .cgu-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 12px; margin: 10px 0; }
      #cgu-overlay-panel select, #cgu-overlay-panel input[type=number] {
        display: block; width: 100%; min-width: 0; border: 1px solid var(--cgu-border-strong); border-radius: 8px;
        padding: 6px 9px; margin-top: 4px; background: var(--cgu-surface); color: inherit; font-size: 13px;
        transition: border-color 140ms ease, box-shadow 140ms ease;
      }
      #cgu-overlay-panel select:focus, #cgu-overlay-panel input[type=number]:focus {
        outline: none; border-color: var(--cgu-primary); box-shadow: 0 0 0 2px rgba(91, 43, 134, 0.16);
      }
      #cgu-overlay-panel button {
        border: 1px solid var(--cgu-border-strong); border-radius: 8px; padding: 5px 11px;
        background: var(--cgu-surface); color: var(--cgu-primary);
        font: 600 12.5px/1.5 "Noto Sans TC", "PingFang TC", system-ui, sans-serif; cursor: pointer;
        transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, opacity 140ms ease;
      }
      #cgu-overlay-panel button:hover:not(:disabled) {
        background: var(--cgu-primary-soft); border-color: var(--cgu-primary);
      }
      #cgu-overlay-panel button[type=submit], #cgu-overlay-panel button.cgu-btn-primary {
        background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff;
      }
      #cgu-overlay-panel button[type=submit]:hover:not(:disabled), #cgu-overlay-panel button.cgu-btn-primary:hover:not(:disabled) {
        background: var(--cgu-primary-btn-hover); border-color: var(--cgu-primary-btn-hover);
      }
      #cgu-overlay-panel button:disabled { opacity: 0.55; cursor: default; }
      #cgu-overlay-toggle {
        position: fixed; right: 22px; bottom: 24px; z-index: 9999;
        width: 52px; height: 52px; padding: 0; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        border: 2px solid #f0c988; background: linear-gradient(135deg, #5b2b86 0%, #7a3db3 100%);
        color: #ffffff; cursor: pointer;
        box-shadow: 0 6px 22px rgba(91, 43, 134, 0.38);
        transition: transform 160ms ease, box-shadow 160ms ease;
      }
      #cgu-overlay-toggle:hover { transform: scale(1.07); box-shadow: 0 8px 26px rgba(91, 43, 134, 0.48); }
      #cgu-overlay-toggle:focus-visible { outline: 2px solid #5b2b86; outline-offset: 3px; }
      #cgu-overlay-panel .cgu-filter-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 10px; padding: 8px 11px; border-radius: 8px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); font-size: 13px; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-filter-bar label { display: inline-flex; align-items: center; gap: 6px; margin: 0; cursor: pointer; }
      #cgu-overlay-panel .cgu-filter-bar input[type=checkbox] { accent-color: var(--cgu-primary); width: 15px; height: 15px; }
      .cgu-course-table tr.cgu-filtered-out { display: none !important; }
      #cgu-overlay-panel button:focus-visible, #cgu-overlay-panel a:focus-visible, .cgu-overlay-actions :focus-visible { outline: 2px solid var(--cgu-primary); outline-offset: 2px; }
      #cgu-overlay-panel .cgu-progress { display: flex; flex-direction: column; gap: 4px; margin: 9px 0; font-size: 13px; }
      #cgu-overlay-panel .cgu-progress-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-progress-label { font-weight: 600; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-progress .cgu-status { text-align: right; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-bar { display: block; width: 100%; height: 9px; overflow: hidden; border-radius: 999px; background: var(--cgu-surface-soft); }
      #cgu-overlay-panel .cgu-bar > span { display: block; height: 100%; background: var(--cgu-accent-preview); border-radius: 999px; }
      #cgu-overlay-panel .cgu-bar > span > i { display: block; height: 100%; background: var(--cgu-accent); border-radius: 999px; }
      #cgu-overlay-panel .cgu-week { display: grid; grid-template-columns: 24px repeat(var(--days), minmax(0, 1fr)); grid-auto-rows: minmax(28px, auto); gap: 3px; isolation: isolate; }
      #cgu-overlay-panel .cgu-period, #cgu-overlay-panel .cgu-day { position: relative; align-self: center; text-align: center; color: var(--cgu-muted); font-size: 12px; font-weight: 600; }
      #cgu-overlay-panel .cgu-slot { background: var(--cgu-surface-soft); border-radius: 5px; min-width: 0; }
      #cgu-overlay-panel .cgu-meeting { z-index: 1; overflow: hidden; border-radius: 6px; padding: 3px 5px; background: var(--cgu-accent-soft); border-left: 3px solid var(--cgu-accent); color: var(--cgu-accent-ink); font-size: 11.5px; font-weight: 600; line-height: 1.28; }
      #cgu-overlay-panel .cgu-meeting.cgu-conflict { z-index: 2; background: var(--cgu-danger); border-left-color: #7c181e; color: #ffffff; font-weight: 700; }
      #cgu-overlay-panel .cgu-conflict-text, #cgu-overlay-panel .cgu-missing { color: var(--cgu-danger); }
      #cgu-overlay-panel .cgu-met { color: var(--cgu-success); font-weight: 600; }
      #cgu-overlay-panel .cgu-next { color: var(--cgu-primary); font-weight: 700; font-size: 13.5px; margin: 6px 0; }
      #cgu-overlay-panel .cgu-list { list-style: none; padding: 0; margin: 6px 0 0; }
      #cgu-overlay-panel .cgu-list li { padding: 7px 0; border-bottom: 1px solid var(--cgu-border); overflow-wrap: anywhere; font-size: 13px; }
      #cgu-overlay-panel .cgu-list li:last-child { border-bottom: 0; }
      #cgu-overlay-panel .cgu-list button { margin-left: 6px; }
      #cgu-overlay-panel a { color: var(--cgu-primary); text-decoration-color: rgba(91, 43, 134, 0.4); }
      #cgu-overlay-panel a:hover { color: var(--cgu-primary-hover); text-decoration-color: currentColor; }
      #cgu-overlay-panel .cgu-rule { display: grid; gap: 6px; }
      #cgu-overlay-panel .cgu-rule select { width: max-content; }
      #cgu-overlay-panel input[type=file] { display: block; max-width: 100%; margin-top: 6px; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-fields label { min-width: 0; font-size: 12.5px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-transcript-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 6px 0; }
      #cgu-overlay-panel .cgu-transcript { display: grid; gap: 6px; }
      #cgu-overlay-panel input[readonly] { background: var(--cgu-surface-soft); }
      #cgu-overlay-panel .cgu-source-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--cgu-border); }
      .cgu-overlay-actions { white-space: nowrap; }
      .cgu-overlay-actions > * {
        display: inline-block; margin-right: 4px; padding: 2px 7px; border: 1px solid #d1bfa3; border-radius: 6px;
        color: #5b2b86; background: #ffffff; font: 600 11px/1.55 "Noto Sans TC", system-ui, sans-serif; cursor: pointer;
        text-decoration: none; transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
      }
      .cgu-overlay-actions > button[aria-pressed="false"] { background: #5b2b86; border-color: #5b2b86; color: #ffffff; }
      .cgu-overlay-actions > button[aria-pressed="false"]:hover { background: #4a216f; border-color: #4a216f; }
      .cgu-overlay-actions > button[aria-pressed="true"]:not(:disabled) { background: #f0e7f7; border-color: #c5a8df; color: #5b2b86; }
      .cgu-overlay-actions > button[aria-pressed="true"]:not(:disabled):hover { background: #e5d5f2; border-color: #5b2b86; }
      .cgu-overlay-actions > button:disabled { cursor: default; background: #f3ece1; border-color: #e2d6c3; color: #6e6052; opacity: 0.85; }
      .cgu-course-table { font-size: 12px; line-height: 1.45; }
      .cgu-course-table :is(th, td) { padding: 6px 5px; }
      .cgu-course-table th { color: #4a3f35; background: #f3ece1; white-space: nowrap; font-weight: 600; }
      .cgu-course-table td { white-space: nowrap; }
      .cgu-course-table :is(.cgu-course-name, .cgu-department) { min-width: 82px; white-space: normal; word-break: normal; }
      .cgu-course-table tr.cgu-overlap > td { background: #fce8e8; }
      .cgu-course-table .cgu-row-conflict { display: inline-block; margin-left: 4px; padding: 1px 6px; border-radius: 999px; background: #b82e35; color: #ffffff; font-weight: 700; font-size: 10px; white-space: nowrap; }
      .cgu-course-table .cgu-row-advice { display: inline-block; margin: 2px 0 0 4px; padding: 1px 6px; border-radius: 999px; background: #f3ece1; color: #5e5043; font-size: 10px; font-weight: 600; white-space: nowrap; }
      .cgu-course-table .cgu-row-advice.cgu-recommended { background: #f0e7f7; color: #5b2b86; }
      @media (max-width: 1180px) {
        .cgu-layout { grid-template-columns: minmax(0, 1fr); }
        #cgu-overlay-panel { position: relative; top: auto; max-height: none; overflow: hidden; grid-column: 1; grid-row: auto; margin-bottom: 12px; }
      }
    `;
    targetDocument.head.append(style);
  }

  let panel;
  let toggle;

  function createShell() {
    panel = el("aside");
    panel.id = DASHBOARD_ID;
    panel.setAttribute("aria-label", "選課輔助");
    toggle = button("", "", () => setPanelOpen(true));
    toggle.id = "cgu-overlay-toggle";
    toggle.title = "開啟 CGU 選課輔助";
    toggle.setAttribute("aria-label", "開啟 CGU 選課輔助");
    toggle.setAttribute("aria-controls", DASHBOARD_ID);
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const [tag, attrs] of [
      ["rect", { x: "3", y: "4", width: "18", height: "16", rx: "2.5" }],
      ["line", { x1: "3", y1: "9", x2: "21", y2: "9" }],
      ["line", { x1: "9", y1: "9", x2: "9", y2: "20" }],
      ["line", { x1: "15", y1: "9", x2: "15", y2: "20" }],
    ]) {
      const node = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.append(node);
    }
    toggle.append(svg);
  }

  function setPanelOpen(open) {
    state.open = open;
    persist();
    renderPanel();
    (open ? panel.querySelector(".cgu-close") : toggle).focus();
  }

  function mountPanel(table) {
    const layout = table?.closest(".container") || document.querySelector("main form [name=termid]")?.closest(".container");
    if (!layout) return;
    layout.classList.add("cgu-layout");
    if (panel.parentElement !== layout) {
      panel.parentElement?.classList.remove("cgu-layout", "cgu-hidden");
      layout.append(toggle, panel);
    }
    layout.classList.toggle("cgu-hidden", !state.open);
  }

  let gradeAutoImported = false;

  function mountGradePanel() {
    const layout = document.querySelector("main #tab0 table")?.closest(".container");
    if (!layout) return;
    if (panel.parentElement !== layout) {
      panel.parentElement?.classList.remove("cgu-layout", "cgu-hidden");
      layout.classList.add("cgu-layout");
      layout.append(toggle, panel);
      layout.classList.toggle("cgu-hidden", !state.open);
    }
    if (!gradeAutoImported) {
      const data = transcriptReader?.readPage(document);
      if (data?.rows?.length) {
        gradeAutoImported = true;
        try {
          saveTranscript(cohortReady() ? { ...data, cohort: profileKey() } : data);
          announce(`已自動匯入 ${data.rows.length} 筆成績或抵免紀錄。`);
        } catch (_) {
          // User can still trigger manual import.
        }
      }
    }
  }

  function parseTerm(value) {
    const roc = text(value).match(/(1\d{2})\s*[/\-]\s*([123])/);
    if (roc) return `${roc[1]}-${roc[2]}`;
    const gregorian = text(value).match(/(20\d{2})[–-](FALL|SPRING|SUMMER)/i);
    if (!gregorian) return "";
    const season = gregorian[2].toUpperCase();
    return `${Number(gregorian[1]) - (season === "FALL" ? 1911 : 1912)}-${{ FALL: 1, SPRING: 2, SUMMER: 3 }[season]}`;
  }

  function bookingTerm(table) {
    const title = table.closest(".card")?.querySelector("h5.card-title");
    const textValue = [...title?.childNodes || []].filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent).join("");
    const roc = textValue.match(/(1\d{2})\s*學年度\s*第\s*([123])\s*學期/);
    if (roc) return `${roc[1]}-${roc[2]}`;
    const english = textValue.match(/(20\d{2}).*?\b(FALL|SPRING|SUMMER)\b/i);
    // Booking labels its year using the ROC academic year's Gregorian year
    // even for the spring and summer semesters.
    return english ? `${Number(english[1]) - 1911}-${{ FALL: 1, SPRING: 2, SUMMER: 3 }[english[2].toUpperCase()]}` : "";
  }

  function parseWallTimeSlots(value) {
    const slots = [];
    const pattern = /([一二三四五六日天])\s*(\d{1,2}:\d{2})\s*[-~至]\s*(\d{1,2}:\d{2})/g;
    for (const [, weekday, begin, end] of value.matchAll(pattern)) {
      const day = DAYS.indexOf(weekday === "天" ? "日" : weekday) + 1;
      const start = PERIOD_START.indexOf(begin.padStart(5, "0"));
      const last = PERIOD_END.indexOf(end.padStart(5, "0"));
      if (start > 0 && last >= start) slots.push({ day, start, end: last });
    }
    return slots;
  }

  const HEADERS = {
    sectionId: ["開課序號", "SerialNo."],
    name: ["課程名稱", "CourseTitle"],
    code: ["科目代號", "CourseCode"],
    departmentName: ["開課單位", "Department"],
    credits: ["學分", "Credits"],
    term: ["學年/學期", "Year/Semester"],
    time: ["上課時間", "ClassSched."],
  };

  function readRow(row, columns) {
    const cell = (key) => row.cells[columns[key]];
    const get = (key) => text(cell(key)?.textContent);
    const sectionId = get("sectionId");
    const title = cell("name")?.querySelector("a");
    const name = title ? text([...title.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join("")) : get("name");
    const term = columns.term >= 0 ? parseTerm(get("term")) : state.term;
    if (!/^[a-z0-9]{4,12}$/i.test(sectionId) || !name || !term) return null;
    const timeText = text(cell("time")?.innerText);
    return {
      sectionId, term, timeText,
      name: name.replace(/\s*[（(](?:英語授課|Taught in English)[）)]\s*$/i, ""),
      code: get("code"),
      departmentName: get("departmentName"),
      credits: amount(get("credits")),
      courseType: cell("credits")?.querySelector(".bg-danger") ? "required"
        : cell("credits")?.querySelector(".bg-info") ? "elective" : "",
      slots: parseWallTimeSlots(timeText),
    };
  }

  function fetchPublicJson(url) {
    return fetch(url, { credentials: "omit", signal: AbortSignal.timeout(12000) }).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    });
  }

  async function getSection(course) {
    const key = courseKey(course);
    if (state.detailsCache.has(key)) return state.detailsCache.get(key);
    const url = `${CATALOG_API}Course/GetCourseSections?sectionid=${encodeURIComponent(course.sectionId)}`;
    const data = await fetchPublicJson(url);
    const [year, semester] = course.term.split("-");
    const detail = Array.isArray(data) && data.find((item) => (
      item.SECTIONID === course.sectionId && String(item.ACADMICYEAR) === year && String(item.ACADMICTERM) === semester
    ));
    if (!detail) throw new Error("課程目錄無此班別的節次");
    state.detailsCache.set(key, detail);
    return detail;
  }

  function coursesInTerm(term = state.term) {
    return [...new Map([...state.selected, ...state.booked]).values()].filter((course) => course.term === term);
  }

  function conflictsFor(course, candidates = coursesInTerm(course.term)) {
    return candidates.filter((other) => (
      courseKey(course) !== courseKey(other) &&
      (schedule?.coursesConflict(course, other) ?? course.slots.some((slot) => other.slots.some((otherSlot) => (
        slot.day === otherSlot.day && slot.start <= otherSlot.end && otherSlot.start <= slot.end
      ))))
    ));
  }

  async function toggleCourse(row) {
    const key = courseKey(row);
    if (state.selected.has(key)) {
      state.selected.delete(key);
      refresh();
      return;
    }
    const course = { ...row };
    state.selected.set(key, course);
    void enrichCourse(course, state.selected);
    refresh();
  }

  async function enrichCourse(course, collection) {
    const key = courseKey(course);
    course.loading = true;
    try {
      const detail = await getSection(course);
      const slots = schedule?.parseSlots(detail) || [];
      Object.assign(course, {
        name: detail.CCOURSENAME || course.name,
        code: detail.CALL_ID || course.code,
        departmentName: detail.DEPARTMENTNAME_C || course.departmentName,
        courseType: detail.CLASSIFICATIONCATNAME || course.courseType,
        credits: amount(detail.CREDITS) ?? course.credits,
        slots: slots.length ? slots : course.slots,
      });
    } catch (_) {
      if (!course.slots.length) course.error = "無法從課程目錄取得節次";
    } finally {
      delete course.loading;
      if (collection.get(key) === course) refresh();
    }
  }

  const rowData = new WeakMap();

  function markAdvice(entries) {
    const recommended = new Map();
    for (const entry of entries) {
      const { data, conflict, assessment } = entry;
      if (conflict) continue;
      if (assessment?.status !== "recommended") continue;
      if (!assessment.recommendationKey || !assessment.fit) continue;
      const group = `${data.term}:${assessment.recommendationKey}`;
      const current = recommended.get(group);
      if (!current || assessment.fit.distance < current.assessment.fit.distance ||
          (assessment.fit.distance === current.assessment.fit.distance && assessment.fit.meets && !current.assessment.fit.meets)) {
        recommended.set(group, entry);
      }
    }
    const winners = new Set(recommended.values());
    for (const entry of entries) {
      const { assessment, title } = entry;
      const label = winners.has(entry) ? "推薦補缺" : assessment?.status === "fulfilled" ? "此類已達標・無須補修"
        : assessment?.status === "completed" ? "已修過" : assessment?.label || "";
      let badge = title?.querySelector(".cgu-row-advice");
      if (!label) {
        badge?.remove();
        continue;
      }
      if (!badge && title) {
        badge = el("span", "cgu-row-advice");
        title.append(badge);
      }
      if (badge) {
        if (badge.textContent !== label) badge.textContent = label;
        badge.classList.toggle("cgu-recommended", winners.has(entry));
        badge.title = assessment.reason;
      }
    }
  }

  function scanRows(table, official = false) {
    const header = table?.tHead?.rows[0];
    if (!header) return "";
    const colNames = [...header.cells].map((cell) => normalize(cell.textContent));
    const columns = Object.fromEntries(Object.entries(HEADERS).map(([key, alternatives]) => [
      key, colNames.findIndex((label) => alternatives.some((candidate) => label.startsWith(candidate))),
    ]));
    if (columns.sectionId < 0 || columns.name < 0) return "";
    table.classList.add("cgu-course-table");
    if (!official && !header.querySelector(".cgu-overlay-actions")) {
      header.append(el("th", "cgu-overlay-actions", "排課"));
    }
    const adviceRows = [];
    const chosen = new Set(coursesInTerm().map(courseKey));
    let resultsTerm = "";
    for (const body of table.tBodies) for (const row of body.rows) {
      const data = readRow(row, columns);
      if (!data) continue;
      rowData.set(row, data);
      resultsTerm ||= data.term;
      const title = row.cells[columns.name];
      title?.classList.add("cgu-course-name");
      row.cells[columns.departmentName]?.classList.add("cgu-department");
      let actions = row.querySelector(".cgu-overlay-actions");
      if (!official && !actions) {
        actions = el("td", "cgu-overlay-actions");
        actions.append(button("加入課表", "", () => {
          if (rowData.has(row)) void toggleCourse(rowData.get(row));
        }));
        row.append(actions);
      }
      const key = courseKey(data);
      const booked = state.booked.has(key);
      const selected = state.selected.has(key);
      const action = actions?.querySelector("button");
      const label = booked ? "已在校方志願" : selected ? "移除課表" : "加入課表";
      if (action) {
        if (action.textContent !== label) action.textContent = label;
        action.disabled = booked;
        action.setAttribute("aria-pressed", String(booked || selected));
        action.setAttribute("aria-label", `${label}：${data.name} ${data.sectionId}`);
      }
      const conflicting = conflictsFor(state.booked.get(key) || state.selected.get(key) || data);
      row.classList.toggle("cgu-overlap", conflicting.length > 0);
      let badge = actions?.querySelector(".cgu-row-conflict");
      badge ||= title?.querySelector(".cgu-row-conflict");
      if (conflicting.length) {
        if (!badge) {
          badge = el("span", "cgu-row-conflict", "衝堂");
          (title || actions)?.append(badge);
        }
        badge.title = conflicting.map((course) => course.name).join("、");
        badge.setAttribute("aria-label", `與 ${badge.title} 衝堂`);
      } else badge?.remove();
      if (!official) {
        const advice = courseAdvice && data.term === state.term && data.courseType === "elective"
          ? graduation.assessCandidate(state.rules, courseAdvice.profile, data, data.term, courseAdvice.result) : null;
        adviceRows.push({ row, data, title, assessment: advice, conflict: conflicting.length > 0 || chosen.has(key), hasConflict: conflicting.length > 0, isPicked: booked || selected });
      }
    }
    if (!official) {
      markAdvice(adviceRows);
      const missingRequired = new Set((courseAdvice?.profile?.analysis?.missingRequired || []).map(normalize));
      const allRequired = new Set((courseAdvice?.result?.program?.requiredCourses || []).map((c) => normalize(c.name)));
      for (const entry of adviceRows) {
        const { row, data, assessment, hasConflict, isPicked } = entry;
        let hide = false;
        if (state.hideConflicts && hasConflict && !isPicked) hide = true;
        if (!hide && state.onlyNeeded && courseAdvice && !isPicked) {
          const normName = normalize(data.name);
          const neededRequired = missingRequired.size ? missingRequired.has(normName) : allRequired.has(normName);
          const neededElective = assessment?.status === "recommended";
          if (!neededRequired && !neededElective) hide = true;
        }
        row.classList.toggle("cgu-filtered-out", hide);
      }
    }
    return resultsTerm;
  }

  function refresh(save = true) {
    if (save) persist();
    renderPanel();
    updatePage();
  }

  function updatePage() {
    if (!isSupportedPage()) {
      panel.parentElement?.classList.remove("cgu-layout", "cgu-hidden");
      panel.remove();
      toggle.remove();
      frameObserver?.disconnect();
      frameDocument = null;
      return;
    }
    if (isGrade()) {
      courseAdvice = null;
      mountGradePanel();
      return;
    }
    if (isBooking()) {
      if (updateBooking()) {
        renderPanel();
        const child = frameDocument?.getElementById("tb1");
        if (child) scanRows(child);
      }
      return;
    }
    state.booked.clear();
    frameObserver?.disconnect();
    frameDocument = null;
    const table = document.getElementById("tb1");
    mountPanel(table);
    const resultTerm = scanRows(table);
    const picker = document.querySelector("main select[name=termid]");
    applyRecommendationSearch(picker);
    const term = parseTerm(picker?.selectedOptions[0]?.textContent) || resultTerm || state.term;
    if (term !== state.term) {
      state.term = term;
      renderPanel();
      scanRows(table);
    }
  }

  function bookingTable() {
    return [...document.querySelectorAll("main table.m-table")].find((table) =>
      /^(志願序|Order)/i.test(normalize(table.tHead?.rows[0]?.cells[0]?.textContent))
    );
  }

  let frameDocument;
  let frameObserver;

  function updateBooking() {
    const table = bookingTable();
    if (!table) return;
    mountPanel(table);
    let changed = false;
    const term = bookingTerm(table);
    if (term && term !== state.term) {
      state.term = term;
      changed = true;
    }
    const current = new Set();
    const headings = [...table.tHead.rows[0].cells].map((cell) => normalize(cell.textContent));
    const resultColumn = headings.findIndex((label) => ["結果", "Result"].some((candidate) => label.startsWith(candidate)));
    const rows = [...table.tBodies].flatMap((body) => [...body.rows]);
    for (const row of rows) {
      if (resultColumn >= 0 && ["失敗", "Failed", "Failure", "Fail"].includes(text(row.cells[resultColumn]?.textContent))) continue;
      const sectionId = text(row.cells[1]?.textContent);
      const title = row.cells[3]?.querySelector("a");
      if (!term || !/^[a-z0-9]{4,12}$/i.test(sectionId) || !title) continue;
      const name = text([...title.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent).join(""));
      const course = { sectionId, name, code: text(row.cells[2]?.textContent), term, slots: [], official: true };
      const key = courseKey(course);
      current.add(key);
      if (state.booked.has(key)) continue;
      state.booked.set(key, course);
      changed = true;
      void enrichCourse(course, state.booked);
    }
    for (const key of state.booked.keys()) {
      if (current.has(key)) continue;
      state.booked.delete(key);
      changed = true;
    }
    scanRows(table, true);
    const iframe = document.querySelector("iframe#cframe[src*='booking=1']");
    const child = iframe?.contentDocument;
    if (child !== frameDocument) {
      frameObserver?.disconnect();
      frameDocument = child;
      if (child?.documentElement) {
        frameObserver = new MutationObserver(updatePage);
        frameObserver.observe(child.documentElement, { childList: true, subtree: true, characterData: true });
      }
    }
    if (iframe && !iframe.dataset.cguObserved) {
      iframe.dataset.cguObserved = "1";
      iframe.addEventListener("load", updatePage);
    }
    if (child?.head) {
      injectStyle(child);
      scanRows(child.getElementById("tb1"));
    }
    return changed;
  }

  function heading(title, aside) {
    const row = el("div", "cgu-title");
    row.append(el("h3", "", title));
    if (aside) row.append(el("small", "", aside));
    return row;
  }

  function rememberDetails(id, label) {
    const details = el("details");
    details.open = state.detailsOpen.has(id);
    details.append(el("summary", "", label));
    details.addEventListener("toggle", () => {
      if (details.open) state.detailsOpen.add(id);
      else state.detailsOpen.delete(id);
    });
    return details;
  }

  function renderTimetable(candidates) {
    const section = el("section");
    section.append(heading(isBooking() ? "志願課表" : "暫選課表", state.term.replace("-", " / ")));
    const meetings = candidates.flatMap((course) => course.slots.map((slot) => ({ course, ...slot })))
      .filter((slot) => slot.day >= 1 && slot.day <= 7 && slot.start >= 1 && slot.end <= 13);
    const days = Math.max(5, ...meetings.map((slot) => slot.day));
    const periods = Math.max(6, ...meetings.map((slot) => slot.end));
    const grid = el("div", "cgu-week");
    grid.style.setProperty("--days", days);
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "每週課表");
    const place = (tag, className, content, column, row) => {
      const cell = el(tag, className, content);
      cell.style.gridColumn = column;
      cell.style.gridRow = row;
      grid.append(cell);
    };
    DAYS.slice(0, days).forEach((day, index) => place("span", "cgu-day", day, index + 2, 1));
    for (let period = 1; period <= periods; period += 1) {
      place("span", "cgu-period", String(period), 1, period + 1);
      for (let day = 1; day <= days; day += 1) place("span", "cgu-slot", "", day + 1, period + 1);
    }
    const conflictPairs = new Set();
    for (const meeting of meetings) {
      const overlapping = meetings.filter((other) => (
        other.course !== meeting.course && other.day === meeting.day &&
        other.start <= meeting.end && meeting.start <= other.end
      ));
      for (const other of overlapping) {
        const pair = [meeting.course, other.course].sort((a, b) => a.sectionId.localeCompare(b.sectionId));
        conflictPairs.add(pair.map((course) => `${course.name}（${course.sectionId}）`).join(" × "));
      }
    }
    for (let day = 1; day <= days; day += 1) {
      const periodCourses = (period) => [...new Set(meetings.filter((slot) =>
        slot.day === day && slot.start <= period && slot.end >= period).map((slot) => slot.course))];
      for (let begin = 1; begin <= periods;) {
        const courses = periodCourses(begin);
        const id = courses.map(courseKey).join(",");
        let end = begin;
        while (end < periods && periodCourses(end + 1).map(courseKey).join(",") === id) end += 1;
        if (courses.length) {
          const conflict = courses.length > 1;
          const name = courses.map((course) => course.name).join(" / ");
          const block = el("span", conflict ? "cgu-meeting cgu-conflict" : "cgu-meeting", conflict ? `衝堂！${name}` : name);
          block.style.gridColumn = day + 1;
          block.style.gridRow = `${begin + 1} / ${end + 2}`;
          block.setAttribute("aria-label", `星期${DAYS[day - 1]}，第 ${begin} 至 ${end} 節，${block.textContent}`);
          block.title = block.getAttribute("aria-label");
          grid.append(block);
        }
        begin = end + 1;
      }
    }
    section.append(grid);
    if (conflictPairs.size) section.append(el("p", "cgu-conflict-text", `衝堂：${[...conflictPairs].join("、")}`));
    if (!candidates.length) section.append(el("p", "cgu-muted", isBooking()
      ? "這裡會顯示校方志願。可從「新增志願」開啟查詢並暫排課程。"
      : "在課程表按「加入課表」。"));
    else {
      const officialCount = candidates.filter((course) => course.official).length;
      const count = officialCount ? `校方志願 ${officialCount} 門・暫排 ${candidates.length - officialCount} 門` : `暫排 ${candidates.length} 門`;
      const picked = rememberDetails("picked", count);
      const list = el("ul", "cgu-list");
      for (const course of candidates) {
        const row = el("li");
        row.append(el("strong", "", course.name), el("small", "", ` ${course.sectionId}`));
        if (!course.official) row.append(button("移除", "", () => toggleCourse(course)));
        if (!course.slots.length) row.append(el("p", "cgu-muted", course.loading ? "正在讀取節次" : (course.error || "時段未定")));
        list.append(row);
      }
      picked.append(list);
      section.append(picked);
    }
    if (isBooking()) {
      const search = el("a", "", "課程查詢 ↗");
      search.href = new URL("/course", location.origin);
      search.target = "_blank";
      search.rel = "noopener noreferrer";
      section.append(search);
    }
    const filterBar = el("div", "cgu-filter-bar");
    const conflictToggle = el("input");
    conflictToggle.type = "checkbox";
    conflictToggle.checked = state.hideConflicts;
    conflictToggle.addEventListener("change", () => {
      state.hideConflicts = conflictToggle.checked;
      updatePage();
    });
    const conflictLabel = el("label");
    conflictLabel.append(conflictToggle, " 隱藏衝堂");
    filterBar.append(conflictLabel);
    if (profileData.departmentId && profileData.entryYear) {
      const neededToggle = el("input");
      neededToggle.type = "checkbox";
      neededToggle.checked = state.onlyNeeded;
      neededToggle.addEventListener("change", () => {
        state.onlyNeeded = neededToggle.checked;
        updatePage();
      });
      const neededLabel = el("label");
      neededLabel.append(neededToggle, " 只看我需要的課");
      filterBar.append(neededLabel);
    }
    section.append(filterBar);
    return section;
  }

  function selectField(label, options, selected, change, empty = "請選擇") {
    const wrapper = el("label", "", label);
    const control = el("select");
    control.setAttribute("aria-label", label);
    const placeholder = el("option", "", empty);
    placeholder.value = "";
    control.append(placeholder);
    for (const [value, name] of options) {
      const option = el("option", "", name);
      option.value = value;
      control.append(option);
    }
    control.value = selected || "";
    control.addEventListener("change", () => change(control.value));
    wrapper.append(control);
    return wrapper;
  }

  function changeCohort(field, value) {
    if (field === "programName" && !value) return;
    profileData[field] = value;
    if (field !== "programName") profileData.programName = "";
    const programs = getPrograms();
    if (programs.length === 1) profileData.programName = programs[0].programName;
    if (transcript && !transcript.cohort && cohortReady()) {
      try {
        saveTranscript({ ...transcript, cohort: profileKey() });
      } catch (_) {
        transcriptNotice = "瀏覽器無法更新匯入紀錄。";
      }
    }
    refresh();
    panel.querySelector(`select[data-cohort="${field}"]`)?.focus();
  }

  function getPrograms() {
    return state.rules.programs.filter((program) => (
      String(program.departmentId) === profileData.departmentId && String(program.entryYear) === profileData.entryYear
    ));
  }

  function cohortReady() {
    return graduation && state.rules && profileData.departmentId && profileData.entryYear &&
      (getPrograms().length <= 1 || profileData.programName);
  }

  function renderProfile(profile) {
    const details = rememberDetails("profile", "設定系所、入學年與已修學分");
    details.open = details.open || !profile.departmentId || !profile.entryYear;
    const fields = el("div", "cgu-fields");
    const options = state.rules.departments.map(({ id, name }) => [String(id), name]);
    const years = [...new Set([...state.rules.programs.map((program) => program.entryYear), ...state.rules.general.map((item) => item.entryYear)])]
      .filter(Number.isInteger).sort((a, b) => b - a);
    const inputs = [
      ["departmentId", "系所", options],
      ["entryYear", "入學學年度", years.map((year) => [String(year), String(year)])],
    ];
    if (getPrograms().length > 1) inputs.push(["programName", "修業組別", getPrograms().map(({ programName }) => [programName, programName])]);
    for (const [field, label, choices] of inputs) {
      const wrapper = selectField(label, choices, profile[field], (value) => changeCohort(field, value));
      wrapper.querySelector("select").dataset.cohort = field;
      fields.append(wrapper);
    }
    details.append(fields);
    const detectRow = el("div", "cgu-transcript-actions");
    if (detectedCohort) {
      const matchedId = profileDetect?.matchDepartmentId(detectedCohort.departmentRaw, state.rules.departments);
      const matchedYear = String(detectedCohort.entryYear || "");
      const alreadyApplied = matchedId === profileData.departmentId && matchedYear === profileData.entryYear;
      if (matchedId && matchedYear && !alreadyApplied) {
        detectRow.append(button(`套用偵測：${detectedCohort.departmentRaw}・${matchedYear} 入學`, "", () => {
          applyDetectedCohort(true);
          refresh();
        }));
      }
    }
    if (!profile.departmentId || !profile.entryYear) {
      const link = el("a", "", "從個人課表自動偵測（開啟 /stucourse ↗）");
      link.href = "https://catalog.cgu.edu.tw/stucourse";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      detectRow.append(link);
    }
    if (detectRow.childNodes.length) details.append(detectRow);
    if (!profile.departmentId || !profile.entryYear) return details;
    details.append(el("p", "cgu-muted", profile.analysis
      ? "已對應的學分來自成績查詢。待確認欄位可依校方採認結果補填。"
      : "可匯入成績查詢的實得學分，或依校方採認結果填寫。"));
    const form = el("form");
    const basic = el("div", "cgu-fields");
    const domains = el("div", "cgu-fields");
    const credits = { ...CREDIT_FIELDS };
    const program = getPrograms().find((item) => item.programName === profile.programName);
    if (program?.rules?.some((rule) => ["department_elective_minimum", "own_elective_min", "own_professional_elective_min"].includes(rule.key))) credits.department_elective = "系內選修";
    if (program?.rules?.some((rule) => ["external_elective_max", "other_department_elective_limit"].includes(rule.key))) {
      credits.external_elective = "採計他系選修";
    }
    const requirements = program?.requirements;
    if (requirements && ["total", "required", "elective", "general"].every((key) => amount(requirements[key]) != null) &&
        requirements.total > Number(requirements.required) + Number(requirements.elective) + Number(requirements.general)) credits.free = "自由學分";
    if (state.rules.honors?.some((item) => String(item.entryYear) === profile.entryYear)) {
      const honors = el("input");
      honors.type = "checkbox";
      honors.checked = profile.honors === true;
      honors.addEventListener("change", () => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.honors = honors.checked;
        refresh();
        panel.querySelector("input[data-honors]")?.focus();
      });
      honors.dataset.honors = "";
      const label = el("label");
      label.append(honors, " 我有修讀榮譽學程");
      details.append(label);
    }
    for (const [key, name] of Object.entries({ ...credits, ...DOMAIN_FIELDS })) {
      const input = el("input");
      input.type = "number";
      input.min = "0";
      input.step = "any";
      input.name = key;
      input.value = profile.completed?.[key] ?? "";
      input.readOnly = profile.analysis?.completed[key] != null;
      input.setAttribute("aria-label", `已修${name}`);
      const label = el("label", "", `已修${name}`);
      label.append(input);
      (key in credits ? basic : domains).append(label);
    }
    form.append(basic, domains);
    const submit = el("button", "", "儲存已修學分");
    submit.type = "submit";
    form.append(submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
      record.completed = { ...record.completed, ...Object.fromEntries([...new FormData(form)]
        .filter(([key]) => profile.analysis?.completed[key] == null)
        .map(([key, value]) => [key, amount(value)])) };
      refresh();
      panel.querySelector("form button[type=submit]")?.focus();
    });
    details.append(form);
    return details;
  }

  const statusLabels = { unknown: "待確認", met: "達成", missing: "未達成" };
  const formatNumber = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 }).format;

  function announce(message) {
    transcriptNotice = message;
    refresh(false);
  }

  function importTranscript() {
    if (importInProgress) return;
    const data = transcriptReader.readPage(document);
    if (!data) {
      announce("尚未讀到成績。請登入成績查詢並等待表格載入。");
      return;
    }
    try {
      saveTranscript(cohortReady() ? { ...data, cohort: profileKey() } : data);
      announce(`已讀取 ${data.rows.length} 筆成績或抵免紀錄。`);
    } catch (_) {
      announce("瀏覽器無法儲存匯入的成績。");
    }
  }

  async function lookupTranscriptProviders(profile) {
    if (importInProgress || !transcript || !profile.analysis) return;
    const indexes = new Set(profile.analysis.unresolved
      .filter((item) => ["ambiguous_course", "course_not_found", "unconfirmed_category"].includes(item.code) && item.rowIndex != null)
      .map((item) => item.rowIndex));
    if (!indexes.size) return;
    const source = transcript;
    importInProgress = true;
    announce("正在以修課學期和科目代號查對應的開課單位…");
    let message = "";
    try {
      const enriched = await transcriptReader.enrichProviders(source, CATALOG_API, fetchPublicJson, indexes);
      if (transcript === source) {
        saveTranscript(enriched);
        const matched = enriched.rows.filter((row, index) => !source.rows[index].departmentName && row.departmentName).length;
        message = matched ? `已查核 ${matched} 筆開課單位。` : "課程目錄沒有找到可確認的開課單位。";
      }
    } catch (_) {
      message = "目前無法查核開課單位。";
    } finally {
      importInProgress = false;
      announce(message);
    }
  }

  async function syncTranscriptFromApi(silent = false) {
    if (importInProgress || !transcriptReader?.fromApi) return false;
    if (location.origin !== "https://catalog.cgu.edu.tw") {
      if (!silent) announce("請於 catalog.cgu.edu.tw 頁面執行自動同步，或點擊開啟成績查詢。");
      return false;
    }
    importInProgress = true;
    if (!silent) announce("正在從校方系統自動同步歷年成績與抵免紀錄…");
    try {
      const [gradeRes, transferRes] = await Promise.all([
        fetch(`${CATALOG_API}Course/GetStudentGrade`, { credentials: "include", signal: AbortSignal.timeout(12000) }),
        fetch(`${CATALOG_API}Course/GetStudentUnderStudies`, { credentials: "include", signal: AbortSignal.timeout(12000) }).catch(() => null),
      ]);
      if (!gradeRes.ok) throw new Error(`HTTP ${gradeRes.status}`);
      const grades = await gradeRes.json();
      const transfers = transferRes?.ok ? await transferRes.json().catch(() => null) : null;
      const parsed = transcriptReader.fromApi(grades, transfers);
      if (!parsed) {
        if (!silent) announce("尚未讀到成績（請先登入長庚選課系統）。");
        return false;
      }
      saveTranscript(cohortReady() ? { ...parsed, cohort: profileKey() } : parsed);
      announce(`已自動同步 ${parsed.rows.length} 筆成績或抵免紀錄。`);
      return true;
    } catch (_) {
      if (!silent) announce("自動同步失敗，請確認已登入校方系統或開啟成績查詢手動匯入。");
      return false;
    } finally {
      importInProgress = false;
      if (!silent) refresh(false);
    }
  }

  function renderTranscript(profile) {
    const section = el("section", "cgu-section cgu-transcript");
    section.append(heading("成績查詢與實得學分", transcript?.importedAt ? new Date(transcript.importedAt).toLocaleDateString("zh-TW") : ""));
    const actions = el("div", "cgu-transcript-actions");
    if (isGrade()) {
      const btn = button("重新匯入本頁成績", "cgu-btn-primary", importTranscript);
      actions.append(btn);
    } else {
      const syncBtn = button(importInProgress ? "同步中…" : (transcript ? "重新同步成績" : "自動同步成績"), "cgu-btn-primary", () => void syncTranscriptFromApi(false));
      syncBtn.disabled = importInProgress;
      actions.append(syncBtn);
      const link = el("a", "", "開啟成績查詢 ↗");
      link.href = new URL("/stugrade", location.origin);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      actions.append(link);
    }
    if (transcript) actions.append(button("清除匯入紀錄", "", () => {
      try {
        saveTranscript(null);
        announce("已清除匯入紀錄。");
      } catch (_) {
        announce("瀏覽器無法清除匯入紀錄。");
      }
    }));
    section.append(actions);
    if (!transcript && isGrade()) section.append(el("p", "cgu-muted", "只在此瀏覽器保存課名、學期與實得學分等計算所需資料。"));
    if (transcript) {
      section.append(el("p", "", `成績表實得學分加總 ${formatNumber(transcript.reportedCredits)} 學分`));
      if (cohortReady() && !profile?.analysis && transcript.cohort !== profileKey()) {
        section.append(button("將匯入成績套用到目前系所與入學年", "", () => {
          try {
            saveTranscript({ ...transcript, cohort: profileKey() });
            announce("已套用匯入成績。");
          } catch (_) {
            announce("瀏覽器無法更新匯入紀錄。");
          }
        }));
      }
      if (transcript.skipped) section.append(el("p", "cgu-muted", `有 ${transcript.skipped} 筆表格欄位無法辨識。`));
    }
    if (transcriptNotice) {
      const notice = el("p", "cgu-muted", transcriptNotice);
      notice.setAttribute("role", "status");
      section.append(notice);
    }
    const analysis = profile?.analysis;
    if (!analysis || !profile.departmentId || !profile.entryYear) return section;
    const counted = analysis.coverage.countedCount;
    section.append(el("p", "cgu-muted", `已比對 ${counted} 筆採認紀錄。`));
    if (analysis.overflowCredits?.length) {
      const details = rememberDetails("overflow", `超修未計入畢業學分（${analysis.overflowCredits.length} 門）`);
      const list = el("ul", "cgu-list");
      for (const { course, credits } of analysis.overflowCredits) {
        list.append(el("li", "", `${course.name} ・${formatNumber(credits)} 學分`));
      }
      details.append(list);
      section.append(details);
    }
    if (analysis.unresolved.length) {
      const details = rememberDetails("unresolved", `待確認的科目或規則（${analysis.unresolved.length} 項）`);
      const list = el("ul", "cgu-list");
      for (const item of analysis.unresolved) {
        const label = [item.term, item.courseCode, item.name].filter(Boolean).join(" ");
        list.append(el("li", "", [label, item.message].filter(Boolean).join(" · ")));
      }
      if (analysis.unresolved.some((item) => ["ambiguous_course", "course_not_found", "unconfirmed_category"].includes(item.code) &&
          item.rowIndex != null && !transcript.rows[item.rowIndex]?.departmentName && !transcript.rows[item.rowIndex]?.kind)) {
        const lookup = button("查開課單位", "", () => lookupTranscriptProviders(profile));
        lookup.disabled = importInProgress;
        details.append(lookup, el("p", "cgu-muted", "向校方公開目錄查詢科目代號與修課學期。"));
      }
      details.append(list);
      section.append(details);
    }
    return section;
  }

  function sourceLink(path) {
    const relativePath = text(path).replace(/^CGU_112起課程資料\//, "");
    const segments = relativePath.split("/");
    if (!relativePath || segments.some((segment) => segment === ".." || segment === "." || !segment)) return null;
    const link = el("a", "", "來源");
    link.href = SOURCE_ROOT + segments.map(encodeURIComponent).join("/");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = relativePath;
    return link;
  }

  function appendSource(parent, source) {
    const link = sourceLink(source);
    if (link) parent.append(document.createTextNode(" "), link);
  }

  function progressLine(rule) {
    const { label, target, earned, completedLowerBound, projected, missing, status, unit = "學分" } = rule;
    const shownEarned = earned ?? completedLowerBound;
    const line = el("div", "cgu-progress");
    const head = el("div", "cgu-progress-head");
    head.append(el("span", "cgu-progress-label", label));
    const excess = shownEarned != null && target != null ? Number((shownEarned - target).toFixed(6)) : 0;
    const statusText = status === "met" ? (excess > 0 ? `${earned == null ? "至少" : ""}超過 ${formatNumber(excess)} ${unit}` : "✓ 達成") : status === "missing" && missing != null
      ? `缺 ${formatNumber(missing)} ${unit}` : "待確認";
    const outcome = el("span", `cgu-status cgu-${status}`, rule.maximum && shownEarned != null ?
      (shownEarned >= target ? "已達採認上限" : "已採計") : statusText);
    if (target != null) outcome.append(el("small", "", ` ｜${shownEarned == null ? "待確認" : `${earned == null ? "至少 " : ""}${formatNumber(shownEarned)}`} / ${formatNumber(target)} ${unit}`));
    if (projected != null && projected > (earned ?? 0)) {
      const preview = rule.maximum ? `暫選後採計 ${formatNumber(projected)}` : rule.projectedMissing == null ? formatNumber(projected) :
        rule.projectedMissing === 0 ? "預計達成" : `暫選後缺 ${formatNumber(rule.projectedMissing)}`;
      outcome.append(el("small", "", ` ｜${preview}`));
    }
    head.append(outcome);
    line.append(head);
    const bar = el("span", "cgu-bar");
    bar.setAttribute("aria-hidden", "true");
    if (target > 0 && shownEarned != null) {
      const preview = el("span");
      const shown = Math.min(target, Math.max(shownEarned, projected ?? 0));
      preview.style.width = `${shown / target * 100}%`;
      const actual = el("i");
      actual.style.width = `${shown > 0 ? Math.min(100, shownEarned / shown * 100) : 0}%`;
      preview.append(actual);
      bar.append(preview);
    }
    line.append(bar);
    return line;
  }

  function renderSpecialization(info, profile) {
    if (!info?.domains?.length) return null;
    const details = rememberDetails("specialization", "系內專業選修領域");
    if (info.description) details.append(el("p", "cgu-muted", info.description));
    const tracks = info.tracks || (info.trackRequired || info.gate?.key === "major_track_course_count" ? ["化學工程組", "材料工程組"] : []);
    if (tracks.length) {
      const options = tracks.map((track) => {
        const value = typeof track === "string" ? track : track.name;
        return [value, value];
      });
      details.append(selectField("專業選修組別", options, profile.trackName, (value) => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.trackName = value;
        refresh();
      }));
    }
    if (info.gate) details.append(progressLine(info.gate));
    if (info.gate?.requiredCourse) details.append(el("p", "cgu-muted",
      `組別指定科目：${info.gate.requiredCourse}・${statusLabels[info.gate.requiredCourseStatus] || "待確認"}`));
    const list = el("ul", "cgu-list");
    for (const rule of info.domains) {
      if (rule.target != null) {
        const line = progressLine(rule);
        if (rule.coverage === "missing") line.title = "資料庫暫缺此領域的課程分類資料。";
        details.append(line);
      } else {
        const credits = rule.earned ?? rule.completedLowerBound;
        const value = credits == null ? "待確認" : `${rule.earned == null ? "至少 " : ""}${formatNumber(credits)} ${rule.unit || "學分"}`;
        list.append(el("li", "", `${rule.label} ・${value}`));
      }
    }
    if (list.children.length) details.append(list);
    for (const allocation of [...(info.projectedAllocations || []), ...(info.allocations || [])].filter((item, index, items) =>
      items.findIndex((other) => other.id === item.id) === index)) {
      const options = (allocation.domains || []).map((domain) => {
        const key = typeof domain === "string" ? domain : domain.key;
        return [key, info.domains.find((item) => item.key === key)?.label || domain.label || key];
      });
      if (!allocation.id || options.length < 2) continue;
      const label = typeof allocation.course === "string" ? allocation.course : allocation.course?.name || "同屬多領域的課程";
      const hint = allocation.automatic ? `自動分配到 ${allocation.selected}` : "選擇採認領域";
      details.append(selectField(label, options, profile.domainAllocations?.[allocation.id], (value) => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.domainAllocations = { ...record.domainAllocations, [allocation.id]: value };
        refresh();
      }, hint));
    }
    for (const source of info.sources || []) appendSource(details, source);
    return details;
  }

  function renderManual(rules) {
    if (!rules.length) return null;
    const countMet = rules.filter((rule) => rule.status === "met").length;
    const details = rememberDetails("manual", `其他門檻（${countMet}／${rules.length} 項已確認達成）`);
    const list = el("ul", "cgu-list");
    for (const rule of rules) {
      const item = el("li", "cgu-rule");
      const title = el("strong", `cgu-${rule.status}`, `${rule.label} · ${statusLabels[rule.status] || "待確認"}`);
      appendSource(title, rule.source);
      item.append(title, el("p", "", rule.description));
      const field = selectField("依校方結果確認", [["met", "已達成"], ["missing", "未達成"]], rule.status === "unknown" ? "" : rule.status, (value) => {
        saveProgress("confirmations", rule.id, value);
        refresh();
        const controls = panel.querySelectorAll("select[data-gate]");
        [...controls].find((control) => control.dataset.gate === rule.id)?.focus();
      }, "待確認");
      field.querySelector("select").dataset.gate = rule.id;
      item.append(field);
      list.append(item);
    }
    details.append(list);
    return details;
  }

  function courseSearch(item) {
    const url = new URL("/course", location.origin);
    url.searchParams.set("cgu-course", /\p{Script=Han}/u.test(item.name) ? item.name.replace(/\s+/g, "") : item.name);
    if (state.term) url.searchParams.set("cgu-term", state.term);
    return url;
  }

  function applyRecommendationSearch(picker) {
    if (state.fromRecommendation || !picker?.options.length) return;
    const parameters = new URLSearchParams(location.search);
    const name = parameters.get("cgu-course");
    const form = picker.form;
    const field = form?.elements.namedItem("cName");
    const submit = form?.querySelector("#search");
    if (!name || !field || !submit) return;
    state.fromRecommendation = true;
    const targetTerm = parameters.get("cgu-term");
    const option = [...picker.options].find((item) => parseTerm(item.textContent) === targetTerm);
    if (option && picker.value !== option.value) {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(picker, option.value);
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, name.slice(0, 120));
    field.dispatchEvent(new Event("input", { bubbles: true }));
    // The native form pattern rejects punctuation present in official course
    // names. Submit this read-only search through the site's form handler.
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  }

  function renderRecommendations(result) {
    const gates = new Set();
    const recommendations = (result.recommendations || []).filter((item) => {
      const key = item.gapKey || item.category;
      if (gates.has(key)) return false;
      gates.add(key);
      return true;
    });
    const programs = result.studyPrograms || [];
    const section = el("section", "cgu-section");
    const electiveGates = new Set(["elective", "department_elective", "core", "core_arts_credits", "core_civic_credits", "multi"]);
    const fulfilled = result.numeric.filter((rule) => electiveGates.has(rule.key) && rule.status === "met");
    if (fulfilled.length) {
      section.append(el("p", "cgu-muted",
        `以下分類已達學分門檻，無須為補這些學分再選修：${fulfilled.map((rule) => rule.label).join("、")}。`));
    }
    if (recommendations.length) {
      const next = recommendations[0];
      const nextStep = next.kind === "curriculum"
        ? `下一步：查看「${next.name}」的開課狀況（${next.label}）。`
        : `下一步：查看「${next.name}」（${next.label}）。`;
      section.append(el("p", "cgu-next", nextStep));
      const details = rememberDetails("recommendations", "推薦課程");
      const list = el("ul", "cgu-list");
      for (const item of recommendations.slice(0, 12)) {
        const row = el("li");
        const anchor = el("a", "", item.name);
        anchor.href = courseSearch(item);
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        row.append(anchor, el("small", "", ` ・${item.label}${item.credits != null ? ` ・${item.credits} 學分` : ""}`));
        if (item.fit) {
          const unit = item.unit || result.numeric.find((rule) => rule.key === item.gapKey)?.unit || "學分";
          const label = unit === "領域" ? "可補一個領域" : item.fit.exact ? "可剛好補足"
            : item.fit.meets ? "可補足缺額" : `修完仍差 ${formatNumber(item.fit.distance)} ${unit}`;
          row.append(el("small", "", ` ・${label}`));
        }
        appendSource(row, item.source);
        if (item.notes) row.append(el("p", "cgu-muted", item.notes));
        list.append(row);
      }
      details.append(list);
      section.append(details);
    }
    if (programs.length) {
      const details = rememberDetails("programs", "學程建議與資格");
      const list = el("ul", "cgu-list");
      for (const item of programs) {
        const row = el("li");
        row.append(
          el("strong", "", item.status === "reference" ? `${item.name} · 待確認開辦` : item.name),
          el("p", "", item.reason),
        );
        for (const rule of item.requirements || []) {
          const description = typeof rule === "string" ? rule : rule.description;
          const suffix = rule.target === "program" && rule.credits != null ? ` 必修 ${rule.credits} 學分。` : "";
          row.append(el("p", "cgu-muted", description + suffix));
        }
        if (item.recommendation?.track) row.append(el("p", "cgu-muted", `適用軌別：${item.recommendation.track}`));
        if (item.recommendation?.choiceCredits != null) row.append(el("p", "cgu-muted", `來源列示必選 ${item.recommendation.choiceCredits} 學分，非自動達成。`));
        if (item.recommendation?.choices) row.append(el("p", "cgu-muted", `選擇條件：${item.recommendation.choices}`));
        if (item.recommendation?.incompleteTreatment) row.append(el("p", "cgu-muted", item.recommendation.incompleteTreatment));
        if (item.creditTreatment?.totalCredits != null) row.append(el("p", "cgu-muted", `來源列示學程學分 ${item.creditTreatment.totalCredits}，請依申請結果確認。`));
        if (item.courses?.length) {
          const details = rememberDetails(`study-courses-${item.name}`, `查看 ${item.courses.length} 筆學程課程`);
          const courses = el("ul", "cgu-list");
          for (const course of item.courses) {
            const courseRow = el("li", "", `${course.name}${course.credits != null ? ` ・${course.credits} 學分` : ""}`);
            if (course.notes) courseRow.append(el("p", "cgu-muted", course.notes));
            courses.append(courseRow);
          }
          details.append(courses);
          row.append(details);
        }
        for (const source of item.sources || []) appendSource(row, source);
        list.append(row);
      }
      details.append(list);
      section.append(details);
    }
    if (!recommendations.length && !programs.length && !fulfilled.length) {
      const missing = result.numeric.some((rule) => rule.status === "missing");
      const label = missing ? "所選學期暫無可確認對應缺口的課程建議。" : "有可確認的學分缺口時，這裡會顯示相關課程。";
      section.append(el("p", "cgu-muted", label));
    }
    return section;
  }

  function renderGraduation(candidates) {
    const section = el("section", "cgu-section");
    const profile = currentProfile();
    const department = state.rules.departments.find(({ id }) => String(id) === profile.departmentId);
    section.append(heading("畢業進度", department && profile.entryYear ? `${department.name}・${profile.entryYear} 入學` : ""));
    section.append(renderTranscript(profile));
    const eligibleCandidates = candidates.filter((course) => !conflictsFor(course, candidates).length);
    const result = graduation.evaluate(state.rules, profile, eligibleCandidates, state.term);
    courseAdvice = profile.departmentId && profile.entryYear ? { profile, result } : null;
    if (profile.departmentId && profile.entryYear) {
      if (!result.program || result.program.coverage === "missing") {
        const message = getPrograms().length > 1 ? "請選擇修業組別以套用門檻。" : "此系所與入學年度的規則資料待補。";
        section.append(el("p", "cgu-muted", message));
      }
      const credits = { ...CREDIT_FIELDS };
      if (result.numeric.some((rule) => rule.key === "department_elective")) credits.department_elective = "系內選修";
      if (result.numeric.some((rule) => rule.key === "external_elective")) credits.external_elective = "他系選修";
      if (result.numeric.some((rule) => rule.key === "free")) credits.free = "自由學分";
      const primary = result.numeric.filter((rule) => rule.key in credits);
      for (const [key, label] of Object.entries(credits)) {
        const row = primary.find((rule) => rule.key === key) || { label, status: "unknown" };
        section.append(progressLine(row));
        const evidence = profile.analysis?.breakdown[key];
        if (row.completedLowerBound == null && row.earned == null && evidence?.credits > 0) {
          section.append(el("p", "cgu-muted", `${label}已對應至少 ${formatNumber(evidence.credits)} 學分。`));
        }
      }
      const domainRules = result.numeric.filter((rule) => !(rule.key in credits));
      if (domainRules.length) {
        const details = rememberDetails("domains", "通識領域與學分");
        details.open = !state.detailsOpen.has("hide-domains");
        details.addEventListener("toggle", () => {
          if (details.open) state.detailsOpen.delete("hide-domains");
          else state.detailsOpen.add("hide-domains");
        });
        for (const rule of domainRules) details.append(progressLine(rule));
        if (result.generalDomains?.length) {
          const list = el("ul", "cgu-list");
          for (const row of result.generalDomains) {
            const shown = row.earned ?? row.completedLowerBound;
            const amount = shown == null ? "待確認" : `${row.earned == null ? "已對應至少 " : ""}${formatNumber(shown)} 學分`;
            list.append(el("li", "", `${row.label} ・${amount}`));
          }
          if (list.children.length) details.append(list);
        }
        section.append(details);
      }
      const practice = renderSpecialization(result.specializationDetails, profile);
      if (practice) section.append(practice);
      for (const warning of result.warnings || []) section.append(el("p", "cgu-conflict-text", warning));
      if (eligibleCandidates.length !== candidates.length) {
        section.append(el("p", "cgu-muted", "排除衝堂後，才會把相關課程計入學分試算。"));
      }
      const manual = renderManual(result.manual || []);
      if (manual) section.append(manual);
      if (result.program?.requiredCourses?.length) {
        const missing = profile.analysis?.missingRequired || [];
        const required = rememberDetails("required", missing.length ? `查閱本系必修科目（確認缺修 ${missing.length} 門）` : "查閱本系必修科目");
        const missingNames = new Set(missing);
        const courses = el("ul", "cgu-list");
        for (const course of result.program.requiredCourses) {
          const grade = /^[1-9]$/.test(course.gradeYear || "") ? `大${course.gradeYear}` : course.gradeYear;
          const status = missingNames.has(course.name) ? "缺修" : "";
          courses.append(el("li", "", [course.name, grade, course.semester, course.category, status].filter(Boolean).join("・")));
        }
        required.append(courses);
        section.append(required);
      }
      if (profile.analysis?.contributions?.length) {
        const detailBuckets = [
          ["required", "系必修"],
          ["department_elective", "系內選修"],
          ["external_elective", "他系選修"],
          ["general", "通識"],
          ["free", "自由學分"],
        ];
        const grouped = detailBuckets
          .map(([key, label]) => ({
            key,
            label,
            items: profile.analysis.contributions.filter((item) => (item.applied?.[key] ?? 0) > 0),
          }))
          .filter((group) => group.items.length > 0);
        if (grouped.length) {
          const details = rememberDetails("credit-details", `查看各類學分採計明細（${profile.analysis.contributions.length} 門）`);
          for (const group of grouped) {
            const sum = group.items.reduce((acc, item) => acc + (item.applied?.[group.key] ?? 0), 0);
            details.append(el("p", "cgu-muted", `${group.label}（${formatNumber(sum)} 學分）`));
            const list = el("ul", "cgu-list");
            for (const item of group.items) {
              const appliedVal = item.applied?.[group.key] ?? item.credits;
              const tags = [
                item.course.term,
                `${formatNumber(appliedVal)} 學分`,
                item.course.kind === "transfer" ? "抵免" : "",
                item.course.waivedCourse ? `抵「${item.course.waivedCourse}」` : "",
              ].filter(Boolean);
              list.append(el("li", "", `${item.course.name} ・${tags.join("・")}`));
            }
            details.append(list);
          }
          section.append(details);
        }
      }
      for (const source of result.program?.sources || []) appendSource(section, source);
      if (result.program?.coverage === "missing") {
        for (const reference of state.rules.programs.filter((item) =>
          String(item.departmentId) === profile.departmentId && item.entryYear == null && item.sources.length
        )) {
          const line = el("p", "cgu-muted", "未標示入學年度的系所資料");
          for (const source of reference.sources) appendSource(line, source);
          section.append(line);
        }
      }
      section.append(renderRecommendations(result));
    }
    section.append(renderProfile(profile));
    const source = state.rules.source;
    const sourceNote = el("div", "cgu-muted cgu-source-footer");
    if (source?.kind === "github_raw_sqlite") {
      const link = el("a", "", "GitHub SQLite 資料來源 ↗");
      link.href = `https://github.com/${REPOSITORY}/blob/${DATABASE_BRANCH}/${DATABASE_PATH}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const metaParts = [];
      if (state.rulesMeta?.stale) metaParts.push("離線快取");
      else if (state.rulesMeta?.cachedAt) {
        const dt = new Date(state.rulesMeta.cachedAt);
        const stamp = dt.toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
        metaParts.push(`已快取 ${stamp}`);
      }
      const refreshBtn = button(rulesLoading ? "更新中…" : "更新資料庫", "", () => void loadRules(null, true));
      refreshBtn.disabled = rulesLoading;
      sourceNote.append(link);
      if (metaParts.length) sourceNote.append(el("span", "", `（${metaParts.join("・")}）`));
      sourceNote.append(refreshBtn);
    } else if (source?.kind === "local_sqlite") {
      sourceNote.append(el("span", "", "目前使用匯入的 SQLite。"));
    }
    sourceNote.append(el("span", "", "畢業審核以系辦與教務處為準。"));
    section.append(sourceNote);
    return section;
  }

  function renderPanel() {
    panel.hidden = !state.open;
    toggle.hidden = state.open;
    panel.parentElement?.classList.toggle("cgu-hidden", !state.open);
    if (panel.hidden) return;
    const top = el("div", "cgu-head");
    const brand = el("div", "cgu-head-brand");
    brand.append(el("h2", "", "CGU 選課輔助"), el("span", "cgu-tab", "輔助面板"));
    top.append(brand, button("收合", "cgu-close", () => setPanelOpen(false)));
    const candidates = coursesInTerm();
    panel.replaceChildren(top);
    if (!isGrade()) panel.append(renderTimetable(candidates));
    if (state.rules && graduation) panel.append(renderGraduation(candidates));
    else {
      panel.append(renderTranscript());
      if (!isGrade() || rulesLoading || state.rulesError) {
        const status = el("p", "cgu-muted", state.rulesError || "正在讀取 SQLite 畢業規則（支援本機快取）…");
        status.setAttribute("role", "status");
        panel.append(status);
      }
      if (state.rulesError && graduation) {
        panel.append(button("重試 GitHub Raw", "", () => void loadRules(null, true)));
        const label = el("label", "", "匯入本機 SQLite");
        const input = el("input");
        input.type = "file";
        input.accept = ".db,.sqlite,.sqlite3";
        input.addEventListener("change", () => {
          const file = input.files?.[0];
          if (file) void loadRules(file);
        });
        label.append(input);
        panel.append(label);
      }
    }
  }

  function applyDetectedCohort(force = false) {
    if (!detectedCohort || !state.rules || !profileDetect) return false;
    if (!force && profileData.departmentId && profileData.entryYear) return false;
    const departmentId = profileDetect.matchDepartmentId(detectedCohort.departmentRaw, state.rules.departments);
    const entryYear = detectedCohort.entryYear ? String(detectedCohort.entryYear) : "";
    let changed = false;
    if (departmentId && (force || !profileData.departmentId)) {
      profileData.departmentId = departmentId;
      changed = true;
    }
    if (entryYear && (force || !profileData.entryYear)) {
      profileData.entryYear = entryYear;
      changed = true;
    }
    if (changed) {
      const programs = getPrograms();
      profileData.programName = programs.length === 1 ? programs[0].programName : "";
      if (transcript && !transcript.cohort && cohortReady()) {
        saveTranscript({ ...transcript, cohort: profileKey() });
      }
      persist();
    }
    return changed;
  }

  function saveDetectedCohort(cohort) {
    if (!cohort?.departmentRaw || !cohort?.entryYear) return;
    const normalized = { departmentRaw: cohort.departmentRaw, entryYear: cohort.entryYear };
    if (detectedCohort &&
        detectedCohort.departmentRaw === normalized.departmentRaw &&
        detectedCohort.entryYear === normalized.entryYear) return;
    detectedCohort = normalized;
    if (hasChromeStorage()) {
      void chrome.storage.local.set({ [DETECTED_COHORT_KEY]: normalized }).catch(() => {});
    }
  }

  async function readDetectedCohort() {
    try {
      if (!hasChromeStorage()) return;
      const stored = await chrome.storage.local.get(DETECTED_COHORT_KEY);
      const value = stored?.[DETECTED_COHORT_KEY];
      if (value?.departmentRaw && value?.entryYear) {
        detectedCohort = { departmentRaw: value.departmentRaw, entryYear: value.entryYear };
      }
    } catch (_) {
      // Ignore storage read errors.
    }
  }

  async function probeStuCourseCohort() {
    if (!profileDetect || detectedCohort || (profileData.departmentId && profileData.entryYear)) return;
    if (location.origin !== "https://catalog.cgu.edu.tw") return;
    try {
      const response = await fetch("https://catalog.cgu.edu.tw/stucourse", {
        credentials: "include",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return;
      const html = await response.text();
      const found = profileDetect.extractCohortFromHtml(html);
      if (found) {
        saveDetectedCohort(found);
        if (applyDetectedCohort(false)) refresh(false);
      }
    } catch (_) {
      // Silent best-effort probe; user can still select manually or visit /stucourse.
    }
  }

  let stuCourseWatching = false;

  function watchStuCoursePage() {
    if (stuCourseWatching || !profileDetect || !isStuCourse()) return;
    stuCourseWatching = true;
    const scan = () => {
      const found = profileDetect.extractCohortFromDocument(document);
      if (found) {
        saveDetectedCohort(found);
        return true;
      }
      return false;
    };
    if (scan()) return;
    const observer = new MutationObserver(() => {
      if (scan()) observer.disconnect();
    });
    observer.observe(document.getElementById("root") || document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  function applyRules(rules) {
    if (rules?.version !== 1 || !["departments", "programs", "general", "courses"].every((key) => Array.isArray(rules[key]))) {
      throw new Error("規則格式不符");
    }
    state.rules = rules;
    state.rulesError = "";
    applyDetectedCohort(false);
    const programs = getPrograms();
    if (!programs.some(({ programName }) => programName === profileData.programName)) {
      const oldKey = profileKey();
      const legacy = !profileData.programName && profileData.records[oldKey];
      profileData.programName = programs.length === 1 ? programs[0].programName : "";
      if (legacy && profileData.programName) profileData.records[profileKey()] ??= legacy;
    }
  }

  async function loadRules(file, forceRefresh = false) {
    if (rulesLoading) return;
    rulesLoading = true;
    if (state.rulesError) {
      state.rulesError = "";
      renderPanel();
    } else if (state.rules) {
      renderPanel();
    }
    try {
      if (file) {
        if (!sqliteRules || typeof initSqlJs !== "function") throw new Error("SQLite 元件尚未載入，請重新載入擴充功能");
        const source = { kind: "local_sqlite", path: file.name };
        const bytes = await file.arrayBuffer();
        applyRules(await sqliteRules.open(bytes, initSqlJs, source));
        state.rulesMeta = null;
      } else {
        if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
          throw new Error("找不到擴充功能背景服務，請重新整理頁面");
        }
        const response = await chrome.runtime.sendMessage({ type: "GET_RULES", forceRefresh });
        if (!response?.ok) {
          throw new Error(response?.error || "無法從背景服務取得規則");
        }
        applyRules(response.rules);
        state.rulesMeta = {
          ...(response.meta || {}),
          fromCache: response.fromCache,
          stale: response.stale,
          revalidated: response.revalidated,
          warning: response.error || "",
        };
      }
    } catch (error) {
      const label = file ? "本機 SQLite" : "GitHub Raw SQLite";
      state.rulesError = `無法讀取 ${label}（${error.message}）。`;
    } finally {
      rulesLoading = false;
    }
    refresh(false);
  }

  let booted = false;

  async function boot() {
    if (booted || !isSupportedPage() || document.getElementById("cgu-overlay-style")) return;
    booted = true;
    await Promise.all([restore(), readSavedTranscript(), readDetectedCohort()]);
    injectStyle();
    createShell();
    renderPanel();
    updatePage();
    void probeStuCourseCohort();
    if (!transcript && !isGrade()) void syncTranscriptFromApi(true);
    if (!isGrade() || profileData.departmentId) void loadRules();
    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local") return;
        let shouldRefresh = false;
        if (changes[TRANSCRIPT_KEY]) {
          const next = changes[TRANSCRIPT_KEY].newValue ?? null;
          const normalizedNext = Array.isArray(next?.rows) ? next : null;
          if (JSON.stringify(normalizedNext) !== JSON.stringify(transcript)) {
            transcript = normalizedNext;
            shouldRefresh = true;
          }
        }
        if (changes[DETECTED_COHORT_KEY]) {
          const nextCohort = changes[DETECTED_COHORT_KEY].newValue ?? null;
          if (nextCohort?.departmentRaw && nextCohort?.entryYear) {
            detectedCohort = { departmentRaw: nextCohort.departmentRaw, entryYear: nextCohort.entryYear };
            if (applyDetectedCohort(false)) shouldRefresh = true;
            else shouldRefresh = true;
          }
        }
        if (changes[STORAGE_KEY]) {
          const nextSaved = changes[STORAGE_KEY].newValue;
          if (nextSaved && typeof nextSaved.open === "boolean" && nextSaved.open !== state.open) {
            state.open = nextSaved.open;
            shouldRefresh = true;
          }
        }
        if (shouldRefresh) refresh(false);
      });
    }
    let pending;
    new MutationObserver((mutations) => {
      if (mutations.every(({ target }) => panel.contains(target))) return;
      clearTimeout(pending);
      pending = setTimeout(() => {
        updatePage();
        if (isSupportedPage() && !isGrade() && !state.rules && !state.rulesError) void loadRules();
      }, 80);
    }).observe(document.getElementById("root") || document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener("change", (event) => {
      if (event.target.matches("main select[name=termid]")) setTimeout(updatePage, 80);
    });
  }

  if (isStuCourse()) watchStuCoursePage();
  if (isSupportedPage()) void boot();
  else {
    const router = new MutationObserver(() => {
      if (isStuCourse()) watchStuCoursePage();
      if (isSupportedPage()) {
        router.disconnect();
        void boot();
      }
    });
    router.observe(document.getElementById("root") || document.body, { childList: true, subtree: true });
  }
})();
