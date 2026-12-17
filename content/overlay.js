/* global chrome, initSqlJs */
(function () {
  "use strict";

  const REPOSITORY = "WeiChengTW/CodexCGU";
  const DATABASE_BRANCH = "William";
  const DATABASE_PATH = "cgu_courses.db";
  const DOCUMENT_BRANCH = "Hanson";
  const SOURCE_ROOT = `https://github.com/${REPOSITORY}/blob/${DOCUMENT_BRANCH}/${encodeURIComponent("CGU_112起課程資料")}/`;
  const OFFICIAL_CGU_LINKS = {
    freshman: "https://www.cgu.edu.tw/freshman/",
    freshman115: "https://www.cgu.edu.tw/freshman/Contents/?nodeId=19531&isCms=true",
    freshman114: "https://www.cgu.edu.tw/freshman/Contents/?nodeId=18048&isCms=true",
    geCatalog: "https://www.cgu.edu.tw/ge/Subject?nodeId=15270",
    geRules: "https://www.cgu.edu.tw/ge/Subject?nodeId=15318",
    honorsManual: "https://www.cgu.edu.tw/academic/Subject?nodeId=10881",
    transferCredit: "https://www.cgu.edu.tw/academic/Contents?nodeId=13242",
    academicRules: "https://www.cgu.edu.tw/academic/Contents?nodeId=17584",
    charter: "https://www.cgu.edu.tw/regulation/RegulationManagement?cdId=6d16dee7-d242-4422-a05d-abcbe868b67d",
  };
  const DEPT_OFFICIAL_URLS = {
    1: "https://www.cgu.edu.tw/ce/Contents?nodeId=14457",
    2: "https://www.cgu.edu.tw/me/Subject?nodeId=11483",
    3: "https://www.cgu.edu.tw/bme/Subject?nodeId=11035",
    4: "https://www.cgu.edu.tw/csie/Subject/Detail/30057?nodeId=10035",
    5: "https://www.cgu.edu.tw/elec/Subject?nodeId=12166",
    6: "https://www.cgu.edu.tw/ee/Subject?nodeId=19900",
    7: "https://www.cgu.edu.tw/ai/Contents?nodeId=639",
    8: "https://www.cgu.edu.tw/ibm/Contents?nodeId=14266",
    9: "https://www.cgu.edu.tw/id/Contents?nodeId=10122",
    10: "https://www.cgu.edu.tw/ft/Subject?nodeId=10063",
    11: "https://www.cgu.edu.tw/im/Contents?nodeId=10081",
    12: "https://www.cgu.edu.tw/hcm/Contents?nodeId=4494",
    13: "https://www.cgu.edu.tw/cm/Contents?nodeId=2800",
    14: "https://www.cgu.edu.tw/rc/Subject?nodeId=2858",
    15: "https://www.cgu.edu.tw/nurse/Subject/Detail/56767?nodeId=15808",
    16: "https://www.cgu.edu.tw/pt/Contents?nodeId=4724",
    17: "https://www.cgu.edu.tw/ls/Contents?nodeId=3239",
    18: "https://www.cgu.edu.tw/dot/Contents?nodeId=8805",
    19: "https://www.cgu.edu.tw/nurse/Subject/Detail/56764?nodeId=15807&isCms=true",
    20: "https://www.cgu.edu.tw/mirs/Contents?nodeId=8951",
    21: "https://www.cgu.edu.tw/mip/Contents?nodeId=3565",
    22: "https://www.cgu.edu.tw/Uploads/upload/170a1b4f-22bc-4d52-83bc-0d2e0c357ed4.pdf",
    23: "https://www.cgu.edu.tw/med/Contents?nodeId=14937",
  };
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
  const gpaCalc = globalThis.CGUGpa;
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
    gradSubTab: "overview",
    detailsOpen: new Set(),
    detailsCache: new Map(),
    term: "",
    fromRecommendation: false,
    hideConflicts: false,
    onlyNeeded: false,
    typeFilter: "",
    creditFilter: new Set(),
    hideCompleted: false,
    slotFilter: new Set(),
    activeTab: "timetable",
    setupDone: false,
    onboardStep: 1,
    exportOpen: false,
    exportName: "",
    exportOpts: {
      showName: true,
      showDept: true,
      showCode: true,
      showTeacher: true,
      showTime: true,
      showStats: true,
      showNoon: true,
      showWatermark: true,
    },
    theme: "system",
    includeCurrent: false,
    gpaScale: "cgu4",
    gpaSimCredits: null,
    gpaSimScore: "85",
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
    const includeCurrent = state.includeCurrent;
    const keys = { rules: state.rules, transcript, cohort: profileKey(), allocations: profile.domainAllocations,
      track: profile.trackName, honors: profile.honors, includeCurrent };
    if (Object.entries(keys).some(([key, value]) => transcriptAnalysis?.[key] !== value)) {
      const effectiveTranscript = includeCurrent && Array.isArray(transcript.currentCourses) && transcript.currentCourses.length
        ? {
            ...transcript,
            rows: [
              ...transcript.rows,
              ...transcript.currentCourses.map((c) => ({
                code: c.code,
                name: c.name,
                term: c.term,
                credits: c.credits ?? 0,
                departmentName: c.departmentName || "",
                passed: true,
                inProgress: true,
              })),
            ],
          }
        : transcript;
      transcriptAnalysis = { ...keys, result: graduation.analyzeTranscript(state.rules, profile, effectiveTranscript) };
    }
    const { completed, completedCourses, completedLowerBounds, specialization } = transcriptAnalysis.result;
    return { ...profile, completed: { ...profile.completed, ...Object.fromEntries(
      Object.entries(completed).filter(([, value]) => value != null)
    ) }, completedCourses, completedLowerBounds, transcriptSpecialization: specialization, analysis: transcriptAnalysis.result };
  }

  const hasChromeStorage = () => {
    try {
      return Boolean(typeof chrome !== "undefined" && chrome.runtime?.id && chrome.storage?.local);
    } catch (_) {
      return false;
    }
  };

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
      try {
        const task = value
          ? chrome.storage.local.set({ [TRANSCRIPT_KEY]: value })
          : chrome.storage.local.remove(TRANSCRIPT_KEY);
        void task.catch(() => {});
      } catch (_) {
        // Extension context was reloaded; ignore until page refresh.
      }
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
      theme: state.theme,
      includeCurrent: state.includeCurrent,
      gpaScale: state.gpaScale,
      setupDone: state.setupDone,
      exportOpts: state.exportOpts,
    };
    if (hasChromeStorage()) {
      try {
        void chrome.storage.local.set({ [STORAGE_KEY]: payload }).catch(() => {});
      } catch (_) {
        // Extension context was reloaded; localStorage fallback below still persists.
      }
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
      state.theme = saved.theme === "light" || saved.theme === "dark" ? saved.theme : "system";
      state.includeCurrent = saved.includeCurrent === true;
      state.gpaScale = saved.gpaScale === "tw43" ? "tw43" : "cgu4";
      if (saved.exportOpts && typeof saved.exportOpts === "object") {
        state.exportOpts = { ...state.exportOpts, ...saved.exportOpts };
      }
      if (typeof saved.setupDone === "boolean") state.setupDone = saved.setupDone;
      else if (profileData.departmentId && profileData.entryYear) state.setupDone = true;
      if (!state.setupDone) state.activeTab = "settings";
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
      .cgu-layout { display: grid; grid-template-columns: minmax(0, 1fr) clamp(400px, 33vw, 480px); align-items: start; gap: 0 24px; }
      .cgu-layout:not(.cgu-hidden) { max-width: min(1760px, calc(100vw - 32px)) !important; width: 100%; }
      .cgu-layout.cgu-hidden { grid-template-columns: minmax(0, 1fr); }
      .cgu-layout > :is(.row, .card) { grid-column: 1; min-width: 0; }
      .cgu-layout .card-body { min-width: 0; overflow-x: auto; }
      #cgu-overlay-panel {
        color-scheme: light dark;
        --cgu-bg: #fbf7f0;
        --cgu-surface: #ffffff;
        --cgu-surface-soft: #f5efe5;
        --cgu-border: #e5dac8;
        --cgu-border-strong: #d1bfa3;
        --cgu-ink: #2c231c;
        --cgu-muted: #76685a;
        --cgu-primary: #5b2b86;
        --cgu-primary-hover: #4a216f;
        --cgu-primary-soft: #f0e7f7;
        --cgu-primary-btn-bg: #5b2b86;
        --cgu-primary-btn-hover: #4a216f;
        --cgu-accent: #e08200;
        --cgu-accent-soft: #fce29f;
        --cgu-accent-border: #e3b95c;
        --cgu-accent-ink: #3f2700;
        --cgu-accent-preview: #e7a448;
        --cgu-tab-bg: #fff2db;
        --cgu-tab-border: #f0c988;
        --cgu-tab-ink: #7a4400;
        --cgu-conflict-bg: #fdf0f0;
        --cgu-conflict-border: #b82e35;
        --cgu-conflict-ink: #8f1d24;
        --cgu-noon-stripe: repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(118, 104, 90, 0.08) 5px, rgba(118, 104, 90, 0.08) 10px);
        --cgu-success: #236b38;
        --cgu-success-soft: rgba(35, 107, 56, 0.1);
        --cgu-success-border: rgba(35, 107, 56, 0.36);
        --cgu-danger: #b82e35;
        --cgu-shadow: 0 6px 24px rgba(44, 35, 28, 0.08);
        grid-column: 2; grid-row: 1 / span 2; align-self: start; min-width: 0;
        position: sticky; top: 14px; max-height: calc(100vh - 28px); overflow-y: auto; overflow-x: hidden;
        padding: 22px 20px 20px; margin-top: 12px;
        border: 1px solid var(--cgu-border); border-radius: 16px;
        background: var(--cgu-bg); color: var(--cgu-ink);
        box-shadow: var(--cgu-shadow);
        font: 14px/1.6 "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
      }
      @media (prefers-color-scheme: dark) {
        #cgu-overlay-panel:not([data-theme="light"]) {
          --cgu-bg: #1b1822;
          --cgu-surface: #25212f;
          --cgu-surface-soft: #2e293b;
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
          --cgu-accent-border: #8a5e1a;
          --cgu-accent-ink: #fde68a;
          --cgu-accent-preview: #b87420;
          --cgu-tab-bg: #3d2c12;
          --cgu-tab-border: #785216;
          --cgu-tab-ink: #fde68a;
          --cgu-conflict-bg: #441f25;
          --cgu-conflict-border: #f87171;
          --cgu-conflict-ink: #fecaca;
          --cgu-noon-stripe: repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(255, 255, 255, 0.05) 5px, rgba(255, 255, 255, 0.05) 10px);
          --cgu-success: #5cd685;
          --cgu-success-soft: rgba(92, 214, 133, 0.14);
          --cgu-success-border: rgba(92, 214, 133, 0.44);
          --cgu-danger: #f87171;
          --cgu-shadow: 0 8px 28px rgba(0, 0, 0, 0.42);
        }
        #cgu-overlay-toggle:not([data-theme="light"]) {
          border-color: #c49cff;
          background: linear-gradient(135deg, #34284a 0%, #6d35a3 100%);
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
        }
      }
      #cgu-overlay-panel[data-theme="dark"] {
        color-scheme: dark;
        --cgu-bg: #1b1822;
        --cgu-surface: #25212f;
        --cgu-surface-soft: #2e293b;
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
        --cgu-accent-border: #8a5e1a;
        --cgu-accent-ink: #fde68a;
        --cgu-accent-preview: #b87420;
        --cgu-tab-bg: #3d2c12;
        --cgu-tab-border: #785216;
        --cgu-tab-ink: #fde68a;
        --cgu-conflict-bg: #441f25;
        --cgu-conflict-border: #f87171;
        --cgu-conflict-ink: #fecaca;
        --cgu-noon-stripe: repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(255, 255, 255, 0.05) 5px, rgba(255, 255, 255, 0.05) 10px);
        --cgu-success: #5cd685;
        --cgu-success-soft: rgba(92, 214, 133, 0.14);
        --cgu-success-border: rgba(92, 214, 133, 0.44);
        --cgu-danger: #f87171;
        --cgu-shadow: 0 8px 28px rgba(0, 0, 0, 0.42);
      }
      #cgu-overlay-panel[data-theme="light"] { color-scheme: light; }
      #cgu-overlay-toggle[data-theme="dark"] {
        border-color: #c49cff;
        background: linear-gradient(135deg, #34284a 0%, #6d35a3 100%);
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
      }
      #cgu-overlay-panel::before {
        content: ""; position: absolute; top: 0; left: 0; right: 0; height: 4px;
        background: linear-gradient(90deg, var(--cgu-primary) 0%, var(--cgu-accent) 100%);
      }
      #cgu-overlay-panel[hidden], #cgu-overlay-toggle[hidden] { display: none; }
      #cgu-overlay-panel .cgu-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 14px; margin-bottom: 14px; border-bottom: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-head-brand { display: flex; align-items: center; gap: 8px; }
      #cgu-overlay-panel .cgu-tab { padding: 2px 9px; border-radius: 999px; background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); font-size: 11.5px; font-weight: 700; }
      #cgu-overlay-panel .cgu-nav-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; margin-bottom: 16px; }
      #cgu-overlay-panel .cgu-nav-tabs.cgu-two-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #cgu-overlay-panel .cgu-nav-tab {
        display: flex; flex-direction: column; align-items: flex-start; gap: 1px;
        padding: 9px 11px; border-radius: 11px; text-align: left;
        border: 1px solid var(--cgu-border); background: var(--cgu-surface); color: var(--cgu-ink);
      }
      #cgu-overlay-panel .cgu-segmented { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
      #cgu-overlay-panel .cgu-segmented button[aria-pressed="true"],
      #cgu-overlay-panel .cgu-segmented button[aria-pressed="true"]:hover:not(:disabled) {
        background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff;
      }
      #cgu-overlay-panel .cgu-toggle-card { display: flex; align-items: flex-start; gap: 9px; padding: 11px 13px; border-radius: 11px; border: 1px solid var(--cgu-border); background: var(--cgu-surface); cursor: pointer; margin-bottom: 14px; font-size: 13px; }
      #cgu-overlay-panel .cgu-toggle-card input[type=checkbox] { accent-color: var(--cgu-primary-btn-bg); width: 16px; height: 16px; margin-top: 2px; flex-shrink: 0; }
      #cgu-overlay-panel .cgu-toggle-card strong { display: block; color: var(--cgu-ink); font-size: 13.5px; }
      #cgu-overlay-panel .cgu-toggle-card small { display: block; color: var(--cgu-muted); font-size: 11.5px; }
      #cgu-overlay-panel .cgu-nav-tab strong { font-size: 14px; font-weight: 700; }
      #cgu-overlay-panel .cgu-nav-tab span { font-size: 11.5px; color: var(--cgu-muted); font-weight: 500; }
      #cgu-overlay-panel .cgu-nav-tab[aria-selected="true"],
      #cgu-overlay-panel .cgu-nav-tab[aria-selected="true"]:hover:not(:disabled) {
        background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff;
        box-shadow: 0 4px 12px rgba(91, 43, 134, 0.24);
      }
      #cgu-overlay-panel .cgu-nav-tab[aria-selected="true"] span { color: rgba(255, 255, 255, 0.84); }
      #cgu-overlay-panel .cgu-pill-danger { padding: 3px 10px; border-radius: 999px; background: var(--cgu-conflict-bg); border: 1px solid var(--cgu-conflict-border); color: var(--cgu-conflict-ink); font-size: 12px; font-weight: 700; }
      #cgu-overlay-panel .cgu-pill-soft { padding: 3px 10px; border-radius: 999px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); color: var(--cgu-muted); font-size: 12px; font-weight: 600; }
      #cgu-overlay-panel .cgu-card { background: var(--cgu-surface); border: 1px solid var(--cgu-border); border-radius: 14px; padding: 16px; margin-top: 14px; }
      #cgu-overlay-panel .cgu-card:first-child { margin-top: 0; }
      #cgu-overlay-panel .cgu-hero-wrap { margin-bottom: 14px; }
      #cgu-overlay-panel .cgu-hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
      #cgu-overlay-panel .cgu-hero-title h2 { font-size: 19px; font-weight: 800; letter-spacing: -0.01em; }
      #cgu-overlay-panel .cgu-hero-num { text-align: right; min-width: 112px; }
      #cgu-overlay-panel .cgu-hero-big { font-size: 28px; font-weight: 800; line-height: 1.05; color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-hero-denom { font-size: 15px; font-weight: 600; color: var(--cgu-muted); margin-left: 3px; }
      #cgu-overlay-panel .cgu-hero-bar-row { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
      #cgu-overlay-panel .cgu-hero-bar { flex: 1 1 auto; width: 100%; height: 10px; border-radius: 999px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); overflow: hidden; }
      #cgu-overlay-panel .cgu-hero-bar > span { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--cgu-accent) 0%, var(--cgu-primary-btn-bg) 100%); transition: width 220ms ease; }
      #cgu-overlay-panel .cgu-hero-pct { font-size: 12px; font-weight: 800; color: var(--cgu-primary); white-space: nowrap; min-width: 40px; text-align: right; }
      #cgu-overlay-panel .cgu-cat-item { margin: 0; border-bottom: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-cat-item.is-sub > summary { padding-left: 18px; }
      #cgu-overlay-panel .cgu-cat-item.is-sub .cgu-cat-left { font-weight: 600; font-size: 13px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-cat-cap-pill { padding: 2px 7px; border-radius: 999px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); color: var(--cgu-muted); font-size: 11px; font-weight: 700; }
      #cgu-overlay-panel .cgu-domain-list { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
      #cgu-overlay-panel .cgu-domain-card { margin: 0; padding: 9px 11px; border-radius: 10px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-domain-card.is-done { background: var(--cgu-success-soft); border-color: var(--cgu-success-border); }
      #cgu-overlay-panel .cgu-domain-card > summary { list-style: none; display: flex; flex-direction: column; gap: 6px; padding: 1px 0; cursor: pointer; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-domain-card > summary::-webkit-details-marker { display: none; }
      #cgu-overlay-panel .cgu-domain-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-domain-left { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: 13px; font-weight: 700; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-domain-chev { display: inline-block; width: 12px; text-align: center; color: var(--cgu-muted); font-size: 14px; transition: transform 150ms ease; }
      #cgu-overlay-panel .cgu-domain-card[open] .cgu-domain-chev { transform: rotate(90deg); color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-domain-right { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; white-space: nowrap; }
      #cgu-overlay-panel .cgu-domain-ratio { font-size: 13px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-domain-ratio strong { font-size: 14px; font-weight: 800; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-domain-card.is-done .cgu-domain-ratio strong { color: var(--cgu-success); }
      #cgu-overlay-panel .cgu-domain-pill { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 700; background: var(--cgu-surface); border: 1px solid var(--cgu-border-strong); color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-domain-pill.is-done { background: var(--cgu-success-soft); border-color: var(--cgu-success-border); color: var(--cgu-success); }
      #cgu-overlay-panel .cgu-domain-pill.is-missing { background: var(--cgu-tab-bg); border-color: var(--cgu-tab-border); color: var(--cgu-tab-ink); }
      #cgu-overlay-panel .cgu-domain-pill.is-planned { background: var(--cgu-primary-soft); border-color: var(--cgu-border-strong); color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-domain-target-pill { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; font-size: 10.5px; font-weight: 700; background: var(--cgu-primary-soft); color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-domain-bar { height: 5px; border-radius: 999px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); overflow: hidden; }
      #cgu-overlay-panel .cgu-domain-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--cgu-accent-preview); }
      #cgu-overlay-panel .cgu-domain-bar > span > i { display: block; height: 100%; border-radius: 999px; background: var(--cgu-primary-btn-bg); }
      #cgu-overlay-panel .cgu-domain-card.is-done .cgu-domain-bar > span > i { background: var(--cgu-success); }
      #cgu-overlay-panel .cgu-domain-bar.is-reduced > span { background: var(--cgu-border-strong); }
      #cgu-overlay-panel .cgu-domain-bar.is-reduced > span > i { background: var(--cgu-accent); }
      #cgu-overlay-panel .cgu-domain-sub { font-size: 11.5px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-domain-sub.is-reduced { color: var(--cgu-tab-ink); font-weight: 600; }
      #cgu-overlay-panel .cgu-domain-body { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--cgu-border); font-size: 12px; }
      #cgu-overlay-panel .cgu-domain-body-note { margin: 0 0 6px; padding: 5px 8px; border-radius: 7px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); font-size: 11.5px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-domain-course-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px dashed var(--cgu-border); }
      #cgu-overlay-panel .cgu-domain-course-row:last-child { border-bottom: 0; }
      #cgu-overlay-panel .cgu-domain-course-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; }
      #cgu-overlay-panel .cgu-domain-status { display: flex; align-items: center; gap: 6px; margin: 6px 0 10px; font-size: 13px; font-weight: 700; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-domain-status.is-done { color: var(--cgu-success); }
      #cgu-overlay-panel .cgu-domain-status.is-missing { color: var(--cgu-tab-ink); }
      #cgu-overlay-panel .cgu-domain-unclear { margin: 8px 0; padding: 8px 10px; border-radius: 10px; background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); font-size: 12px; line-height: 1.5; }
      #cgu-overlay-panel .cgu-alloc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-alloc-reset { padding: 3px 9px; font-size: 11.5px; }
      #cgu-overlay-panel .cgu-alloc-list { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
      #cgu-overlay-panel .cgu-alloc-card { display: flex; flex-direction: column; gap: 6px; padding: 9px 11px; border-radius: 10px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-alloc-card.is-manual { background: var(--cgu-primary-soft); border-color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-alloc-card.is-reallocated { border-color: var(--cgu-tab-border); }
      #cgu-overlay-panel .cgu-alloc-reallocated { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 7px; background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); font-size: 11px; font-weight: 700; width: fit-content; }
      #cgu-overlay-panel .cgu-alloc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-alloc-title { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; }
      #cgu-overlay-panel .cgu-alloc-title strong { font-size: 13px; font-weight: 700; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-alloc-meta { font-size: 11.5px; color: var(--cgu-muted); white-space: nowrap; }
      #cgu-overlay-panel .cgu-alloc-candidates { font-size: 11.5px; color: var(--cgu-muted); line-height: 1.45; }
      #cgu-overlay-panel .cgu-alloc-control { display: flex; align-items: center; gap: 8px; }
      #cgu-overlay-panel .cgu-alloc-badge { flex: 0 0 auto; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 700; background: var(--cgu-surface); border: 1px solid var(--cgu-border-strong); color: var(--cgu-muted); white-space: nowrap; }
      #cgu-overlay-panel .cgu-alloc-badge.is-manual { background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff; }
      #cgu-overlay-panel .cgu-alloc-select { flex: 1 1 auto; width: auto; min-width: 0; max-width: 100%; margin-top: 0; padding: 5px 9px; border-radius: 8px; border: 1px solid var(--cgu-border-strong); background: var(--cgu-surface); color: var(--cgu-ink); font: inherit; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-alloc-footer { margin-top: 10px; display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-req-groups { margin-top: 8px; padding-top: 8px; border-top: 1px dashed var(--cgu-border); display: flex; flex-direction: column; gap: 6px; }
      #cgu-overlay-panel .cgu-req-group { padding: 7px 9px; border-radius: 8px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); font-size: 12px; }
      #cgu-overlay-panel .cgu-req-group-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-req-group-opts { margin-top: 3px; font-size: 11.5px; color: var(--cgu-muted); line-height: 1.45; }
      #cgu-overlay-panel .cgu-multi-summary { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--cgu-border); display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-multi-chips { display: flex; flex-wrap: wrap; gap: 5px; }
      #cgu-overlay-panel .cgu-multi-chip { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; font-size: 11px; font-weight: 600; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-multi-chip.is-taken { background: var(--cgu-success-soft); border-color: var(--cgu-success-border); color: var(--cgu-success); font-weight: 700; }
      #cgu-overlay-panel .cgu-wizard-card { padding: 20px; }
      #cgu-overlay-panel .cgu-wizard-card h3 { font-size: 16px; margin-bottom: 14px; }
      #cgu-overlay-panel .cgu-onboard-step { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 800; color: var(--cgu-primary); letter-spacing: 0.03em; margin-bottom: 8px; }
      #cgu-overlay-panel .cgu-wizard-dots { display: flex; gap: 6px; margin: 6px 0 18px; }
      #cgu-overlay-panel .cgu-wizard-dots > span { flex: 1; height: 4px; border-radius: 999px; background: var(--cgu-border); transition: background 180ms ease; }
      #cgu-overlay-panel .cgu-wizard-dots > span.is-active { background: var(--cgu-primary-btn-bg); }
      #cgu-overlay-panel .cgu-wizard-summary { padding: 12px 14px; border-radius: 10px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); margin: 12px 0; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
      #cgu-overlay-panel .cgu-wizard-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 20px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-detect-pill { padding: 10px 12px; border-radius: 10px; background: rgba(35, 107, 56, 0.1); border: 1px solid rgba(35, 107, 56, 0.3); color: var(--cgu-success); font-size: 12.5px; font-weight: 700; margin-bottom: 16px; }
      #cgu-overlay-panel .cgu-detect-pill.warn { background: var(--cgu-tab-bg); border-color: var(--cgu-tab-border); color: var(--cgu-tab-ink); }
      #cgu-overlay-panel .cgu-toggle-card.is-checked {
        background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff;
        box-shadow: 0 4px 12px rgba(91, 43, 134, 0.22);
      }
      #cgu-overlay-panel .cgu-toggle-card.is-checked strong { color: #ffffff; }
      #cgu-overlay-panel .cgu-toggle-card.is-checked small { color: rgba(255, 255, 255, 0.86); }
      #cgu-overlay-panel .cgu-toggle-card.is-checked input { accent-color: #ffffff; }
      #cgu-overlay-panel .cgu-sync-strip { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 9px 12px; border-radius: 12px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); margin-bottom: 10px; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-sync-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      #cgu-overlay-panel .cgu-sync-info strong { font-size: 12.5px; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-sync-info small { font-size: 11.5px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-sync-btns { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      #cgu-overlay-panel .cgu-sync-btns button { padding: 5px 10px; font-size: 12px; }
      #cgu-overlay-panel .cgu-alert-banner { padding: 10px 12px; border-radius: 12px; background: var(--cgu-conflict-bg); border: 1px solid var(--cgu-conflict-border); color: var(--cgu-conflict-ink); margin-bottom: 10px; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-alert-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
      #cgu-overlay-panel .cgu-subtabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 4px; border-radius: 12px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); margin: 12px 0; }
      #cgu-overlay-panel .cgu-subtab { padding: 7px 8px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--cgu-muted); font-size: 12.5px; font-weight: 700; text-align: center; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
      #cgu-overlay-panel .cgu-subtab:hover { color: var(--cgu-ink); background: var(--cgu-surface); }
      #cgu-overlay-panel .cgu-subtab[aria-selected="true"],
      #cgu-overlay-panel .cgu-subtab[aria-selected="true"]:hover { background: var(--cgu-surface); border-color: var(--cgu-border-strong); color: var(--cgu-primary); box-shadow: 0 2px 6px rgba(34, 24, 52, 0.08); }
      #cgu-overlay-panel .cgu-subtab-badge { padding: 1px 6px; border-radius: 999px; background: var(--cgu-primary-soft); color: var(--cgu-primary); font-size: 11px; font-weight: 800; }
      #cgu-overlay-panel .cgu-cat-item:last-of-type { border-bottom: 0; }
      #cgu-overlay-panel .cgu-cat-item > summary { list-style: none; display: flex; flex-direction: column; gap: 6px; padding: 11px 4px; cursor: pointer; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-cat-item > summary::-webkit-details-marker { display: none; }
      #cgu-overlay-panel .cgu-cat-item > summary:hover { background: var(--cgu-surface-soft); border-radius: 8px; }
      #cgu-overlay-panel .cgu-cat-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      #cgu-overlay-panel .cgu-cat-left { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: 13.5px; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-cat-chev { display: inline-block; width: 14px; text-align: center; color: var(--cgu-muted); font-size: 15px; transition: transform 150ms ease; }
      #cgu-overlay-panel .cgu-cat-item[open] .cgu-cat-chev { transform: rotate(90deg); color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-cat-right { display: flex; align-items: center; gap: 8px; font-size: 13px; white-space: nowrap; }
      #cgu-overlay-panel .cgu-cat-ratio strong { font-weight: 800; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-cat-ratio span { color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-check-badge { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; font-size: 11px; font-weight: 800; border: 1.5px solid var(--cgu-border-strong); color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-check-badge.met { border-color: var(--cgu-success); color: var(--cgu-success); }
      #cgu-overlay-panel .cgu-check-badge.missing { border-color: var(--cgu-danger); color: var(--cgu-danger); }
      #cgu-overlay-panel .cgu-cat-bar { height: 5px; border-radius: 999px; background: var(--cgu-surface-soft); overflow: hidden; margin-left: 21px; }
      #cgu-overlay-panel .cgu-cat-bar > span { display: block; height: 100%; border-radius: 999px; background: var(--cgu-accent-preview); }
      #cgu-overlay-panel .cgu-cat-bar > span > i { display: block; height: 100%; border-radius: 999px; background: var(--cgu-primary-btn-bg); }
      #cgu-overlay-panel .cgu-cat-body { margin: 2px 0 12px 21px; padding: 10px 12px; border-radius: 10px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); font-size: 12.5px; }
      #cgu-overlay-panel .cgu-cat-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-cat-row:last-child { border-bottom: 0; }
      #cgu-overlay-panel .cgu-code-pill { display: inline-block; padding: 2px 7px; border-radius: 6px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); color: var(--cgu-primary); font: 700 11px/1.3 Consolas, ui-monospace, monospace; white-space: nowrap; }
      #cgu-overlay-panel .cgu-state-pill { display: inline-block; margin-left: 5px; padding: 1px 7px; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; }
      #cgu-overlay-panel .cgu-state-pill.passed { background: rgba(35, 107, 56, 0.12); color: var(--cgu-success); }
      #cgu-overlay-panel .cgu-state-pill.progress { background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); }
      #cgu-overlay-panel .cgu-state-pill.transfer { background: var(--cgu-primary-soft); color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-plan-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-plan-row:last-child { border-bottom: 0; }
      #cgu-overlay-panel .cgu-plan-row.conflict { background: var(--cgu-conflict-bg); margin: 0 -8px; padding: 9px 8px; border-radius: 9px; }
      #cgu-overlay-panel .cgu-plan-info { flex: 1; min-width: 0; }
      #cgu-overlay-panel .cgu-plan-info strong { display: block; font-size: 13.5px; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-plan-info small { display: block; font-size: 11.5px; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-conflict-box { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: var(--cgu-conflict-bg); border: 1px solid var(--cgu-conflict-border); color: var(--cgu-conflict-ink); font-size: 12.5px; }
      #cgu-overlay-panel .cgu-conflict-box strong { display: block; margin-bottom: 4px; }
      #cgu-overlay-panel .cgu-stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 10px; }
      #cgu-overlay-panel .cgu-stat-box { padding: 11px 12px; border-radius: 10px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-stat-box small { display: block; font-size: 11.5px; color: var(--cgu-muted); margin-bottom: 2px; }
      #cgu-overlay-panel .cgu-stat-box strong { font-size: 22px; font-weight: 800; color: var(--cgu-primary); line-height: 1.1; }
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
      #cgu-overlay-panel .cgu-filter-bar { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--cgu-surface); border: 1px solid var(--cgu-border); font-size: 13px; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-filter-title { width: 100%; font-size: 12px; font-weight: 700; color: var(--cgu-muted); }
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
      #cgu-overlay-panel .cgu-week {
        display: grid; grid-template-columns: 48px repeat(var(--days), minmax(0, 1fr));
        grid-auto-rows: minmax(48px, auto); gap: 0; isolation: isolate;
        border: 1px solid var(--cgu-border); border-radius: 12px; overflow: hidden;
        background: var(--cgu-surface);
      }
      #cgu-overlay-panel .cgu-day {
        display: flex; align-items: center; justify-content: center; min-height: 34px;
        background: var(--cgu-surface-soft); border-bottom: 1px solid var(--cgu-border);
        color: var(--cgu-muted); font-size: 12px; font-weight: 700;
      }
      #cgu-overlay-panel .cgu-period {
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 4px 2px; border-right: 1px solid var(--cgu-border); border-bottom: 1px solid var(--cgu-border);
        color: var(--cgu-muted); font-size: 12px; font-weight: 700; line-height: 1.25;
      }
      #cgu-overlay-panel .cgu-period small { font-size: 9.5px; font-weight: 500; opacity: 0.85; line-height: 1.2; }
      #cgu-overlay-panel .cgu-slot {
        border: 0; border-right: 1px solid var(--cgu-border); border-bottom: 1px solid var(--cgu-border);
        border-radius: 0; padding: 0; min-width: 0; width: 100%; height: 100%;
        background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: center;
        color: var(--cgu-primary); font-size: 11px; font-weight: 800; transition: background 120ms ease;
      }
      #cgu-overlay-panel .cgu-slot:hover { background: var(--cgu-primary-soft); }
      #cgu-overlay-panel .cgu-slot.is-picked {
        background: var(--cgu-primary-soft);
        box-shadow: inset 0 0 0 1.5px var(--cgu-primary);
      }
      #cgu-overlay-panel .cgu-slot-chip-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        width: 100%; padding-top: 6px; border-top: 1px dashed var(--cgu-border); font-size: 12px;
      }
      #cgu-overlay-panel .cgu-slot-chip { color: var(--cgu-primary); font-weight: 700; }
      #cgu-overlay-panel .cgu-export-card { margin: 8px 0 12px; padding: 14px; border-radius: 12px; background: var(--cgu-surface); border: 1px solid var(--cgu-primary); box-shadow: 0 4px 16px rgba(91, 43, 134, 0.12); }
      #cgu-overlay-panel .cgu-export-card h4 { font-size: 13.5px; font-weight: 800; color: var(--cgu-ink); margin-bottom: 8px; }
      #cgu-overlay-panel .cgu-export-name { width: 100%; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--cgu-border-strong); background: var(--cgu-surface-soft); color: var(--cgu-ink); font: inherit; font-size: 13px; margin-bottom: 10px; }
      #cgu-overlay-panel .cgu-export-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; margin-bottom: 12px; font-size: 12.5px; }
      #cgu-overlay-panel .cgu-export-grid label { display: flex; align-items: center; gap: 6px; cursor: pointer; color: var(--cgu-ink); }
      #cgu-overlay-panel .cgu-export-grid input { accent-color: var(--cgu-primary-btn-bg); }
      #cgu-overlay-panel .cgu-noon {
        display: flex; align-items: center; justify-content: center; min-height: 24px; height: 100%;
        border-bottom: 1px solid var(--cgu-border); background: var(--cgu-noon-stripe);
        color: var(--cgu-muted); font-size: 11px; font-weight: 600;
      }
      #cgu-overlay-panel .cgu-meeting {
        z-index: 1; margin: 3px; overflow: hidden; border-radius: 8px; padding: 5px 6px;
        display: flex; flex-direction: column; justify-content: center; gap: 2px;
        background: var(--cgu-accent-soft); border: 1px solid var(--cgu-accent-border);
        color: var(--cgu-accent-ink); font-size: 12px; font-weight: 700; line-height: 1.28;
      }
      #cgu-overlay-panel .cgu-meeting small { font-size: 10px; font-weight: 600; color: inherit; opacity: 0.78; }
      #cgu-overlay-panel .cgu-meeting.cgu-conflict {
        z-index: 2; background: var(--cgu-conflict-bg); border: 1.5px solid var(--cgu-conflict-border);
        color: var(--cgu-conflict-ink); font-weight: 700;
      }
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
      #cgu-overlay-panel .cgu-gpa-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      #cgu-overlay-panel .cgu-gpa-switch { display: inline-grid; grid-template-columns: repeat(2, auto); gap: 3px; padding: 3px; border-radius: 9px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); }
      #cgu-overlay-panel .cgu-gpa-switch-btn { padding: 3px 9px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--cgu-muted); font-size: 11.5px; font-weight: 700; }
      #cgu-overlay-panel .cgu-gpa-switch-btn[aria-pressed="true"],
      #cgu-overlay-panel .cgu-gpa-switch-btn[aria-pressed="true"]:hover:not(:disabled) { background: var(--cgu-primary-btn-bg); border-color: var(--cgu-primary-btn-bg); color: #ffffff; }
      #cgu-overlay-panel .cgu-gpa-terms { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
      #cgu-overlay-panel .cgu-gpa-term { margin-top: 0; border: 1px solid var(--cgu-border); border-radius: 10px; background: var(--cgu-surface-soft); padding: 6px 10px; }
      #cgu-overlay-panel .cgu-gpa-term > summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; color: var(--cgu-ink); list-style: none; padding: 2px 0; }
      #cgu-overlay-panel .cgu-gpa-term > summary::-webkit-details-marker { display: none; }
      #cgu-overlay-panel .cgu-gpa-term-meta { font-size: 11.5px; color: var(--cgu-muted); font-weight: 600; text-align: right; }
      #cgu-overlay-panel .cgu-gpa-course-right { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; font-size: 12px; }
      #cgu-overlay-panel .cgu-gpa-low { display: inline-block; padding: 1px 6px; border-radius: 999px; background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); font-size: 11px; font-weight: 700; }
      #cgu-overlay-panel .cgu-gpa-sim-result { margin-top: 8px; padding: 9px 11px; border-radius: 9px; background: var(--cgu-surface-soft); border: 1px solid var(--cgu-border); font-size: 12.5px; color: var(--cgu-ink); line-height: 1.5; }
      #cgu-overlay-panel .cgu-gpa-footnote { margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--cgu-border); font-size: 11.5px; line-height: 1.55; color: var(--cgu-muted); }
      #cgu-overlay-panel .cgu-gpa-footnote > summary { font-size: 12px; color: var(--cgu-muted); font-weight: 600; }
      #cgu-overlay-panel .cgu-gpa-footnote > summary:hover { color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-gpa-footnote-body { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
      .cgu-overlay-actions { white-space: nowrap; }
      .cgu-overlay-actions > * {
        display: inline-block; margin-right: 4px; padding: 4px 10px; border: 1px solid #d1bfa3; border-radius: 7px;
        color: #5b2b86; background: #ffffff; font: 600 12.5px/1.5 "Noto Sans TC", system-ui, sans-serif; cursor: pointer;
        text-decoration: none; transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
      }
      .cgu-overlay-actions > button[aria-pressed="false"] { background: #5b2b86; border-color: #5b2b86; color: #ffffff; }
      .cgu-overlay-actions > button[aria-pressed="false"]:hover { background: #4a216f; border-color: #4a216f; }
      .cgu-overlay-actions > button[aria-pressed="true"]:not(:disabled) { background: #f0e7f7; border-color: #c5a8df; color: #5b2b86; }
      .cgu-overlay-actions > button[aria-pressed="true"]:not(:disabled):hover { background: #e5d5f2; border-color: #5b2b86; }
      .cgu-overlay-actions > button:disabled { cursor: default; background: #f3ece1; border-color: #e2d6c3; color: #6e6052; opacity: 0.85; }
      .cgu-course-table { font-size: 14px; line-height: 1.55; }
      .cgu-course-table :is(th, td) { padding: 10px 8px; vertical-align: middle; }
      .cgu-course-table th { color: #4a3f35; background: #f3ece1; white-space: nowrap; font-weight: 700; font-size: 13.5px; }
      .cgu-course-table td { white-space: nowrap; }
      .cgu-course-table :is(.cgu-course-name, .cgu-department) { min-width: 96px; white-space: normal; word-break: normal; }
      .cgu-course-table tr.cgu-overlap > td { background: #fce8e8; }
      .cgu-course-table .cgu-row-conflict { display: inline-block; margin-left: 5px; padding: 2px 7px; border-radius: 999px; background: #b82e35; color: #ffffff; font-weight: 700; font-size: 11.5px; white-space: nowrap; }
      .cgu-course-table .cgu-row-advice { display: inline-block; margin: 3px 0 0 5px; padding: 2px 7px; border-radius: 999px; background: #f3ece1; color: #5e5043; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
      .cgu-course-table .cgu-row-advice.cgu-recommended { background: #f0e7f7; color: #5b2b86; }
      .cgu-list-filter { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 12px 0; padding: 10px 14px; border-radius: 10px; background: #f8f3ec; border: 1px solid #e5dac8; color: #2c231c; font-size: 14px; }
      .cgu-list-filter label, .cgu-list-filter .cgu-filter-credits { display: inline-flex; align-items: center; gap: 6px; margin: 0; cursor: pointer; font-weight: 500; }
      .cgu-list-filter .cgu-filter-credits { gap: 12px; cursor: default; }
      .cgu-list-filter input[type=checkbox] { accent-color: #5b2b86; width: 15px; height: 15px; margin: 0; }
      .cgu-list-filter .cgu-filter-select { width: auto; padding: 3px 8px; border-radius: 6px; border: 1px solid #e5dac8; background: #ffffff; color: #2c231c; font-size: 14px; }
      .cgu-course-table .cgu-row-advice.cgu-completed { background: #236b38; color: #ffffff; font-weight: 700; }
      .cgu-course-table tr.cgu-completed-row > td:not(:has(.cgu-row-advice)) { opacity: 0.5; }
      .cgu-course-table tr.cgu-completed-row .cgu-course-name > :not(.cgu-row-advice) { opacity: 0.5; }
      html.cgu-modal-panel #cgu-overlay-panel {
        position: fixed; top: 14px; right: 14px; z-index: 1060; margin: 0; box-sizing: border-box;
        width: clamp(400px, 33vw, 480px); max-height: calc(100vh - 28px); overflow-y: auto;
      }
      html.cgu-modal-panel .modal:has(#cframe) { padding-right: calc(clamp(400px, 33vw, 480px) + 28px) !important; }
      #cgu-overlay-panel .cgu-quick-links { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      #cgu-overlay-panel .cgu-quick-link { display: inline-flex; align-items: center; padding: 4px 9px; border-radius: 999px; border: 1px solid var(--cgu-border-strong); background: var(--cgu-surface-soft); color: var(--cgu-primary); font-size: 12px; font-weight: 600; text-decoration: none; }
      #cgu-overlay-panel .cgu-quick-link:hover { background: var(--cgu-primary-soft); border-color: var(--cgu-primary); }
      #cgu-overlay-panel .cgu-current-pill { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 11px; margin: 8px 0 12px; border-radius: 10px; border: 1px solid var(--cgu-border); background: var(--cgu-surface); font-size: 12.5px; cursor: pointer; }
      #cgu-overlay-panel .cgu-current-pill input[type=checkbox] { accent-color: var(--cgu-primary-btn-bg); width: 15px; height: 15px; margin: 0; flex-shrink: 0; }
      #cgu-overlay-panel .cgu-track-banner { background: var(--cgu-tab-bg); border: 1px solid var(--cgu-tab-border); color: var(--cgu-tab-ink); border-radius: 12px; padding: 12px 14px; margin: 10px 0; }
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
    // 預選頁的「課程查詢」視窗會蓋住整頁，開著時把面板移到 body 浮在視窗右側。
    const modalOpen = isBooking() && Boolean(document.querySelector(".modal iframe#cframe"));
    document.documentElement.classList.toggle("cgu-modal-panel", modalOpen);
    if (modalOpen) {
      if (panel.parentElement !== document.body) document.body.append(toggle, panel);
      return;
    }
    if (panel.parentElement !== layout) {
      panel.parentElement?.classList.remove("cgu-layout", "cgu-hidden");
      layout.append(toggle, panel);
    }
    layout.classList.toggle("cgu-hidden", !state.open);
  }

  let gradeAutoImported = 0;

  function mountGradePanel() {
    const layout = document.querySelector("main #tab0 table")?.closest(".container");
    if (!layout) return;
    if (panel.parentElement !== layout) {
      panel.parentElement?.classList.remove("cgu-layout", "cgu-hidden");
      layout.classList.add("cgu-layout");
      layout.append(toggle, panel);
      layout.classList.toggle("cgu-hidden", !state.open);
    }
    const raw = transcriptReader?.readPage(document);
    // Re-import when the transfer table finishes loading after the grade table.
    if (raw?.rows?.length && raw.rows.length !== gradeAutoImported) {
      gradeAutoImported = raw.rows.length;
      const data = transcriptReader.mergePreserved ? transcriptReader.mergePreserved(raw, transcript) : raw;
      try {
        saveTranscript(cohortReady() ? { ...data, cohort: profileKey() } : data);
        const curNote = data.currentCourses?.length ? `（含當期修課中 ${data.currentCourses.length} 門）` : "";
        announce(`已自動匯入 ${data.rows.length} 筆成績或抵免紀錄${curNote}。`);
      } catch (_) {
        // User can still trigger manual import.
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
    // 校方志願依志願序排在前面，其餘自己排的課接在後面。
    const merged = new Map(state.booked);
    for (const [key, course] of state.selected) if (!merged.has(key)) merged.set(key, course);
    return [...merged.values()].filter((course) => course.term === term);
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
      const { assessment, title, row } = entry;
      const completed = !winners.has(entry) && assessment?.status === "completed";
      row?.classList.toggle("cgu-completed-row", completed);
      const label = winners.has(entry) ? "推薦補缺" : assessment?.status === "fulfilled" ? "此類已達標・無須補修"
        : completed ? "✓ 已修過" : assessment?.label || "";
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
        badge.classList.toggle("cgu-completed", completed);
        badge.title = assessment.reason;
      }
    }
  }

  const checkedRows = new WeakMap();

  // 預選頁課程查詢視窗（iframe）裡校方的「選擇」勾選框；勾起來按「確定」才會送出志願。
  // 要用 click() 而非設定 checked，網站的 React 才會收到變更。
  function bookingCheckbox(row) {
    return row.ownerDocument !== document ? row.querySelector("input[type=checkbox]") : null;
  }

  // 篩選列放在學校「課程查詢」表單卡片下方（課程查詢頁與預選頁的查詢視窗），搜尋前就看得到。
  // 只在缺少或系所設定改變時重建，避免每次更新都改 DOM 觸發 MutationObserver 迴圈。
  function mountListFilters(targetDocument) {
    const search = [...targetDocument.querySelectorAll("button")].find((node) => normalize(node.textContent).endsWith("搜尋"));
    const anchor = search?.closest(".card");
    if (!anchor) return;
    let bar = anchor.nextElementSibling;
    if (!bar?.classList.contains("cgu-list-filter")) {
      bar = el("div", "cgu-list-filter");
      anchor.after(bar);
    }
    const sig = profileData.departmentId && profileData.entryYear ? "profile" : "none";
    if (bar.dataset.sig === sig) return;
    bar.dataset.sig = sig;
    bar.replaceChildren(el("strong", "", "篩選"));
    const conflictToggle = el("input");
    conflictToggle.type = "checkbox";
    conflictToggle.checked = state.hideConflicts;
    conflictToggle.addEventListener("change", () => {
      state.hideConflicts = conflictToggle.checked;
      updatePage();
    });
    const conflictLabel = el("label");
    conflictLabel.append(conflictToggle, " 隱藏衝堂課程");
    bar.append(conflictLabel);
    if (profileData.departmentId && profileData.entryYear) {
      const neededToggle = el("input");
      neededToggle.type = "checkbox";
      neededToggle.checked = state.onlyNeeded;
      neededToggle.addEventListener("change", () => {
        state.onlyNeeded = neededToggle.checked;
        updatePage();
      });
      const neededLabel = el("label");
      neededLabel.append(neededToggle, " 只顯示我需要的課");
      bar.append(neededLabel);
      const completedToggle = el("input");
      completedToggle.type = "checkbox";
      completedToggle.checked = state.hideCompleted;
      completedToggle.addEventListener("change", () => {
        state.hideCompleted = completedToggle.checked;
        updatePage();
      });
      const completedLabel = el("label");
      completedLabel.append(completedToggle, " 隱藏已修過");
      bar.append(completedLabel);
    }
    const typeSelect = el("select", "cgu-filter-select");
    typeSelect.setAttribute("aria-label", "必選修篩選");
    for (const [value, label] of [["", "必修＋選修"], ["required", "只看必修"], ["elective", "只看選修"]]) {
      const option = el("option", "", label);
      option.value = value;
      typeSelect.append(option);
    }
    typeSelect.value = state.typeFilter;
    typeSelect.addEventListener("change", () => {
      state.typeFilter = typeSelect.value;
      updatePage();
    });
    bar.append(typeSelect);
    const creditGroup = el("span", "cgu-filter-credits");
    creditGroup.append("學分：");
    for (const credit of [4, 3, 2, 1]) {
      const creditToggle = el("input");
      creditToggle.type = "checkbox";
      creditToggle.checked = state.creditFilter.has(credit);
      creditToggle.addEventListener("change", () => {
        if (creditToggle.checked) state.creditFilter.add(credit);
        else state.creditFilter.delete(credit);
        updatePage();
      });
      const creditLabel = el("label");
      creditLabel.append(creditToggle, ` ${credit}`);
      creditGroup.append(creditLabel);
    }
    bar.append(creditGroup);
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
          if (!rowData.has(row)) return;
          const data = rowData.get(row);
          void toggleCourse(data);
          const box = bookingCheckbox(row);
          if (box && box.checked !== state.selected.has(courseKey(data))) box.click();
        }));
        row.append(actions);
      }
      const key = courseKey(data);
      const booked = state.booked.has(key);
      const selected = state.selected.has(key);
      // 打開視窗前就排進課表的課，第一次出現時幫忙勾一次；之後只由按鈕切換，不跟使用者搶勾選。
      const box = bookingCheckbox(row);
      if (box && checkedRows.get(row) !== key) {
        checkedRows.set(row, key);
        if (selected && !box.checked) box.click();
      }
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
      const pickedSlots = [...state.slotFilter].map((k) => k.split("-").map(Number));
      for (const entry of adviceRows) {
        const { row, data, assessment, hasConflict, isPicked } = entry;
        let hide = false;
        if (pickedSlots.length) {
          const matchesSlot = (data.slots || []).some((s) =>
            pickedSlots.some(([d, p]) => s.day === d && s.start <= p && s.end >= p),
          );
          if (!matchesSlot) hide = true;
        }
        if (!hide && state.hideConflicts && hasConflict && !isPicked) hide = true;
        if (!hide && !isPicked && state.typeFilter && data.courseType !== state.typeFilter) hide = true;
        if (!hide && !isPicked && state.creditFilter.size && !state.creditFilter.has(data.credits)) hide = true;
        if (!hide && !isPicked && state.hideCompleted && courseAdvice) {
          // 必修課不會有「已修過」標籤，另外比對成績單的科目代號或課名。
          const code = normalize(data.code).toUpperCase();
          const name = normalize(data.name);
          if (assessment?.status === "completed" || (courseAdvice.profile?.completedCourses || []).some((course) =>
            (code && normalize(course.code).toUpperCase() === code) || (name && normalize(course.name) === name))) hide = true;
        }
        if (!hide && state.onlyNeeded && courseAdvice && !isPicked) {
          const normName = normalize(data.name);
          const neededRequired = missingRequired.size ? missingRequired.has(normName) : allRequired.has(normName);
          const neededElective = assessment?.status === "recommended";
          if (!neededRequired && !neededElective) hide = true;
        }
        row.classList.toggle("cgu-filtered-out", hide);
      }
      const sig = `${adviceRows.length}:${adviceRows[0]?.data?.sectionId || ""}:${adviceRows.at(-1)?.data?.sectionId || ""}`;
      if (adviceRows.length && table.dataset.cguScrollSig !== sig) {
        table.dataset.cguScrollSig = sig;
        requestAnimationFrame(() => {
          let node = table.parentElement;
          while (node && node !== document.body) {
            if (node.scrollWidth > node.clientWidth + 2) {
              node.scrollLeft = node.scrollWidth;
              break;
            }
            node = node.parentElement;
          }
        });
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
    mountListFilters(document);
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
      // 在校方頁面刪除志願時，一併移出自己的課表（加入課表會同時勾選志願，兩邊要同步）。
      if (state.selected.delete(key)) persist();
      changed = true;
    }
    // 調整志願序後，照表格順序重排。
    const order = [...current];
    if (order.join() !== [...state.booked.keys()].join()) {
      const reordered = order.map((key) => [key, state.booked.get(key)]);
      state.booked.clear();
      reordered.forEach(([key, course]) => state.booked.set(key, course));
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
      mountListFilters(child);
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

  function syncSlotToSearchForm(slotKey) {
    const weekEl = document.querySelector('select[name="week"]');
    const stimeEl = document.querySelector('select[name="stime"]');
    const etimeEl = document.querySelector('select[name="etime"]');
    if (!weekEl || !stimeEl || !etimeEl) return false;
    const setSelect = (elNode, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      if (setter) setter.call(elNode, val);
      else elNode.value = val;
      elNode.dispatchEvent(new Event("input", { bubbles: true }));
      elNode.dispatchEvent(new Event("change", { bubbles: true }));
    };
    if (!slotKey) {
      setSelect(weekEl, "");
      setSelect(stimeEl, "");
      setSelect(etimeEl, "");
      return true;
    }
    const [day] = slotKey.split("-").map(Number);
    const weekVal = day === 7 ? "1" : String(day + 1);
    // Query the full day (periods 1-13) on CGU so multi-period courses containing this slot
    // (e.g. periods 2-4 when clicking period 3) are returned, then client-side filter keeps all courses covering this slot.
    setSelect(weekEl, weekVal);
    setSelect(stimeEl, "1");
    setSelect(etimeEl, "13");
    const form = weekEl.form || weekEl.closest("form");
    const submitBtn = form?.querySelector('button[type="submit"], button.btn-warning, button.btn-primary');
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.click();
    } else if (form && typeof form.requestSubmit === "function") {
      try { form.requestSubmit(); } catch (_) { /* ignore */ }
    }
    return true;
  }

  function detectTransientUserName() {
    try {
      const fromStorage = text(localStorage.getItem("userName"));
      if (fromStorage) return fromStorage;
    } catch (_) { /* ignore */ }
    return "";
  }

  function exportTimetableImage(candidates, meetings, days, periods) {
    const opts = state.exportOpts || {};
    const ownerName = text(state.exportName);
    const isDark = state.theme === "dark" ||
      (state.theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    const palette = isDark
      ? {
          bg: "#161220", card: "#201a2d", cardSoft: "#282138", border: "#352d47", gridLine: "#2d2540",
          ink: "#f5effa", muted: "#b4a9c4", primary: "#c99cf2", accent: "#f2b857",
          noonBg: "#1d1729", noonStripe: "rgba(255,255,255,0.045)",
          conflict: { bg: "#4a1d24", border: "#e05a67", bar: "#ef6c78", ink: "#ffe1e4", sub: "#f5b8bf" },
          required: { bg: "#2e2047", border: "#6b4ca3", bar: "#b784f5", ink: "#ede0ff", sub: "#c8b3e6" },
          elective: { bg: "#372814", border: "#7d5b27", bar: "#f2b857", ink: "#fce8c2", sub: "#d9be8d" },
          general: { bg: "#173329", border: "#35785d", bar: "#5cd685", ink: "#d8f7e4", sub: "#a3d6b7" },
        }
      : {
          bg: "#f7f2e7", card: "#ffffff", cardSoft: "#f6f0e4", border: "#e2d6c2", gridLine: "#ede5d6",
          ink: "#221834", muted: "#6c5f7b", primary: "#5b2b86", accent: "#d98a16",
          noonBg: "#faf6ee", noonStripe: "rgba(118,104,90,0.085)",
          conflict: { bg: "#fdf0f1", border: "#df8890", bar: "#c53030", ink: "#7f1d24", sub: "#a33c44" },
          required: { bg: "#f3ecfb", border: "#d4c0ed", bar: "#6b38a1", ink: "#341854", sub: "#674b87" },
          elective: { bg: "#fef5df", border: "#ebd091", bar: "#d98a16", ink: "#4d2f00", sub: "#7d5a24" },
          general: { bg: "#eaf7ef", border: "#b5dfc4", bar: "#2b8a51", ink: "#144729", sub: "#427356" },
        };

    const hasNoon = opts.showNoon !== false && periods >= 5;
    const padX = 36;
    const padTop = 34;
    const headerH = 84;
    const colHeadH = 42;
    const rowH = 68;
    const noonH = 30;
    const timeColW = opts.showTime !== false ? 92 : 56;
    const footerH = opts.showWatermark !== false ? 44 : 20;
    const W = days > 5 ? 1080 : 940;
    const gridW = W - padX * 2;
    const dayColW = (gridW - timeColW) / days;
    const gridH = colHeadH + periods * rowH + (hasNoon ? noonH : 0);
    const H = padTop + headerH + gridH + footerH + 16;
    const dpr = 2;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const fontSans = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
    const roundRect = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };
    const wrapLines = (str, maxW, maxLines) => {
      const chars = [...String(str || "")];
      const lines = [];
      let cur = "";
      for (const ch of chars) {
        if (ctx.measureText(cur + ch).width > maxW && cur) {
          lines.push(cur);
          cur = ch;
          if (lines.length >= maxLines) break;
        } else {
          cur += ch;
        }
      }
      if (cur && lines.length < maxLines) lines.push(cur);
      if (lines.length === maxLines && chars.length > lines.join("").length) {
        let last = lines[maxLines - 1];
        while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
        lines[maxLines - 1] = `${last}…`;
      }
      return lines;
    };

    // Background & top accent bar
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, palette.primary);
    grad.addColorStop(1, palette.accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 6);

    // Header
    const deptObj = state.rules?.departments?.find(({ id }) => String(id) === profileData.departmentId);
    const termLabel = state.term ? `${state.term.replace("-", " 學年度第 ")} 學期` : "個人週課表";
    const subParts = [termLabel];
    if (opts.showDept !== false) {
      if (deptObj) subParts.push(deptObj.name);
      if (profileData.entryYear) subParts.push(`${profileData.entryYear} 入學`);
    }
    const mainTitle = opts.showName !== false && ownerName ? `${ownerName} 的課表` : "長庚大學 週課表";

    ctx.fillStyle = palette.ink;
    ctx.font = `800 24px ${fontSans}`;
    ctx.textBaseline = "top";
    ctx.fillText(mainTitle, padX, padTop);
    ctx.fillStyle = palette.muted;
    ctx.font = `500 13.5px ${fontSans}`;
    ctx.fillText(subParts.join(" ・ "), padX, padTop + 34);

    // Right summary pills
    if (opts.showStats !== false) {
      const totalCredits = Number(candidates.reduce((sum, c) => sum + (Number(c.credits) || 0), 0).toFixed(1));
      const pills = [
        { label: "學分", value: String(totalCredits) },
        { label: "課程", value: `${candidates.length} 門` },
      ];
      let pillRight = W - padX;
      for (const p of pills) {
        ctx.font = `800 16px ${fontSans}`;
        const valW = ctx.measureText(p.value).width;
        ctx.font = `600 11.5px ${fontSans}`;
        const lblW = ctx.measureText(p.label).width;
        const pw = Math.max(82, Math.max(valW, lblW) + 28);
        const px = pillRight - pw;
        const py = padTop + 2;
        roundRect(px, py, pw, 50, 12);
        ctx.fillStyle = palette.card;
        ctx.fill();
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.primary;
        ctx.font = `800 16px ${fontSans}`;
        ctx.textAlign = "center";
        ctx.fillText(p.value, px + pw / 2, py + 9);
        ctx.fillStyle = palette.muted;
        ctx.font = `600 11px ${fontSans}`;
        ctx.fillText(p.label, px + pw / 2, py + 31);
        ctx.textAlign = "left";
        pillRight = px - 10;
      }
    }

    // Grid outer card with soft shadow
    const gridX = padX;
    const gridY = padTop + headerH;
    ctx.save();
    ctx.shadowColor = isDark ? "rgba(0,0,0,0.45)" : "rgba(44,35,28,0.09)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 6;
    roundRect(gridX, gridY, gridW, gridH, 14);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(gridX, gridY, gridW, gridH, 14);
    ctx.clip();

    // Header row background
    ctx.fillStyle = palette.cardSoft;
    ctx.fillRect(gridX, gridY, gridW, colHeadH);

    const periodTopY = (p) => gridY + colHeadH + (p - 1) * rowH + (hasNoon && p >= 5 ? noonH : 0);

    // Day column headers & vertical grid lines
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.muted;
    ctx.font = `700 13px ${fontSans}`;
    ctx.fillText("節次", gridX + timeColW / 2, gridY + colHeadH / 2);
    for (let d = 1; d <= days; d += 1) {
      const cx = gridX + timeColW + (d - 1) * dayColW;
      ctx.fillStyle = palette.ink;
      ctx.font = `700 13.5px ${fontSans}`;
      ctx.fillText(`週${DAYS[d - 1]}`, cx + dayColW / 2, gridY + colHeadH / 2);
      ctx.strokeStyle = palette.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, gridY);
      ctx.lineTo(cx, gridY + gridH);
      ctx.stroke();
    }

    // Horizontal lines & period labels
    ctx.strokeStyle = palette.border;
    ctx.beginPath();
    ctx.moveTo(gridX, gridY + colHeadH);
    ctx.lineTo(gridX + gridW, gridY + colHeadH);
    ctx.stroke();

    for (let p = 1; p <= periods; p += 1) {
      const y = periodTopY(p);
      ctx.fillStyle = palette.ink;
      ctx.font = `700 14px ${fontSans}`;
      const showTime = opts.showTime !== false && PERIOD_START[p] && PERIOD_END[p];
      ctx.fillText(String(p), gridX + timeColW / 2, showTime ? y + rowH / 2 - 10 : y + rowH / 2);
      if (showTime) {
        ctx.fillStyle = palette.muted;
        ctx.font = `500 10.5px ${fontSans}`;
        ctx.fillText(`${PERIOD_START[p]}–${PERIOD_END[p]}`, gridX + timeColW / 2, y + rowH / 2 + 11);
      }
      ctx.strokeStyle = palette.gridLine;
      ctx.beginPath();
      ctx.moveTo(gridX, y + rowH);
      ctx.lineTo(gridX + gridW, y + rowH);
      ctx.stroke();
    }

    // Noon break band
    if (hasNoon) {
      const ny = gridY + colHeadH + 4 * rowH;
      ctx.fillStyle = palette.noonBg;
      ctx.fillRect(gridX, ny, gridW, noonH);
      ctx.save();
      ctx.beginPath();
      ctx.rect(gridX, ny, gridW, noonH);
      ctx.clip();
      ctx.strokeStyle = palette.noonStripe;
      ctx.lineWidth = 6;
      for (let sx = gridX - noonH; sx < gridX + gridW + noonH; sx += 16) {
        ctx.beginPath();
        ctx.moveTo(sx, ny + noonH);
        ctx.lineTo(sx + noonH, ny);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = palette.muted;
      ctx.font = `600 11.5px ${fontSans}`;
      ctx.fillText("午休  12:00 – 13:10", gridX + timeColW + (gridW - timeColW) / 2, ny + noonH / 2);
      ctx.fillText("午休", gridX + timeColW / 2, ny + noonH / 2);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gridX, ny);
      ctx.lineTo(gridX + gridW, ny);
      ctx.moveTo(gridX, ny + noonH);
      ctx.lineTo(gridX + gridW, ny + noonH);
      ctx.stroke();
    }

    // Semantic course color by category: 通識 (green), 必修 (purple), 選修 (amber)
    const courseTheme = (course) => {
      const dept = text(course.departmentName);
      const code = text(course.code).toUpperCase();
      if (/通識|語文|語言|外語/.test(dept) || /^(?:GE|GI)/.test(code)) return palette.general;
      const ctype = text(course.courseType);
      if (ctype === "required" || /必修/.test(ctype)) return palette.required;
      return palette.elective;
    };

    // Draw course blocks
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (let day = 1; day <= days; day += 1) {
      const periodCourses = (period) => [...new Set(meetings.filter((slot) =>
        slot.day === day && slot.start <= period && slot.end >= period).map((slot) => slot.course))];
      for (let begin = 1; begin <= periods;) {
        const courses = periodCourses(begin);
        const id = courses.map(courseKey).join(",");
        let end = begin;
        while (end < periods && (!hasNoon || end !== 4) && periodCourses(end + 1).map(courseKey).join(",") === id) end += 1;
        if (courses.length) {
          const conflict = courses.length > 1;
          const theme = conflict ? palette.conflict : courseTheme(courses[0]);
          const bx = gridX + timeColW + (day - 1) * dayColW + 5;
          const by = periodTopY(begin) + 4;
          const bw = dayColW - 10;
          const bh = (end - begin + 1) * rowH - 8;

          roundRect(bx, by, bw, bh, 9);
          ctx.fillStyle = theme.bg;
          ctx.fill();
          ctx.strokeStyle = theme.border;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Left accent bar
          ctx.save();
          roundRect(bx, by, bw, bh, 9);
          ctx.clip();
          ctx.fillStyle = theme.bar;
          ctx.fillRect(bx, by, 4, bh);
          ctx.restore();

          const tx = bx + 11;
          const maxTW = bw - 18;
          const titleText = courses.map((c) => c.name).join(" / ");
          ctx.fillStyle = theme.ink;
          ctx.font = `700 13px ${fontSans}`;
          const maxTitleLines = bh >= 110 ? 3 : 2;
          const titleLines = wrapLines(titleText, maxTW, maxTitleLines);
          let ty = by + 9;
          for (const line of titleLines) {
            ctx.fillText(line, tx, ty);
            ty += 17;
          }
          const subPartsCard = [];
          if (opts.showCode !== false && (courses[0].code || courses[0].sectionId)) subPartsCard.push(courses[0].code || courses[0].sectionId);
          if (opts.showTeacher !== false && courses[0].teacher) subPartsCard.push(courses[0].teacher);
          const subText = conflict ? "⚠ 衝堂時段" : subPartsCard.join("・");
          if (subText && ty + 14 <= by + bh - 6) {
            ctx.fillStyle = theme.sub;
            ctx.font = `500 11px ${fontSans}`;
            const subLines = wrapLines(subText, maxTW, 1);
            ctx.fillText(subLines[0] || "", tx, ty + 2);
          }
        }
        begin = end + 1;
      }
    }
    ctx.restore();

    // Outer border
    roundRect(gridX, gridY, gridW, gridH, 14);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Footer (color legend + optional repo credit)
    const fy = gridY + gridH + 15;
    ctx.textBaseline = "middle";
    const legendItems = [
      { label: "必修", color: palette.required.bar },
      { label: "選修", color: palette.elective.bar },
      { label: "通識", color: palette.general.bar },
    ];
    let lx = padX;
    for (const item of legendItems) {
      roundRect(lx, fy + 2, 10, 10, 3);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.fillStyle = palette.muted;
      ctx.font = `600 11.5px ${fontSans}`;
      ctx.textAlign = "left";
      ctx.fillText(item.label, lx + 15, fy + 7);
      lx += ctx.measureText(item.label).width + 28;
    }
    if (opts.showWatermark !== false) {
      ctx.fillStyle = palette.muted;
      ctx.font = `600 11.5px ${fontSans}`;
      ctx.textAlign = "right";
      ctx.fillText(`CGU 選課輔助  ·  github.com/WeiChengTW/CGU_COURSE_HELPER  ·  ${new Date().toLocaleDateString("zh-TW")}`, W - padX, fy + 7);
    }

    const filename = `CGU_課表_${(state.term || "schedule").replace(/[^0-9A-Za-z_-]/g, "_")}.png`;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, "image/png");
  }

  function renderTimetable(candidates) {
    const section = el("section");
    const meetings = candidates.flatMap((course) => course.slots.map((slot) => ({ course, ...slot })))
      .filter((slot) => slot.day >= 1 && slot.day <= 7 && slot.start >= 1 && slot.end <= 13);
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
    const days = Math.max(5, ...meetings.map((slot) => slot.day));
    const periods = Math.max(8, ...meetings.map((slot) => slot.end));
    const headerRow = el("div", "cgu-title");
    const titleGroup = el("div", "cgu-head-brand");
    titleGroup.append(el("h3", "", isBooking() ? "志願課表" : "週課表"));
    if (state.term) titleGroup.append(el("small", "", state.term.replace("-", " / ")));
    headerRow.append(titleGroup);
    const headerActions = el("div", "cgu-sync-btns");
    if (conflictPairs.size) {
      headerActions.append(el("span", "cgu-pill-danger", `${conflictPairs.size} 個衝堂`));
    } else if (candidates.length) {
      headerActions.append(el("span", "cgu-pill-soft", `${candidates.length} 門`));
    }
    const exportBtn = button(state.exportOpen ? "收合匯出" : "⬇ 匯出圖片", "", () => {
      state.exportOpen = !state.exportOpen;
      if (state.exportOpen && !state.exportName) state.exportName = detectTransientUserName();
      renderPanel();
    });
    exportBtn.title = "自訂顯示元素並匯出高解析度 PNG 週課表";
    headerActions.append(exportBtn);
    headerRow.append(headerActions);
    section.append(headerRow);

    if (state.exportOpen) {
      const box = el("div", "cgu-export-card");
      box.append(el("h4", "", "匯出課表圖片設定"));
      const nameInput = el("input", "cgu-export-name");
      nameInput.type = "text";
      nameInput.placeholder = "顯示姓名（選填，例如：洪偉城；不保存至瀏覽器）";
      nameInput.value = state.exportName;
      nameInput.addEventListener("input", () => {
        state.exportName = nameInput.value;
      });
      box.append(nameInput);

      const gridOpts = el("div", "cgu-export-grid");
      const toggleItems = [
        ["showName", "顯示姓名標題"],
        ["showDept", "顯示系所與入學年"],
        ["showStats", "顯示學分與門數"],
        ["showTime", "顯示節次時間"],
        ["showCode", "顯示科目代號"],
        ["showTeacher", "顯示授課教師"],
        ["showNoon", "顯示午休分隔帶"],
        ["showWatermark", "顯示專案頁尾"],
      ];
      for (const [k, labelText] of toggleItems) {
        const lbl = el("label");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = state.exportOpts[k] !== false;
        cb.addEventListener("change", () => {
          state.exportOpts = { ...state.exportOpts, [k]: cb.checked };
          persist();
        });
        lbl.append(cb, document.createTextNode(labelText));
        gridOpts.append(lbl);
      }
      box.append(gridOpts);

      const actions = el("div", "cgu-sync-btns");
      actions.append(
        button("下載 PNG 圖片", "cgu-btn-primary", () => {
          exportTimetableImage(candidates, meetings, days, periods);
        }),
        button("關閉", "", () => {
          state.exportOpen = false;
          renderPanel();
        }),
      );
      box.append(actions);
      section.append(box);
    }
    const hasNoonBreak = periods >= 5;
    const rowFor = (period) => (hasNoonBreak && period >= 5 ? period + 2 : period + 1);
    const grid = el("div", "cgu-week");
    grid.style.setProperty("--days", days);
    grid.style.gridTemplateRows = hasNoonBreak
      ? `34px repeat(4, minmax(48px, auto)) 24px repeat(${periods - 4}, minmax(48px, auto))`
      : `34px repeat(${periods}, minmax(48px, auto))`;
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "每週課表");
    const place = (tag, className, content, column, row) => {
      const cell = el(tag, className, content);
      cell.style.gridColumn = column;
      cell.style.gridRow = row;
      grid.append(cell);
      return cell;
    };
    place("span", "cgu-day", "節", 1, 1);
    DAYS.slice(0, days).forEach((day, index) => place("span", "cgu-day", `週${day}`, index + 2, 1));
    for (let period = 1; period <= periods; period += 1) {
      const r = rowFor(period);
      const pCell = place("span", "cgu-period", String(period), 1, r);
      if (PERIOD_START[period] && PERIOD_END[period]) {
        pCell.append(el("small", "", PERIOD_START[period]), el("small", "", PERIOD_END[period]));
      }
      for (let day = 1; day <= days; day += 1) {
        const slotKey = `${day}-${period}`;
        const picked = state.slotFilter.has(slotKey);
        const slotBtn = place("button", picked ? "cgu-slot is-picked" : "cgu-slot", picked ? "✓" : "", day + 1, r);
        slotBtn.type = "button";
        slotBtn.setAttribute("aria-pressed", String(picked));
        slotBtn.setAttribute("aria-label", `篩選週${DAYS[day - 1]}第 ${period} 節有開的課`);
        slotBtn.title = picked ? `取消篩選週${DAYS[day - 1]}第 ${period} 節` : `點擊篩選週${DAYS[day - 1]}第 ${period} 節有開的課`;
        slotBtn.addEventListener("click", () => {
          if (state.slotFilter.has(slotKey)) {
            state.slotFilter.clear();
            syncSlotToSearchForm("");
          } else {
            state.slotFilter.clear();
            state.slotFilter.add(slotKey);
            syncSlotToSearchForm(slotKey);
          }
          renderPanel();
          updatePage();
        });
      }
    }
    if (hasNoonBreak) {
      const noonLabel = place("span", "cgu-noon", "午休", 1, 6);
      noonLabel.style.borderRight = "1px solid var(--cgu-border)";
      const noonSpan = place("span", "cgu-noon", "", `2 / ${days + 2}`, 6);
      noonSpan.setAttribute("aria-hidden", "true");
    }
    for (let day = 1; day <= days; day += 1) {
      const periodCourses = (period) => [...new Set(meetings.filter((slot) =>
        slot.day === day && slot.start <= period && slot.end >= period).map((slot) => slot.course))];
      for (let begin = 1; begin <= periods;) {
        const courses = periodCourses(begin);
        const id = courses.map(courseKey).join(",");
        let end = begin;
        while (end < periods && (!hasNoonBreak || end !== 4) && periodCourses(end + 1).map(courseKey).join(",") === id) end += 1;
        if (courses.length) {
          const conflict = courses.length > 1;
          const name = courses.map((course) => course.name).join(" / ");
          const block = el("div", conflict ? "cgu-meeting cgu-conflict" : "cgu-meeting");
          block.append(el("span", "", name));
          const sub = conflict ? "衝堂" : (courses[0].code || courses[0].sectionId || "");
          if (sub) block.append(el("small", "", sub));
          block.style.gridColumn = day + 1;
          block.style.gridRow = `${rowFor(begin)} / ${rowFor(end) + 1}`;
          block.setAttribute("aria-label", `星期${DAYS[day - 1]}，第 ${begin} 至 ${end} 節，${conflict ? "衝堂！" : ""}${name}`);
          block.title = block.getAttribute("aria-label");
          grid.append(block);
        }
        begin = end + 1;
      }
    }
    section.append(grid);
    const filterBar = el("div", "cgu-filter-bar");
    filterBar.append(el("span", "cgu-filter-title", "課表時段篩選"));
    if (state.slotFilter.size > 0) {
      const byDay = new Map();
      for (const key of state.slotFilter) {
        const [d, p] = key.split("-").map(Number);
        if (!byDay.has(d)) byDay.set(d, []);
        byDay.get(d).push(p);
      }
      const summaryText = [...byDay.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([d, ps]) => `週${DAYS[d - 1]} 第 ${ps.sort((a, b) => a - b).join("、")} 節`)
        .join(" / ");
      const chipBar = el("div", "cgu-slot-chip-bar");
      chipBar.append(
        el("span", "cgu-slot-chip", `時段篩選：${summaryText}`),
        button("清除時段", "", () => {
          state.slotFilter.clear();
          syncSlotToSearchForm("");
          renderPanel();
          updatePage();
        }),
      );
      filterBar.append(chipBar);
    } else {
      const tip = el("small", "cgu-muted", "提示：點擊課表空白格，會自動帶入左側星期／節次條件並搜尋該節有開的課。");
      tip.style.width = "100%";
      filterBar.append(tip);
    }
    section.append(filterBar);

    // William-style "我的規劃" card
    const planCard = el("div", "cgu-card");
    const planHead = el("div", "cgu-title");
    planHead.append(el("h3", "", "我的規劃"), el("small", "", `${candidates.length} 門課程`));
    planCard.append(planHead);
    if (!candidates.length) {
      planCard.append(el("p", "cgu-muted", isBooking()
        ? "這裡會顯示校方志願。可從「新增志願」開啟查詢並暫排課程。"
        : "在左側課程列表按「加入課表」即可排入週課表。"));
    } else {
      for (const course of candidates) {
        const hasConf = conflictsFor(course, candidates).length > 0;
        const row = el("div", hasConf ? "cgu-plan-row conflict" : "cgu-plan-row");
        row.append(el("span", "cgu-code-pill", course.code || course.sectionId));
        const info = el("div", "cgu-plan-info");
        info.append(el("strong", "", course.name));
        const timeDesc = course.timeText || (course.slots.length
          ? course.slots.map((s) => `週${DAYS[s.day - 1]} ${s.start}${s.end > s.start ? `-${s.end}` : ""} 節`).join("、")
          : (course.loading ? "正在讀取節次…" : (course.error || "時段未定")));
        info.append(el("small", "", timeDesc));
        if (hasConf) info.append(el("small", "cgu-conflict-text", "衝堂"));
        row.append(info);
        if (!course.official) row.append(button("移除", "", () => toggleCourse(course)));
        else {
          // 已送出的志願：代按學校志願表那一列的刪除鈕，確認視窗仍由學校網站跳出。
          const schoolRow = bookingTable() && [...bookingTable().tBodies].flatMap((body) => [...body.rows])
            .find((item) => text(item.cells[1]?.textContent) === course.sectionId);
          const remove = schoolRow?.cells[schoolRow.cells.length - 1]?.querySelector("button");
          if (remove) {
            const action = button("刪除志願", "", () => remove.click());
            action.title = "會按下學校志願表的刪除鈕，請在學校的確認視窗按確定";
            row.append(action);
          } else row.append(el("span", "cgu-pill-soft", "已選志願"));
        }
        planCard.append(row);
      }
      if (conflictPairs.size) {
        const box = el("div", "cgu-conflict-box");
        box.append(el("strong", "", "需要處理衝堂"));
        for (const pair of conflictPairs) box.append(el("p", "", `• ${pair}`));
        planCard.append(box);
      }
    }
    if (isBooking()) {
      const search = el("a", "", "開啟課程查詢 ↗");
      search.href = new URL("/course", location.origin);
      search.target = "_blank";
      search.rel = "noopener noreferrer";
      search.style.display = "inline-block";
      search.style.marginTop = "10px";
      planCard.append(search);
    }
    section.append(planCard);

    // William-style "學分摘要" card
    const summaryCard = el("div", "cgu-card");
    summaryCard.append(el("h3", "", "學分摘要"));
    const totalPlanned = candidates.reduce((s, c) => s + (amount(c.credits) ?? 0), 0);
    const reqPlanned = candidates.filter((c) => /必|required/i.test(String(c.courseType || ""))).reduce((s, c) => s + (amount(c.credits) ?? 0), 0);
    const elecPlanned = candidates.filter((c) => /選|elective/i.test(String(c.courseType || ""))).reduce((s, c) => s + (amount(c.credits) ?? 0), 0);
    const statGrid = el("div", "cgu-stat-grid");
    for (const [label, val] of [["規劃學分", totalPlanned], ["必修", reqPlanned], ["選修", elecPlanned]]) {
      const box = el("div", "cgu-stat-box");
      box.append(el("small", "", label), el("strong", "", formatNumber(val)));
      statGrid.append(box);
    }
    summaryCard.append(statGrid);
    section.append(summaryCard);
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
    const details = rememberDetails("profile", "手動設定系所、入學年與已修學分");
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

  async function fetchCurrentTermCourses(gradedRows, semResponse = null) {
    if (location.origin !== "https://catalog.cgu.edu.tw") return null;
    let stid = "";
    let token = "";
    try {
      stid = text(localStorage.getItem("stid"));
      token = text(localStorage.getItem("tokenSc")) || text(localStorage.getItem("token"));
    } catch (_) {
      // Storage unavailable.
    }
    if (!stid || !token) return null;
    const authInit = {
      credentials: "include",
      headers: { token },
      signal: AbortSignal.timeout(15000),
    };
    let currentCourses = [];
    let currentTerm = "";
    try {
      const semRes = semResponse ?? await fetch(`${CATALOG_API}Course/GetSemester`, { credentials: "omit", signal: AbortSignal.timeout(8000) }).catch(() => null);
      const semesters = semRes?.ok ? await semRes.json() : [];
      const activeSemesters = (Array.isArray(semesters) ? semesters : [])
        .filter((s) => s?.TERMID && String(s.FINISHED) === "0")
        .slice(0, 3);
      const gradedKeys = new Set((gradedRows || []).map((r) => `${r.term}:${r.code}`));
      const seenCurrent = new Set();
      const activeTerms = new Set();
      const sectionLists = await Promise.all(activeSemesters.map(async (sem) => {
        try {
          const secRes = await fetch(
            `${CATALOG_API}Course/GetStudentSection?termid=${encodeURIComponent(sem.TERMID)}&studentid=${encodeURIComponent(stid)}`,
            authInit,
          );
          if (!secRes.ok) return [];
          const data = await secRes.json();
          return Array.isArray(data) ? data.map((item) => ({ item, sem })) : [];
        } catch (_) {
          return [];
        }
      }));
      for (const { item, sem } of sectionLists.flat()) {
        const term = `${item.ACADMICYEAR || sem.ACADMICYEAR}-${item.ACADMICTERM || sem.ACADMICTERM}`;
        const code = text(item.CALL_ID).toUpperCase();
        const name = text(item.CCOURSENAME);
        const key = `${term}:${code}`;
        if (!name || !code || gradedKeys.has(key) || seenCurrent.has(key)) continue;
        seenCurrent.add(key);
        activeTerms.add(term);
        currentCourses.push({
          sectionId: text(item.SECTIONID),
          code,
          name,
          departmentName: text(item.DEPARTMENTNAME_C),
          courseType: text(item.CLASSIFICATIONCATNAME),
          credits: amount(item.CREDITS),
          term,
          slots: schedule?.parseSlots(item) || [],
          enrolled: true,
        });
      }
      if (activeTerms.size) currentTerm = [...activeTerms].sort().join(" / ");
      return { currentTerm, currentCourses };
    } catch (_) {
      return null;
    }
  }

  async function importTranscript() {
    if (importInProgress) return;
    const raw = transcriptReader.readPage(document);
    if (!raw) {
      announce("尚未讀到成績。請登入成績查詢並等待表格載入。");
      return;
    }
    importInProgress = true;
    try {
      let data = transcriptReader.mergePreserved ? transcriptReader.mergePreserved(raw, transcript) : raw;
      saveTranscript(cohortReady() ? { ...data, cohort: profileKey() } : data);
      announce(`已讀取 ${data.rows.length} 筆成績，正在同步修課中課程與查核開課單位…`);
      const fetchedCurrent = await fetchCurrentTermCourses(data.rows);
      if (fetchedCurrent?.currentCourses?.length) {
        data = { ...data, currentTerm: fetchedCurrent.currentTerm, currentCourses: fetchedCurrent.currentCourses };
      }
      const enriched = await transcriptReader.enrichProviders(data, CATALOG_API, fetchPublicJson);
      saveTranscript(cohortReady() ? { ...enriched, cohort: profileKey() } : enriched);
      const curNote = enriched.currentCourses?.length ? `（含當期修課中 ${enriched.currentCourses.length} 門）` : "";
      announce(`已讀取 ${enriched.rows.length} 筆成績或抵免紀錄並完成開課單位核對${curNote}。`);
    } catch (_) {
      announce("瀏覽器無法儲存匯入的成績。");
    } finally {
      importInProgress = false;
      refresh(false);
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
    let stid = "";
    let token = "";
    try {
      stid = text(localStorage.getItem("stid"));
      token = text(localStorage.getItem("tokenSc")) || text(localStorage.getItem("token"));
    } catch (_) {
      // Storage unavailable.
    }
    if (!stid || !token) {
      if (!silent) announce("尚未登入長庚選課系統（找不到 tokenSc 登入憑證），請先登入後再同步。");
      return false;
    }
    importInProgress = true;
    if (!silent) announce("正在從校方系統自動同步歷年成績與抵免紀錄…");
    try {
      const qs = `?studentid=${encodeURIComponent(stid)}`;
      const authInit = {
        credentials: "include",
        headers: { token },
        signal: AbortSignal.timeout(15000),
      };
      const [gradeRes, transferRes, semRes] = await Promise.all([
        fetch(`${CATALOG_API}Course/GetStudentGrade${qs}`, authInit),
        fetch(`${CATALOG_API}Course/GetStudentUnderStudies${qs}`, authInit).catch(() => null),
        fetch(`${CATALOG_API}Course/GetSemester`, { credentials: "omit", signal: AbortSignal.timeout(8000) }).catch(() => null),
      ]);
      if (!gradeRes.ok) throw new Error(`HTTP ${gradeRes.status}`);
      const grades = await gradeRes.json();
      if (!Array.isArray(grades)) {
        const msg = grades?.msg ? `（${grades.msg}）` : "";
        if (!silent) announce(`尚未讀到成績${msg}，請確認已登入長庚選課系統。`);
        return false;
      }
      const transfers = transferRes?.ok ? await transferRes.json().catch(() => null) : null;
      const parsed = transcriptReader.fromApi(grades, transfers);
      if (!parsed) {
        if (!silent) announce("尚未讀到成績（請先登入長庚選課系統）。");
        return false;
      }
      // Fetch all unfinished (in-progress) semesters, e.g. 115-1 and 115-2
      const fetchedCurrent = await fetchCurrentTermCourses(parsed.rows, semRes);
      const currentCourses = fetchedCurrent?.currentCourses || [];
      const currentTerm = fetchedCurrent?.currentTerm || "";
      const nextRecord = { ...parsed, currentTerm, currentCourses };
      let enrichedRecord = nextRecord;
      try {
        if (!silent) announce(`已讀取 ${parsed.rows.length} 筆成績，正在自動查核開課單位…`);
        enrichedRecord = await transcriptReader.enrichProviders(nextRecord, CATALOG_API, fetchPublicJson);
      } catch (_) {
        // Keep synced grades even if provider lookup partially fails.
      }
      saveTranscript(cohortReady() ? { ...enrichedRecord, cohort: profileKey() } : enrichedRecord);
      const curNote = currentCourses.length ? `（含當期修課中 ${currentCourses.length} 門）` : "";
      announce(`已自動同步 ${enrichedRecord.rows.length} 筆成績並完成開課單位核對${curNote}。`);
      return true;
    } catch (error) {
      if (!silent) {
        const detail = error?.message ? `（${error.message}）` : "";
        announce(`自動同步失敗${detail}，請重新整理頁面或開啟成績查詢手動匯入。`);
      }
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

  function externalLink(href, label, title = "", className = "") {
    if (!href) return null;
    const link = el("a", className, label);
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    if (title) link.title = title;
    return link;
  }

  function sourceHref(path) {
    const raw = text(path);
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    const relativePath = raw.replace(/^CGU_112起課程資料\//, "");
    const segments = relativePath.split("/");
    if (!relativePath || segments.some((segment) => segment === ".." || segment === "." || !segment)) return "";
    return SOURCE_ROOT + segments.map(encodeURIComponent).join("/");
  }

  function sourceLink(path, label = "來源") {
    const href = sourceHref(path);
    if (!href) return null;
    return externalLink(href, label, text(path).replace(/^CGU_112起課程資料\//, ""));
  }

  function appendSource(parent, source) {
    const link = sourceLink(source);
    if (link) parent.append(document.createTextNode(" "), link);
  }

  function renderOfficialLinksRow(profile, result) {
    const dept = state.rules?.departments?.find((d) => String(d.id) === String(profile?.departmentId));
    const entryYear = text(profile?.entryYear);
    const deptUrl = dept?.officialUrl || DEPT_OFFICIAL_URLS[String(profile?.departmentId)] || "";
    const programPdf = (result?.program?.sources || []).find((s) => /\.pdf$/i.test(s) || /^https?:\/\//i.test(s)) || result?.program?.sources?.[0];
    const generalPdf = (result?.general?.sources || []).find((s) => /\.pdf$/i.test(s) || /^https?:\/\//i.test(s)) || result?.general?.sources?.[0];
    const honorsEntry = state.rules?.honors?.find((h) => String(h.entryYear) === entryYear);
    const honorsPdf = honorsEntry?.sources?.[0] || honorsEntry?.source || "";

    const links = [];
    if (programPdf && sourceHref(programPdf)) {
      links.push({ href: sourceHref(programPdf), label: `本系 ${entryYear || ""} 級簡章 ↗` });
    }
    if (deptUrl) {
      const shortDept = dept ? dept.name.replace(/學系$/, "系").replace(/\(雙主修_單修\)$/, "") : "本系";
      links.push({ href: deptUrl, label: `${shortDept}官網簡章區 ↗` });
    }
    if (entryYear === "115") links.push({ href: OFFICIAL_CGU_LINKS.freshman115, label: "全校 115 科目表 ↗" });
    else if (entryYear === "114") links.push({ href: OFFICIAL_CGU_LINKS.freshman114, label: "全校 114 科目表 ↗" });
    else links.push({ href: OFFICIAL_CGU_LINKS.freshman, label: "新生入學網簡章 ↗" });

    if (generalPdf && sourceHref(generalPdf)) {
      links.push({ href: sourceHref(generalPdf), label: `${entryYear || ""} 級通識課表 PDF ↗` });
    }
    links.push({ href: OFFICIAL_CGU_LINKS.geCatalog, label: "通識課程表 ↗" });
    links.push({ href: OFFICIAL_CGU_LINKS.geRules, label: "通識規章 ↗" });
    if (profile?.honors && honorsPdf && sourceHref(honorsPdf)) {
      links.push({ href: sourceHref(honorsPdf), label: `${entryYear || ""} 榮譽手冊 PDF ↗` });
    }
    links.push({ href: OFFICIAL_CGU_LINKS.honorsManual, label: "榮譽學程手冊 ↗" });
    links.push({ href: OFFICIAL_CGU_LINKS.transferCredit, label: "抵免學分專區 ↗" });
    links.push({ href: OFFICIAL_CGU_LINKS.academicRules, label: "教務處法規（選課／成績／轉系）↗" });
    links.push({ href: OFFICIAL_CGU_LINKS.charter, label: "長庚大學學則 ↗" });

    const wrap = el("div", "cgu-quick-links");
    for (const item of links) {
      const anchor = externalLink(item.href, item.label, item.href, "cgu-quick-link");
      if (anchor) wrap.append(anchor);
    }
    return wrap;
  }

  function renderOfficialLinksCard(profile, result) {
    const card = el("div", "cgu-card");
    card.append(
      el("h3", "", "官方簡章與規章快速複查"),
      el("p", "cgu-muted", "若對學分計算或特殊規定有疑問，可點以下連結直接查閱原簡章或長庚大學官網規章："),
      renderOfficialLinksRow(profile, result),
    );
    return card;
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

  function renderDomainCard(rule, isRecommendedTarget) {
    const credits = rule.earned ?? rule.completedLowerBound ?? 0;
    const hasPlanned = rule.projected != null || rule.projectedLowerBound != null;
    const planned = hasPlanned ? (rule.projected ?? rule.projectedLowerBound ?? 0) : credits;
    const done = rule.status === "met" || (rule.target != null && credits >= rule.target);
    const plannedDone = !done && rule.target != null && planned >= rule.target;
    const item = el("details", done ? "cgu-domain-card is-done" : "cgu-domain-card");
    const detailId = `domain-${rule.key || rule.label}`;
    item.open = state.detailsOpen.has(detailId);
    item.addEventListener("toggle", () => {
      if (item.open) state.detailsOpen.add(detailId);
      else state.detailsOpen.delete(detailId);
    });
    if (rule.coverage === "missing") item.title = "資料庫暫缺此領域的課程分類資料。";

    const summary = el("summary");
    const top = el("div", "cgu-domain-top");
    const left = el("span", "cgu-domain-left");
    left.append(el("span", "cgu-domain-chev", "›"), el("span", "", rule.label));
    if (isRecommendedTarget) left.append(el("span", "cgu-domain-target-pill", "採計目標"));

    const right = el("span", "cgu-domain-right");
    const ratio = el("span", "cgu-domain-ratio");
    const prefix = rule.earned == null && credits > 0 ? "≥" : "";
    ratio.append(el("strong", "", `${prefix}${formatNumber(credits)}`));
    ratio.append(el("span", "", rule.target != null ? ` / ${formatNumber(rule.target)} 學分` : " 學分"));
    right.append(ratio);

    let pillText = "";
    let pillClass = "cgu-domain-pill";
    if (done) {
      pillText = "✓ 已達標";
      pillClass += " is-done";
    } else if (plannedDone) {
      pillText = "暫選後達標";
      pillClass += " is-planned";
    } else if (rule.target != null && rule.missing > 0) {
      pillText = `差 ${formatNumber(rule.missing)} 學分`;
      pillClass += " is-missing";
    } else if (rule.status === "unknown") {
      pillText = "待確認";
    }
    if (pillText) right.append(el("span", pillClass, pillText));
    top.append(left, right);
    summary.append(top);

    const isReduced = planned < credits;
    if (rule.target > 0) {
      const bar = el("span", isReduced ? "cgu-domain-bar is-reduced" : "cgu-domain-bar");
      bar.setAttribute("aria-hidden", "true");
      const shown = Math.min(rule.target, Math.max(credits, planned));
      const preview = el("span");
      preview.style.width = `${(shown / rule.target) * 100}%`;
      const actual = el("i");
      const innerVal = isReduced ? planned : credits;
      actual.style.width = `${shown > 0 ? Math.min(100, (innerVal / shown) * 100) : 0}%`;
      preview.append(actual);
      bar.append(preview);
      summary.append(bar);
    }

    if (isReduced) {
      summary.append(el("span", "cgu-domain-sub is-reduced", `暫選重配後 ${formatNumber(planned)} 學分（部分已修跨領域課已改配他領域）`));
    } else if (planned > credits) {
      summary.append(el("span", "cgu-domain-sub", `含修課／暫選預估 ${formatNumber(planned)} 學分`));
    }
    item.append(summary);

    const body = el("div", "cgu-domain-body");
    const usingProjected = Array.isArray(rule.projectedCourses);
    const courses = (usingProjected ? rule.projectedCourses : rule.courses) || [];
    if (usingProjected && planned !== credits) {
      const noteText = isReduced
        ? `以下為含暫選最佳配置（共 ${formatNumber(planned)} 學分；原已修 ${formatNumber(credits)} 學分中有部分跨領域課改配至他領域）`
        : `以下為含修課／暫選最佳配置（共 ${formatNumber(planned)} 學分，已修實得 ${formatNumber(credits)} 學分）`;
      body.append(el("p", "cgu-domain-body-note", noteText));
    }
    if (courses.length) {
      for (const course of courses) {
        const row = el("div", "cgu-domain-course-row");
        const meta = el("div", "cgu-domain-course-meta");
        meta.append(el("strong", "", course.name || "未命名課程"));
        if (course.term) meta.append(el("small", "", `（${course.term}）`));
        const sourceTag = course.crossDomain
          ? (course.automatic ? "跨領域・自動" : "跨領域・手動")
          : "單領域";
        meta.append(el("span", `cgu-state-pill ${course.crossDomain && !course.automatic ? "transfer" : "passed"}`, sourceTag));
        if (course.inProgress) meta.append(el("span", "cgu-state-pill progress", "修課中"));
        else if (course.planned) meta.append(el("span", "cgu-state-pill progress", "暫選"));
        row.append(meta, el("strong", "", `+${formatNumber(course.credits ?? 0)}`));
        body.append(row);
      }
    } else if ((rule.projectedCourseCount ?? rule.courseCount ?? 0) > 0) {
      body.append(el("p", "cgu-muted", `已認列 ${formatNumber(rule.projectedCourseCount ?? rule.courseCount)} 門（共 ${formatNumber(Math.max(credits, planned))} 學分）。`));
    } else {
      body.append(el("p", "cgu-muted", "尚無已認列此領域的課程。"));
    }
    item.append(body);
    return item;
  }

  function renderAllocCard(allocation, info, profile, actualAllocIds) {
    const options = (allocation.domains || []).map((domain) => {
      const key = typeof domain === "string" ? domain : domain.key;
      const matched = info.domains.find((item) => item.label === key || item.key === key);
      return [key, matched?.label || domain.label || key];
    });
    const courseObj = typeof allocation.course === "object" ? allocation.course : null;
    const name = courseObj?.name || (typeof allocation.course === "string" ? allocation.course : "跨領域課程");
    const isInProgress = Boolean(courseObj?.inProgress);
    const isPlannedOnly = !isInProgress && (Boolean(allocation.planned) || !actualAllocIds.has(allocation.id));
    const fallbackId = name ? `name:${normalize(name)}` : "";
    const manualKey = profile.domainAllocations?.[allocation.id]
      ? allocation.id
      : (fallbackId && profile.domainAllocations?.[fallbackId] ? fallbackId : "");
    const manualVal = manualKey ? profile.domainAllocations[manualKey] : "";
    const isManual = Boolean(manualVal && options.some(([val]) => val === manualVal));

    const isReallocated = !isManual && Boolean(
      allocation.reallocated || (allocation.actualSelected && allocation.selected && allocation.actualSelected !== allocation.selected),
    );
    const card = el("div", isManual ? "cgu-alloc-card is-manual" : isReallocated ? "cgu-alloc-card is-reallocated" : "cgu-alloc-card");
    const top = el("div", "cgu-alloc-top");
    const titleWrap = el("div", "cgu-alloc-title");
    titleWrap.append(el("strong", "", name));
    if (isInProgress) titleWrap.append(el("span", "cgu-state-pill progress", "修課中"));
    else if (isPlannedOnly) titleWrap.append(el("span", "cgu-state-pill progress", "暫選"));
    const meta = [
      courseObj?.term,
      allocation.credits != null ? `${formatNumber(allocation.credits)} 學分` : "",
    ].filter(Boolean).join("・");
    top.append(titleWrap);
    if (meta) top.append(el("small", "cgu-alloc-meta", meta));

    const candidatesLine = el("div", "cgu-alloc-candidates", `可歸屬：${options.map(([, label]) => label).join("、")}`);
    const reallocatedNote = isReallocated
      ? el("div", "cgu-alloc-reallocated", `預選改配：原〈${allocation.actualSelected}〉→〈${allocation.selected}〉`)
      : null;

    const control = el("div", "cgu-alloc-control");
    control.append(el("span", isManual ? "cgu-alloc-badge is-manual" : "cgu-alloc-badge", isManual ? "手動指定" : "自動最佳化"));
    const select = el("select", "cgu-alloc-select");
    select.dataset.allocId = allocation.id;
    select.setAttribute("aria-label", `${name} 歸入領域`);
    const autoLabel = !isManual && allocation.selected ? `自動（${allocation.selected}）` : "恢復自動最佳化";
    const autoOpt = el("option", "", autoLabel);
    autoOpt.value = "";
    select.append(autoOpt);
    for (const [val, textLabel] of options) {
      const dRule = info.domains.find((item) => item.label === textLabel || item.key === val);
      const dCredits = dRule
        ? (state.includeCurrent && dRule.projected != null ? dRule.projected : (dRule.earned ?? dRule.completedLowerBound ?? 0))
        : null;
      const optionText = dRule?.target != null && dCredits != null
        ? `${textLabel}（${formatNumber(dCredits)}/${formatNumber(dRule.target)}）`
        : textLabel;
      const opt = el("option", "", optionText);
      opt.value = val;
      select.append(opt);
    }
    select.value = isManual ? manualVal : "";
    select.addEventListener("change", () => {
      const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
      const next = { ...record.domainAllocations };
      if (select.value) {
        next[allocation.id] = select.value;
        if (fallbackId && fallbackId !== allocation.id) delete next[fallbackId];
      } else {
        delete next[allocation.id];
        if (fallbackId) delete next[fallbackId];
      }
      record.domainAllocations = next;
      refresh();
      [...panel.querySelectorAll(".cgu-alloc-select")].find((node) => node.dataset.allocId === allocation.id)?.focus();
    });
    control.append(select);
    if (reallocatedNote) card.append(top, reallocatedNote, candidatesLine, control);
    else card.append(top, candidatesLine, control);
    return card;
  }

  function renderSpecialization(info, profile) {
    if (!info?.domains?.length) return null;
    const container = el("div");
    container.append(el("h3", "", "系選修領域"));
    if (info.description) container.append(el("p", "cgu-muted", info.description));
    const tracks = info.tracks || (info.trackRequired || info.gate?.key === "major_track_course_count" ? ["化學工程組", "材料工程組"] : []);
    if (tracks.length) {
      const options = tracks.map((track) => {
        const value = typeof track === "string" ? track : track.name;
        return [value, value];
      });
      container.append(selectField("專業選修組別", options, profile.trackName, (value) => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.trackName = value;
        refresh();
      }));
    }

    const recommendedSet = new Set(
      info.gate?.target != null && info.gate.target < info.domains.length
        ? (info.gate?.recommendedFields || [])
        : [],
    );
    const list = el("div", "cgu-domain-list");
    for (const rule of info.domains) {
      list.append(renderDomainCard(rule, recommendedSet.has(rule.label)));
    }
    container.append(list);

    const allocCourseKey = (item) => {
      const courseObj = typeof item?.course === "object" ? item.course : null;
      const courseName = courseObj?.name || (typeof item?.course === "string" ? item.course : "");
      return normalize(courseName);
    };
    const uniqueAllocations = [...(info.projectedAllocations || []), ...(info.allocations || [])]
      .filter((item) => item?.id && (item.domains || []).length >= 2)
      .filter((item, index, items) => {
        const nameKey = allocCourseKey(item);
        return items.findIndex((other) => other.id === item.id || (nameKey && allocCourseKey(other) === nameKey)) === index;
      });
    const hasManualOverrides = Boolean(
      info.gate?.hasManualAllocations ?? uniqueAllocations.some((item) => {
        const courseName = typeof item.course === "object" ? item.course?.name : item.course;
        const fallbackId = courseName ? `name:${normalize(courseName)}` : "";
        return Boolean(profile.domainAllocations?.[item.id] || (fallbackId && profile.domainAllocations?.[fallbackId]));
      }),
    );
    const resetAllAllocations = () => {
      const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
      record.domainAllocations = {};
      refresh();
    };

    if (info.gate) {
      const met = info.gate.status === "met";
      const metCount = info.gate.earned ?? info.gate.completedLowerBound ?? 0;
      const targetCount = info.gate.target ?? 2;
      const gateUnit = info.gate.unit || "領域";
      const isCombinedCredits = gateUnit === "學分" && (info.gate.minimumFields ?? 0) > 0;
      const activeCount = info.gate.activeFields ?? 0;
      const projActiveCount = info.gate.projectedActiveFields ?? activeCount;
      const minFields = info.gate.minimumFields ?? 2;
      const statusText = isCombinedCredits
        ? (met
          ? `✓ 領域要求已達成（前 ${formatNumber(minFields)} 領域合計 ${formatNumber(metCount)} / ${formatNumber(targetCount)} 學分・已含 ${formatNumber(activeCount)} 領域）`
          : `領域要求尚未達成（目前前 ${formatNumber(minFields)} 領域合計 ${formatNumber(metCount)} / ${formatNumber(targetCount)} 學分・已含 ${formatNumber(activeCount)} / ${formatNumber(minFields)} 領域）`)
        : (met
          ? `✓ 領域要求已達成（${formatNumber(metCount)} / ${formatNumber(targetCount)} ${gateUnit}）`
          : `領域要求尚未達成（目前 ${formatNumber(metCount)} / ${formatNumber(targetCount)} ${gateUnit}）`);
      const plannedCount = info.gate.projected ?? info.gate.projectedLowerBound ?? 0;
      const plannedText = !met && (plannedCount > metCount || (isCombinedCredits && projActiveCount > activeCount))
        ? (isCombinedCredits
          ? `，暫選後合計 ${formatNumber(plannedCount)} 學分（${formatNumber(projActiveCount)} 領域）`
          : `，暫選後 ${formatNumber(plannedCount)} ${gateUnit}`)
        : "";
      container.append(el("p", met ? "cgu-domain-status is-done" : "cgu-domain-status is-missing", statusText + plannedText));

      const autoMet = info.gate.autoMetCount;
      const autoProjMet = info.gate.autoProjectedMetCount;
      const autoThreshold = isCombinedCredits ? minFields : targetCount;
      const autoCanMeet = (autoMet != null && autoMet >= autoThreshold) || (autoProjMet != null && autoProjMet >= autoThreshold);
      if (!met && hasManualOverrides && autoCanMeet) {
        const banner = el("div", "cgu-alert-banner");
        const head = el("div", "cgu-alert-head");
        const autoBest = Math.max(autoMet ?? 0, autoProjMet ?? 0);
        const msg = isCombinedCredits
          ? `⚠ 目前手動指定尚未達標（${formatNumber(metCount)} / ${formatNumber(targetCount)} 學分），恢復自動配置可達成 ${formatNumber(minFields)} 領域合計 ≥ ${formatNumber(targetCount)} 學分`
          : `⚠ 目前手動指定僅達 ${formatNumber(metCount)} / ${formatNumber(targetCount)} ${gateUnit}，恢復自動配置可達 ${formatNumber(autoBest)} / ${formatNumber(targetCount)} ${gateUnit}`;
        head.append(
          el("strong", "", msg),
          button("一鍵恢復自動最佳化", "", resetAllAllocations),
        );
        banner.append(head);
        container.append(banner);
      }
    }
    if (info.gate?.requiredCourse) {
      container.append(el("p", "cgu-muted",
        `組別指定科目：${info.gate.requiredCourse}・${statusLabels[info.gate.requiredCourseStatus] || "待確認"}`));
    }
    if (info.unclearCourses?.length) {
      const unclearText = info.unclearCourses
        .map((c) => [c.name, c.term, c.credits != null ? `${formatNumber(c.credits)} 學分` : ""].filter(Boolean).join("・"))
        .join("、");
      const box = el("div", "cgu-domain-unclear");
      box.append(
        el("strong", "", `⚠ 有 ${info.unclearCourses.length} 門本系選修未列於科目表領域分類（領域學分僅能計算下界 ≥）：`),
        document.createTextNode(unclearText),
      );
      container.append(box);
    }

    if (uniqueAllocations.length) {
      const allocHead = el("div", "cgu-alloc-head");
      allocHead.append(el("p", "cgu-muted", `跨領域課程配置（${uniqueAllocations.length} 門，僅供本機試算歸入領域、不會更動校務選課紀錄）：`));
      if (hasManualOverrides) allocHead.append(button("↺ 全部重設為自動", "cgu-alloc-reset", resetAllAllocations));
      container.append(allocHead);
      const actualAllocIds = new Set((info.allocations || []).map((item) => item.id));
      const allocList = el("div", "cgu-alloc-list");
      for (const allocation of uniqueAllocations) {
        allocList.append(renderAllocCard(allocation, info, profile, actualAllocIds));
      }
      container.append(allocList);
    }
    if (info.sources?.length) {
      const footer = el("div", "cgu-alloc-footer");
      footer.append(el("span", "", "規則依據："));
      for (const source of info.sources) appendSource(footer, source);
      container.append(footer);
    }
    return container;
  }

  function renderStudyProgramProgress(info) {
    if (!info?.items?.length) return null;
    const container = el("div");
    container.append(el("h3", "", info.title || "專業學程進度"));
    if (info.description) container.append(el("p", "cgu-muted", info.description));

    const bestCredit = Math.max(...info.items.map((it) => it.projectedCredits ?? it.earnedCredits ?? 0));
    const list = el("div", "cgu-domain-list");
    for (const item of info.items) {
      const credits = item.earnedCredits ?? 0;
      const planned = item.projectedCredits ?? credits;
      const targetCredits = item.targetCredits;
      const done = item.status === "met";
      const plannedDone = !done && item.targetCourses != null && (item.missingProjectedCourses?.length === 0);
      const card = el("details", done ? "cgu-domain-card is-done" : "cgu-domain-card");
      const detailId = `study-prog-${item.key || item.label}`;
      card.open = state.detailsOpen.has(detailId);
      card.addEventListener("toggle", () => {
        if (card.open) state.detailsOpen.add(detailId);
        else state.detailsOpen.delete(detailId);
      });

      const summary = el("summary");
      const top = el("div", "cgu-domain-top");
      const left = el("span", "cgu-domain-left");
      left.append(el("span", "cgu-domain-chev", "›"), el("span", "", item.label));
      if (!done && bestCredit > 0 && planned === bestCredit) {
        left.append(el("span", "cgu-domain-target-pill", "目前領先"));
      }

      const right = el("span", "cgu-domain-right");
      const ratio = el("span", "cgu-domain-ratio");
      ratio.append(el("strong", "", formatNumber(credits)));
      ratio.append(el("span", "", targetCredits != null ? ` / ${formatNumber(targetCredits)} 學分` : " 學分"));
      right.append(ratio);

      let pillText = "依學程規定確認";
      let pillClass = "cgu-domain-pill";
      if (done) {
        pillText = "✓ 已達成";
        pillClass += " is-done";
      } else if (plannedDone) {
        pillText = "暫選後達成";
        pillClass += " is-planned";
      } else if (targetCredits != null) {
        const diff = Math.max(0, Number((targetCredits - credits).toFixed(2)));
        pillText = diff > 0 ? `差 ${formatNumber(diff)} 學分` : `尚缺必選 ${item.missingRequiredCourses?.length ?? 0} 門`;
        pillClass += " is-missing";
      } else if ((item.projectedCourseCount ?? item.courseCount ?? 0) > 0) {
        pillText = `已修 ${formatNumber(item.courseCount ?? 0)} 門（共 ${formatNumber(credits)} 學分）`;
      }
      right.append(el("span", pillClass, pillText));
      top.append(left, right);
      summary.append(top);

      if (targetCredits > 0) {
        const bar = el("span", "cgu-domain-bar");
        bar.setAttribute("aria-hidden", "true");
        const shown = Math.min(targetCredits, Math.max(credits, planned));
        const preview = el("span");
        preview.style.width = `${(shown / targetCredits) * 100}%`;
        const actual = el("i");
        actual.style.width = `${shown > 0 ? Math.min(100, (credits / shown) * 100) : 0}%`;
        preview.append(actual);
        bar.append(preview);
        summary.append(bar);
      }
      if (planned > credits) {
        summary.append(el("span", "cgu-domain-sub", `含修課／暫選預估 ${formatNumber(planned)} 學分`));
      }
      card.append(summary);

      const body = el("div", "cgu-domain-body");
      if (targetCredits == null) {
        body.append(el("p", "cgu-domain-body-note", "此學程無固定總學分分母，須同時達本系選修最低學分並完成學程指定課程（請參考下方本系簡章）。"));
      }
      if (item.missingRequiredCourses?.length) {
        body.append(el("p", "cgu-domain-body-note", `尚缺學程課程：${item.missingRequiredCourses.join("、")}`));
      }
      const courses = (Array.isArray(item.projectedCourses) ? item.projectedCourses : item.courses) || [];
      if (courses.length) {
        for (const course of courses) {
          const row = el("div", "cgu-domain-course-row");
          const meta = el("div", "cgu-domain-course-meta");
          if (course.code) meta.append(el("span", "cgu-code-pill", course.code));
          meta.append(el("strong", "", course.name || "未命名課程"));
          if (course.term) meta.append(el("small", "", `（${course.term}）`));
          if (course.inProgress) meta.append(el("span", "cgu-state-pill progress", "修課中"));
          else if (course.planned) meta.append(el("span", "cgu-state-pill progress", "暫選"));
          row.append(meta, el("strong", "", `+${formatNumber(course.credits ?? 0)}`));
          body.append(row);
        }
      } else {
        body.append(el("p", "cgu-muted", "尚未修習此學程相關課程。"));
      }
      card.append(body);
      list.append(card);
    }
    container.append(list);

    if (info.gate) {
      const met = info.gate.status === "met";
      const metCount = info.gate.earned ?? 0;
      const targetCount = info.gate.target ?? 1;
      const unit = info.gate.unit || "學程";
      const statusText = met
        ? `✓ 專業學程門檻已達成（${formatNumber(metCount)} / ${formatNumber(targetCount)} ${unit}）`
        : `專業學程門檻尚未確認完成（目前 ${formatNumber(metCount)} / ${formatNumber(targetCount)} ${unit}）`;
      const plannedCount = info.gate.projected ?? metCount;
      const plannedText = !met && plannedCount > metCount ? `，暫選後可達 ${formatNumber(plannedCount)} ${unit}` : "";
      container.append(el("p", met ? "cgu-domain-status is-done" : "cgu-domain-status is-missing", statusText + plannedText));
    }
    return container;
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

  function renderCategoryAccordion(rule, profile, result, options = {}) {
    const { key, label, target, earned, completedLowerBound, projected, missing, status, unit = "學分" } = rule;
    const displayLabel = options.label || label;
    const isExternal = key === "external_elective";
    const ownRule = options.ownElectiveRule || null;
    const shownEarned = earned ?? completedLowerBound;
    const item = el("details", isExternal ? "cgu-cat-item is-sub" : "cgu-cat-item");
    const detailId = `cat-${key || displayLabel}`;
    item.open = state.detailsOpen.has(detailId);
    item.addEventListener("toggle", () => {
      if (item.open) state.detailsOpen.add(detailId);
      else state.detailsOpen.delete(detailId);
    });

    const summary = el("summary");
    const top = el("div", "cgu-cat-top");
    const left = el("span", "cgu-cat-left");
    left.append(el("span", "cgu-cat-chev", "›"), el("span", "", displayLabel));
    const right = el("span", "cgu-cat-right");
    const ratio = el("span", "cgu-cat-ratio");
    if (target != null) {
      ratio.append(
        el("strong", "", shownEarned == null ? "—" : `${earned == null ? "≥" : ""}${formatNumber(shownEarned)}`),
        el("span", "", ` / ${formatNumber(target)}${unit === "學分" ? "" : ` ${unit}`}`),
      );
    } else {
      ratio.append(el("span", "", statusLabels[status] || "待確認"));
    }
    if (isExternal) {
      right.append(ratio, el("span", "cgu-cat-cap-pill", "上限"));
    } else {
      const ownShort = ownRule && ownRule.status === "missing";
      const effectiveStatus = ownShort && status === "met" ? "missing" : status;
      const badge = el("span", `cgu-check-badge ${effectiveStatus === "met" ? "met" : effectiveStatus === "missing" ? "missing" : ""}`, effectiveStatus === "met" ? "✓" : effectiveStatus === "missing" ? "!" : "?");
      badge.title = effectiveStatus === "met" ? "已達成"
        : ownShort ? `本系選修尚缺 ${formatNumber(ownRule.missing)} 學分`
          : effectiveStatus === "missing" && missing != null ? `缺 ${formatNumber(missing)} ${unit}`
            : "含待確認項目或未同步抵免表，顯示「?」或「≥」下界；展開可查看說明";
      right.append(ratio, badge);
    }
    top.append(left, right);
    summary.append(top);

    if (target > 0) {
      const bar = el("span", "cgu-cat-bar");
      bar.setAttribute("aria-hidden", "true");
      if (shownEarned != null || projected != null) {
        const preview = el("span");
        const shown = Math.min(target, Math.max(shownEarned ?? 0, projected ?? 0));
        preview.style.width = `${(shown / target) * 100}%`;
        const actual = el("i");
        actual.style.width = `${shown > 0 ? Math.min(100, ((shownEarned ?? 0) / shown) * 100) : 0}%`;
        preview.append(actual);
        bar.append(preview);
      }
      summary.append(bar);
    }
    item.append(summary);

    const body = el("div", "cgu-cat-body");
    if (ownRule && ownRule.target > 0) {
      const ownEarned = ownRule.earned ?? ownRule.completedLowerBound ?? 0;
      const ownText = `本系選修 ${formatNumber(ownEarned)} / ${formatNumber(ownRule.target)} 學分${ownRule.missing > 0 ? `，還缺 ${formatNumber(ownRule.missing)} 學分` : ""}`;
      body.append(el("p", "cgu-muted", ownText));
    }
    const statusParts = [];
    if (isExternal) statusParts.push(`最多採認 ${formatNumber(target)} 學分（已含於系選修內）`);
    else if (status === "met") statusParts.push("✓ 已達門檻");
    else if (status === "missing" && missing != null) statusParts.push(`尚缺 ${formatNumber(missing)} ${unit}`);
    else if (earned == null && shownEarned != null) statusParts.push(`目前已確定至少 ${formatNumber(shownEarned)} ${unit}（因尚有待確認課程或未讀取抵免表，先顯示「≥」下界）`);
    else statusParts.push("含待確認項目或未完整同步成績／抵免表，暫顯示「?」；可至「超修與建議」分頁查看原因");
    if (projected != null && projected > (earned ?? 0)) {
      statusParts.push(`含本學期暫選預估 ${formatNumber(projected)} ${unit}`);
    }
    body.append(el("p", "cgu-muted", statusParts.join(" ・ ")));

    if (key === "required" && profile.analysis?.partialTransfers?.length) {
      for (const pt of profile.analysis.partialTransfers) {
        body.append(el("p", "cgu-conflict-text", `⚠ 「${pt.course.name}」為以少抵多（${formatNumber(pt.earnedCredits)}/${formatNumber(pt.expectedCredits)} 學分），依抵免規定尚須補足差額 ${formatNumber(pt.shortfall)} 學分。`));
      }
    }

    const reqGroups = (result.requiredGroups || profile.analysis?.requiredGroups || []).filter((g) => {
      if (key === "required") return !g.id.startsWith("hm-") && !g.id.startsWith("med-humanities-g");
      if (key === "elective") return g.id.startsWith("hm-") || g.id.startsWith("med-humanities-g");
      return false;
    });
    if (reqGroups.length) {
      const sortedGroups = [...reqGroups].sort((a, b) => Number(a.status === "met") - Number(b.status === "met"));
      const groupWrap = el("div", "cgu-req-groups");
      for (const grp of sortedGroups) {
        const gCard = el("div", "cgu-req-group");
        const gTop = el("div", "cgu-req-group-top");
        gTop.append(el("strong", "", grp.label));
        const gMet = grp.status === "met";
        const gProj = grp.projected ?? grp.earned ?? 0;
        const gText = gMet
          ? `✓ 已達成（${formatNumber(grp.earned)} / ${formatNumber(grp.target)} ${grp.unit || "門"}）`
          : gProj >= grp.target
            ? `暫選後達成（${formatNumber(gProj)} / ${formatNumber(grp.target)} ${grp.unit || "門"}）`
            : `未達成（${formatNumber(grp.earned)} / ${formatNumber(grp.target)} ${grp.unit || "門"}）`;
        gTop.append(el("span", `cgu-state-pill ${gMet ? "passed" : "progress"}`, gText));
        gCard.append(gTop);
        const matchedList = (grp.projectedMatched?.length ? grp.projectedMatched : grp.matched) || [];
        const optText = grp.options?.length ? `可選：${grp.options.join("／")}` : "";
        const matchText = matchedList.length ? `已認列：${matchedList.join("、")}` : "尚無認列課程";
        gCard.append(el("div", "cgu-req-group-opts", [matchText, optText].filter(Boolean).join(" ・ ")));
        groupWrap.append(gCard);
      }
      body.append(groupWrap);
    }

    const appliedKeysByRule = {
      core: ["core_arts_humanities", "core_civic_social"],
      core_minimum: ["core_arts_humanities", "core_civic_social"],
      core_arts_credits: ["core_arts_humanities"],
      core_civic_credits: ["core_civic_social"],
      multi: ["multi_humanities_arts", "multi_social_sciences", "multi_natural_sciences", "multi_computing", "cross_domain", "multi_substitution"],
      multi_minimum: ["multi_humanities_arts", "multi_social_sciences", "multi_natural_sciences", "multi_computing", "cross_domain", "multi_substitution"],
    };
    const matchKeys = appliedKeysByRule[key] || [key];
    const appliedAmount = (entry) => matchKeys.reduce((sum, k) => sum + (entry.applied?.[k] ?? 0), 0);
    const entries = (profile.analysis?.contributions || []).filter((entry) => appliedAmount(entry) > 0);
    if (entries.length) {
      for (const entry of entries) {
        const row = el("div", "cgu-cat-row");
        const l = el("div");
        const meta = [
          entry.course.term,
          entry.matchedTerm && entry.matchedTerm !== entry.course.term ? `依 ${entry.matchedTerm} 通識表` : "",
          entry.course.waivedCourse ? `抵「${entry.course.waivedCourse}」` : "",
        ].filter(Boolean).join("・");
        if (entry.course.code) l.append(el("span", "cgu-code-pill", entry.course.code), document.createTextNode(" "));
        l.append(el("strong", "", entry.course.name));
        if (meta) l.append(el("small", "", `（${meta}）`));
        const stateKind = entry.course.inProgress ? "progress" : entry.course.kind === "transfer" || entry.course.kind === "exemption" ? "transfer" : "passed";
        const stateText = entry.course.inProgress ? "修課中" : entry.course.kind === "exemption" ? "免修" : entry.course.kind === "transfer" ? "抵免" : "已修過";
        l.append(el("span", `cgu-state-pill ${stateKind}`, stateText));
        if (entry.honorsRecognized || entry.course.honorsRecognized) {
          l.append(el("span", "cgu-state-pill transfer", "榮譽學程認列"));
        }
        const aliasNote = entry.matchedAliasNote || entry.course.matchedAliasNote;
        if (aliasNote) l.append(el("span", "cgu-state-pill progress", aliasNote));
        const appliedVal = appliedAmount(entry);
        row.append(l, el("strong", "", `+${formatNumber(appliedVal)}`));
        body.append(row);
      }
    } else if (!transcript) {
      body.append(el("p", "cgu-muted", "尚未同步成績，請點擊上方「自動同步成績」查看逐筆採計明細。"));
    } else {
      const evidence = profile.analysis?.breakdown?.[key];
      if (evidence?.source === "official") {
        body.append(el("p", "cgu-muted", `採用校方成績表彙總數字（${formatNumber(evidence.credits)} 學分）。`));
      } else {
        body.append(el("p", "cgu-muted", "此類別目前無已採計的修課紀錄。"));
      }
    }

    if (key === "required" && profile.analysis?.missingRequired?.length) {
      const incompleteNote = profile.analysis.missingRequiredIncomplete ? "・未偵測抵免表，若有抵免請以實際為準" : "";
      const missTitle = el("p", "cgu-conflict-text", `尚未修畢必修（${profile.analysis.missingRequired.length} 門${incompleteNote}）：`);
      missTitle.style.marginTop = "8px";
      missTitle.style.fontWeight = "700";
      body.append(missTitle);
      body.append(el("p", "cgu-muted", profile.analysis.missingRequired.join("、")));
    }

    item.append(body);
    return item;
  }

  function applyTheme() {
    if (!panel || !toggle) return;
    if (state.theme === "light" || state.theme === "dark") {
      panel.dataset.theme = state.theme;
      toggle.dataset.theme = state.theme;
    } else {
      delete panel.dataset.theme;
      delete toggle.dataset.theme;
    }
  }

  function renderIncludeCurrentToggle() {
    const enrolledCount = transcript?.currentCourses?.length || 0;
    const termLabel = transcript?.currentTerm ? `${transcript.currentTerm} ` : "";
    const label = el("label", "cgu-toggle-card");
    const box = el("input");
    box.type = "checkbox";
    box.checked = state.includeCurrent;
    box.addEventListener("change", () => {
      state.includeCurrent = box.checked;
      refresh();
    });
    const textWrap = el("div");
    textWrap.append(
      el("strong", "", `把${termLabel}修課中與規劃中的課程也算進去（假設都會通過）`),
      el("small", "", enrolledCount
        ? `目前已偵測到 ${enrolledCount} 門當期修課中課程；取消勾選則只計算已出分實得學分。`
        : "取消勾選後，畢業進度只計算已出分的實得與抵免學分。"),
    );
    label.append(box, textWrap);
    return label;
  }

  function renderOnboardingWizard(profile) {
    const section = el("section");
    const step = state.onboardStep || 1;
    const card = el("div", "cgu-card cgu-wizard-card");
    card.style.borderColor = "var(--cgu-primary)";
    card.append(el("div", "cgu-onboard-step", `初始設定 ・ 步驟 ${step}／3`));
    const dots = el("div", "cgu-wizard-dots");
    for (let i = 1; i <= 3; i += 1) {
      dots.append(el("span", i <= step ? "is-active" : ""));
    }
    card.append(dots);

    if (step === 1) {
      card.append(el("h3", "", "確認系所與入學年度"));
      if (state.rules) {
        const deptObj = state.rules.departments.find(({ id }) => String(id) === profile.departmentId);
        if (deptObj && profile.entryYear) {
          card.append(el("div", "cgu-detect-pill", `✓ 已自動偵測：${deptObj.name}・${profile.entryYear} 入學`));
        } else {
          card.append(el("div", "cgu-detect-pill warn", "尚未偵測到學籍，請手動選擇"));
        }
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
        card.append(fields);
      } else {
        card.append(el("p", "cgu-muted", "載入規則資料庫中…"));
      }
      const nav = el("div", "cgu-wizard-nav");
      const skip = button("略過", "", () => {
        state.setupDone = true;
        state.activeTab = isGrade() ? "graduation" : "timetable";
        refresh();
      });
      const next = button("下一步 →", "cgu-btn-primary", () => {
        if (!profileData.departmentId || !profileData.entryYear) {
          announce("請先選擇系所與入學學年度。");
          return;
        }
        state.onboardStep = 2;
        renderPanel();
      });
      nav.append(skip, next);
      card.append(nav);
    } else if (step === 2) {
      card.append(el("h3", "", "計算選項"));
      const honorsLabel = el("label", profile.honors === true ? "cgu-toggle-card is-checked" : "cgu-toggle-card");
      honorsLabel.style.marginBottom = "12px";
      const honorsBox = el("input");
      honorsBox.type = "checkbox";
      honorsBox.checked = profile.honors === true;
      honorsBox.addEventListener("change", () => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.honors = honorsBox.checked;
        refresh();
      });
      const honorsText = el("div");
      honorsText.append(
        el("strong", "", "我有修讀榮譽學程"),
        el("small", "", "套用通識抵免與進階專業 3 學分"),
      );
      honorsLabel.append(honorsBox, honorsText);
      card.append(honorsLabel);

      const curLabel = el("label", state.includeCurrent ? "cgu-toggle-card is-checked" : "cgu-toggle-card");
      const curBox = el("input");
      curBox.type = "checkbox";
      curBox.checked = state.includeCurrent;
      curBox.addEventListener("change", () => {
        state.includeCurrent = curBox.checked;
        refresh();
      });
      const curText = el("div");
      curText.append(
        el("strong", "", "納入修課中與規劃中課程"),
        el("small", "", "假設皆會通過；取消則僅計實得學分"),
      );
      curLabel.append(curBox, curText);
      card.append(curLabel);

      const nav = el("div", "cgu-wizard-nav");
      nav.append(
        button("← 上一步", "", () => { state.onboardStep = 1; renderPanel(); }),
        button("下一步 →", "cgu-btn-primary", () => { state.onboardStep = 3; renderPanel(); }),
      );
      card.append(nav);
    } else {
      const deptObj = state.rules?.departments?.find(({ id }) => String(id) === profile.departmentId);
      card.append(el("h3", "", "確認並同步成績"));
      const summary = el("div", "cgu-wizard-summary");
      summary.append(
        el("div", "", `系級：${deptObj ? deptObj.name : "未選擇"}・${profile.entryYear || "—"} 入學`),
        el("div", "", `榮譽學程：${profile.honors ? "已啟用" : "未啟用"}`),
        el("div", "", `修課中課程：${state.includeCurrent ? "納入計算" : "僅計實得"}`),
      );
      card.append(summary, el("p", "cgu-muted", "將同步歷年成績、抵免與當期修課（僅存本機，不保存學號姓名）。"));
      if (transcriptNotice) card.append(el("p", "cgu-muted", transcriptNotice));
      const nav = el("div", "cgu-wizard-nav");
      nav.append(
        button("← 上一步", "", () => { state.onboardStep = 2; renderPanel(); }),
      );
      const rightBtns = el("div", "cgu-sync-btns");
      const skipSync = button("略過同步", "", () => {
        state.setupDone = true;
        state.activeTab = isGrade() ? "graduation" : "timetable";
        refresh();
      });
      const startBtn = button(importInProgress ? "同步中…" : "同步並開始 →", "cgu-btn-primary", async () => {
        state.setupDone = true;
        persist();
        if (isGrade()) await importTranscript();
        else await syncTranscriptFromApi(false);
        state.activeTab = "graduation";
        refresh();
      });
      startBtn.disabled = importInProgress;
      rightBtns.append(skipSync, startBtn);
      nav.append(rightBtns);
      card.append(nav);
    }

    section.append(card);
    return section;
  }

  function renderSettings() {
    const profile = currentProfile();
    if (!state.setupDone) return renderOnboardingWizard(profile);

    const section = el("section");

    // 1. Cohort + Honors + IncludeCurrent card
    const ruleCard = el("div", "cgu-card");
    ruleCard.append(el("h3", "", "系級與計算規則"));
    if (state.rules) {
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
      ruleCard.append(fields);

      const detectRow = el("div", "cgu-transcript-actions");
      if (detectedCohort) {
        const matchedId = profileDetect?.matchDepartmentId(detectedCohort.departmentRaw, state.rules.departments);
        const matchedYear = String(detectedCohort.entryYear || "");
        if (matchedId && matchedYear && (matchedId !== profileData.departmentId || matchedYear !== profileData.entryYear)) {
          detectRow.append(button(`套用偵測：${detectedCohort.departmentRaw}・${matchedYear} 入學`, "", () => {
            applyDetectedCohort(true);
            refresh();
          }));
        }
      }
      const link = el("a", "", "開啟個人課表以重新偵測（/stucourse ↗）");
      link.href = "https://catalog.cgu.edu.tw/stucourse";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      detectRow.append(link);
      ruleCard.append(detectRow);

      // Honors checkbox (always visible once cohort is chosen)
      const honorsLabel = el("label", "cgu-toggle-card");
      honorsLabel.style.marginTop = "12px";
      honorsLabel.style.marginBottom = "10px";
      const honorsBox = el("input");
      honorsBox.type = "checkbox";
      honorsBox.checked = profile.honors === true;
      honorsBox.dataset.honors = "";
      honorsBox.addEventListener("change", () => {
        const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
        record.honors = honorsBox.checked;
        refresh();
      });
      const honorsText = el("div");
      const hasHonorsRule = state.rules.honors?.some((item) => String(item.entryYear) === profile.entryYear);
      honorsText.append(
        el("strong", "", "我有修讀榮譽學程"),
        el("small", "", hasHonorsRule
          ? "勾選後套用榮譽通識抵免與進階專業 3 學分規則；若中途退出請取消勾選（已修之英文／核心／多元共構課依手冊仍可抵通識）。"
          : "勾選後若該入學年度具備榮譽學程規則將自動套用；退出榮譽學程請取消勾選。"),
      );
      honorsLabel.append(honorsBox, honorsText);
      ruleCard.append(honorsLabel);
      ruleCard.append(el("p", "cgu-muted", "轉系生提醒：一般平轉維持原入學年度，降級轉系依《轉系辦法》請改選轉入班級所屬入學年度。"));
    } else {
      ruleCard.append(el("p", "cgu-muted", "正在載入系所規則資料庫…"));
    }

    ruleCard.append(renderIncludeCurrentToggle());
    section.append(ruleCard);

    // 2. Theme card
    const themeCard = el("div", "cgu-card");
    themeCard.append(el("h3", "", "外觀主題"), el("p", "cgu-muted", "可跟隨作業系統自動切換，或手動指定淺色／深色。"));
    const seg = el("div", "cgu-segmented");
    for (const [mode, label] of [["system", "跟隨系統"], ["light", "淺色"], ["dark", "深色"]]) {
      const btn = button(label, "", () => {
        state.theme = mode;
        applyTheme();
        refresh();
      });
      btn.setAttribute("aria-pressed", String(state.theme === mode));
      seg.append(btn);
    }
    themeCard.append(seg);
    section.append(themeCard);

    // 3. Manual credit overrides (collapsible card)
    if (state.rules && profile.departmentId && profile.entryYear) {
      const manualCard = el("div", "cgu-card");
      manualCard.append(renderProfile(profile));
      section.append(manualCard);
    }

    if (state.setupDone) {
      const resetRow = el("div", "cgu-transcript-actions");
      resetRow.style.marginTop = "12px";
      resetRow.append(button("重新開啟初始設定引導", "", () => {
        state.setupDone = false;
        state.onboardStep = 1;
        refresh();
      }));
      section.append(resetRow);
    }

    return section;
  }

  function renderGpaFootnote() {
    const footnote = rememberDetails("gpa-footnote", "計算規則出處與免責聲明");
    footnote.className = "cgu-gpa-footnote";
    const body = el("div", "cgu-gpa-footnote-body");
    const sourceLine = el("p", "");
    sourceLine.append(
      el("strong", "", "計算規則出處："),
      document.createTextNode("長庚 4.0 制依長庚大學《長庚大學學則》、《長庚大學學生學業成績計算辦法》（規章編號 0600008）及校方英文成績單慣例，採傳統 80/70/60 級距（80–100 = 4.0、70–79 = 3.0、60–69 = 2.0、50–59 = 1.0、0–49 = 0.0）學分加權平均計算；4.3 制僅供跨校／留學對照參考。"),
    );
    const disclaimerLine = el("p", "");
    disclaimerLine.append(
      el("strong", "", "免責聲明："),
      document.createTextNode("本 GPA 與模擬試算結果為非官方工具依個人成績資料推算，僅供參考；如涉及不及格（被當）、重修、停修、抵免或特殊評分課程，正式成績與 GPA 一律以長庚大學教務處註冊組核發之官方英文成績單為準。"),
    );
    const ruleLinks = el("div", "cgu-quick-links");
    ruleLinks.append(
      externalLink(OFFICIAL_CGU_LINKS.academicRules, "教務處學業成績辦法 ↗", "", "cgu-quick-link"),
      externalLink(OFFICIAL_CGU_LINKS.charter, "長庚大學學則 ↗", "", "cgu-quick-link"),
    );
    body.append(sourceLine, disclaimerLine, ruleLinks);
    footnote.append(body);
    return footnote;
  }

  function renderGpaCard() {
    if (!gpaCalc) return null;
    const card = el("div", "cgu-card cgu-gpa-card");
    const head = el("div", "cgu-gpa-head");
    head.append(el("h3", "", "學業成績與 GPA"));

    if (!transcript) {
      card.append(head);
      const hint = el("p", "cgu-muted", "尚未同步歷年成績，點擊上方按鈕同步後即可自動計算長庚 4.0 制 GPA 與各學期趨勢。");
      hint.style.marginTop = "6px";
      card.append(hint, renderGpaFootnote());
      return card;
    }

    const summary = gpaCalc.evaluate(transcript, state.gpaScale, state.rules);
    if (summary.needsResync) {
      card.append(head);
      const notice = el("p", "cgu-muted", "已快取的成績尚未包含單科分數，請點擊上方「重新同步」或「重新匯入」以更新並計算 GPA。");
      notice.style.marginTop = "6px";
      card.append(notice, renderGpaFootnote());
      return card;
    }
    if (summary.totalCredits === 0) {
      card.append(head);
      const notice = el("p", "cgu-muted", "目前成績單中尚無可計算 GPA 的數值分數與學分課程。");
      notice.style.marginTop = "6px";
      card.append(notice, renderGpaFootnote());
      return card;
    }

    const switcher = el("div", "cgu-gpa-switch");
    switcher.setAttribute("role", "group");
    switcher.setAttribute("aria-label", "GPA 計算量表");
    for (const scaleId of ["cgu4", "tw43"]) {
      const scale = gpaCalc.SCALES[scaleId];
      const btn = button(scale.label, "cgu-gpa-switch-btn", () => {
        if (state.gpaScale === scaleId) return;
        state.gpaScale = scaleId;
        refresh();
      });
      btn.setAttribute("aria-pressed", String(state.gpaScale === scaleId));
      switcher.append(btn);
    }
    head.append(switcher);
    card.append(head);

    const grid = el("div", "cgu-stat-grid");
    const makeStat = (label, value, sub) => {
      const box = el("div", "cgu-stat-box");
      box.append(el("small", "", label), el("strong", "", value));
      if (sub) {
        const subEl = el("small", "", sub);
        subEl.style.marginTop = "3px";
        subEl.style.marginBottom = "0";
        box.append(subEl);
      }
      return box;
    };
    grid.append(
      makeStat("累計 GPA", summary.gpa.toFixed(2), `/ ${summary.scale.max.toFixed(1)}`),
      makeStat("百分加權均分", summary.averageScore.toFixed(2), ""),
      makeStat("採計學分", formatNumber(summary.totalCredits), `共 ${summary.courseCount} 門`),
    );
    card.append(grid);

    if (summary.failedMissingCredits > 0) {
      const warn = el("p", "cgu-conflict-text", `偵測到 ${summary.failedMissingCredits} 筆未通過科目無法自動查得原修習學分，未納入 GPA 分母；建議於選課／課程系統執行「自動同步」讀取原修習學分。`);
      warn.style.marginTop = "8px";
      warn.style.fontSize = "12px";
      card.append(warn);
    }
    if (summary.failedWithKnownCredits > 0) {
      const note = el("p", "cgu-muted", `已依《學業成績計算辦法》將 ${summary.failedWithKnownCredits} 筆未通過／0 分科目計入 GPA（績點 0.0；不計入畢業學分）。`);
      note.style.marginTop = "6px";
      card.append(note);
    }
    if (summary.terms.some((t) => /-3$/.test(t.term))) {
      const summerNote = el("p", "cgu-muted", "註：暑修（-3）依校規獨立列出且不混入單學期平均，但會併入上方累計畢業 GPA。");
      summerNote.style.marginTop = "4px";
      card.append(summerNote);
    }

    const termsDetails = rememberDetails("gpa-terms", `查看各學期 GPA 明細（共 ${summary.terms.length} 學期）`);
    const termsWrap = el("div", "cgu-gpa-terms");
    for (const term of summary.terms) {
      const termDetails = rememberDetails(`gpa-term-${term.term}`, term.term);
      termDetails.className = "cgu-gpa-term";
      const termSummary = termDetails.firstElementChild;
      if (termSummary) {
        termSummary.replaceChildren(
          el("strong", "", `${term.term}（${formatNumber(term.credits)} 學分）`),
          el("span", "cgu-gpa-term-meta", `學期 ${term.termGpa.toFixed(2)} · 累計 ${term.cumulativeGpa.toFixed(2)} · 均分 ${term.averageScore.toFixed(1)}`),
        );
      }
      for (const course of term.courses) {
        const row = el("div", "cgu-cat-row");
        const left = el("div", "");
        left.append(
          el("span", "cgu-code-pill", course.code),
          document.createTextNode(` ${course.name} `),
          el("span", "cgu-muted", `(${formatNumber(course.credits)} 學分)`),
        );
        const right = el("div", "cgu-gpa-course-right");
        right.append(el("span", "", `${course.score} 分`));
        const gpBadge = el("span", course.belowTop ? "cgu-gpa-low" : "cgu-state-pill passed", `${course.letter} ${course.gp.toFixed(1)}`);
        if (!course.belowTop) gpBadge.style.marginLeft = "0";
        right.append(gpBadge);
        row.append(left, right);
        termDetails.append(row);
      }
      termsWrap.append(termDetails);
    }
    termsDetails.append(termsWrap);
    card.append(termsDetails);

    const simDetails = rememberDetails("gpa-sim", "GPA 模擬試算");
    if (state.gpaSimCredits === null) {
      const currentCredits = (transcript.currentCourses || []).reduce((sum, c) => sum + (Number(c.credits) > 0 ? Number(c.credits) : 0), 0);
      state.gpaSimCredits = String(currentCredits > 0 ? currentCredits : 15);
    }
    const fields = el("div", "cgu-fields");
    const creditLabel = el("label", "", "預計新增學分");
    const creditInput = el("input");
    creditInput.type = "number";
    creditInput.min = "0";
    creditInput.max = "60";
    creditInput.step = "0.5";
    creditInput.value = state.gpaSimCredits;
    creditLabel.append(creditInput);

    const scoreLabel = el("label", "", "預估平均分數");
    const scoreInput = el("input");
    scoreInput.type = "number";
    scoreInput.min = "0";
    scoreInput.max = "100";
    scoreInput.step = "1";
    scoreInput.value = state.gpaSimScore;
    scoreLabel.append(scoreInput);
    fields.append(creditLabel, scoreLabel);

    const simResult = el("div", "cgu-gpa-sim-result");
    const updateSimResult = () => {
      const addedCredits = Number(creditInput.value);
      const expectedScore = Number(scoreInput.value);
      const sim = creditInput.value.trim() !== "" && scoreInput.value.trim() !== ""
        ? gpaCalc.simulate(summary, addedCredits, expectedScore, state.gpaScale)
        : null;
      if (!sim) {
        simResult.textContent = "請輸入大於 0 的學分數與 0–100 的預估分數以試算。";
        return;
      }
      const sign = sim.delta >= 0 ? "+" : "";
      simResult.textContent = `預估等第 ${sim.addedLetter}（GP ${sim.addedGp.toFixed(1)}）→ 模擬累計 GPA ${sim.gpa.toFixed(2)}（${sign}${sim.delta.toFixed(2)}，總計 ${formatNumber(sim.totalCredits)} 學分）`;
    };
    creditInput.addEventListener("input", () => {
      state.gpaSimCredits = creditInput.value;
      updateSimResult();
    });
    scoreInput.addEventListener("input", () => {
      state.gpaSimScore = scoreInput.value;
      updateSimResult();
    });
    updateSimResult();
    simDetails.append(fields, simResult);
    card.append(simDetails);

    card.append(renderGpaFootnote());
    return card;
  }

  function renderGraduation(candidates) {
    const section = el("section");
    const profile = currentProfile();
    const department = state.rules.departments.find(({ id }) => String(id) === profile.departmentId);
    const eligibleCandidates = candidates.filter((course) => !conflictsFor(course, candidates).length);
    const evaluationCandidates = state.includeCurrent ? eligibleCandidates : [];
    const evalTerm = state.term || "";
    const result = graduation.evaluate(state.rules, profile, evaluationCandidates, evalTerm);
    courseAdvice = profile.departmentId && profile.entryYear ? { profile, result } : null;

    // William-style Hero Total Summary
    const totalRule = result.numeric.find((rule) => rule.key === "total");
    const heroWrap = el("div", "cgu-hero-wrap");
    const hero = el("div", "cgu-hero");
    const heroTitle = el("div", "cgu-hero-title");
    heroTitle.append(
      el("h2", "", "畢業學分進度"),
      el("p", "cgu-muted", department && profile.entryYear
        ? `${department.name}・${profile.entryYear} 學年度入學${profile.honors ? "・榮譽學程" : ""}${profile.programName && getPrograms().length > 1 ? `（${profile.programName}）` : ""}`
        : "請切換至「設定」分頁選擇系所與入學年度"),
    );
    hero.append(heroTitle);
    let heroBarRow = null;
    if (totalRule && totalRule.target > 0) {
      const shown = totalRule.earned ?? totalRule.completedLowerBound ?? 0;
      const plannedDelta = state.includeCurrent && totalRule.projected != null && totalRule.projected > shown
        ? Number((totalRule.projected - shown).toFixed(2)) : 0;
      const heroNum = el("div", "cgu-hero-num");
      const numRow = el("div");
      numRow.append(
        el("span", "cgu-hero-big", formatNumber(state.includeCurrent ? (totalRule.projected ?? shown) : shown)),
        el("span", "cgu-hero-denom", `/ ${formatNumber(totalRule.target)}`),
      );
      heroNum.append(numRow);
      heroNum.append(el("small", "", plannedDelta > 0 ? `已採計學分（含修課／規劃 +${formatNumber(plannedDelta)}）` : "已採計實得學分"));
      hero.append(heroNum);
      const barVal = state.includeCurrent ? Math.max(shown, totalRule.projected ?? 0) : shown;
      const pct = Math.min(100, (barVal / totalRule.target) * 100);
      const bar = el("div", "cgu-hero-bar");
      const fill = el("span");
      fill.style.width = `${pct}%`;
      bar.append(fill);
      heroBarRow = el("div", "cgu-hero-bar-row");
      heroBarRow.append(bar, el("span", "cgu-hero-pct", `${Math.round(pct)}%`));
    }
    heroWrap.append(hero);
    if (heroBarRow) heroWrap.append(heroBarRow);
    section.append(heroWrap);

    // Compact 1-line Sync Strip (includeCurrent toggle lives in Settings tab)
    const syncStrip = el("div", "cgu-sync-strip");
    const syncInfo = el("div", "cgu-sync-info");
    if (transcript) {
      const curCount = transcript.currentCourses?.length || 0;
      const syncDate = transcript.importedAt ? new Date(transcript.importedAt).toLocaleDateString("zh-TW") : "";
      syncInfo.append(
        el("strong", "", `成績已同步（實得 ${formatNumber(transcript.reportedCredits)} 學分${curCount ? `・含修課中 ${curCount} 門` : ""}）`),
        el("small", "", [transcriptNotice, syncDate ? `更新於 ${syncDate}` : ""].filter(Boolean).join(" · ")),
      );
    } else {
      syncInfo.append(
        el("strong", "", "尚未同步歷年成績"),
        el("small", "", transcriptNotice || "點擊右側按鈕自動讀取成績單與本學期課表。"),
      );
    }
    const syncBtns = el("div", "cgu-sync-btns");
    if (isGrade()) {
      const btn = button(importInProgress ? "匯入中…" : (transcript ? "重新匯入" : "匯入成績"), "cgu-btn-primary", () => void importTranscript());
      btn.disabled = importInProgress;
      syncBtns.append(btn);
    } else {
      const btn = button(importInProgress ? "同步中…" : (transcript ? "重新同步" : "自動同步"), "cgu-btn-primary", () => void syncTranscriptFromApi(false));
      btn.disabled = importInProgress;
      syncBtns.append(btn);
      const gradeLink = el("a", "", "成績頁 ↗");
      gradeLink.href = new URL("/stugrade", location.origin);
      gradeLink.target = "_blank";
      gradeLink.rel = "noopener noreferrer";
      syncBtns.append(gradeLink);
    }
    syncStrip.append(syncInfo, syncBtns);
    section.append(syncStrip);

    // Quick inline toggle so freshmen or planners immediately see in-progress/planned courses
    const curCount = transcript?.currentCourses?.length || 0;
    const quickCurrent = el("label", "cgu-current-pill");
    const quickLeft = el("div");
    quickLeft.append(
      el("strong", "", `納入${transcript?.currentTerm ? `${transcript.currentTerm} ` : ""}修課中與暫選課程試算`),
      el("small", "cgu-muted", curCount
        ? `（已讀入 ${curCount} 門修課中）`
        : candidates.length ? `（已預排 ${candidates.length} 門）` : "（只計已出分實得時請取消勾選）"),
    );
    const quickBox = el("input");
    quickBox.type = "checkbox";
    quickBox.checked = state.includeCurrent;
    quickBox.addEventListener("change", () => {
      state.includeCurrent = quickBox.checked;
      refresh();
    });
    quickCurrent.append(quickLeft, quickBox);
    section.append(quickCurrent);

    // Prominent alert ONLY when there are unresolved courses
    const unresolved = profile.analysis?.unresolved || [];
    if (unresolved.length) {
      const banner = el("div", "cgu-alert-banner");
      const head = el("div", "cgu-alert-head");
      head.append(el("strong", "", `⚠ 有 ${unresolved.length} 筆課程待確認（受影響類別將先顯示 ≥ 或 ?）`));
      const fixBtn = button("查看原因", "", () => {
        state.gradSubTab = "details";
        refresh();
      });
      head.append(fixBtn);
      banner.append(head);
      const preview = unresolved.slice(0, 2).map((u) => [u.term, u.courseCode, u.name].filter(Boolean).join(" ")).join("、");
      if (preview) banner.append(el("small", "", `${preview}${unresolved.length > 2 ? ` 等 ${unresolved.length} 項` : ""}`));
      section.append(banner);
    }

    const entryYearNum = Number(profile.entryYear);
    if (profile.departmentId && profile.entryYear && entryYearNum > 0 && entryYearNum < 112) {
      const gpaCard = renderGpaCard();
      if (gpaCard) section.append(gpaCard);
      const legacyCard = el("div", "cgu-card");
      legacyCard.append(
        el("h3", "", `${profile.entryYear} 級（舊制）查詢說明`),
        el("p", "cgu-muted", `目前系統僅完整收錄 112–115 級入學簡章；${profile.entryYear} 級同學可參考上方自動計算的 GPA，必選修與畢業門檻請直接開啟下方本系官網簡章人工核對。`),
      );
      section.append(legacyCard, renderOfficialLinksCard(profile, result));
    } else if (profile.departmentId && profile.entryYear) {
      const multiProgs = getPrograms();
      const needsProg = multiProgs.length > 1 && !profile.programName;
      const needsChemTrack = result.specializationDetails?.trackRequired && !profile.trackName;
      if (needsProg || needsChemTrack) {
        const trackBanner = el("div", "cgu-track-banner");
        trackBanner.append(
          el("strong", "", needsProg ? "請先選擇您的修業組別／學制" : "請先選擇您的專業選修組別"),
          el("p", "cgu-muted", "選定組別後，系統才能正確套用該組的必選修與領域門檻："),
        );
        const btnRow = el("div", "cgu-quick-links");
        if (needsProg) {
          for (const prog of multiProgs) {
            btnRow.append(button(prog.programName, "", () => changeCohort("programName", prog.programName)));
          }
        } else {
          for (const tr of ["化學工程組", "材料工程組"]) {
            btnRow.append(button(tr, "", () => {
              const record = profileData.records[profileKey()] ??= { completed: {}, confirmations: {} };
              record.trackName = tr;
              refresh();
            }));
          }
        }
        trackBanner.append(btnRow);
        section.append(trackBanner);
      } else if (!result.program || result.program.coverage === "missing") {
        const message = multiProgs.length > 1 ? "請選擇修業組別以套用門檻。" : "此系所與入學年度的規則資料待補，請參考下方官方簡章連結。";
        section.append(el("p", "cgu-muted", message));
      }

      // 3-pill sub-navigation to keep each view clean and scannable
      const manualRulesList = result.manual || [];
      const manualMet = manualRulesList.filter((r) => r.status === "met").length;
      const overflowList = profile.analysis?.overflowCredits || [];
      const detailBadgeCount = unresolved.length + overflowList.length;
      const subTabs = el("div", "cgu-subtabs");
      subTabs.setAttribute("role", "tablist");
      const subItems = [
        { id: "overview", label: "學分總覽", badge: "" },
        { id: "gates", label: "畢業門檻", badge: manualRulesList.length ? `${manualMet}/${manualRulesList.length}` : "" },
        { id: "details", label: "超修與建議", badge: detailBadgeCount ? String(detailBadgeCount) : "" },
      ];
      for (const item of subItems) {
        const tabBtn = el("button", "cgu-subtab");
        tabBtn.type = "button";
        tabBtn.setAttribute("role", "tab");
        tabBtn.setAttribute("aria-selected", String(state.gradSubTab === item.id));
        tabBtn.append(document.createTextNode(item.label));
        if (item.badge) tabBtn.append(el("span", "cgu-subtab-badge", item.badge));
        tabBtn.addEventListener("click", () => {
          state.gradSubTab = item.id;
          refresh();
        });
        subTabs.append(tabBtn);
      }
      section.append(subTabs);

      if (state.gradSubTab === "overview") {
        const gpaCard = renderGpaCard();
        if (gpaCard) section.append(gpaCard);
        // William-style simplified "各類學分" card (exact buckets + multi-domain footer)
        const catCard = el("div", "cgu-card");
        catCard.append(el("h3", "", "各類學分"), el("p", "cgu-muted", "點類別可展開計算明細。"));
        const ruleByKey = new Map(result.numeric.map((r) => [r.key, r]));
        const hasSplitCore = ruleByKey.has("core_arts_credits") || ruleByKey.has("core_civic_credits");
        const ownElectiveRule = ruleByKey.get("department_elective") || null;
        const bucketOrder = [
          { key: "required", label: "系必修" },
          { key: "elective", label: "系選修", ownElectiveRule },
          { key: "external_elective", label: "他系選修（含於選修）" },
          { key: "english", label: "通識：英文" },
          ...(hasSplitCore
            ? [
                { key: "core_arts_credits", label: "通識核心：藝術與人文思維" },
                { key: "core_civic_credits", label: "通識核心：公民與社會探究" },
              ]
            : [{ key: "core", label: "通識核心" }]),
          { key: "whole_person", label: "通識：全人領域" },
          { key: "multi", label: "通識：多元選修" },
          { key: "honors_advanced", label: "榮譽學程：進階專業" },
          { key: "free", label: "自由學分" },
        ];
        for (const spec of bucketOrder) {
          const rule = ruleByKey.get(spec.key);
          if (!rule) continue;
          if (spec.key === "honors_advanced" && (!profile.honors || !(rule.target > 0))) continue;
          if (spec.key === "free" && !(rule.target > 0)) continue;
          catCard.append(renderCategoryAccordion(rule, profile, result, spec));
        }
        const multiDomainKeys = new Set([
          "multi_computing", "cross_domain", "multi_humanities_arts",
          "multi_social_sciences", "multi_natural_sciences", "whole_person",
        ]);
        const multiMinRule = ruleByKey.get("multi_minimum");
        const neededDomains = multiMinRule?.target ?? 3;
        const multiDomainRows = (result.generalDomains || []).filter((d) => multiDomainKeys.has(d.key));
        const takenMultiDomains = multiDomainRows
          .filter((d) => (d.earned ?? d.completedLowerBound ?? 0) > 0)
          .map((d) => d.label.replace(/^多元：/, ""));
        const remainingMultiDomains = multiDomainRows
          .filter((d) => !((d.earned ?? d.completedLowerBound ?? 0) > 0))
          .map((d) => d.label.replace(/^多元：/, ""));
        const multiSummary = el("div", "cgu-multi-summary");
        multiSummary.append(el("p", "cgu-muted", `通識多元領域：已修 ${takenMultiDomains.length} 個（至少 ${neededDomains} 個）`));
        if (multiDomainRows.length) {
          const chips = el("div", "cgu-multi-chips");
          for (const d of multiDomainRows) {
            const val = d.earned ?? d.completedLowerBound ?? 0;
            const projVal = d.projected ?? val;
            const label = d.label.replace(/^多元：/, "");
            const taken = val > 0;
            const chipText = taken
              ? `✓ ${label}（${formatNumber(val)}）`
              : projVal > 0
                ? `${label}（暫選 ${formatNumber(projVal)}）`
                : `${label}（未修）`;
            chips.append(el("span", taken ? "cgu-multi-chip is-taken" : "cgu-multi-chip", chipText));
          }
          multiSummary.append(chips);
        } else if (remainingMultiDomains.length) {
          multiSummary.append(el("p", "cgu-muted", `尚可修領域：${remainingMultiDomains.join("、")}`));
        }
        if (profile.honors) {
          multiSummary.append(el("p", "cgu-muted", `已啟用 ${profile.entryYear} 級榮譽學程抵免規則（跨年度榮譽課程皆自動比對）。`));
        }
        catCard.append(multiSummary);
        section.append(catCard);

        const practice = renderSpecialization(result.specializationDetails, profile);
        if (practice) {
          const card = el("div", "cgu-card");
          card.append(practice);
          section.append(card);
        }
        const studyProg = renderStudyProgramProgress(result.studyProgramProgress || profile.analysis?.studyProgramProgress);
        if (studyProg) {
          const card = el("div", "cgu-card");
          card.append(studyProg);
          section.append(card);
        }
        for (const warning of result.warnings || []) section.append(el("p", "cgu-conflict-text", warning));
        if (eligibleCandidates.length !== candidates.length) {
          section.append(el("p", "cgu-muted", "排除衝堂後，才會把相關課程計入學分試算。"));
        }
        section.append(renderOfficialLinksCard(profile, result));
      } else if (state.gradSubTab === "gates") {
        const manual = renderManual(manualRulesList);
        if (manual) {
          const card = el("div", "cgu-card");
          card.append(manual);
          section.append(card);
        } else {
          const emptyCard = el("div", "cgu-card");
          emptyCard.append(el("p", "cgu-muted", "目前沒有額外的非學分門檻項目。"));
          section.append(emptyCard);
        }
        if (result.program?.requiredCourses?.length) {
          const missing = profile.analysis?.missingRequired || [];
          const required = rememberDetails("required", missing.length ? `查閱本系必修科目（確認缺修 ${missing.length} 門）` : `查閱本系必修科目（共 ${result.program.requiredCourses.length} 門）`);
          const missingNames = new Set(missing);
          const courses = el("ul", "cgu-list");
          for (const course of result.program.requiredCourses) {
            const grade = /^[1-9]$/.test(course.gradeYear || "") ? `大${course.gradeYear}` : course.gradeYear;
            const status = missingNames.has(course.name) ? "缺修" : "";
            courses.append(el("li", "", [course.name, grade, course.semester, course.category, status].filter(Boolean).join("・")));
          }
          required.append(courses);
          const reqCard = el("div", "cgu-card");
          reqCard.append(required);
          section.append(reqCard);
        }
        section.append(renderOfficialLinksCard(profile, result));
      } else {
        // "超修與建議" sub-tab (no duplicate sync controls; focused on overflow, unresolved, excluded summary, recommendations)
        const analysis = profile.analysis;
        if (unresolved.length) {
          const unresolvedCard = el("div", "cgu-card");
          unresolvedCard.append(el("h3", "", `待確認的科目或規則（${unresolved.length} 項）`));
          if (unresolved.some((item) => ["ambiguous_course", "course_not_found", "unconfirmed_category"].includes(item.code) &&
              item.rowIndex != null && !transcript?.rows?.[item.rowIndex]?.departmentName && !transcript?.rows?.[item.rowIndex]?.kind)) {
            const lookup = button("查開課單位", "", () => lookupTranscriptProviders(profile));
            lookup.disabled = importInProgress;
            unresolvedCard.append(lookup);
          }
          const list = el("ul", "cgu-list");
          for (const item of unresolved) {
            const label = [item.term, item.courseCode, item.name].filter(Boolean).join(" ");
            list.append(el("li", "", [label, item.message].filter(Boolean).join(" · ")));
          }
          unresolvedCard.append(list, renderOfficialLinksRow(profile, result));
          section.append(unresolvedCard);
        }

        const overflowCard = el("div", "cgu-card");
        overflowCard.append(el("h3", "", `超修未計入畢業學分（${overflowList.length} 門）`));
        if (overflowList.length) {
          const list = el("ul", "cgu-list");
          for (const { course, credits, reason } of overflowList) {
            const termText = course.term ? `（${course.term}）` : "";
            const li = el("li", "", `${course.name}${termText} ・${formatNumber(credits)} 學分`);
            if (reason) li.append(el("div", "cgu-muted", reason));
            list.append(li);
          }
          overflowCard.append(list);
        } else {
          overflowCard.append(el("p", "cgu-muted", "目前沒有超出上限未計入的課程。"));
        }
        section.append(overflowCard);

        const excludedList = analysis?.excluded || [];
        if (excludedList.length) {
          const countBy = { not_earned: 0, repeat_counted_once: 0, non_graduation_elective: 0 };
          for (const ex of excludedList) {
            if (countBy[ex.code] != null) countBy[ex.code] += 1;
          }
          const excludedCard = el("div", "cgu-card");
          excludedCard.append(el("h3", "", `未列入畢業學分之紀錄摘要（共 ${excludedList.length} 筆）`));
          const exParts = [];
          if (countBy.not_earned) exParts.push(`不及格／停修（${countBy.not_earned} 筆）：不計畢業學分，但數值成績仍計入 GPA`);
          if (countBy.repeat_counted_once) exParts.push(`重複修課／抵免（${countBy.repeat_counted_once} 筆）：依《選課實施辦法》僅採計 1 次畢業學分`);
          if (countBy.non_graduation_elective) exParts.push(`不計學分選修／體育／軍訓／深耕學園（${countBy.non_graduation_elective} 筆）：依校規不列入最低畢業學分`);
          const list = el("ul", "cgu-list");
          for (const txt of exParts) list.append(el("li", "", txt));
          excludedCard.append(list);
          section.append(excludedCard);
        }

        const rec = renderRecommendations(result);
        if (rec) {
          const recCard = el("div", "cgu-card");
          recCard.append(rec);
          section.append(recCard);
        }

        if (transcript) {
          const manageRow = el("div", "cgu-transcript-actions");
          manageRow.style.marginTop = "12px";
          manageRow.append(el("span", "cgu-muted", `已比對 ${analysis?.coverage?.countedCount ?? 0} 筆採認紀錄`));
          manageRow.append(button("清除匯入紀錄", "", () => {
            try {
              saveTranscript(null);
              announce("已清除匯入紀錄。");
            } catch (_) {
              announce("瀏覽器無法清除匯入紀錄。");
            }
          }));
          section.append(manageRow);
        }
      }
    } else if (transcript) {
      const gpaCard = renderGpaCard();
      if (gpaCard) section.append(gpaCard);
    }

    const source = state.rules.source;
    const sourceNote = el("div", "cgu-muted cgu-source-footer");
    if (source?.kind === "github_raw_sqlite") {
      const link = el("a", "", "GitHub SQLite 資料來源 ↗");
      link.href = `https://github.com/${REPOSITORY}/blob/${DATABASE_BRANCH}/${DATABASE_PATH}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const metaParts = [];
      if (state.rulesMeta?.bundled) metaParts.push("內建 William 規則快照");
      else if (state.rulesMeta?.stale) metaParts.push("離線快取");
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
    applyTheme();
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

    const active = isGrade() && state.activeTab === "timetable" ? "graduation" : state.activeTab;
    const tabs = el("div", isGrade() ? "cgu-nav-tabs cgu-two-tabs" : "cgu-nav-tabs");
    tabs.setAttribute("role", "tablist");
    const makeTab = (id, title, sub) => {
      const tabBtn = el("button", "cgu-nav-tab");
      tabBtn.type = "button";
      tabBtn.setAttribute("role", "tab");
      tabBtn.setAttribute("aria-selected", String(active === id));
      tabBtn.append(el("strong", "", title), el("span", "", sub));
      tabBtn.addEventListener("click", () => {
        state.activeTab = id;
        renderPanel();
      });
      return tabBtn;
    };
    const dept = state.rules?.departments?.find(({ id }) => String(id) === profileData.departmentId);
    const gradSub = dept && profileData.entryYear ? `${dept.name.replace(/學系$/, "系")}・${profileData.entryYear}` : "學分明細";
    if (!isGrade()) {
      tabs.append(makeTab("timetable", "週課表", candidates.length ? `已排 ${candidates.length} 門` : "排課・查衝堂"));
    }
    tabs.append(
      makeTab("graduation", "畢業進度", gradSub),
      makeTab("settings", "設定", state.theme === "dark" ? "深色" : state.theme === "light" ? "淺色" : "主題・規則"),
    );
    panel.append(tabs);

    // Always keep graduation courseAdvice fresh even when viewing other tabs
    const gradNode = state.rules && graduation ? renderGraduation(candidates) : null;

    if (active === "settings") {
      panel.append(renderSettings());
    } else if (active === "timetable" && !isGrade()) {
      panel.append(renderTimetable(candidates));
    } else if (gradNode) {
      panel.append(gradNode);
    } else {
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
      try {
        void chrome.storage.local.set({ [DETECTED_COHORT_KEY]: normalized }).catch(() => {});
      } catch (_) {
        // Extension context was reloaded; ignore until page refresh.
      }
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
      const dep = text(localStorage.getItem("dep"));
      const stid = text(localStorage.getItem("stid"));
      const localFound = profileDetect.parseCohortText([dep, stid].filter(Boolean).join(" "));
      if (localFound) {
        saveDetectedCohort(localFound);
        if (applyDetectedCohort(false)) refresh(false);
        return;
      }
    } catch (_) {
      // Fall through to HTML probe.
    }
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
        const directUrl = `https://raw.githubusercontent.com/${REPOSITORY}/${DATABASE_BRANCH}/${DATABASE_PATH}`;
        let loaded = false;
        let bgError = "";
        if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
          try {
            const response = await chrome.runtime.sendMessage({ type: "GET_RULES", forceRefresh });
            if (response?.ok && response.rules) {
              applyRules(response.rules);
              state.rulesMeta = {
                ...(response.meta || {}),
                fromCache: response.fromCache,
                bundled: response.bundled || response.meta?.bundled,
                stale: response.stale,
                revalidated: response.revalidated,
                warning: response.error || "",
              };
              loaded = true;
            } else if (response?.error) {
              bgError = response.error;
            }
          } catch (error) {
            bgError = error?.message || "";
          }
        }
        if (!loaded && !forceRefresh && typeof chrome !== "undefined" && chrome.runtime?.getURL) {
          try {
            const bundledRes = await fetch(chrome.runtime.getURL("data/rules.json"));
            if (bundledRes.ok) {
              const bundledRules = await bundledRes.json();
              applyRules(bundledRules);
              state.rulesMeta = { cachedAt: Date.now(), fromCache: true, bundled: true, stale: false };
              loaded = true;
            }
          } catch (_) {
            // Fall through below.
          }
        }
        if (!loaded) {
          if (!forceRefresh && bgError) throw new Error(bgError);
          if (!sqliteRules || typeof initSqlJs !== "function") {
            throw new Error("SQLite 元件尚未載入，請重新載入擴充功能");
          }
          const res = await fetch(directUrl, { credentials: "omit", signal: AbortSignal.timeout(180000) });
          if (!res.ok || res.status === 206) throw new Error(`HTTP ${res.status}`);
          const bytes = await res.arrayBuffer();
          const source = { kind: "github_raw_sqlite", path: DATABASE_PATH, url: directUrl };
          applyRules(await sqliteRules.open(bytes, initSqlJs, source));
          state.rulesMeta = { cachedAt: Date.now(), fromCache: false, stale: false };
        }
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
    if (state.setupDone && !transcript && !isGrade()) void syncTranscriptFromApi(true);
    void loadRules();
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
          if (nextSaved && typeof nextSaved.theme === "string" && nextSaved.theme !== state.theme) {
            state.theme = nextSaved.theme;
            applyTheme();
            shouldRefresh = true;
          }
          if (nextSaved && typeof nextSaved.includeCurrent === "boolean" && nextSaved.includeCurrent !== state.includeCurrent) {
            state.includeCurrent = nextSaved.includeCurrent;
            shouldRefresh = true;
          }
        }
        if (shouldRefresh) refresh(false);
      });
    }
    let pending;
    const pageObserver = new MutationObserver((mutations) => {
      if (mutations.every(({ target }) => panel.contains(target))) return;
      clearTimeout(pending);
      pending = setTimeout(() => {
        updatePage();
        if (isSupportedPage() && !isGrade() && !state.rules && !state.rulesError) void loadRules();
      }, 80);
    });
    const root = document.getElementById("root");
    pageObserver.observe(root || document.body, { childList: true, subtree: true, characterData: true });
    // 課程查詢視窗以 portal 掛在 body 底下，不在 #root 內。
    if (root) pageObserver.observe(document.body, { childList: true });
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
