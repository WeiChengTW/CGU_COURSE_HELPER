(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUGraduation = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const GENERAL_KEYS = new Set([
    "whole_person", "english", "core", "core_arts_credits", "core_civic_credits",
    "core_arts_humanities", "core_civic_social", "multi", "multi_humanities_arts",
    "multi_social_sciences", "multi_natural_sciences", "multi_computing", "cross_domain",
  ]);
  const CORE_DOMAINS = ["core_arts_humanities", "core_civic_social"];
  const MULTI_DOMAINS = ["multi_humanities_arts", "multi_social_sciences", "multi_natural_sciences", "multi_computing", "cross_domain"];
  const DOMAIN_KEYS = new Set([...CORE_DOMAINS, ...MULTI_DOMAINS]);
  const PRIMARY_LABELS = { total: "畢業總學分", required: "系必修學分", elective: "選修學分", general: "通識學分" };
  const BASELINE_KEYS = [...Object.keys(PRIMARY_LABELS), "department_elective", "external_elective", "free", "multi_substitution", "honors_advanced",
    ...DOMAIN_KEYS, "english", "whole_person"];
  const AGGREGATE_KEYS = new Set(["graduation_credits", "required_credits", "elective_credits", "general_education_credits",
    "department_elective_minimum", "own_elective_min", "own_professional_elective_min",
    "external_elective_max", "other_department_elective_limit", "external_elective_course",
    "elective_domain", "elective_domain_min_count", "elective_domain_min_credits"]);
  const GE_NAMES = new Set([
    "通識中心", "通識教育中心", "通識教育", "語文中心", "語言中心", "外語中心", "語文教學中心", "語言教學中心",
    "GeneralEducationCenter", "CenterforGeneralEducation", "LanguageCenter",
  ]);
  const DEPARTMENT_ALIASES = new Map(Object.entries({
    化材系: "化工與材料工程學系", 化材所: "化工與材料工程學系",
    機械系: "機械工程學系", 機械所: "機械工程學系",
    醫工系: "生物醫學工程學系", 醫工所: "生物醫學工程學系",
    資工系: "資訊工程學系", 資工所: "資訊工程學系", 資訊工程研究所: "資訊工程學系",
    電子系: "電子工程學系", 電子所: "電子工程學系",
    電機系: "電機工程學系", 電機所: "電機工程學系",
    AI系: "人工智慧學系", 人工智慧系: "人工智慧學系", 人工智慧所: "人工智慧學系",
    工管系: "工商管理學系", 工商系: "工商管理學系", 工商管理系: "工商管理學系", 工管所: "工商管理學系",
    工設系: "工業設計學系", 工設所: "工業設計學系",
    數金系: "數位金融科技學系", 數金科系: "數位金融科技學系",
    資管系: "資訊管理學系", 資管所: "資訊管理學系",
    醫管系: "醫務管理學系", 醫管所: "醫務管理學系",
    中醫系: "中醫學系", 呼治系: "呼吸治療學系",
    學士後護理系: "學士後護理學系", 物治系: "物理治療學系", 生醫系: "生物醫學系", 職治系: "職能治療學系",
    護理系: "護理學系", 醫放系: "醫學影像暨放射科學系", 醫技系: "醫學生物技術暨檢驗學系", 醫學系: "醫學系",
  }));
  const CODE_PREFIX_DEPARTMENT = new Map(Object.entries({
    IT: "資訊工程學系", AI: "人工智慧學系", EE: "電機工程學系", EL: "電子工程學系",
    ME: "機械工程學系", MM: "機械工程學系", CM: "化工與材料工程學系", CE: "化工與材料工程學系",
    BM: "生物醫學工程學系", IM: "資訊管理學系", BA: "工商管理學系", ID: "工業設計學系",
    HM: "醫務管理學系", FT: "數位金融科技學系", RS: "醫學影像暨放射科學系", TM: "中醫學系",
  }));
  const MEDICAL = new Set(["醫學系", "中醫學系"]);
  const HEALTH = new Set(["護理學系", "醫學生物技術暨檢驗學系", "物理治療學系", "職能治療學系", "呼吸治療學系"]);
  const PROGRAMMING_MEDICAL = "程式語言及其醫學應用";
  const PROGRAMMING_HEALTH = "健康應用之程式語言";
  const AI = "人工智慧概論";
  const REQUIRED_COMPUTING = new Set([AI, PROGRAMMING_MEDICAL, PROGRAMMING_HEALTH]);
  const NON_GRADUATION_ELECTIVE = /^(?:體育|全民國防教育|軍訓|軍事訓練)/;
  const CH_DIGITS = { 一: "1", 二: "2", 三: "3", 四: "4", 五: "5", 六: "6", 七: "7", 八: "8", 九: "9", 十: "10" };
  const MED_HUMANITIES_BASE = new Set(["醫學與哲學", "醫學與歷史", "醫療人類學", "健康社會學導論", "志工參與實作", "行為科學"]);
  const MED_HUMANITIES_G1 = new Set(["醫療人類學", "健康社會學導論", "生命倫理學", "公衛歷史調查"]);
  const MED_HUMANITIES_G2 = new Set(["性別與醫療", "語言、敘事與療癒", "生命醫療史專題：士人與中國文化", "科技、醫療與社會"]);
  const MASTER_NURSING_ELECTIVES = new Set(["人工智慧於健康照護的應用", "人工智慧在健康照護研究的應用", "安寧照護", "人類性學", "進階臨床藥學"]);
  const RAD_EXTERNAL_ELECTIVES = new Map([["細胞生物學", "醫學生物技術暨檢驗學系"], ["分子生物學", "醫學生物技術暨檢驗學系"], ["生物化學", "護理學系"], ["藥理學概論", "生物醫學系"]]);
  const OT_IH_CODES = new Set(["IH1019", "IH1020", "IH1021", "IH1022", "IH1024", "IH1027"]);
  const RT_CLINICAL_RES_COURSES = new Set(["分子生物學", "基本生物醫學實驗技術", "心肺運動醫學", "實證健康照護"]);
  const TRANSCRIPT_GE_KEYS = [...DOMAIN_KEYS, "english", "whole_person"];
  const GE_CREDIT_KEYS = ["total", "general", "free", "multi_substitution", ...TRANSCRIPT_GE_KEYS];
  const ACCEPTED_STATUS = new Set(["passed", "pass", "及格", "通過", "合格", "已通過", "已抵免", "已採認", "recognized", "transferred"]);
  const EXCLUDED_STATUS = new Set([
    "failed", "fail", "不及格", "未通過", "不合格", "withdrawn", "withdraw", "停修", "退選", "撤選",
    "in_progress", "in-progress", "enrolled", "planned", "修課中", "修習中", "在修", "暫選",
  ]);
  const TRANSFER_KIND = new Set(["transfer", "equivalence", "exemption", "substitution", "waiver", "抵免", "抵修", "免修"]);
  const DOMAIN_LABELS = {
    core_arts_humanities: "核心：藝術與人文思維",
    core_civic_social: "核心：公民與社會探究",
    multi_humanities_arts: "多元：人文藝術",
    multi_social_sciences: "多元：社會科學",
    multi_natural_sciences: "多元：自然科學",
    multi_computing: "多元：運算思維",
    cross_domain: "跨域學習與實踐",
  };
  const MAJOR_FIELDS = {
    化工與材料工程學系: ["綠色製程", "材料科技", "生化科技"],
    資訊工程學系: ["資訊系統設計", "資訊應用技術", "計算機網路技術", "人工智慧"],
    電子工程學系: ["人工智慧與晶片系統領域", "奈米材料製程領域", "綠能照明領域", "高頻通訊電子領域"],
  };

  function text(value) { return String(value == null ? "" : value).trim(); }
  function normalize(value) { return text(value).normalize("NFKC").replace(/\s+/g, "").replace(/台/g, "臺"); }
  function finite(value) { return (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value)) && Number(value) >= 0; }
  function numeric(value) { return finite(value) ? Number(value) : null; }
  function array(value) { return Array.isArray(value) ? value : []; }
  function unique(values) { return Array.from(new Set(values.filter(Boolean))); }
  function sourceOf(item) { return array(item && item.sources).length ? array(item.sources) : (item && item.source ? [item.source] : []); }
  function mergeSources(...items) { return unique(items.flatMap((item) => sourceOf(item))); }
  function firstSource(...items) { return mergeSources(...items)[0] || ""; }
  function statusFrom(confirmed, missing, key) {
    const value = confirmed && confirmed[key];
    if (value === "met" || value === "missing") return value;
    return missing === null ? "unknown" : missing <= 0 ? "met" : "missing";
  }
  function completedValue(completed, key) { return finite(completed && completed[key]) ? Number(completed[key]) : null; }
  function departmentName(value) {
    const name = normalize(value).replace(/\(雙主修_單修\)$/, "").replace(/(?:碩士班|博士班|碩士在職專班)$/, "");
    return DEPARTMENT_ALIASES.get(name) || name;
  }
  function normalizeGeAlias(value) {
    let s = normalize(value);
    if (!s) return "";
    // 統一 (一)~(十) / (1)~(10) / 1-~10- 模組編號格式（如「服務學習與營隊活動導論 (一) USR」↔「1-USR」）
    s = s.replace(/\(([一二三四五六七八九十]|\d{1,2})\)[-–－:]?/g, (_, d) => `${CH_DIGITS[d] || d}-`)
      .replace(/([一二三四五六七八九十])[-–－:]/g, (_, d) => `${CH_DIGITS[d]}-`);
    return s;
  }
  function isCourseInGroup(record, context = null) {
    const category = normalize(record?.category);
    if (/必選|擇一|擇二|選一|選二/.test(category) || record?.requirement === "required_choice") return true;
    return (departmentName(context?.department?.name) === "醫學系" || departmentName(context?.department?.name) === "中醫學系") && category.includes("大六必選");
  }

  function selectProgram(rules, profile) {
    const programs = array(rules && rules.programs).filter((item) =>
      String(item.departmentId) === String(profile && profile.departmentId) &&
      String(item.entryYear) === String(profile && profile.entryYear),
    );
    if (profile && profile.programName) {
      return programs.find((item) => item.programName === profile.programName) || null;
    }
    return programs.length === 1 ? programs[0] : null;
  }

  function selectGeneral(rules, profile) {
    return array(rules && rules.general).find((item) => String(item.entryYear) === String(profile && profile.entryYear)) || null;
  }

  function creditRule(program, ...keys) {
    const records = array(program?.rules);
    for (const key of keys) {
      const matches = records.filter((rule) => rule.key === key);
      if (!matches.length) continue;
      const credits = new Set(matches.map((rule) => numeric(rule.credits)).filter((value) => value !== null));
      return credits.size === 1 ? { ...matches[0], credits: credits.values().next().value } : null;
    }
    return null;
  }

  function requirementRows(context) {
    const { program, general, honorsAdvancedTarget, honors } = context;
    const rows = [];
    const programRequirements = (program && program.requirements) || {};
    const generalRequirements = array(general && general.requirements);
    const used = new Set();
    if (program) Object.entries(PRIMARY_LABELS).forEach(([key, label]) => {
      if (context.postBacNoGeneral && key === "general") return;
      const target = numeric(programRequirements[key]);
      rows.push({ key, label, target, unit: "學分", source: firstSource(program) });
      used.add(key);
    });
    const electiveMinimum = creditRule(program, "own_elective_min", "own_professional_elective_min", "department_elective_minimum");
    if (electiveMinimum) rows.push({
      key: "department_elective", label: "系內選修最低學分", target: numeric(electiveMinimum.credits),
      unit: "學分", source: firstSource(electiveMinimum, program),
    });
    const external = creditRule(program, "external_elective_max", "other_department_elective_limit");
    if (external) rows.push({
      key: "external_elective", label: "他系選修（採認上限）", target: external.credits, maximum: true,
      unit: "學分", source: firstSource(external, program),
    });
    if (context.aiCsieElectiveMax > 0) rows.push({
      key: "csie_upper_elective", label: "資工系大三以上選修認列上限", target: context.aiCsieElectiveMax, maximum: true,
      unit: "學分", source: firstSource(program),
    });
    if (honorsAdvancedTarget != null) rows.push({
      key: "honors_advanced", label: "榮譽學程進階專業", target: honorsAdvancedTarget,
      unit: "學分", source: firstSource(honors),
    });
    const totals = ["total", "required", "elective", "general"].map((key) => numeric(programRequirements[key]));
    if (totals.every((value) => value !== null)) {
      const [total, required, elective, general] = totals;
      const waiverCredits = array(context.waivers).reduce((sum, item) => sum + item.credits, 0);
      const effectiveTotal = Number((required + elective + general - waiverCredits).toFixed(6));
      const free = Number((total - effectiveTotal).toFixed(6));
      if (free > 0) rows.push({ key: "free", label: "自由學分", target: free, unit: "學分", source: firstSource(program) });
    }
    generalRequirements.forEach((rule) => {
      const key = rule.key;
      const target = numeric(rule.credits);
      if (!GENERAL_KEYS.has(key) || target === null || used.has(key)) return;
      const label = rule.label || DOMAIN_LABELS[key] || key;
      rows.push({ key, label, target, unit: "學分", source: firstSource(rule, general) });
      used.add(key);
    });
    const coreMinimum = generalRequirements.find((rule) => rule.key === "core_minimum");
    const multiMinimum = generalRequirements.find((rule) => rule.key === "multi_minimum");
    if (coreMinimum) rows.push({ key: "core_minimum", label: "核心課程涵蓋領域", target: 2, unit: "領域", source: firstSource(coreMinimum, general) });
    if (multiMinimum) rows.push({ key: "multi_minimum", label: "多元選修涵蓋領域", target: 3, unit: "領域", source: firstSource(multiMinimum, general) });
    return rows;
  }

  function courseMatchesTerm(course, term) {
    if (!term) return false;
    const direct = course && (course.term || course.courseTerm);
    if (direct && (String(direct) === String(term) || String(direct).replace("/", "-") === String(term))) return true;
    const match = String(term).match(/^(\d+)-(\d+)$/);
    if (!match) return false;
    const year = course && (course.academicYear ?? course.ACADMICYEAR ?? course.entryYear);
    const semester = course && (course.semester ?? course.ACADMICTERM ?? course.termNo);
    return year != null && semester != null && String(year) === match[1] && String(semester) === match[2];
  }

  function recordMatchesTerm(record, term) {
    if (!term || !record) return false;
    if (record && (record.term || record.courseTerm)) return courseMatchesTerm(record, term);
    const match = String(term).match(/^(\d+)[/-](\d+)$/);
    if (!match) return false;
    const year = record && (record.academicYear ?? record.ACADMICYEAR);
    const semester = record && (record.semester ?? record.ACADMICTERM);
    if (year === null || year === undefined || year === "" || semester === null || semester === undefined || semester === "") return false;
    return String(year) === match[1] && String(semester) === match[2];
  }

  function ownsDepartment(record, context) {
    if (!context.program || context.program.coverage === "missing") return false;
    return String(record.departmentId) === String(context.profile.departmentId) &&
      String(record.entryYear) === String(context.profile.entryYear) &&
      (!record.programName || record.programName === context.program.programName);
  }

  function isGeneral(record) {
    return record.providerType === "general_center" || GENERAL_KEYS.has(record.category);
  }

  function specialtyAllowed(course, context) {
    const name = normalize(course.name);
    const department = departmentName(context.department?.name);
    if (name === PROGRAMMING_MEDICAL) return MEDICAL.has(department);
    if (name === PROGRAMMING_HEALTH) return HEALTH.has(department);
    if (name === AI && ["管理學院", "智慧運算學院"].includes(context.department?.college)) return false;
    return true;
  }

  function restricted(course, context) {
    if (!specialtyAllowed(course, context)) return true;
    const name = normalize(course.name);
    const notes = normalize(course.notes).replace(/[／]/g, "/");
    if (name === PROGRAMMING_MEDICAL || name === PROGRAMMING_HEALTH) return false;
    return /不得|須具備|需具備|需通過|須修畢|須先|須年滿|甄選|限大[一二三四]|限.{0,18}選修|經.{0,6}同意/.test(notes);
  }

  function exactCandidateRecords(rules, course, context, term) {
    const candidates = array(rules && rules.courses);
    const name = normalize(course && course.name);
    const code = normalize(course.code || course.callId || course.courseCode).toUpperCase();
    const knownProvider = course.departmentId != null || Boolean(course.departmentName);
    const knownExternal = context.program && context.program.coverage !== "missing" && knownProvider &&
      (normalize(course.courseType).includes("選修") || course.courseType === "elective");
    const matches = candidates.filter((record) => {
      const isGen = isGeneral(record);
      if (isGen ? !recordMatchesTerm(record, term) : !ownsDepartment(record, context)) {
        if (isGen || !knownExternal || record.providerType !== "department" || record.departmentId == null ||
            String(record.departmentId) === String(context.profile.departmentId) ||
            (record.academicYear != null && !recordMatchesTerm(record, term))) return false;
      }
      if (!name || normalize(record.name) !== name || restricted(record, context)) return false;
      const recordCode = normalize(record.code).toUpperCase();
      if (code && recordCode && code !== recordCode) return false;
      if (course.departmentId && record.departmentId && String(course.departmentId) !== String(record.departmentId)) return false;
      if (course.departmentName) {
        const provider = isGen ? GE_NAMES.has(normalize(course.departmentName)) :
          departmentName(course.departmentName) === departmentName(record.providerName || context.department?.name);
        if (!provider) return false;
      } else if (code && recordCode) return code === recordCode;
      else if (course.departmentId == null || !record.departmentId || String(course.departmentId) !== String(record.departmentId)) return false;
      return true;
    });
    const matchesByCode = code ? matches.filter((item) => normalize(item.code).toUpperCase() === code) : [];
    let records = matchesByCode.length ? matchesByCode : matches;
    const ownRecords = records.filter((record) => isGeneral(record) || ownsDepartment(record, context));
    if (ownRecords.length) {
      records = ownRecords;
      if (!ownRecords.some(isGeneral) && ownRecords.length > 1) {
        const confirmedOwn = ownRecords.filter((record) => Boolean(departmentBucket(record, context)));
        if (confirmedOwn.length) records = confirmedOwn;
      }
    } else if (records.length && (knownExternal ||
        (context.aiMajorElectiveMax > 0 && isAiProvider(course, records, context)) ||
        (context.aiCsieElectiveMax > 0 && isCsieProvider(course, records, context)))) {
      const credits = numeric(course.credits);
      records = records.filter((record) => numeric(record.credits) === credits);
      if (new Set(records.map((record) => String(record.departmentId))).size !== 1) return [];
      const aiMajor = context.aiMajorElectiveMax > 0 && isAiUpperDivisionCourse(context, course, records);
      const csieUpper = context.aiCsieElectiveMax > 0 && isCsieUpperDivisionCourse(context, course, records);
      const recognizedOwn = !aiMajor && !csieUpper && isRecognizedExternalCourse(context, name, course, records);
      return records.map((record) => ({ ...record, requirement: "elective",
        category: aiMajor ? "人工智慧" : (csieUpper || recognizedOwn) ? "系選修" : "他系選修",
        ...(aiMajor ? { aiMajorElective: true } : {}),
        ...(csieUpper ? { csieUpperElective: true } : {}) }));
    }
    if (!records.length && code && name && !restricted(course, context)) {
      const approvedExternal = array(context.program?.rules).some((r) =>
        r.key === "external_elective_course" && normalize(r.threshold).toUpperCase() === code);
      if (approvedExternal) {
        return [{
          name: course.name,
          code,
          credits: numeric(course.credits),
          requirement: "elective",
          category: "他系選修",
          providerType: "department",
          departmentId: course.departmentId ?? null,
          providerName: course.departmentName || "",
        }];
      }
    }
    const distinct = new Set(records.map((record) => JSON.stringify(
      [isGeneral(record), isGeneral(record) ? record.category : "", record.requirement, numeric(record.credits)],
    )));
    return distinct.size === 1 ? records : [];
  }

  function departmentBucket(record, context = null) {
    const category = normalize(record.category);
    const dept = departmentName(context?.department?.name);
    // 生醫系科目表把各「專業學程」欄列在「專業選修」之下。
    if (/專業學程$/.test(category)) return "elective";
    if (dept === "電機工程學系" && /智慧通訊與iot系統應用技術學程/i.test(category) && record.requirement === "elective") {
      return "elective";
    }
    if (dept === "生物醫學工程學系" && category.includes("必選(三選一)")) return "required";
    if (dept === "工業設計學系" && category.includes("主軸必修") && category.includes("二選一")) return "required";
    if ((dept === "醫學系" || dept === "中醫學系") && category.includes("大六必選")) return "required";
    if (/工程組|材料組/.test(category)) {
      if (record.requirement === "required" && context?.profile?.trackName &&
          normalize(context.profile.trackName) === category) return "required";
      return "";
    }
    if (/學程|卓越畢業生/.test(category)) return "";
    if (record.requirement === "required") return "required";
    if (record.requirement === "elective") return "elective";
    return "";
  }

  function isCsieProvider(course, records, context) {
    const deptId = context.csieDepartmentId;
    if (course?.departmentId != null && deptId != null && String(course.departmentId) === String(deptId)) return true;
    if (course?.departmentName && departmentName(course.departmentName) === "資訊工程學系") return true;
    if (array(records).some((record) => (deptId != null && String(record.departmentId) === String(deptId)) ||
        departmentName(record.providerName) === "資訊工程學系")) return true;
    const code = normalize(course?.code || course?.callId || course?.courseCode).toUpperCase();
    return /^IT(?:[MD]?\d{3,4})$/i.test(code) && !course?.departmentName && course?.departmentId == null;
  }

  function isCsieUpperDivisionCourse(context, course, records = []) {
    if (!isCsieProvider(course, records, context)) return false;
    const recordGrade = array(records).map((record) => numeric(record?.gradeYear ?? record?.year ?? record?.grade)).find((v) => v !== null);
    if (recordGrade != null) return recordGrade >= 3;
    const name = normalize(course?.name || records?.[0]?.name);
    if (name && context.csieDepartmentId != null) {
      const csiePrograms = array(context.rules?.programs).filter((p) => String(p.departmentId) === String(context.csieDepartmentId));
      const sameYear = csiePrograms.find((p) => String(p.entryYear) === String(context.profile?.entryYear));
      const orderedPrograms = sameYear ? [sameYear, ...csiePrograms.filter((p) => p !== sameYear)] : csiePrograms;
      for (const prog of orderedPrograms) {
        const matched = array(prog.requiredCourses).find((req) => normalize(req.name) === name);
        const reqGrade = numeric(matched?.gradeYear ?? matched?.year ?? matched?.grade);
        if (reqGrade != null) return reqGrade >= 3;
      }
    }
    const courseGrade = numeric(course?.gradeYear ?? course?.year ?? course?.grade);
    if (courseGrade != null) return courseGrade >= 3;
    const code = normalize(course?.code || course?.callId || course?.courseCode || records?.[0]?.code).toUpperCase();
    if (/^IT[12]/i.test(code)) return false;
    return /^IT[3-9]/i.test(code);
  }

  function isAiProvider(course, records, context) {
    const deptId = context.aiDepartmentId;
    if (course?.departmentId != null && deptId != null && String(course.departmentId) === String(deptId)) return true;
    if (course?.departmentName && departmentName(course.departmentName) === "人工智慧學系") return true;
    if (array(records).some((record) => (deptId != null && String(record.departmentId) === String(deptId)) ||
        departmentName(record.providerName) === "人工智慧學系")) return true;
    const code = normalize(course?.code || course?.callId || course?.courseCode).toUpperCase();
    return /^AI(?:[MD]?\d{3,4})$/i.test(code) && !course?.departmentName && course?.departmentId == null;
  }

  function isAiUpperDivisionCourse(context, course, records = []) {
    if (!isAiProvider(course, records, context)) return false;
    const recordGrade = array(records).map((record) => numeric(record?.gradeYear ?? record?.year ?? record?.grade)).find((v) => v !== null);
    if (recordGrade != null) return recordGrade >= 3;
    const name = normalize(course?.name || records?.[0]?.name);
    if (name && context.aiDepartmentId != null) {
      const aiPrograms = array(context.rules?.programs).filter((p) => String(p.departmentId) === String(context.aiDepartmentId));
      const sameYear = aiPrograms.find((p) => String(p.entryYear) === String(context.profile?.entryYear));
      const orderedPrograms = sameYear ? [sameYear, ...aiPrograms.filter((p) => p !== sameYear)] : aiPrograms;
      for (const prog of orderedPrograms) {
        const matched = array(prog.requiredCourses).find((req) => normalize(req.name) === name);
        const reqGrade = numeric(matched?.gradeYear ?? matched?.year ?? matched?.grade);
        if (reqGrade != null) return reqGrade >= 3;
      }
    }
    const courseGrade = numeric(course?.gradeYear ?? course?.year ?? course?.grade);
    if (courseGrade != null) return courseGrade >= 3;
    const code = normalize(course?.code || course?.callId || course?.courseCode || records?.[0]?.code).toUpperCase();
    if (/^AI[12]/i.test(code)) return false;
    return /^AI[3-9]/i.test(code);
  }

  function countsAsOwnElective(record, context = null) {
    if (record.category === "系選修") return true;
    return departmentBucket(record, context) === "elective" &&
      !NON_GRADUATION_ELECTIVE.test(normalize(record.name)) &&
      !/共構|外系|他系|跨系|跨院|自由選修/.test(normalize(record.category));
  }

  function externalElective(record, context = null) {
    if (record.category === "系選修") return false;
    return departmentBucket(record, context) === "elective" && /共構|外系|他系|跨系|跨院/.test(normalize(record.category));
  }

  function graduationContext(rules, profile) {
    const safeProfile = profile || {};
    const program = selectProgram(rules, safeProfile);
    const department = array(rules?.departments).find((item) => String(item.id) === String(safeProfile.departmentId));
    const isPostBac = /學士後/.test(departmentName(department?.name)) || /學士後/.test(text(program?.programName));
    const postBacNoGeneral = isPostBac && !(numeric(program?.requirements?.general) > 0);
    const context = {
      rules,
      profile: safeProfile,
      program,
      general: postBacNoGeneral ? null : selectGeneral(rules, safeProfile),
      postBacNoGeneral,
      department,
      aiDepartmentId: array(rules?.departments).find((item) => departmentName(item.name) === "人工智慧學系")?.id ?? null,
      csieDepartmentId: array(rules?.departments).find((item) => departmentName(item.name) === "資訊工程學系")?.id ?? null,
    };
    context.externalMax = creditRule(context.program, "external_elective_max", "other_department_elective_limit")?.credits ?? null;
    context.aiMajorElectiveMax = 0;
    context.aiCsieElectiveMax = 0;
    if (departmentName(context.department?.name) === "資訊工程學系") {
      const limitRules = array(context.program?.rules).filter((rule) =>
        rule.key === "other_department_elective_limit" || rule.key === "external_elective_max");
      const aiRule = limitRules.find((rule) =>
        normalize(rule.description).includes("人工智慧學系開設的大三以上課程可認列為資工系「人工智慧」領域選修"));
      if (aiRule) {
        const capMatch = normalize(aiRule.description).match(/最多(\d+(?:\.\d+)?)學分/);
        context.aiMajorElectiveMax = capMatch ? Number(capMatch[1]) : 12;
      }
    } else if (departmentName(context.department?.name) === "人工智慧學系" && Number(safeProfile.entryYear) >= 114) {
      // AI 系 114–115 簡章備註 1.(2)(c): 資工大三以上選修認列本系選修最多 12 學分，不計入他系上限
      context.aiCsieElectiveMax = 12;
    }
    const generalRules = array(context.general?.requirements);
    const thresholds = Object.fromEntries(generalRules.map((rule) => [rule.key, numeric(rule.credits)]));
    context.waivers = array(context.program?.rules).flatMap((rule) => {
      if (rule.key !== "general_course_waiver" || !(numeric(rule.credits) > 0)) return [];
      const [from, to] = text(rule.threshold).split("→").map(normalize);
      return from && REQUIRED_COMPUTING.has(to) ? [{ from, to, credits: Number(rule.credits) }] : [];
    });
    if (!context.waivers.length && context.department?.college === "管理學院") {
      const reqTotals = ["total", "required", "elective", "general"].map((key) => numeric(context.program?.requirements?.[key]));
      const hasAiCourse = array(context.program?.requiredCourses).some((course) =>
        normalize(course.name) === normalize("人工智慧語言與產業應用") || normalize(course.code).toUpperCase() === "MC1016");
      if (reqTotals.every((value) => value !== null) &&
          Number((reqTotals[1] + reqTotals[2] + reqTotals[3] - reqTotals[0]).toFixed(6)) === 1 &&
          hasAiCourse) {
        context.waivers.push({ from: normalize("人工智慧語言與產業應用"), to: normalize("人工智慧概論"), credits: 1 });
      }
    }
    context.honors = array(rules?.honors).find((item) => String(item.entryYear) === String(safeProfile.entryYear));
    const honorsMatches = array(context.honors?.requirements).filter((item) => item.key === "advanced_professional");
    const honorsTargets = new Set(honorsMatches.map((item) => numeric(item.credits)).filter((value) => value !== null));
    context.honorsAdvancedTarget = safeProfile.honors && honorsTargets.size === 1 ? honorsTargets.values().next().value : null;
    const combination = ["english", "core", "multi"].map((key) => thresholds[key]);
    const waiverCredits = context.waivers.reduce((sum, item) => sum + item.credits, 0);
    const programTotals = ["total", "required", "elective", "general"].map((key) => numeric(context.program?.requirements?.[key]));
    if (postBacNoGeneral) {
      const [total, required, elective] = programTotals;
      if ([total, required, elective].every((value) => value !== null) && total >= required + elective) {
        context.creditCaps = {
          total, required, elective, general: 0, free: Number((total - required - elective).toFixed(6)),
        };
      }
    } else if (combination.every((value) => value !== null) && programTotals.every((value) => value !== null)) {
      const [total, required, elective, general] = programTotals;
      const effectiveTotal = Number((required + elective + general - waiverCredits).toFixed(6));
      if (total >= effectiveTotal) {
        context.creditCaps = {
          total, required, elective, general, free: Number((total - effectiveTotal).toFixed(6)),
          english: thresholds.english, whole_person: thresholds.whole_person ?? 0,
          core: thresholds.core, core_arts_humanities: thresholds.core_arts_credits,
          core_civic_social: thresholds.core_civic_credits, multi: thresholds.multi,
        };
      }
    }
    context.major = majorDefinition(rules, context);
    return context;
  }

  function applyWaivers(context, courses, previous = []) {
    const covered = new Set([...courses, ...previous].map((course) => normalize(course.name)));
    const earned = new Set(courses.filter((course) => course.category === "required").map((course) => normalize(course.name)));
    const settled = new Set(previous.map((course) => normalize(course.waivedCourse)).filter(Boolean));
    return context.waivers.filter((waiver) => {
      if (!earned.has(waiver.from) || covered.has(waiver.to) || settled.has(waiver.to)) return false;
      covered.add(waiver.to);
      return true;
    });
  }

  function majorCategory(value, names) {
    const label = normalize(value).replace(/^(?:三大領域專業選修|選修)/, "");
    if (names.includes(label)) return [label];
    const stripped = label.replace(/領域$/, "");
    if (names.includes(stripped)) return [stripped];
    const combined = names.filter((name) => label.includes(name));
    return combined.length > 1 && !/共構|外系|他系/.test(label) ? combined : [];
  }

  function majorDefinition(rules, context) {
    const name = departmentName(context.department?.name);
    const program = context.program;
    const typed = array(program?.rules).filter((item) => item.key === "elective_domain");
    const typedFields = unique(typed.map((item) => normalize(item.threshold)));
    const fields = typedFields.length ? typedFields : MAJOR_FIELDS[name];
    if (!fields || !program || program.coverage === "missing") return null;
    const choices = array(program.rules).filter((item) => item.key === "major_field_distribution");
    const descriptions = unique(choices.map((item) => item.description));
    const minimumFields = creditRule(program, "elective_domain_min_count")?.credits;
    const fieldCredits = creditRule(program, "elective_domain_min_credits")?.credits;
    const typedRule = typedFields.length > 0 && Number.isInteger(minimumFields) && minimumFields > 0 &&
      minimumFields <= fields.length && fieldCredits > 0;
    const isBmeTyped = name === "生物醫學工程學系" && typedFields.length > 0;
    if (!typedRule && !isBmeTyped && descriptions.length !== 1) return null;
    const bmeRuleDesc = isBmeTyped ? (creditRule(program, "department_elective_minimum")?.description ||
      (Number(program.entryYear) === 115 ? "二大核心專業領域，其中單一領域至少 21 學分。" : "三大核心專業領域，必須包含二領域合計至少 23 學分。")) : "";
    const description = descriptions[0] || bmeRuleDesc || `至少修滿 ${minimumFields} 個專業選修領域，每個領域至少 ${fieldCredits} 學分。`;
    const scope = JSON.stringify([String(program.departmentId), String(program.entryYear), program.programName]);
    const curriculum = array(rules?.courses).filter((record) => record.programName === program.programName &&
      ownsDepartment(record, context) && countsAsOwnElective(record, context));
    const covered = new Set(curriculum.flatMap((record) => majorCategory(record.category, fields)));
    const sources = mergeSources(...typed, ...choices, program);
    if (!covered.size) return null;
    const result = {
      fields, covered, sources, description,
      scope,
    };
    if (typedRule) return { ...result, perField: fieldCredits, minimumFields, autoAllocation: true };
    const wording = normalize(description);
    if (name === "生物醫學工程學系") {
      if (Number(program.entryYear) === 115) {
        return { ...result, perField: 21, minimumFields: 1, autoAllocation: true };
      }
      const combinedMatch = wording.match(/必須包含二(?:個)?領域.*?至少(\d+)學分/) ||
        wording.match(/二個核心專業領域合計至少(\d+)學分/) ||
        wording.match(/合計至少(\d+)學分/);
      return { ...result, combinedCredits: combinedMatch ? Number(combinedMatch[1]) : 23, minimumFields: 2, autoAllocation: true };
    }
    const perField = wording.match(/每(?:個選定)?領域至少(?:修滿)?(\d+)學分/);
    if (/四(?:大|個)?領域(?:中)?選二/.test(wording) && perField) {
      return { ...result, perField: Number(perField[1]), minimumFields: 2 };
    }
    if (/任二領域/.test(description)) return { ...result, minimumFields: 2 };
    if (/化學工程組/.test(wording) && /材料工程組/.test(wording) && /5門/.test(wording)) {
      const track = normalize(context.profile.trackName || context.profile.programName);
      const trackRule = track === "化學工程組"
        ? { fields: ["綠色製程", "生化科技"], courseName: "單元操作與輸送現象(3)" }
        : track === "材料工程組" ? { fields: ["材料科技"], courseName: "物理冶金" } : null;
      if (trackRule) trackRule.namedCourseCovered = curriculum.some((record) =>
        normalize(record.name) === normalize(trackRule.courseName) &&
        majorCategory(record.category, fields).some((field) => trackRule.fields.includes(field)));
      return { ...result, trackRule, trackRequired: true };
    }
    return result;
  }

  function majorCourseEvidence(context, records, ownElective, aiMajor = false, course = null) {
    if (!context.major || !ownElective) return {};
    if (aiMajor) return { domains: ["人工智慧"], domainMatchUnclear: false };
    const labels = array(records).filter((record) => record.programName === context.program.programName)
      .map((record) => normalize(record.category));
    if (!labels.length && context.major.trackRule &&
        normalize(course?.name) === normalize(context.major.trackRule.courseName)) {
      return { domains: [context.major.trackRule.fields[0]], domainMatchUnclear: false };
    }
    let domains = unique(labels.flatMap((label) => majorCategory(label, context.major.fields)));
    if (departmentName(context.department?.name) === "電子工程學系" &&
        (normalize(course?.name) === "計算機組織" || normalize(course?.name) === "資料結構")) {
      domains = [...context.major.fields];
    }
    const unclear = domains.length ? false : labels.some((label) => !majorCategory(label, context.major.fields).length &&
      !/^(?:核心選修|共同選修|系選修|選修|專業選修|選修學院共構課程|院共構課程)$/.test(label));
    return { domains, domainMatchUnclear: !labels.length || unclear };
  }

  function majorCourseId(course) {
    const code = normalize(course?.code || course?.callId || course?.courseCode).toUpperCase();
    return code ? "code:" + code : "name:" + normalize(course?.name);
  }

  function majorCreditRow(base, earned, lower, projected, projectedLower) {
    const missing = base.target != null && lower != null && lower >= base.target ? 0 : gap(base.target, earned);
    const projectedMissing = base.target != null && projectedLower != null && projectedLower >= base.target ? 0 : gap(base.target, projected);
    return {
      ...base, earned, completedLowerBound: lower, projected, projectedLowerBound: projectedLower,
      missing, projectedMissing, status: statusFrom(null, missing, base.key),
    };
  }

  // Use William's ordering: maximize completed fields, then minimize their total shortfall.
  function assignMajorDomains(selection, definition, preferredMap = null) {
    const pending = selection.allocations.filter((item) => !item.selected);
    if (!pending.length) return;
    const preferredFor = (item) => {
      if (!preferredMap) return "";
      const direct = preferredMap.get(item.id);
      if (direct) return direct;
      const normName = normalize(item.course?.name);
      return normName ? (preferredMap.get("name:" + normName) || "") : "";
    };
    const orderedDomainsFor = (item) => {
      const pref = preferredFor(item);
      if (!pref || !item.domains.includes(pref)) return item.domains;
      return [pref, ...item.domains.filter((field) => field !== pref)];
    };
    const totals = new Map(definition.fields.map((field) => [field,
      (selection.records.get(field) || []).reduce((sum, item) => sum + item.credits, 0),
    ]));
    const change = (field, credits) => totals.set(field, totals.get(field) + credits);
    const score = () => {
      const top = [...totals.values()].sort((a, b) => b - a).slice(0, definition.minimumFields);
      if (definition.combinedCredits) {
        const activeCount = top.filter((v) => Number(v.toFixed(6)) > 0).length;
        const sumCredits = Number(top.reduce((sum, v) => sum + v, 0).toFixed(6));
        const met = activeCount >= definition.minimumFields && sumCredits >= definition.combinedCredits;
        return (met ? 10000 : 0) + activeCount * 100 + Math.min(definition.combinedCredits, sumCredits);
      }
      return top.reduce((sum, value) => {
        const credits = Number(value.toFixed(6));
        return sum + (credits >= definition.perField ? 10000 : credits);
      }, 0);
    };
    const options = pending.reduce((total, item) => total * item.domains.length, 1);
    let best = [];
    if (options <= 200000) {
      const current = [];
      let bestScore = -1;
      let bestPrefMatches = -1;
      const search = (index, prefMatches) => {
        if (index === pending.length) {
          const value = score();
          if (value > bestScore || (value === bestScore && prefMatches > bestPrefMatches)) {
            bestScore = value;
            bestPrefMatches = prefMatches;
            best = [...current];
          }
          return;
        }
        const item = pending[index];
        const pref = preferredFor(item);
        for (const field of orderedDomainsFor(item)) {
          current[index] = field;
          change(field, item.credits);
          search(index + 1, prefMatches + Number(Boolean(pref && field === pref)));
          change(field, -item.credits);
        }
      };
      search(0, 0);
    } else {
      const ordered = pending.map((item, index) => ({ item, index }))
        .sort((a, b) => a.item.domains.length - b.item.domains.length || b.item.credits - a.item.credits);
      const greedyScore = () => {
        const sorted = [...totals.values()].sort((a, b) => b - a);
        const top = sorted.slice(0, definition.minimumFields);
        const primary = definition.combinedCredits
          ? ((top.filter((v) => Number(v.toFixed(6)) > 0).length >= definition.minimumFields &&
              top.reduce((s, v) => s + v, 0) >= definition.combinedCredits ? 10000 : 0) +
              top.filter((v) => v > 0).length * 100 + Math.min(definition.combinedCredits, top.reduce((s, v) => s + v, 0)))
          : top.reduce((sum, value) => {
              const credits = Number(value.toFixed(6));
              return sum + (credits >= definition.perField ? 10000 : credits);
            }, 0);
        const secondary = sorted.slice(definition.minimumFields).reduce((sum, value, idx) =>
          sum + Math.min(definition.perField || definition.combinedCredits || 30, Number(value.toFixed(6))) * Math.pow(0.01, idx), 0);
        return primary * 100 + secondary;
      };
      best = Array(pending.length);
      for (const { item, index } of ordered) {
        const field = orderedDomainsFor(item).reduce((selected, candidate) => {
          if (!selected) return candidate;
          change(selected, item.credits);
          const previous = greedyScore();
          change(selected, -item.credits);
          change(candidate, item.credits);
          const next = greedyScore();
          change(candidate, -item.credits);
          return next > previous ? candidate : selected;
        }, "");
        change(field, item.credits);
        best[index] = field;
      }
    }
    pending.forEach((item, index) => {
      item.selected = best[index];
      item.automatic = true;
      const assigned = selection.records.get(item.selected) || [];
      assigned.push(item);
      selection.records.set(item.selected, assigned);
    });
  }

  function majorProgress(context, history, candidates = []) {
    const definition = context.major;
    if (!definition) return null;
    const scopeMatches = history?.scope === definition.scope;
    const entries = scopeMatches ? array(history.entries) : [];
    const knownRows = scopeMatches && history.complete === true;
    const state = { records: new Map(), incomplete: new Set(), allocations: [] };
    const projectedState = { records: new Map(), incomplete: new Set(), allocations: [] };
    const nameToCodeIds = new Map();
    const registerCodeId = (course) => {
      const id = majorCourseId(course);
      const name = normalize(course?.name);
      if (name && id.startsWith("code:")) {
        if (!nameToCodeIds.has(name)) nameToCodeIds.set(name, []);
        const list = nameToCodeIds.get(name);
        if (!list.includes(id)) list.push(id);
      }
    };
    entries.forEach((entry) => registerCodeId(entry.course));
    candidates.forEach((item) => registerCodeId(item.course));
    array(context.profile.completedCourses).forEach(registerCodeId);
    const lookupAllocation = (course, id, entry) => {
      const allocationsMap = context.profile.domainAllocations;
      if (allocationsMap) {
        if (allocationsMap[id] != null) return allocationsMap[id];
        const normName = normalize(course?.name);
        if (normName && allocationsMap["name:" + normName] != null) return allocationsMap["name:" + normName];
        if (id.startsWith("name:") && normName) {
          for (const codeId of nameToCodeIds.get(normName) || []) {
            if (allocationsMap[codeId] != null) return allocationsMap[codeId];
          }
        }
      }
      return entry.domainAllocation;
    };
    const unclearMap = new Map();
    const add = (selection, entry, ignoreManual = false) => {
      const valid = array(entry.domains).filter((name) => definition.fields.includes(name));
      const course = entry.course;
      const id = majorCourseId(course);
      const normName = normalize(course?.name);
      if (entry.domainMatchUnclear || !valid.length) {
        if (entry.domainMatchUnclear) {
          definition.fields.forEach((name) => selection.incomplete.add(name));
          const code = normalize(course?.code || course?.callId || course?.courseCode).toUpperCase();
          const name = text(course?.name);
          const term = text(course?.term || course?.courseTerm || transcriptTerm(course || {}));
          const key = `${id}|${term}`;
          if (!unclearMap.has(key)) unclearMap.set(key, { name, code, term, credits: entry.credits });
        }
        return;
      }
      const explicit = ignoreManual ? undefined : lookupAllocation(course, id, entry);
      const domain = valid.length === 1 ? valid[0] : valid.includes(explicit) ? explicit : "";
      if (valid.length > 1 && (definition.autoAllocation || !domain)) {
        const alreadyAlloc = selection.allocations.some((other) =>
          other.id === id || (!course?.repeatable && normName && normalize(other.course?.name) === normName));
        if (!alreadyAlloc) {
          selection.allocations.push({ id, course, credits: entry.credits, domains: valid, selected: domain,
            source: entry.sources?.[0] || definition.sources[0] || "",
            ...(entry.planned ? { planned: true } : {}) });
        }
      }
      if (!domain) {
        if (!definition.autoAllocation) valid.forEach((name) => selection.incomplete.add(name));
        return;
      }
      if (!selection.records.has(domain)) selection.records.set(domain, []);
      selection.records.get(domain).push(entry);
    };
    const seenEntryIds = new Set();
    const seenEntryNames = new Set();
    for (const entry of entries) {
      const id = majorCourseId(entry.course);
      seenEntryIds.add(id);
      const normName = normalize(entry.course?.name);
      if (normName && !entry.course?.repeatable) seenEntryNames.add(normName);
    }
    const candidateEntries = [];
    for (const item of candidates) {
      if (item.category !== "elective" || (!item.ownElective && !item.records.every(countsAsOwnElective))) continue;
      const candId = majorCourseId(item.course);
      const candName = normalize(item.course?.name);
      if (seenEntryIds.has(candId) || (!item.course?.repeatable && candName && seenEntryNames.has(candName))) continue;
      seenEntryIds.add(candId);
      if (candName && !item.course?.repeatable) seenEntryNames.add(candName);
      const entryCredits = item.aiMajorCredits > 0 ? item.aiMajorCredits : item.credits;
      candidateEntries.push({
        course: item.course,
        credits: entryCredits,
        planned: true,
        ...majorCourseEvidence(context, item.records, true, item.aiMajorCredits > 0, item.course),
      });
    }
    entries.forEach((entry) => { add(state, entry); add(projectedState, entry); });
    candidateEntries.forEach((entry) => add(projectedState, entry));
    const preferredMap = new Map();
    if (definition.autoAllocation) {
      assignMajorDomains(state, definition);
      for (const alloc of state.allocations) {
        if (!alloc.selected) continue;
        preferredMap.set(alloc.id, alloc.selected);
        const normName = normalize(alloc.course?.name);
        if (normName && !preferredMap.has("name:" + normName)) preferredMap.set("name:" + normName, alloc.selected);
      }
      assignMajorDomains(projectedState, definition, preferredMap);
    }
    for (const alloc of projectedState.allocations) {
      const normName = normalize(alloc.course?.name);
      const actualSelected = preferredMap.get(alloc.id) ??
        (normName ? preferredMap.get("name:" + normName) : undefined) ?? null;
      alloc.actualSelected = actualSelected;
      alloc.reallocated = Boolean(actualSelected && alloc.selected && actualSelected !== alloc.selected);
    }
    const conditions = (field, selection) => knownRows && definition.covered.has(field) && !selection.incomplete.has(field);
    const creditsIn = (field, selection) => {
      const assigned = selection.records.get(field) || [];
      const credits = Number(assigned.reduce((sum, entry) => sum + entry.credits, 0).toFixed(6));
      return credits > 0 || conditions(field, selection) ? credits : null;
    };
    const toCourseDetail = (entry) => {
      const course = entry.course || {};
      const validDomains = array(entry.domains).filter((name) => definition.fields.includes(name));
      return {
        id: entry.id || majorCourseId(course),
        code: normalize(course.code || course.callId || course.courseCode).toUpperCase(),
        name: text(course.name),
        term: text(course.term || course.courseTerm || transcriptTerm(course)),
        credits: entry.credits,
        crossDomain: validDomains.length > 1,
        automatic: Boolean(entry.automatic),
        inProgress: Boolean(course.inProgress),
        planned: Boolean(entry.planned),
      };
    };
    const domains = definition.fields.map((field) => {
      const lower = creditsIn(field, state);
      const projectedLower = creditsIn(field, projectedState);
      return majorCreditRow({
        key: "major-" + field, label: field, target: definition.perField ?? null, unit: "學分",
        source: definition.sources[0] || "", description: definition.description,
        coverage: definition.covered.has(field) ? "source_backed" : "missing",
        courseCount: (state.records.get(field) || []).length,
        projectedCourseCount: (projectedState.records.get(field) || []).length,
        courses: (state.records.get(field) || []).map(toCourseDetail),
        projectedCourses: (projectedState.records.get(field) || []).map(toCourseDetail),
      }, conditions(field, state) ? lower : null, lower, conditions(field, projectedState) ? projectedLower : null, projectedLower);
    });
    let gate = null;
    const complete = (selection, fields) => fields.every((name) => conditions(name, selection));
    if (definition.minimumFields) {
      if (definition.combinedCredits) {
        const topStats = (selection) => {
          const per = definition.fields.map((field) => ({ field, credits: creditsIn(field, selection) || 0 }))
            .sort((a, b) => b.credits - a.credits);
          const top = per.slice(0, definition.minimumFields);
          const active = top.filter((x) => x.credits > 0).length;
          const sum = Number(top.reduce((acc, x) => acc + x.credits, 0).toFixed(6));
          return { top, active, sum, met: active >= definition.minimumFields && sum >= definition.combinedCredits };
        };
        const curStats = topStats(state);
        const projStats = topStats(projectedState);
        const isKnown = complete(state, definition.fields);
        const isProjKnown = complete(projectedState, definition.fields);
        const earnedVal = curStats.active >= definition.minimumFields
          ? curStats.sum
          : (curStats.sum > 0 ? Math.min(curStats.sum, definition.combinedCredits - 0.1) : 0);
        const projVal = projStats.active >= definition.minimumFields
          ? projStats.sum
          : (projStats.sum > 0 ? Math.min(projStats.sum, definition.combinedCredits - 0.1) : 0);
        gate = majorCreditRow({
          key: "major_field_distribution",
          label: `專業選修（${definition.minimumFields}領域合計）`,
          target: definition.combinedCredits,
          unit: "學分",
          source: definition.sources[0] || "",
          description: definition.description,
          activeFields: curStats.active,
          projectedActiveFields: projStats.active,
          minimumFields: definition.minimumFields,
        }, isKnown ? (curStats.active >= definition.minimumFields ? curStats.sum : 0) : null,
        knownRows || earnedVal ? earnedVal : null,
        isProjKnown ? (projStats.active >= definition.minimumFields ? projStats.sum : 0) : null,
        knownRows || projVal ? projVal : null);
        if (isKnown && curStats.active < definition.minimumFields && curStats.sum >= definition.combinedCredits) {
          gate.missing = 1;
          gate.status = "missing";
        }
        if (isProjKnown && projStats.active < definition.minimumFields && projStats.sum >= definition.combinedCredits) {
          gate.projectedMissing = 1;
        }
      } else {
        const qualifying = (selection) => definition.fields.filter((field) => {
          const amount = creditsIn(field, selection);
          return definition.perField ? amount >= definition.perField : amount > 0;
        }).length;
        const earned = qualifying(state);
        const projected = qualifying(projectedState);
        gate = majorCreditRow({
          key: "major_field_distribution", label: "專業選修符合領域", target: definition.minimumFields, unit: "領域",
          source: definition.sources[0] || "", description: definition.description,
        }, complete(state, definition.fields) ? earned : null, knownRows || earned ? earned : null,
        complete(projectedState, definition.fields) ? projected : null, knownRows || projected ? projected : null);
      }
      if (definition.autoAllocation) {
        gate.recommendedFields = [...domains].sort((a, b) =>
          (b.projected ?? b.projectedLowerBound ?? 0) - (a.projected ?? a.projectedLowerBound ?? 0))
          .slice(0, definition.minimumFields).map((item) => item.label);
        const isManual = (item) => Boolean(item.selected) && !item.automatic;
        gate.hasManualAllocations = state.allocations.some(isManual) || projectedState.allocations.some(isManual);
        if (!gate.hasManualAllocations) {
          gate.autoMetCount = definition.combinedCredits ? (gate.status === "met" ? definition.minimumFields : 0) : gate.earned;
          gate.autoProjectedMetCount = definition.combinedCredits ? (gate.projectedMissing === 0 ? definition.minimumFields : 0) : gate.projected;
        } else {
          const autoState = { records: new Map(), incomplete: new Set(), allocations: [] };
          const autoProjectedState = { records: new Map(), incomplete: new Set(), allocations: [] };
          entries.forEach((entry) => { add(autoState, entry, true); add(autoProjectedState, entry, true); });
          candidateEntries.forEach((entry) => add(autoProjectedState, entry, true));
          assignMajorDomains(autoState, definition);
          assignMajorDomains(autoProjectedState, definition);
          const countAuto = (selection) => definition.combinedCredits
            ? (definition.fields.map((f) => creditsIn(f, selection) || 0).filter((v) => v > 0).length >= definition.minimumFields &&
               definition.fields.map((f) => creditsIn(f, selection) || 0).sort((a, b) => b - a).slice(0, definition.minimumFields)
                 .reduce((s, v) => s + v, 0) >= definition.combinedCredits ? definition.minimumFields : 0)
            : definition.fields.filter((f) => { const a = creditsIn(f, selection); return definition.perField ? a >= definition.perField : a > 0; }).length;
          gate.autoMetCount = countAuto(autoState);
          gate.autoProjectedMetCount = countAuto(autoProjectedState);
        }
      }
    }
    if (definition.trackRule) {
      const track = definition.trackRule;
      const eligible = (selection) => track.fields.flatMap((field) => selection.records.get(field) || []);
      const lowerBound = eligible(state).length;
      const projectedLowerBound = eligible(projectedState).length;
      gate = majorCreditRow({
        key: "major_track_course_count", label: "組別指定領域選修門數", target: 5, unit: "門",
        source: definition.sources[0] || "", description: definition.description,
      }, complete(state, track.fields) ? lowerBound : null, lowerBound || knownRows ? lowerBound : null,
      complete(projectedState, track.fields) ? projectedLowerBound : null, projectedLowerBound || knownRows ? projectedLowerBound : null);
      const hasNamedCourse = (selection) => eligible(selection).some(({ course }) => normalize(course?.name) === normalize(track.courseName));
      gate.requiredCourse = track.courseName;
      gate.requiredCourseStatus = hasNamedCourse(state) ? "met" :
        track.namedCourseCovered && complete(state, track.fields) ? "missing" : "unknown";
      gate.requiredCourseProjected = hasNamedCourse(projectedState);
    }
    return {
      scope: definition.scope, entries, complete: knownRows, domains, gate,
      allocations: state.allocations, projectedAllocations: projectedState.allocations,
      unclearCourses: [...unclearMap.values()],
      description: definition.description, sources: definition.sources,
      trackRequired: definition.trackRequired === true && !definition.trackRule,
    };
  }

  function alreadyCompleted(candidate, record, profile, repeatableHint = false) {
    const code = normalize(candidate.code || candidate.callId || candidate.courseCode || record?.code).toUpperCase();
    const name = normalize(record?.name || candidate.name);
    const provider = departmentName(candidate.departmentName || record?.providerName);
    const departmentId = candidate.departmentId ?? record?.departmentId;
    const candCredits = numeric(candidate.credits ?? record?.credits);
    return array(profile.completedCourses).some((other) => {
      const repeatable = Boolean(other.repeatable || repeatableHint);
      const otherCode = normalize(other.code).toUpperCase();
      if (code && otherCode && code === otherCode) {
        return !repeatable || !candidate.term || candidate.term === other.term;
      }
      if (!name || name !== normalize(other.name)) return false;
      if (repeatable && (!candidate.term || candidate.term !== other.term ||
          (candCredits != null && numeric(other.credits) != null && candCredits !== numeric(other.credits)))) return false;
      if (departmentId != null && other.departmentId != null) return String(departmentId) === String(other.departmentId);
      const otherProvider = departmentName(other.departmentName);
      if (provider && otherProvider) return provider === otherProvider;
      const otherCategory = other.category;
      const category = record && (isGeneral(record) ? record.category : departmentBucket(record, { profile }));
      return Boolean(category && category === otherCategory);
    });
  }

  function buildCatalogIndex(rules) {
    const byName = new Map();
    const byCode = new Map();
    for (const record of array(rules?.courses)) {
      const name = normalize(record.name);
      const code = normalize(record.code).toUpperCase();
      if (name) {
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(record);
      }
      if (code) {
        if (!byCode.has(code)) byCode.set(code, []);
        byCode.get(code).push(record);
      }
    }
    return { byName, byCode };
  }

  function resolveHonorsCandidate(course, context, catalogIdx) {
    if (!course) return null;
    const row = transcriptIdentity(course);
    const credits = numeric(course.credits) ?? 0;
    const match = honorsTranscript(row, credits, catalogIdx, context);
    if (!match || !match.category) return null;
    if (["english", "multi_substitution", "core_any"].includes(match.category) && !context.general) return null;
    return match;
  }

  function collectCredits(context, candidates, rules, term) {
    const actual = Object.fromEntries(BASELINE_KEYS.map((key) => [key, completedValue(context.profile.completed, key)]));
    const projected = { ...actual };
    const actualLower = Object.fromEntries(BASELINE_KEYS.map((key) => [key, actual[key] ?? completedValue(context.profile.completedLowerBounds, key)]));
    const projectedLower = { ...actualLower };
    const recognized = new Set();
    const usable = [];
    const catalogIdx = buildCatalogIndex(rules);
    for (const course of array(candidates)) {
      if (!courseMatchesTerm(course, term)) continue;
      const records = exactCandidateRecords(rules, course, context, term);
      let record = records[0] || lookupPlannedRequiredAlias(course, context);
      const honorsMatch = !record ? resolveHonorsCandidate(course, context, catalogIdx) : null;
      if (!record && honorsMatch) record = honorsMatch.record;
      const isRepeatable = Boolean(honorsMatch?.repeatable);
      if (!record || alreadyCompleted(course, record, context.profile, isRepeatable)) continue;
      const credits = numeric(course.credits) ?? numeric(record.credits);
      if (!honorsMatch && (credits === null || (numeric(record.credits) !== null && credits !== numeric(record.credits)))) continue;
      if (credits === null) continue;
      const category = honorsMatch
        ? honorsMatch.category
        : isGeneral(record) ? record.category : departmentBucket(record, context);
      if (!category || (!honorsMatch && isGeneral(record) && !context.general) ||
          (category === "elective" && NON_GRADUATION_ELECTIVE.test(normalize(record.name)))) continue;
      if (honorsMatch && category === "free" && !(context.creditCaps?.free > 0)) continue;
      const termPart = isRepeatable ? text(course.term || course.courseTerm || term) : "";
      const key = [normalize(record.name), category, record.departmentId || "", termPart].join("|");
      if (recognized.has(key)) continue;
      recognized.add(key);
      if (honorsMatch) {
        usable.push({
          course, record, records: honorsMatch.records, credits, category,
          aiMajorElective: false, csieUpperElective: false,
          ownElective: false, external: Boolean(honorsMatch.external),
          honorsAdvanced: Boolean(honorsMatch.honorsAdvanced),
          honorsRecognized: Boolean(honorsMatch.honorsRecognized),
          noFreeOverflow: Boolean(honorsMatch.noFreeOverflow),
        });
        continue;
      }
      const matched = records.length ? records : [record];
      const aiMajorElective = category === "elective" && matched.some((r) => r.aiMajorElective);
      const csieUpperElective = category === "elective" && matched.some((r) => r.csieUpperElective);
      usable.push({ course, record, records: matched, credits, category, aiMajorElective, csieUpperElective,
        ownElective: category === "elective" && (csieUpperElective || matched.every((r) => countsAsOwnElective(r, context))),
        external: category === "elective" && !csieUpperElective && matched.every((r) => externalElective(r, context)),
      });
    }
    const limits = semesterLimits(context.general, usable);
    const add = (category, credits, options) => {
      const { applied } = allocateCredits(context, projected, category, credits, { ...options, projected: true });
      for (const [key, delta] of Object.entries(applied)) {
        if (delta === 0) continue;
        if (projected[key] != null) {
          projected[key] += delta;
          projectedLower[key] = projected[key];
        } else if (!context.creditCaps && !(key === "elective" && options?.external) && !(key === "external_elective" && options?.external)) {
          projectedLower[key] = (projectedLower[key] ?? 0) + delta;
        }
      }
    };
    // Manual credit totals may be incomplete. Keep known lower bounds for those fields.
    const accepted = usable.filter((item) => !limits.blocked.has(item.category));
    let aiMajorUsed = array(context.profile.completedCourses).reduce((sum, c) => sum + (numeric(c.aiMajorCredits) || 0), 0);
    let csieUpperUsed = array(context.profile.completedCourses).reduce((sum, c) => sum + (numeric(c.csieUpperCredits) || 0), 0);
    if (context.aiCsieElectiveMax > 0 && actual.department_elective != null) {
      actual.csie_upper_elective = csieUpperUsed;
      actualLower.csie_upper_elective = csieUpperUsed;
      projected.csie_upper_elective = csieUpperUsed;
      projectedLower.csie_upper_elective = csieUpperUsed;
    }
    for (const item of accepted) {
      if (item.aiMajorElective && context.aiMajorElectiveMax > 0) {
        const room = Math.max(0, Number((context.aiMajorElectiveMax - aiMajorUsed).toFixed(6)));
        const ownPart = Math.min(item.credits, room);
        const extPart = Number((item.credits - ownPart).toFixed(6));
        aiMajorUsed = Number((aiMajorUsed + ownPart).toFixed(6));
        item.aiMajorCredits = ownPart;
        item.ownElective = ownPart > 0;
        item.external = extPart > 0;
        if (ownPart > 0) add(item.category, ownPart, { ...item, ownElective: true, external: false });
        if (extPart > 0) add(item.category, extPart, { ...item, ownElective: false, external: true });
      } else if (item.csieUpperElective && context.aiCsieElectiveMax > 0) {
        const room = Math.max(0, Number((context.aiCsieElectiveMax - csieUpperUsed).toFixed(6)));
        const ownPart = Math.min(item.credits, room);
        const extPart = Number((item.credits - ownPart).toFixed(6));
        csieUpperUsed = Number((csieUpperUsed + ownPart).toFixed(6));
        item.csieUpperCredits = ownPart;
        item.ownElective = ownPart > 0;
        item.external = extPart > 0;
        if (ownPart > 0) add(item.category, ownPart, { ...item, ownElective: true, external: false });
        if (extPart > 0) add(item.category, extPart, { ...item, ownElective: false, external: true });
      } else {
        add(item.category, item.credits, item);
      }
    }
    if (context.aiCsieElectiveMax > 0 && projected.department_elective != null) {
      projected.csie_upper_elective = csieUpperUsed;
      projectedLower.csie_upper_elective = csieUpperUsed;
    }
    const plannedWaivers = applyWaivers(context, accepted.map(({ course, category }) => ({ ...course, category })), context.profile.completedCourses);
    for (const waiver of plannedWaivers) {
      add("multi_computing", waiver.credits, { substitute: true });
    }
    const selectedDomains = (values) => Object.fromEntries([...DOMAIN_KEYS].map((key) => [key, values[key]]));
    return { actual, projected, actualLower, projectedLower, actualDomains: selectedDomains(actual), projectedDomains: selectedDomains(projected), usable, limits };
  }

  function semesterLimits(general, usable) {
    const core = usable.filter(({ category }) => CORE_DOMAINS.includes(category));
    const multi = usable.filter(({ category }) => MULTI_DOMAINS.includes(category));
    const rules = array(general && general.requirements);
    const coreRule = rules.find((rule) => rule.key === "core_semester_limit");
    const multiRule = rules.find((rule) => rule.key === "multi_semester_limit");
    const perDomain = /各選/.test(coreRule?.description || "");
    const coreMax = numeric(coreRule?.credits) ?? (perDomain ? 1 : 2);
    const multiCredits = multi.reduce((total, row) => total + row.credits, 0);
    const multiMax = numeric(multiRule?.credits);
    const blocked = new Set();
    if (coreRule && !perDomain && core.length > coreMax) CORE_DOMAINS.forEach((key) => blocked.add(key));
    if (coreRule && perDomain) CORE_DOMAINS.forEach((key) => {
      if (core.filter(({ category }) => category === key).length > coreMax) blocked.add(key);
    });
    if (multiMax !== null && multiCredits > multiMax) MULTI_DOMAINS.forEach((key) => blocked.add(key));
    return { core, multiCredits, multiMax, coreRule, coreMax, perDomain, blocked };
  }

  function amountForRule(row, values, lowerBound = false) {
    const domains = row.key.startsWith("core") ? CORE_DOMAINS : MULTI_DOMAINS;
    switch (row.key) {
      case "core":
      case "multi": {
        const keys = row.key === "multi" && values.multi_substitution != null ? [...domains, "multi_substitution"] : domains;
        const subtotal = keys.reduce((sum, key) => sum + (values[key] || 0), 0);
        return domains.every((key) => values[key] != null) || (lowerBound && keys.some((key) => values[key] != null)) ? subtotal : null;
      }
      case "core_minimum":
      case "multi_minimum": {
        const count = domains.filter((key) => values[key] > 0).length;
        return domains.every((key) => values[key] != null) || (lowerBound && domains.some((key) => values[key] != null)) ? count : null;
      }
      case "core_arts_credits":
        return values.core_arts_humanities;
      case "core_civic_credits":
        return values.core_civic_social;
      default:
        return values[row.key] ?? null;
    }
  }

  function gap(target, amount) {
    return amount == null || target == null ? null : Number(Math.max(0, target - amount).toFixed(6));
  }

  function numericResults(context, creditState) {
    return requirementRows(context).map((row) => creditProgress(row, creditState));
  }

  function creditProgress(row, creditState) {
    const earned = amountForRule(row, creditState.actual);
    const projected = amountForRule(row, creditState.projected);
    const completedLowerBound = earned ?? amountForRule(row, creditState.actualLower, true);
    const projectedLowerBound = projected ?? amountForRule(row, creditState.projectedLower, true);
    const missing = row.maximum ? 0 : row.target != null && completedLowerBound != null && completedLowerBound >= row.target ? 0 : gap(row.target, earned);
    const projectedMissing = row.maximum ? 0 : row.target != null && projectedLowerBound != null && projectedLowerBound >= row.target ? 0 : gap(row.target, projected);
    if (row.maximum) return { ...row, earned, projected, completedLowerBound, projectedLowerBound, missing, projectedMissing,
      status: earned === null ? "unknown" : "met" };
    return { ...row, earned, projected, completedLowerBound, projectedLowerBound, missing, projectedMissing, status: statusFrom(null, missing, row.key) };
  }

  function generalDomainRows(general, creditState) {
    if (!general) return [];
    const requirements = array(general.requirements);
    return TRANSCRIPT_GE_KEYS.map((key) => {
      const ruleKey = key === "core_arts_humanities" ? "core_arts_credits" : key === "core_civic_social" ? "core_civic_credits" : key;
      const rule = requirements.find((item) => item.key === ruleKey);
      const related = requirements.find((item) => item.key === (CORE_DOMAINS.includes(key) ? "core" : "multi"));
      return creditProgress({
        key, label: DOMAIN_LABELS[key] || rule?.label || (key === "english" ? "英文領域" : "全人領域"),
        target: numeric(rule?.credits), unit: "學分", source: firstSource(rule, related, general),
      }, creditState);
    }).filter((row) => row.key !== "whole_person" || row.target !== null);
  }

  function computeRequiredGroups(context, completedCourses, usableCandidates = []) {
    const dept = departmentName(context.department?.name);
    const yr = Number(context.profile?.entryYear);
    const actualList = array(completedCourses);
    const projList = [...actualList, ...array(usableCandidates).map((u) => u.course || u)];
    const groups = [];
    const evalGroup = (id, label, unit, target, options, matcher, creditCalc = null) => {
      const actualMatched = actualList.filter(matcher);
      const projMatched = projList.filter(matcher);
      const earned = creditCalc ? creditCalc(actualMatched) : actualMatched.length;
      const projected = creditCalc ? creditCalc(projMatched) : projMatched.length;
      const status = earned >= target ? "met" : "missing";
      groups.push({
        id, label, unit, target, earned, projected, status,
        matched: unique(actualMatched.map((c) => c.name)),
        projectedMatched: unique(projMatched.map((c) => c.name)),
        options,
      });
    };
    const sumCredits = (rows) => Number(rows.reduce((s, r) => s + (numeric(r.credits) || 0), 0).toFixed(6));

    if (dept === "生物醫學工程學系" && yr >= 113) {
      const opts = ["學士論文", "企業實習", "海外研習"];
      evalGroup("bme-practice-choice", "實務研究（必選三選一）", "門", 1, opts,
        (c) => opts.some((o) => normalize(c.name) === normalize(o)) && c.category === "required");
    } else if (dept === "工業設計學系") {
      const upOpts = ["工業設計(1)", "跨領域創新設計"];
      const downOpts = ["工業設計(2)", "醫療設計"];
      evalGroup("id-junior-1", "大三上主軸必修（二選一）", "門", 1, upOpts,
        (c) => upOpts.some((o) => normalize(c.name) === normalize(o)) && c.category === "required");
      evalGroup("id-junior-2", "大三下主軸必修（二選一）", "門", 1, downOpts,
        (c) => downOpts.some((o) => normalize(c.name) === normalize(o)) && c.category === "required");
    } else if (dept === "醫學系" || dept === "中醫學系" || dept === "醫學科學學士學位學程") {
      const y6Opts = unique(array(context.program?.requiredCourses)
        .filter((c) => normalize(c.category).includes("大六必選"))
        .map((c) => c.name));
      if (y6Opts.length) {
        const y6Target = dept === "中醫學系" && normalize(context.program?.programName) === "單主修" ? 4 : 16;
        evalGroup("med-y6-elective", `大六必選（13 選滿 ${y6Target} 學分）`, "學分", y6Target, y6Opts,
          (c) => y6Opts.some((o) => normalize(c.name) === normalize(o)) && c.category === "required", sumCredits);
      }
      if (dept === "醫學系" || dept === "醫學科學學士學位學程") {
        evalGroup("med-humanities-base", "醫學人文核心基礎（＊）", "學分", 9, [...MED_HUMANITIES_BASE],
          (c) => MED_HUMANITIES_BASE.has(normalize(c.name)), sumCredits);
        evalGroup("med-humanities-g1", "醫學人文選修群組(一)", "門", 1, [...MED_HUMANITIES_G1],
          (c) => MED_HUMANITIES_G1.has(normalize(c.name)) || normalize(c.name) === normalize("醫學人文選修課程(一)"));
        evalGroup("med-humanities-g2", "醫學人文選修群組(二)", "門", 1, [...MED_HUMANITIES_G2],
          (c) => MED_HUMANITIES_G2.has(normalize(c.name)) || normalize(c.name) === normalize("醫學人文選修課程(二)"));
      } else if (dept === "中醫學系") {
        evalGroup("tcm-med-humanities", "醫學系醫學人文選修課程(一)/(二)（至少 1 門 2 學分）", "學分", 2,
          [...MED_HUMANITIES_G1, ...MED_HUMANITIES_G2],
          (c) => MED_HUMANITIES_G1.has(normalize(c.name)) || MED_HUMANITIES_G2.has(normalize(c.name)) ||
            normalize(c.name) === normalize("醫學人文選修課程(一)") || normalize(c.name) === normalize("醫學人文選修課程(二)"),
          sumCredits);
      }
    } else if (dept === "人工智慧學系" && yr === 115) {
      const opts = ["普通物理學", "有機化學", "普通生物學"];
      evalGroup("ai-115-science", "基礎科學三選一（必選修通過）", "門", 1, opts,
        (c) => opts.some((o) => normalize(c.name) === normalize(o)));
    } else if (dept === "醫務管理學系") {
      const opts = ["人力資源管理", "生產與作業管理", "行銷管理", "財務管理"];
      evalGroup("hm-4c2", "管理核心四選修二（至少 6 學分）", "學分", 6, opts,
        (c) => opts.some((o) => normalize(c.name) === normalize(o)), sumCredits);
    }
    return groups;
  }

  function computeStudyProgramProgress(rules, context, completedCourses, usableCandidates = []) {
    const dept = departmentName(context.department?.name);
    if (dept !== "生物醫學系") return null;
    const allPrograms = array(rules?.studyPrograms).filter((sp) =>
      String(sp.departmentId) === String(context.profile?.departmentId) &&
      String(sp.entryYear) === String(context.profile?.entryYear));
    const gateSpec = allPrograms.find((sp) => sp.creditTreatment?.kind === "choice_gate");
    const tracks = allPrograms.filter((sp) => sp.creditTreatment?.kind !== "choice_gate" && array(sp.courses).length > 0);
    if (!tracks.length) return null;
    const actualList = array(completedCourses);
    const projList = [...actualList, ...array(usableCandidates).map((u) => u.course || u)];
    const toDetail = (c, planned = false) => ({
      name: text(c.name), code: normalize(c.code).toUpperCase(), term: text(c.term || transcriptTerm(c)),
      credits: numeric(c.credits) || 0, inProgress: Boolean(c.inProgress), planned,
    });
    const ownMin = creditRule(context.program, "own_elective_min")?.credits;
    const items = tracks.map((sp) => {
      const catalogNames = new Set(array(sp.courses).map((c) => normalize(c.name)));
      const isBioinfo = sp.programName.includes("全英生資") || sp.programName.includes("全英生物資訊");
      const matchedActual = actualList.filter((c) => catalogNames.has(normalize(c.name)));
      const matchedProj = projList.filter((c) => catalogNames.has(normalize(c.name)));
      const dedupByName = (list) => {
        const seen = new Set();
        return list.filter((c) => {
          const n = normalize(c.name);
          if (seen.has(n)) return false;
          seen.add(n);
          return true;
        });
      };
      const uActual = dedupByName(matchedActual);
      const uProj = dedupByName(matchedProj);
      const earnedCredits = Number(uActual.reduce((s, c) => s + (numeric(c.credits) || 0), 0).toFixed(6));
      const projectedCredits = Number(uProj.reduce((s, c) => s + (numeric(c.credits) || 0), 0).toFixed(6));
      const actualNames = new Set(uActual.map((c) => normalize(c.name)));
      const projNames = new Set(uProj.map((c) => normalize(c.name)));
      const totalCatalogCredits = Number(array(sp.courses).reduce((s, c) => s + (numeric(c.credits) || 0), 0).toFixed(6));
      const targetCredits = isBioinfo ? totalCatalogCredits : null;
      const targetCourses = isBioinfo ? sp.courses.length : null;
      const missingRequiredCourses = isBioinfo
        ? array(sp.courses).map((c) => c.name).filter((n) => !actualNames.has(normalize(n)))
        : [];
      const missingProjectedCourses = isBioinfo
        ? array(sp.courses).map((c) => c.name).filter((n) => !projNames.has(normalize(n)))
        : [];
      let status = "unknown";
      if (isBioinfo) {
        status = missingRequiredCourses.length === 0 && earnedCredits >= targetCredits ? "met" : "missing";
      } else {
        const minElective = ownMin ?? 41;
        const totalOwn = completedValue(context.profile?.completed, "department_elective") ??
          Number(actualList.filter((c) => c.category === "elective").reduce((s, c) => s + (numeric(c.credits) || 0), 0).toFixed(6));
        if (totalOwn >= minElective && earnedCredits >= minElective && uActual.length > 0) status = "met";
        else status = "unknown";
      }
      return {
        key: sp.programName,
        label: sp.programName,
        earnedCredits,
        projectedCredits,
        targetCredits,
        courseCount: uActual.length,
        projectedCourseCount: uProj.length,
        targetCourses,
        status,
        missingRequiredCourses,
        missingProjectedCourses,
        courses: uActual.map((c) => toDetail(c, false)),
        projectedCourses: uProj.map((c) => toDetail(c, !actualNames.has(normalize(c.name)))),
      };
    });
    const metCount = items.filter((it) => it.status === "met").length;
    const projMetCount = items.filter((it) => it.status === "met" ||
      (it.targetCourses != null && it.missingProjectedCourses.length === 0)).length;
    const gateStatus = metCount >= 1 ? "met" : items.every((it) => it.status === "missing") ? "missing" : "unknown";
    return {
      title: "專業學程進度（四選一）",
      description: gateSpec?.recommendation?.eligibility || "畢業前至少完成一個生醫系專業學程。",
      gate: { target: 1, earned: metCount, projected: projMetCount, unit: "學程", status: gateStatus },
      items,
    };
  }

  function computeProgramWarnings(context, completedCourses, usableCandidates = []) {
    const dept = departmentName(context.department?.name);
    const allList = [...array(completedCourses), ...array(usableCandidates).map((u) => u.course || u)];
    const warnings = [];
    if (dept === "化工與材料工程學系" && Number(context.profile?.entryYear) >= 113) {
      const hasThesis = allList.some((c) => /^學士論文/.test(normalize(c.name)));
      const hasResearch = allList.some((c) => /^專題研究/.test(normalize(c.name)) && !/^專題研究\(1\)$/.test(normalize(c.name)) && c.bucket !== "required");
      if (hasThesis && hasResearch) warnings.push("化工系規定「學士論文」與「專題研究」不得同時修讀（注意：大二專題研究(1) 為必修，依簡章僅大三起之學士論文/專題研究互斥）。");
    }
    if (dept === "資訊管理學系") {
      const byTerm = new Map();
      for (const c of allList) {
        const t = text(c.term || c.courseTerm || transcriptTerm(c));
        if (!t) continue;
        if (!byTerm.has(t)) byTerm.set(t, []);
        byTerm.get(t).push(normalize(c.name));
      }
      for (const [t, names] of byTerm.entries()) {
        if (names.some((n) => n.startsWith("畢業專題")) && names.some((n) => n.startsWith("資訊管理專題實作"))) {
          warnings.push(`資管系規定「資訊管理專題實作」不得與「畢業專題」於同一學期（${t}）修習。`);
        }
        if (names.some((n) => n === normalize("企業實習")) && names.some((n) => n === normalize("台塑企業實習"))) {
          warnings.push(`資管系規定「企業實習」不得與「台塑企業實習」於同一學期（${t}）修習。`);
        }
      }
    }
    if (dept === "醫學生物技術暨檢驗學系") {
      const hasIndep = allList.some((c) => /^生技學獨立研究實驗/.test(normalize(c.name)));
      const hasReg = allList.some((c) => /^生技學研究實驗/.test(normalize(c.name)));
      if (hasIndep && hasReg) warnings.push("醫技系規定「生技學獨立研究實驗」不得與「生技學研究實驗」同時修習。");
    }
    if (dept === "醫學系" || dept === "醫學科學學士學位學程") {
      const nonMedAi = array(completedCourses).filter((c) =>
        normalize(c.name) === normalize("人工智慧概論") &&
        c.departmentName && !/醫學系|中醫學系/.test(departmentName(c.departmentName)));
      if (nonMedAi.length) warnings.push(`${dept}規定「人工智慧概論」重修僅限醫學系或中醫系開課，請核對開課系所。`);
    }
    for (const c of array(completedCourses)) {
      if (c.partialCreditShortfall > 0) {
        warnings.push(`「${c.name}」為以少抵多抵免（已抵 ${c.credits}／原必修 ${c.expectedCredits} 學分），依《抵免學分辦法》第 7 條須補足差額 ${c.partialCreditShortfall} 學分，請向系辦確認補修科目。`);
      }
    }
    if (array(completedCourses).some((c) => c.honorsAdvancedOverflow)) {
      warnings.push("跨院榮譽進階課程已達榮譽修課門檻，但因超過他系選修上限，超額學分未計入畢業總學分。");
    }
    const satisfiedRequired = new Set(array(completedCourses).filter((c) => c.category === "required").map((c) => normalize(c.name)));
    const requiredCourseNames = new Set(array(context.program?.requiredCourses)
      .filter((c) => departmentBucket(c, context) === "required")
      .map((c) => normalize(c.name)));
    const missingReqSet = context.profile?.analysis?.missingRequired
      ? new Set(array(context.profile.analysis.missingRequired).map(normalize))
      : null;
    for (const c of array(completedCourses)) {
      const n = normalize(c.name);
      if (c.category === "elective" && c.external === true && n && requiredCourseNames.has(n) && !satisfiedRequired.has(n) &&
          (!missingReqSet || missingReqSet.has(n))) {
        warnings.push(`「${c.name}」為外系開課，依《選課實施辦法》第 5 條目前暫計為他系選修；若符合本系抵修清單或經系辦專案核准，請以系辦採認為準。`);
      }
    }
    return warnings;
  }

  function eeLabProgress(context, completedCourses) {
    const dept = departmentName(context.department?.name);
    if (dept === "電子工程學系") {
      const list = array(completedCourses).filter((c) => c.category === "elective" &&
        (!c.departmentName || departmentName(c.departmentName) === dept));
      const seen = new Set();
      let labCount = 0;
      for (const c of list) {
        const n = normalize(c.name);
        if (!n || seen.has(n)) continue;
        seen.add(n);
        if (/實驗|實作/.test(n)) labCount += 1;
      }
      return { count: labCount, target: 1 };
    }
    if (dept !== "電機工程學系") return null;
    const list = array(completedCourses).filter((c) => c.category === "elective");
    let labCount = 0;
    let specialGroupUsed = false;
    const seen = new Set();
    for (const c of list) {
      const n = normalize(c.name);
      if (seen.has(n)) continue;
      seen.add(n);
      if (n.startsWith("專題研究(") || n.startsWith("嵌入式系統設計與實作")) {
        if (!specialGroupUsed) { labCount += 1; specialGroupUsed = true; }
      } else if (c.name?.includes("+") || array(context.rules?.courses).some((rc) =>
          ownsDepartment(rc, context) && rc.name?.includes("+") && normalize(rc.name.replace(/\+/g, "")) === n)) {
        labCount += 1;
      }
    }
    return { count: labCount, target: 4 };
  }

  function manualRules(context, study, studyProgress = null) {
    const { program, general, profile, department } = context;
    const rows = [];
    const descriptions = new Set();
    const push = (id, label, description, sources, key, automatic) => {
      const wording = normalize(description);
      if (!wording || descriptions.has(wording)) return;
      descriptions.add(wording);
      const confirmation = profile && profile.confirmations && profile.confirmations[id];
      rows.push({ id, key, label, description, source: sources[0] || "", sources,
        status: confirmation === "met" || confirmation === "missing" ? confirmation : automatic || "unknown" });
    };
    array(program && program.rules).forEach((rule, index) => {
      if ((AGGREGATE_KEYS.has(rule.key) && (!rule.threshold ||
          /^(?:external_elective_max|external_elective_course|own_elective_min|own_professional_elective_min|department_elective_minimum|other_department_elective_limit|elective_domain|elective_domain_min_count|elective_domain_min_credits)$/.test(rule.key))) ||
          (rule.key === "general_course_waiver" &&
          context.waivers.some((waiver) => normalize(rule.threshold) === `${waiver.from}→${waiver.to}`))) return;
      if (rule.key === "other" && /語文中心|英文畢業/.test(rule.description || rule.threshold) &&
          program.rules.some((other) => other.key === "english")) return;
      if (rule.key === "major_field_distribution" && context.major && !/實驗/.test(rule.description || "")) return;
      const label = rule.label || (rule.key === "english" ? "英文畢業門檻" : "系所門檻");
      let description = rule.description || rule.threshold;
      let automatic = null;
      if (rule.key === "lab_elective_minimum" && profile.analysis) {
        const eeLab = eeLabProgress(context, profile.completedCourses);
        if (eeLab) {
          automatic = eeLab.count >= eeLab.target ? "met" : "missing";
          description = `${description}（目前已認列 ${eeLab.count}／${eeLab.target} 門）`;
        }
      }
      if (rule.key === "internship_manual_check" && departmentName(department?.name) === "工商管理學系" &&
          Number(profile.entryYear) === 112 && profile.analysis) {
        const names = new Set(array(profile.completedCourses).map((c) => normalize(c.name)));
        if (names.has(normalize("創新創業實務講座")) && names.has(normalize("策略管理"))) {
          automatic = "met";
          description = `${description}（已依修課紀錄確認完成替代科目）`;
        }
      }
      if (rule.key === "physical_education" && profile.analysis) {
        const peSlots = new Set();
        for (const course of array(profile.completedCourses)) {
          const cname = normalize(course.name);
          if (!/^體育(?:大[一二三四1-4]|\(|[-:–－]|$)/.test(cname) || numeric(course.credits) !== 0) continue;
          const explicit = /^體育大([一二12])\(([12])\)/.exec(cname);
          if (explicit) {
            const yr = explicit[1] === "一" || explicit[1] === "1" ? "1" : "2";
            peSlots.add(`${yr}-${explicit[2]}`);
          } else {
            peSlots.add(course.term || course.code || cname);
          }
        }
        if (peSlots.size >= 4) {
          automatic = "met";
          description = `${description}（已依修課紀錄確認完成 ${peSlots.size} 學期）`;
        } else {
          automatic = "missing";
          description = `${description}（目前已修 ${peSlots.size}／4 學期）`;
        }
      } else if (rule.key === "deep_cultivation" && profile.analysis) {
        const hasDeep = array(profile.completedCourses).some((course) => /^深耕學園/.test(normalize(course.name)));
        if (hasDeep) {
          automatic = "met";
          description = `${description}（已依修課紀錄確認完成）`;
        }
      }
      push(`program-${rule.key}-${index}`, label, description, mergeSources(rule, program), rule.key, automatic);
    });
    array(general && general.requirements).forEach((rule, index) => {
      const key = rule.key;
      if (GENERAL_KEYS.has(key) || /_semester_limit$|^honors_|^cross_domain_first_year$|^core_minimum$|^multi_minimum$/.test(key)) return;
      const name = departmentName(department?.name);
      if (key === "computing_required_health" && !HEALTH.has(name)) return;
      if (key === "computing_required_medical" && !MEDICAL.has(name)) return;
      let description = rule.description || rule.threshold;
      if (key === "computing_required_ai") {
        const course = department?.college === "管理學院" ? "人工智慧語言與產業應用" :
          department?.college === "智慧運算學院" ? "AI程式語言" : "";
        if (course) description = `確認「${course}」已依校方規定抵免「人工智慧概論」1 學分。`;
        else description = "確認已修「人工智慧概論」1 學分。";
      }
      const courseName = { computing_required_ai: AI, computing_required_health: PROGRAMMING_HEALTH,
        computing_required_medical: PROGRAMMING_MEDICAL }[key];
      const earned = courseName && array(profile.completedCourses).some((course) =>
        normalize(course.waivedCourse) === courseName ||
        ((course.category === "computing_required" || course.category === "multi_computing") && normalize(course.name) === courseName));
      push(`general-${key}-${index}`, rule.label || key, description, mergeSources(rule, general), key, earned ? "met" : null);
    });
    for (const item of study) {
      if (item.creditTreatment?.kind !== "choice_gate" || !item.recommendation?.eligibility) continue;
      const autoStudy = item.name === "生醫系專業學程" && studyProgress?.gate?.status === "met" ? "met" : null;
      push(`study-${item.name}`, `${item.name}畢業門檻`, item.recommendation.eligibility, item.sources, "study_program", autoStudy);
    }
    return rows;
  }

  function recommendationLabels(numericRows, projected) {
    const missing = new Map(numericRows.map((row) => [row.key, row.projectedMissing]));
    const labels = new Map();
    const add = (key, label, priority, gapKey) => {
      if (!labels.has(key)) labels.set(key, { label, priority, gapKey });
    };
    const coreGaps = ["core_arts_credits", "core_civic_credits"];
    CORE_DOMAINS.forEach((key, position) => {
      const gapKey = coreGaps[position];
      if (missing.get(gapKey) > 0) add(key, DOMAIN_LABELS[key], 0, gapKey);
      if (missing.get("core_minimum") > 0 && projected[key] === 0) add(key, DOMAIN_LABELS[key], 1, "core_minimum");
      if (missing.get("core") > 0 && (!missing.has(gapKey) || missing.get(gapKey) > 0)) add(key, DOMAIN_LABELS[key], 2, "core");
    });
    if (missing.get("multi_minimum") > 0) MULTI_DOMAINS.filter((key) => projected[key] === 0)
      .forEach((key) => add(key, DOMAIN_LABELS[key], 1, "multi_minimum"));
    if (missing.get("multi") > 0) MULTI_DOMAINS.forEach((key) => add(key, DOMAIN_LABELS[key], 2, "multi"));
    ["whole_person", "english", "required", "elective"].filter((key) => missing.get(key) > 0).forEach((key) =>
      add(key, numericRows.find((item) => item.key === key).label, key === "required" ? 1 : 3, key),
    );
    if (missing.get("department_elective") > 0) {
      labels.set("elective", { label: "系內選修最低學分", priority: 3, gapKey: "department_elective", ownOnly: true });
    }
    return labels;
  }

  function gapFit(credits, missing) {
    if (missing == null || credits == null) return null;
    const distance = Number(Math.abs(credits - missing).toFixed(6));
    return { distance, meets: credits >= missing || distance === 0, exact: distance === 0 };
  }

  function compareFit(a, b) {
    return (a?.distance ?? Infinity) - (b?.distance ?? Infinity) || Number(Boolean(b?.meets)) - Number(Boolean(a?.meets));
  }

  function candidateCreditRules(category) {
    if (category === "core_any") return ["core", "core_arts_credits", "core_civic_credits", "core_minimum"];
    if (category === "multi_substitution") return ["multi"];
    if (category === CORE_DOMAINS[0]) return ["core_arts_credits", "core", "core_minimum"];
    if (category === CORE_DOMAINS[1]) return ["core_civic_credits", "core", "core_minimum"];
    if (MULTI_DOMAINS.includes(category)) return ["multi", "multi_minimum"];
    return [category];
  }

  function majorAssessment(context, progress, course, records, projected = false, aiMajor = false) {
    if (!progress || !records.length || (!aiMajor && !records.every(countsAsOwnElective))) return null;
    const evidence = majorCourseEvidence(context, records, true, aiMajor, course);
    if (!evidence.domains?.length && !evidence.domainMatchUnclear) return null;
    const id = majorCourseId(course);
    const normName = normalize(course?.name);
    const nameKey = normName ? "name:" + normName : "";
    const assigned = context.profile.domainAllocations?.[id] ?? (nameKey ? context.profile.domainAllocations?.[nameKey] : undefined);
    let field = evidence.domains?.length === 1 ? evidence.domains[0] :
      evidence.domains?.includes(assigned) ? assigned : "";
    if (!field && evidence.domains?.length > 1 && context.major?.autoAllocation) {
      const existingAlloc = [...array(progress.projectedAllocations), ...array(progress.allocations)].find((alloc) =>
        alloc.selected && evidence.domains.includes(alloc.selected) &&
        (alloc.id === id || (normName && normalize(alloc.course?.name) === normName)));
      if (existingAlloc) {
        field = existingAlloc.selected;
      } else {
        const recFields = array(progress.gate?.recommendedFields);
        const candidates = array(progress.domains).filter((row) => evidence.domains.includes(row.label));
        candidates.sort((a, b) => {
          const aRec = recFields.includes(a.label) ? 1 : 0;
          const bRec = recFields.includes(b.label) ? 1 : 0;
          if (bRec !== aRec) return bRec - aRec;
          const aMiss = (projected ? a.projectedMissing : a.missing) ?? 0;
          const bMiss = (projected ? b.projectedMissing : b.missing) ?? 0;
          if (Number(bMiss > 0) !== Number(aMiss > 0)) return Number(bMiss > 0) - Number(aMiss > 0);
          return ((b.projected ?? b.projectedLowerBound ?? 0) - (a.projected ?? a.projectedLowerBound ?? 0)) ||
            (recFields.indexOf(a.label) - recFields.indexOf(b.label));
        });
        field = candidates[0]?.label || "";
      }
    }
    const domain = progress.domains.find((row) => row.label === field);
    const { gate } = progress;
    const amountMissing = (row) => projected ? row?.projectedMissing : row?.missing;
    const assessment = (row, contribution, status = row.status, missing = row.missing) => ({
      key: row.key, label: row.label, missing, projectedMissing: row.projectedMissing, status, unit: row.unit,
      wouldApply: contribution > 0, contribution, specialization: true,
    });
    const unknown = () => ({
      key: gate?.key || "major_field_distribution", label: gate?.label || "專業選修領域",
      status: "unknown", wouldApply: false, specialization: true,
    });
    if (!gate) return unknown();
    const track = context.major.trackRule;
    const inTrack = track?.fields.includes(field);
    if (track && inTrack && !evidence.domainMatchUnclear && normalize(course.name) === normalize(track.courseName) &&
        gate.requiredCourseStatus === "missing" && !gate.requiredCourseProjected) {
      return assessment({ key: "major_track_required_course", label: `${track.courseName}（組別指定）`,
        unit: "門", projectedMissing: 1 }, 1, "missing", 1);
    }
    if (amountMissing(gate) === 0 || gate.projectedMissing === 0) return null;
    if (!domain || evidence.domainMatchUnclear || amountMissing(gate) == null) return unknown();
    if (track) return inTrack ? assessment(gate, 1) : null;
    if (gate.recommendedFields && !gate.recommendedFields.includes(field)) return null;
    if (domain.target != null) return amountMissing(domain) > 0 ? assessment(domain, numeric(course.credits)) : null;
    const domainCredits = projected ? domain.projected : domain.earned;
    return domainCredits === 0 ? assessment(gate, 1) : null;
  }

  function assessCandidate(rules, profile, candidate, term, evaluation) {
    const context = graduationContext(rules, profile);
    const normalizedTerm = normalize(term || transcriptTerm(candidate || {})).replace("/", "-");
    const credits = numeric(candidate?.credits);
    const result = {
      status: "unknown", category: null, credits, assessments: [], fit: null,
      reason: "課程的學期、學分或採認類別需確認。",
    };
    if (!candidate || !courseMatchesTerm(candidate, normalizedTerm)) return result;
    const records = exactCandidateRecords(rules, candidate, context, normalizedTerm);
    let record = records[0] || lookupPlannedRequiredAlias(candidate, context);
    const honorsMatch = !record ? resolveHonorsCandidate(candidate, context, buildCatalogIndex(rules)) : null;
    if (!record && honorsMatch) record = honorsMatch.record;
    if (!record) {
      if (alreadyCompleted(candidate, null, context.profile)) return { ...result, status: "completed", reason: "成績單已有此科目。" };
      return result;
    }
    const earned = credits ?? numeric(record.credits);
    const category = honorsMatch ? honorsMatch.category : (isGeneral(record) ? record.category : departmentBucket(record, context));
    Object.assign(result, { category: category || null, credits: earned });
    if (alreadyCompleted(candidate, record, context.profile, Boolean(honorsMatch?.repeatable))) return { ...result, status: "completed", reason: "成績單已有此科目。" };
    if (!category || (!honorsMatch && isGeneral(record) && !context.general) || earned === null ||
        (!honorsMatch && numeric(record.credits) !== null && earned !== numeric(record.credits))) return result;
    if (REQUIRED_COMPUTING.has(normalize(record.name)) || earned <= 0 ||
        (category === "elective" && NON_GRADUATION_ELECTIVE.test(normalize(record.name)))) {
      return { ...result, status: "not_applicable", reason: "此課請依獨立修課門檻確認。" };
    }
    if (honorsMatch && category === "free" && !(context.creditCaps?.free > 0)) {
      return { ...result, status: "not_applicable", reason: "此課屬榮譽其他選修，目前學制無自由學分空間。" };
    }
    const current = evaluation || evaluate(rules, profile, [], normalizedTerm);
    const exceedsTermLimit = !honorsMatch && isGeneral(record) && !canAddCourse(current.limits, category, earned);
    const isAiMajor = !honorsMatch && category === "elective" && records.some((r) => r.aiMajorElective) && context.aiMajorElectiveMax > 0;
    const aiMajorUsed = isAiMajor
      ? array(context.profile.completedCourses).reduce((sum, c) => sum + (numeric(c.aiMajorCredits) || 0), 0) +
        array(current.usableCandidates).reduce((sum, c) => sum + (numeric(c.aiMajorCredits) || 0), 0)
      : 0;
    const aiRoom = isAiMajor ? Math.max(0, Number((context.aiMajorElectiveMax - aiMajorUsed).toFixed(6))) : 0;
    const aiCredits = isAiMajor ? Math.min(earned, aiRoom) : 0;
    const isCsieUpper = !honorsMatch && !isAiMajor && category === "elective" && records.some((r) => r.csieUpperElective) && context.aiCsieElectiveMax > 0;
    const csieUsed = isCsieUpper
      ? array(context.profile.completedCourses).reduce((sum, c) => sum + (numeric(c.csieUpperCredits) || 0), 0) +
        array(current.usableCandidates).reduce((sum, c) => sum + (numeric(c.csieUpperCredits) || 0), 0)
      : 0;
    const csieRoom = isCsieUpper ? Math.max(0, Number((context.aiCsieElectiveMax - csieUsed).toFixed(6))) : 0;
    const csieCredits = isCsieUpper ? Math.min(earned, csieRoom) : 0;
    const ownElective = !honorsMatch && category === "elective" && (aiCredits > 0 || csieCredits > 0 || records.every((r) => countsAsOwnElective(r, context)));
    const external = honorsMatch ? Boolean(honorsMatch.external) :
      category === "elective" && (isAiMajor ? aiCredits < earned : isCsieUpper ? csieCredits < earned : records.every((r) => externalElective(r, context)));
    const honorsAdvanced = Boolean(honorsMatch?.honorsAdvanced);
    const noFreeOverflow = Boolean(honorsMatch?.noFreeOverflow);
    const ownPartCredits = aiCredits || csieCredits;
    const allocation = !honorsMatch && (isAiMajor || isCsieUpper) && ownPartCredits > 0 && ownPartCredits < earned
      ? allocateCredits(context, current.projected || {}, category, ownPartCredits, { ownElective: true, external: false, projected: true })
      : allocateCredits(context, current.projected || {}, category, earned, { ownElective, external, projected: true, honorsAdvanced, noFreeOverflow });
    const potential = candidateCreditRules(category);
    if (honorsAdvanced) potential.push("honors_advanced");
    if (ownElective) potential.push("department_elective");
    if (allocation.applied.free > 0) potential.push("free");
    const filledCore = category === "core_any" ? CORE_DOMAINS.find((k) => allocation.applied[k] > 0) : null;
    const existingDomain = filledCore ? current.actual?.[filledCore] : current.actual?.[category];
    const projectedDomain = filledCore ? current.projected?.[filledCore] : current.projected?.[category];
    result.assessments = potential.map((key) => {
      const row = array(current.numeric).find((item) => item.key === key);
      if (!row) return null;
      const domainCredit = CORE_DOMAINS.includes(category) || MULTI_DOMAINS.includes(category);
      let contribution;
      if (category === "core_any") {
        if (key === "core") contribution = filledCore ? (allocation.applied[filledCore] || 0) : 0;
        else if (key === "core_minimum") contribution = Number(Boolean(filledCore && projectedDomain === 0));
        else if (key === "core_arts_credits") contribution = allocation.applied.core_arts_humanities || 0;
        else if (key === "core_civic_credits") contribution = allocation.applied.core_civic_social || 0;
        else contribution = allocation.applied[key] || 0;
      } else if (category === "multi_substitution" && key === "multi") {
        contribution = allocation.applied.multi_substitution || 0;
      } else {
        contribution = row.unit === "領域" ? Number(projectedDomain === 0 && allocation.applied[category] > 0) :
          allocation.applied[domainCredit && key !== "free" ? category : key] || 0;
      }
      return {
        key, label: row.label, missing: row.missing, projectedMissing: row.projectedMissing, status: row.status, unit: row.unit,
        contribution, wouldApply: contribution > 0,
      };
    }).filter(Boolean);
    const specialization = !honorsMatch && category === "elective" && majorAssessment(context, current.specializationDetails,
      { ...candidate, credits: aiCredits > 0 ? aiCredits : earned }, records, false, aiCredits > 0);
    if (specialization) result.assessments.push(specialization);
    const specificCore = category === "core_any"
      ? (result.assessments.find((row) => (row.key === "core_arts_credits" || row.key === "core_civic_credits") && row.wouldApply) ||
         result.assessments.find((row) => (row.key === "core_arts_credits" || row.key === "core_civic_credits") && row.status === "missing"))
      : result.assessments.find((row) => row.key === "core_arts_credits" || row.key === "core_civic_credits");
    const relevant = specificCore ? result.assessments.filter((row) => row.key === specificCore.key || row.key === "free")
      : result.assessments;
    const gaps = exceedsTermLimit ? [] : relevant.filter((row) => row.status === "missing" && row.wouldApply && row.projectedMissing > 0);
    const selected = gaps.find((row) => row.specialization) ||
      gaps.find((row) => row.key === "department_elective") || gaps.find((row) => row.unit === "學分") || gaps[0];
    if (selected) return {
      ...result, status: "recommended", recommendationKey: selected.key,
      fit: gapFit(selected.contribution ?? (selected.unit === "領域" ? 1 : earned), selected.projectedMissing),
      reason: `可補「${selected.label}」。`,
    };
    if (external && context.externalMax != null && current.projected?.external_elective >= context.externalMax) {
      return { ...result, status: "not_applicable", reason: "已達他系選修採認上限。", label: "已達他系採認上限" };
    }
    if (relevant.length && relevant.every((row) => row.status === "met" || (row.unit === "領域" && existingDomain > 0 && row.status !== "unknown"))) {
      return { ...result, status: "fulfilled", reason: "此類別已達要求，不需再推薦此類選修。" };
    }
    if (exceedsTermLimit) {
      return { ...result, status: "not_applicable", reason: "目前暫選已達此類課程的每學期認列上限。" };
    }
    if (relevant.length && relevant.every((row) => row.status !== "unknown" && !row.wouldApply)) {
      return { ...result, status: "not_applicable", reason: "此課不增加所缺領域數。" };
    }
    return result;
  }

  function canAddCourse(limits, category, credits) {
    if (!limits) return true;
    if (CORE_DOMAINS.includes(category) && limits.coreRule) {
      if (limits.perDomain) return limits.core.filter((item) => item.category === category).length < limits.coreMax;
      return limits.core.length < limits.coreMax;
    }
    if (MULTI_DOMAINS.includes(category) && limits.multiMax !== null) return limits.multiCredits + credits <= limits.multiMax;
    return true;
  }

  function recommendations(rules, context, state, term, numericRows, specialization) {
    if (!term || !context.profile.entryYear) return [];
    const { general, program } = context;
    const labels = recommendationLabels(numericRows, state.projected);
    const direct = array(general && (general.courseRecommendations || general.courses));
    const selected = new Set(state.usable.map(({ course }) => normalize(course.name)));
    const choices = new Map();
    const recordsByIdentity = new Map();
    const courses = array(rules && rules.courses);
    const majorIdentity = (course) => JSON.stringify([normalize(course.name), departmentName(course.providerName), numeric(course.credits)]);
    if (specialization?.gate) for (const course of courses) {
      if (isGeneral(course) || !ownsDepartment(course, context)) continue;
      const key = majorIdentity(course);
      if (!recordsByIdentity.has(key)) recordsByIdentity.set(key, []);
      recordsByIdentity.get(key).push(course);
    }
    for (const course of direct.concat(courses)) {
      const gen = isGeneral(course);
      if (gen ? !general || !recordMatchesTerm(course, term) : !ownsDepartment(course, context)) continue;
      const category = gen ? course.category : departmentBucket(course, context);
      const domain = category === "elective" && specialization?.gate &&
        majorAssessment(context, specialization, course, recordsByIdentity.get(majorIdentity(course)) || [], true);
      const reason = labels.get(category);
      const name = normalize(course.name);
      const credits = numeric(course.credits);
      const fillsDomain = domain?.wouldApply && domain.projectedMissing > 0;
      if ((!reason && !fillsDomain) || !name || selected.has(name) || restricted(course, context) || alreadyCompleted(course, course, context.profile)) continue;
      if (!fillsDomain && reason?.ownOnly && !countsAsOwnElective(course)) continue;
      if (gen && REQUIRED_COMPUTING.has(name)) continue;
      if (category === "elective" && NON_GRADUATION_ELECTIVE.test(name)) continue;
      if (gen && (credits === null || credits <= 0 || !canAddCourse(state.limits, category, credits))) continue;
      if (!gen && (credits === null || credits <= 0)) continue;
      const gapRow = fillsDomain ? domain : numericRows.find((row) => row.key === reason.gapKey);
      const creditRow = fillsDomain ? domain : gapRow?.unit === "領域"
        ? numericRows.find((row) => row.key === (CORE_DOMAINS.includes(category) ? "core" : "multi") && row.projectedMissing > 0)
        : gapRow;
      const ownElective = !gen && countsAsOwnElective(course, context);
      const external = !gen && externalElective(course, context);
      const allocation = allocateCredits(context, state.projected, category, credits, { ownElective, external, projected: true });
      const applied = fillsDomain ? domain.contribution : gen ? allocation.applied[category] :
        allocation.applied[reason?.gapKey === "department_elective" ? "department_elective" : category];
      if (!applied) continue;
      const fit = creditRow ? gapFit(creditRow.contribution ?? credits, creditRow.projectedMissing) : gapFit(1, gapRow?.projectedMissing);
      const key = fillsDomain ? domain.key : category;
      const caveat = gen ? "" : "適用入學科目表所列課程，當期開課與學分採認須另依課程查詢確認。";
      const option = {
        name: course.name,
        label: fillsDomain ? domain.label : reason.label,
        priority: fillsDomain ? 2 : reason.priority,
        credits,
        source: firstSource(course, gen ? general : program),
        notes: [course.notes, caveat].filter(Boolean).join(" "),
        code: course.code || "",
        kind: gen ? "offering" : "curriculum",
        category,
        gapKey: fillsDomain ? domain.key : reason.gapKey,
        unit: gapRow?.unit,
        specialization: Boolean(fillsDomain),
        fit,
      };
      const current = choices.get(key);
      if (!current || compareFit(option.fit, current.fit) < 0) choices.set(key, option);
    }
    return [...choices.values()].sort((a, b) => a.priority - b.priority || compareFit(a.fit, b.fit) || Number(a.kind === "curriculum") - Number(b.kind === "curriculum"))
      .slice(0, 20);
  }

  function studyPrograms(rules, profile, numericRows) {
    const sourcePrograms = array(rules && rules.studyPrograms).filter((item) =>
      String(item.departmentId) === String(profile && profile.departmentId) &&
      String(item.entryYear) === String(profile && profile.entryYear),
    );
    const honors = array(rules && rules.honors).find((item) => String(item.entryYear) === String(profile && profile.entryYear));
    const result = sourcePrograms.filter((item) => !item.recommendation?.track || String(profile.programName || "").includes(item.recommendation.track)).map((item) => ({
      name: item.programName,
      reason: item.recommendation && item.recommendation.note || "來源列出此系所與入學年度的學程課程，申請與認列仍須依系所公告確認。",
      sources: sourceOf(item),
      requirements: item.recommendation ? [{
        target: "program",
        credits: item.recommendation.requiredCredits,
        description: item.recommendation.eligibility || item.recommendation.note || "需人工確認",
        sources: sourceOf(item),
      }] : [],
      courses: array(item.courses),
      recommendation: item.recommendation || null,
      creditTreatment: item.creditTreatment || null,
      sourceCategories: array(item.sourceCategories),
      status: item.recommendation?.eligible === false ? "reference" : "unknown",
    }));
    if (!honors) return result;
    const gaps = new Set(numericRows.filter((row) => row.projectedMissing > 0)
      .map((row) => row.key.startsWith("core") ? "core" : row.key.startsWith("multi") ? "multi" : row.key));
    const substitutions = array(honors.substitutions);
    const byTarget = new Map();
    for (const item of substitutions) {
      if (!gaps.has(item.target)) continue;
      if (!byTarget.has(item.target)) byTarget.set(item.target, []);
      byTarget.get(item.target).push(item);
    }
    const relevant = [...byTarget.entries()].map(([target, items]) => {
      const first = items[0];
      const courseNames = target === "english" ? "英文專修學習" : unique(items.map((item) => item.courseName)).join("／");
      const descriptions = unique(items.map((item) => item.eligibilityText));
      return { target, credits: first.credits, description: [courseNames, descriptions.join(" ")].filter(Boolean).join("　"), sources: mergeSources(...items) };
    });
    if (!relevant.length) return result;
    result.push({
      name: honors.programName,
      reason: "榮譽學程課程可能抵修通識領域，需符合榮譽學程資格並依校方審核。",
      sources: sourceOf(honors),
      requirements: relevant,
      courses: array(honors.courses),
      status: "unknown",
    });
    return result;
  }

  function evaluate(rules, profile, candidates, term) {
    const context = graduationContext(rules, profile);
    const { profile: safeProfile, program, general } = context;
    const normalizedTerm = normalize(term).replace("/", "-");
    const creditState = collectCredits(context, candidates, rules, normalizedTerm);
    const numericRows = numericResults(context, creditState);
    const programs = studyPrograms(rules, safeProfile, numericRows);
    const studyProgramProgress = computeStudyProgramProgress(rules, context, safeProfile.completedCourses, creditState.usable);
    const requiredGroups = computeRequiredGroups(context, safeProfile.completedCourses, creditState.usable);
    const manual = manualRules(context, programs, studyProgramProgress);
    const specializationDetails = majorProgress(context, safeProfile.transcriptSpecialization, creditState.usable);
    const programWarnings = computeProgramWarnings(context, safeProfile.completedCourses, creditState.usable);
    const result = {
      program,
      general,
      numeric: numericRows,
      generalDomains: generalDomainRows(general, creditState),
      specialization: [...array(specializationDetails?.domains), ...(specializationDetails?.gate ? [specializationDetails.gate] : [])],
      specializationDetails,
      studyProgramProgress,
      requiredGroups,
      manual,
      recommendations: recommendations(rules, context, creditState, normalizedTerm, numericRows, specializationDetails),
      studyPrograms: programs,
      actual: creditState.actual,
      completedLowerBounds: creditState.actualLower,
      projected: creditState.projected,
      actualDomains: creditState.actualDomains,
      projectedDomains: creditState.projectedDomains,
      limits: creditState.limits,
      warnings: [
        ...(CORE_DOMAINS.some((key) => creditState.limits.blocked.has(key)) ? ["暫選核心課程超過學期上限，超限領域的學分暫停試算。"] : []),
        ...(MULTI_DOMAINS.some((key) => creditState.limits.blocked.has(key)) ? [`暫選多元課程超過每學期 ${creditState.limits.multiMax} 學分，多元學分暫停試算。`] : []),
        ...programWarnings,
      ],
      usableCandidates: creditState.usable.filter((item) => !creditState.limits.blocked.has(item.category))
        .map((item) => item.csieUpperCredits > 0 ? { ...item.course, csieUpperCredits: item.csieUpperCredits }
          : item.aiMajorCredits > 0 ? { ...item.course, aiMajorCredits: item.aiMajorCredits } : item.course),
    };
    return result;
  }

  function transcriptIndex(rules, context) {
    const byName = new Map();
    const byCode = new Map();
    const byGeAlias = new Map();
    const catalog = array(rules?.courses);
    const courses = array(context.program?.requiredCourses).map((record) => ({
      ...record, providerType: "department", departmentId: context.profile.departmentId,
      programName: context.program.programName, entryYear: context.profile.entryYear,
    }));
    const dupRequiredNames = new Set();
    const reqSeen = new Set();
    for (const record of catalog) {
      if (isGeneral(record) || !ownsDepartment(record, context)) continue;
      if (departmentBucket(record, context) !== "required") continue;
      const rname = normalize(record.name);
      if (!rname) continue;
      if (reqSeen.has(rname)) dupRequiredNames.add(rname);
      else reqSeen.add(rname);
    }
    for (const record of [...catalog, ...courses]) {
      const name = normalize(record.name);
      const code = normalize(record.code).toUpperCase();
      if (name) {
        if (!byName.has(name)) byName.set(name, []);
        byName.get(name).push(record);
        if (isGeneral(record)) {
          const alias = normalizeGeAlias(record.name);
          if (alias) {
            if (!byGeAlias.has(alias)) byGeAlias.set(alias, []);
            byGeAlias.get(alias).push(record);
          }
        }
      }
      if (code) {
        if (!byCode.has(code)) byCode.set(code, []);
        byCode.get(code).push(record);
      }
    }
    return { byName, byCode, byGeAlias, dupRequiredNames };
  }

  function transcriptStatus(row) {
    const status = normalize(row.status).toLowerCase();
    if (EXCLUDED_STATUS.has(status) || row.recognized === false || row.passed === false) return "excluded";
    if (row.passed === true || ACCEPTED_STATUS.has(status) ||
        (row.recognized === true && (row.equivalentTo || row.officialCategory || transcriptKind(row)))) return "passed";
    return "unknown";
  }

  function matchesHonorsCourseName(courseName, targetName) {
    const a = normalize(courseName);
    const b = normalize(targetName);
    if (!a || !b) return false;
    if (a === b) return true;
    const stripNum = (s) => s.replace(/\(\d+\)(?:[~～\-]\(\d+\))?$/, "");
    if (stripNum(a) === stripNum(b)) return true;
    const stripSubtitle = (s) => stripNum(s).replace(/[:：].*$/, "");
    return Boolean(stripSubtitle(a)) && stripSubtitle(a) === stripSubtitle(b);
  }

  function honorsTranscript(row, credits, index, context) {
    const name = normalize(row.name);
    const isHonorsProvider = /^HN/i.test(row.code) || /榮譽學程/.test(row.departmentName);
    const cohortCourses = array(context.honors?.courses);
    const recordByCohort = cohortCourses.find((course) => matchesHonorsCourseName(course.name, name) ||
      (isHonorsProvider && name === "批判性思考" && normalize(course.name).includes("批判性思考")));
    const anyHonorsAdvanced = (index.byName.get(name) || []).find(
      (course) => course.providerType === "honors" && course.category === "college_advanced",
    );
    if (!isHonorsProvider) {
      const advRecord = (recordByCohort?.category === "college_advanced" ? recordByCohort : null) || anyHonorsAdvanced;
      if (!context.profile.honors || !advRecord) return null;
      const inOwnRequired = array(context.program?.requiredCourses).some((c) => normalize(c.name) === name);
      if (inOwnRequired) return null;
      const isOwnProvider = Boolean(row.departmentName && departmentName(row.departmentName) === departmentName(context.department?.name));
      if (isOwnProvider) return null;
      const ownDeptCandidates = [...(row.code ? index.byCode.get(row.code) || [] : []), ...(index.byName.get(name) || [])]
        .filter((r) => !isGeneral(r) && r.providerType !== "honors" && transcriptScope(r, context) && rowMatchesProvider(row, r, context));
      if (ownDeptCandidates.length > 0) return null;
      return {
        category: "elective",
        record: advRecord,
        records: [advRecord],
        priority: 0,
        honorsAdvanced: true,
        external: !row.departmentName || departmentName(row.departmentName) !== departmentName(context.department?.name),
        repeatable: false,
        sources: mergeSources(advRecord, context.honors),
      };
    }
    const record = recordByCohort || (index.byName.get(name) || []).find((course) => course.providerType === "honors");
    if (!record) return null;
    let category = "free";
    let priority = 0;
    let noFreeOverflow = false;
    switch (true) {
      case name.startsWith("英文專修學習"):
        category = "english"; priority = -1; noFreeOverflow = true; break;
      case name.startsWith("青年領袖論壇"):
        category = "multi_substitution"; priority = -1; break;
      case name.includes("批判性思考"):
        category = "core_any"; priority = 1; break;
      case record.category === "college_advanced":
        category = "elective"; break;
    }
    if (!context.profile.honors) {
      if (category === "english" || category === "multi_substitution" || category === "core_any") {
        return {
          category, record, records: [record], priority, honorsAdvanced: false,
          honorsRecognized: true, external: false,
          repeatable: category === "english" && credits > 0, noFreeOverflow,
          sources: mergeSources(record, context.honors),
        };
      }
      if (category === "elective") {
        return {
          category: "elective", record, records: [record], priority: 0, honorsAdvanced: false,
          honorsRecognized: false, external: true, repeatable: false, noFreeOverflow: false,
          sources: sourceOf(record),
        };
      }
      return { category: "free", record, records: [record], sources: sourceOf(record) };
    }
    if (!recordByCohort && record.category !== "common_required" && category === "free") {
      return { category: "free", record, records: [record], sources: sourceOf(record) };
    }
    return {
      category, record, records: [record], priority, honorsAdvanced: category === "elective",
      honorsRecognized: category !== "free",
      external: category === "elective", repeatable: category === "english" && credits > 0,
      noFreeOverflow,
      sources: mergeSources(record, context.honors),
    };
  }

  function transcriptKind(row) {
    const kind = text(row.kind).toLowerCase();
    const status = normalize(row.status).toLowerCase();
    return TRANSFER_KIND.has(kind) || /抵免|抵修|免修|transfer|equivalen|waiver/.test(status);
  }

  function transcriptTerm(row) {
    const direct = normalize(row.term || row.courseTerm).replace("/", "-");
    if (/^\d{2,3}-[123]$/.test(direct)) return direct;
    if (direct) return "";
    const year = row.academicYear ?? row.ACADMICYEAR;
    const semester = row.semester ?? row.ACADMICTERM;
    const term = [year, semester].join("-");
    return /^\d{2,3}-[123]$/.test(term) ? term : "";
  }

  function inferDepartmentFromCode(code) {
    const m = /^([A-Z]{2})(?:[MD]?\d{3,4})$/.exec(normalize(code).toUpperCase());
    return m ? (CODE_PREFIX_DEPARTMENT.get(m[1]) || "") : "";
  }

  function transcriptIdentity(row) {
    const code = normalize(row.code || row.callId || row.courseCode).toUpperCase();
    const rawDept = text(row.departmentName || row.providerName);
    return {
      code,
      name: text(row.name),
      departmentId: row.departmentId ?? null,
      departmentName: rawDept || (row.departmentId == null ? inferDepartmentFromCode(code) : ""),
      term: transcriptTerm(row),
      ...(row.inProgress ? { inProgress: true } : {}),
      ...(row.approvalTextOnly ? { approvalTextOnly: true } : {}),
      ...(row.kind ? { kind: text(row.kind) } : {}),
    };
  }

  function transcriptScope(record, context) {
    if (!ownsDepartment(record, context)) return false;
    return Boolean(record.programName) || context.oneProgram;
  }

  function rowMatchesProvider(row, record, context) {
    if (isGeneral(record)) {
      if (row.departmentName) {
        const norm = normalize(row.departmentName);
        if (GE_NAMES.has(norm) || /通識|語文|語言|外語|全人|體育/.test(norm)) return true;
        if (/^GE/i.test(row.code) && !DEPARTMENT_ALIASES.has(norm)) return true;
        return false;
      }
      return !context.departmentIds.has(String(row.departmentId));
    }
    if (row.departmentId !== null && record.departmentId != null) return String(row.departmentId) === String(record.departmentId);
    if (!row.departmentName) return true;
    const department = record.providerName || (transcriptScope(record, context) ? context.department?.name : "");
    const rowDept = departmentName(row.departmentName);
    if (Boolean(department) && rowDept === departmentName(department)) return true;
    const college = departmentName(context.department?.college).replace(/^工學院$/, "工程學院");
    return Boolean(transcriptScope(record, context) && college &&
      rowDept.replace(/^工學院$/, "工程學院") === college);
  }

  function compatibleCredits(record, credits, transfer = false, approvalTextOnly = false) {
    const expected = numeric(record.credits);
    return expected === null || expected === credits ||
      (transfer && (credits < expected || (approvalTextOnly && credits > expected)));
  }

  function transcriptChoice(record, context) {
    return isGeneral(record) ? record.category : departmentBucket(record, context);
  }

  function lookupRequiredAlias(row, credits, index, context, transfer) {
    const name = normalize(row.name);
    const alias = name.replace(/學(\(\d+\))?$/, "$1");
    if (alias === name || index.byName.has(name) || (row.code && index.byCode.has(row.code))) return [];
    const matches = (index.byName.get(alias) || []).filter((record) => departmentBucket(record, context) === "required" &&
      (!normalize(record.code) || !row.code || normalize(record.code).toUpperCase() === row.code) &&
      rowMatchesProvider(row, record, context) && compatibleCredits(record, credits, transfer));
    if (matches.some((record) => String(record.departmentId) !== String(context.profile.departmentId))) return [];
    return matches.filter((record) => transcriptScope(record, context));
  }

  function lookupPlannedRequiredAlias(course, context) {
    const row = transcriptIdentity(course);
    const name = normalize(row.name);
    const alias = name.replace(/學(\(\d+\))?$/, "$1");
    const hasEvidence = row.departmentId != null || Boolean(row.departmentName);
    if (!hasEvidence || alias === name) return null;
    const records = array(context.program?.requiredCourses).filter((record) => normalize(record.name) === alias);
    if (!records.length || (row.departmentName && departmentName(row.departmentName) !== departmentName(context.department?.name)) ||
        (row.departmentId != null && String(row.departmentId) !== String(context.profile.departmentId))) return null;
    const match = records.find((record) => numeric(record.credits) === numeric(course.credits) &&
      (!record.code || !row.code || normalize(record.code).toUpperCase() === row.code));
    return match ? { ...match, providerName: context.department?.name, departmentId: context.profile.departmentId } : null;
  }

  function generalFallbackMatches(row, credits, index, context, transfer) {
    if (!context.general || !row.term) return null;
    const name = normalize(row.name);
    const geAlias = normalizeGeAlias(row.name);
    const isGeLike = GE_NAMES.has(normalize(row.departmentName)) || /^G[EI]/i.test(row.code) || (!row.departmentName && row.departmentId == null);
    if (!isGeLike) return null;
    const allGeneral = array(context.rules?.courses).filter((r) => isGeneral(r));
    const hasExactTermCatalog = allGeneral.some((r) => recordMatchesTerm(r, row.term));
    const pool = [
      ...(index.byName.get(name) || []),
      ...(geAlias && index.byGeAlias ? (index.byGeAlias.get(geAlias) || []) : []),
    ].filter((r) => isGeneral(r) && rowMatchesProvider(row, r, context) && specialtyAllowed(r, context));
    if (!pool.length) return null;
    const exactTerm = pool.filter((r) => recordMatchesTerm(r, row.term));
    if (exactTerm.length) {
      const distinct = new Set(exactTerm.map((r) => r.category));
      if (distinct.size === 1) {
        const aliasMatched = exactTerm.some((r) => normalize(r.name) !== name);
        return {
          records: exactTerm,
          matchedTerm: row.term,
          ...(aliasMatched ? { matchedAliasNote: `課名別名匹配（原表：${exactTerm[0].name}）` } : {}),
        };
      }
      return null;
    }
    const isSummer = /-3$/.test(row.term);
    const termYear = Number(String(row.term).split("-")[0]);
    const allYears = allGeneral.map((r) => Number(r.academicYear)).filter((n) => Number.isFinite(n) && n > 0);
    const maxCatalogYear = allYears.length ? Math.max(...allYears) : null;
    const minCatalogYear = allYears.length ? Math.min(...allYears) : null;
    const outOfRange = !hasExactTermCatalog && maxCatalogYear != null && (termYear > maxCatalogYear || termYear < minCatalogYear);
    if (!isSummer && !outOfRange) return null;
    const compat = pool.filter((r) => compatibleCredits(r, credits, transfer));
    const cats = new Set(compat.map((r) => r.category));
    if (cats.size === 1 && compat.length > 0) {
      const latest = [...compat].sort((a, b) => (Number(b.academicYear || 0) - Number(a.academicYear || 0)) || String(b.semester || "").localeCompare(String(a.semester || "")))[0];
      const latestTerm = latest.academicYear && latest.semester ? `${latest.academicYear}-${latest.semester}` : "";
      const aliasMatched = normalize(latest.name) !== name;
      return {
        records: [latest],
        matchedTerm: latestTerm || row.term,
        matchedAliasNote: [
          `跨期安全認列（參考 ${latestTerm || "歷年"} 通識表唯一類別）`,
          aliasMatched ? `課名別名：${latest.name}` : "",
        ].filter(Boolean).join("；"),
      };
    }
    if (cats.size > 1) return { ambiguousCrossYearGe: true, matchedTerm: row.term };
    return null;
  }

  function transcriptRecord(row, credits, index, context, transfer = false) {
    const name = normalize(row.name);
    if (!name && !row.code) return { code: "missing_identity", message: "請補上課程名稱或科目代號，才能比對所屬畢業類別。" };
    const honors = honorsTranscript(row, credits, index, context);
    if (honors && (context.general || !["english", "multi_substitution", "core_any"].includes(honors.category))) return honors;
    const approvalTextOnly = Boolean(row.approvalTextOnly);
    const coded = row.code ? index.byCode.get(row.code) || [] : [];
    const candidates = coded.length
      ? coded.filter((record) => !name || normalize(record.name) === name)
      : (index.byName.get(name) || []).filter((record) => !row.code || !normalize(record.code));
    const compatible = candidates.filter((record) => rowMatchesProvider(row, record, context));
    let records = compatible.filter((record) => isGeneral(record)
      ? context.general && recordMatchesTerm(record, row.term) && specialtyAllowed(record, context)
      : transcriptScope(record, context));
    let matchedTermMeta = null;
    let matchedAliasNote = "";
    let ambiguousCrossYearGe = false;
    if (!records.length && name) {
      const geFb = generalFallbackMatches(row, credits, index, context, transfer);
      if (geFb?.ambiguousCrossYearGe) {
        ambiguousCrossYearGe = true;
      } else if (geFb) {
        records = geFb.records;
        matchedTermMeta = geFb.matchedTerm;
        matchedAliasNote = geFb.matchedAliasNote || "";
      }
    }
    if (!records.length && name) records = lookupRequiredAlias(row, credits, index, context, transfer);
    const possibleExternal = !row.departmentName && row.departmentId === null && !coded.length &&
      compatible.some((record) => !isGeneral(record) && record.departmentId != null &&
        String(record.departmentId) !== String(context.profile.departmentId) &&
        compatibleCredits(record, credits, transfer, approvalTextOnly));
    if (!records.length) {
      if (context.postBacNoGeneral && (GE_NAMES.has(normalize(row.departmentName)) || /^GE/i.test(row.code) || compatible.some(isGeneral))) {
        return {
          code: "course_not_found",
          message: "本學制（學士後護理）依簡章免修通識課程，此通識課不計入畢業學分（已略過）。",
        };
      }
      if (!row.term && (compatible.some(isGeneral) || (index.byGeAlias?.get(normalizeGeAlias(row.name)) || []).some(isGeneral))) {
        return { code: "missing_term", message: "此通識課缺少修課學期（例如 113-1），受影響領域將先顯示「？」；請補上學期或點擊「重新同步」對照當期課表。" };
      }
      if (ambiguousCrossYearGe) {
        return {
          code: "course_not_found",
          message: `此通識課曾跨年度更換所屬領域，且系統尚未收錄 ${row.term} 學期課表，暫列待確認（請點擊下方「通識課程表」對照當期領域）。`,
        };
      }
      const external = compatible.filter((record) => record.providerType === "department" &&
        record.departmentId != null && String(record.departmentId) !== String(context.profile.departmentId) &&
        compatibleCredits(record, credits, transfer, approvalTextOnly));
      const providers = new Set(external.map((record) => String(record.departmentId)));
      const onlyExternal = compatible.length > 0 && compatible.every((record) => record.providerType === "department" &&
        record.departmentId != null && String(record.departmentId) !== String(context.profile.departmentId));
      if (context.program && context.program.coverage !== "missing" && providers.size === 1 &&
          (onlyExternal || row.departmentId !== null || row.departmentName)) {
        const record = external[0];
        if (NON_GRADUATION_ELECTIVE.test(name)) return { category: "excluded_elective", record, records: external };
        const aiMajorElective = context.aiMajorElectiveMax > 0 && isAiUpperDivisionCourse(context, row, external);
        const csieUpperElective = !aiMajorElective && context.aiCsieElectiveMax > 0 && isCsieUpperDivisionCourse(context, row, external);
        const ownElective = !aiMajorElective && !csieUpperElective && isRecognizedExternalCourse(context, name, row, external);
        return { category: "elective", external: !ownElective && !csieUpperElective, ownElective: ownElective || csieUpperElective,
          ...(aiMajorElective ? { aiMajorElective: true } : {}),
          ...(csieUpperElective ? { csieUpperElective: true } : {}),
          record, records: external, sources: mergeSources(context.program) };
      }
      if (NON_GRADUATION_ELECTIVE.test(name)) {
        return { category: "excluded_elective", record: null, records: [] };
      }
      if (credits === 0 && /^深耕學園/.test(name) && array(context.program?.rules).some((r) => r.key === "deep_cultivation")) {
        return { category: "excluded_elective", record: null, records: [] };
      }
      if (context.program && context.program.coverage !== "missing" && credits > 0 && row.departmentName && !/^GE/i.test(row.code)) {
        const provider = departmentName(row.departmentName);
        const ownDept = departmentName(context.department?.name);
        if (provider && !GE_NAMES.has(normalize(row.departmentName)) && !/榮譽學程/.test(row.departmentName)) {
          if (NON_GRADUATION_ELECTIVE.test(name)) return { category: "excluded_elective", record: null, records: [] };
          const isOwn = provider === ownDept;
          const aiMajorElective = !isOwn && context.aiMajorElectiveMax > 0 && isAiUpperDivisionCourse(context, row, []);
          const csieUpperElective = !isOwn && !aiMajorElective && context.aiCsieElectiveMax > 0 && isCsieUpperDivisionCourse(context, row, []);
          const ownElective = isOwn || (!aiMajorElective && !csieUpperElective && isRecognizedExternalCourse(context, name, row, []));
          return {
            category: "elective", external: !ownElective && !csieUpperElective, ownElective: ownElective || csieUpperElective,
            ...(aiMajorElective ? { aiMajorElective: true } : {}),
            ...(csieUpperElective ? { csieUpperElective: true } : {}),
            record: null, records: [], sources: mergeSources(context.program),
          };
        }
      }
      return {
        code: "course_not_found",
        message: "無法自動對應本系科目表或通識課表（若缺少開課單位請點上方「查開課單位」，或於個人頁「手動設定」確認抵修／通識類別）。",
      };
    }
    const matchedCredits = records.filter((record) => compatibleCredits(record, credits, transfer, approvalTextOnly));
    if (!matchedCredits.length) {
      return {
        code: "credit_mismatch",
        message: "成績單學分數與本系／通識簡章不一致，此課暫不計入（受影響類別顯示「≥」或「？」）；請核對抵免／重修後之實際認列學分。",
      };
    }
    const choices = matchedCredits.map((record) => ({
      category: transcriptChoice(record, context),
      record,
    }));
    const confirmed = choices.filter((choice) => Boolean(choice.category));
    const effectiveChoices = confirmed.length ? confirmed : choices;
    if (possibleExternal || new Set(effectiveChoices.map(({ category }) => category)).size !== 1) {
      return {
        code: "ambiguous_course",
        message: "同名課程可能屬不同開課系所或通識領域，暫無法自動歸類（受影響類別顯示「≥」或「？」）；請點擊上方「查開課單位」補齊資料。",
      };
    }
    if (!effectiveChoices[0].category) {
      return {
        code: "unconfirmed_category",
        message: "簡章中此課的必選修或組別尚待確認（如尚未選擇修業組別），請至設定或下方簡章連結人工核對。",
      };
    }
    const expectedValues = unique(effectiveChoices.map((c) => numeric(c.record?.credits)).filter((n) => n !== null).map(String));
    const expectedCredits = expectedValues.length === 1 ? Number(expectedValues[0]) : null;
    const clampedOverflowTransfer = Boolean(transfer && approvalTextOnly && expectedCredits !== null && credits > expectedCredits);
    const effectiveCredits = clampedOverflowTransfer ? expectedCredits : credits;
    if (clampedOverflowTransfer) {
      const capNote = `以多抵少（原 ${credits} 學分），依抵免規定認列 ${expectedCredits} 學分`;
      matchedAliasNote = matchedAliasNote ? `${matchedAliasNote}；${capNote}` : capNote;
    }
    const partialCreditShortfall = Boolean(transfer && effectiveChoices[0].category === "required" &&
      expectedCredits !== null && effectiveCredits < expectedCredits)
      ? Number((expectedCredits - effectiveCredits).toFixed(6))
      : 0;
    const nonGraduation = effectiveChoices[0].category === "elective" && NON_GRADUATION_ELECTIVE.test(name);
    const sharedHonorsAdvanced = Boolean(
      context.profile.honors &&
      effectiveChoices[0].category === "elective" &&
      (array(context.honors?.courses).some((c) => c.category === "college_advanced" && matchesHonorsCourseName(c.name, name)) ||
       (index.byName.get(name) || []).some((c) => c.providerType === "honors" && c.category === "college_advanced")),
    );
    const isDupReq = effectiveChoices[0].category === "required" && index.dupRequiredNames?.has(name);
    const genRecord = isGeneral(effectiveChoices[0].record);
    const matchedTerm = genRecord ? (matchedTermMeta || row.term || "") : "";
    return {
      ...effectiveChoices[0],
      category: nonGraduation ? "excluded_elective" : effectiveChoices[0].category,
      records: effectiveChoices.map((choice) => choice.record),
      external: effectiveChoices[0].category === "elective" && effectiveChoices.map((c) => c.record).every((r) => externalElective(r, context)),
      ...(sharedHonorsAdvanced ? { honorsAdvanced: true } : {}),
      ...(isDupReq ? { repeatable: true } : {}),
      ...(matchedTerm ? { matchedTerm } : {}),
      ...(matchedAliasNote ? { matchedAliasNote } : {}),
      ...(clampedOverflowTransfer ? { effectiveCredits } : {}),
      ...(partialCreditShortfall > 0 ? { partialCreditShortfall, expectedCredits } : {}),
      sources: mergeSources(...effectiveChoices.map((choice) => choice.record), genRecord ? context.general : context.program),
    };
  }

  function isRecognizedCollegeCourse(context, name) {
    const dept = departmentName(context.department?.name);
    if (normalize(name) !== normalize("平台策略")) return false;
    if (dept === "工商管理學系") {
      const gate = creditRule(context.program, "own_elective_min");
      return normalize(gate?.description).includes(normalize("「平台策略」亦可採計"));
    }
    if (dept === "數位金融科技學系") {
      const gate = creditRule(context.program, "own_elective_min");
      return normalize(gate?.description).includes(normalize("「平台策略」")) || Number(context.profile?.entryYear) >= 112;
    }
    return false;
  }

  function isRecognizedExternalCourse(context, name, row, records = []) {
    if (isRecognizedCollegeCourse(context, name)) return true;
    const dept = departmentName(context.department?.name);
    const normName = normalize(name);
    const provider = departmentName(row?.departmentName || records?.[0]?.providerName);
    const code = normalize(row?.code || records?.[0]?.code).toUpperCase();
    if (dept === "數位金融科技學系") {
      // 簡章 2.③: 外系(所)課程與本系選修課程名稱相同得認列本系選修
      return array(context.rules?.courses).some((c) => ownsDepartment(c, context) &&
        departmentBucket(c, context) === "elective" && normalize(c.name) === normName);
    }
    if (dept === "電子工程學系") {
      // 電子 112/113/115 備註：選修電機系「計算機組織」、「資料結構」可承認為電子系四大專業領域選修學分
      return (!provider || provider === "電機工程學系") && (normName === "計算機組織" || normName === "資料結構");
    }
    if (dept === "醫學影像暨放射科學系") {
      const expectedDept = RAD_EXTERNAL_ELECTIVES.get(normName);
      return Boolean(expectedDept && (!provider || provider === expectedDept));
    }
    if (dept === "護理學系" || dept === "學士後護理學系") {
      if (normName === "老年社會學" || MASTER_NURSING_ELECTIVES.has(normName)) return true;
    }
    if (dept === "職能治療學系" && Number(context.profile?.entryYear) >= 115) {
      if (OT_IH_CODES.has(code) || /行為科學|永續創新/.test(text(row?.departmentName))) return true;
    }
    if (dept === "呼吸治療學系") {
      if (normName === "生物化學") return true;
      if (RT_CLINICAL_RES_COURSES.has(normName) || /臨研所|臨床醫學研究所/.test(text(row?.departmentName))) return true;
    }
    return false;
  }

  function transcriptAffects(row, context) {
    if (GE_NAMES.has(normalize(row.departmentName)) || TRANSCRIPT_GE_KEYS.includes(row.category)) return GE_CREDIT_KEYS;
    const provider = departmentName(row.departmentName);
    const ownDepartment = String(row.departmentId) === String(context.profile.departmentId) && row.departmentId != null ||
      provider && provider === departmentName(context.department?.name);
    if (ownDepartment) return ["total", "required", "elective", "department_elective", "external_elective", "free"];
    return provider || row.departmentId != null
      ? ["total", "elective", "department_elective", "external_elective", "free", "general", ...TRANSCRIPT_GE_KEYS] : BASELINE_KEYS;
  }

  function transcriptBuckets(category, ownElective = false, external = false) {
    if (category === "excluded_elective") return [];
    if (category === "total") return ["total"];
    if (category === "department_elective" || (category === "elective" && ownElective)) return ["total", "elective", "department_elective", "free"];
    if (category === "elective" || category === "required") return ["total", category, "free", ...(external ? ["external_elective"] : [])];
    if (category === "free") return ["total", "free"];
    if (category === "core_any") return ["total", "general", "free", ...CORE_DOMAINS];
    if (category === "general" || category === "computing_required") return ["total", "general"];
    return ["total", "general", category];
  }

  // The departmental and outside-elective subtotals describe the same credits.
  function allocateCredits(context, credits, category, amount, { ownElective, external, substitute, projected, honorsAdvanced, noFreeOverflow } = {}) {
    const applied = {};
    const limits = projected && credits.total == null ? null : context.creditCaps;
    const take = (key, count, limit) => {
      count = Math.max(0, count);
      const available = limit == null ? count : Math.max(0, limit - (credits[key] ?? 0) - (applied[key] ?? 0));
      const admitted = Math.min(count, available);
      applied[key] = Number(((applied[key] || 0) + admitted).toFixed(6));
      return Number((count - admitted).toFixed(6));
    };
    if (honorsAdvanced) take("honors_advanced", amount, context.honorsAdvancedTarget);
    const totalBefore = substitute ? 0 : amount;
    let rest = 0;
    if (category === "required" || category === "elective" || category === "department_elective") {
      const bucket = category === "required" ? "required" : "elective";
      const allowed = external && context.externalMax !== null ? Math.min(amount,
        Math.max(0, context.externalMax - (credits.external_elective ?? 0))) : amount;
      rest = amount - allowed + take(bucket, allowed, limits?.[bucket]);
      if (external) take("external_elective", amount - rest);
      if (ownElective) take("department_elective", amount);
    } else if (category === "free") {
      rest = amount;
    } else if (category === "total") {
      take("total", totalBefore, limits?.total);
      return { applied, overflow: totalBefore - applied.total };
    } else {
      const already = (key) => (credits[key] ?? 0) + (applied[key] || 0);
      const acceptGeneral = (key, count) => {
        let cap = limits?.[key];
        if (limits && limits.multi != null && (MULTI_DOMAINS.includes(key) || key === "multi_substitution")) {
          const used = [...MULTI_DOMAINS, "multi_substitution"].reduce((sum, domain) => sum + already(domain), 0);
          cap = already(key) + Math.max(0, limits.multi - used);
        }
        if (limits && limits.core != null && CORE_DOMAINS.includes(key)) {
          const used = CORE_DOMAINS.reduce((sum, domain) => sum + already(domain), 0);
          const remainder = already(key) + Math.max(0, limits.core - used);
          cap = cap == null ? remainder : Math.min(cap, remainder);
        }
        const room = cap == null ? count : Math.max(0, cap - already(key));
        const remaining = take("general", Math.min(count, room), limits?.general);
        const included = Math.min(count, room) - remaining;
        if (key !== "general" && key !== "computing_required") take(key, included);
        return Number((count - included).toFixed(6));
      };
      if (category === "core_any") {
        const choices = CORE_DOMAINS.map((key) => ({
          key, remaining: (limits?.[key] ?? (limits?.core ?? amount) / 2) - already(key),
        })).sort((a, b) => b.remaining - a.remaining);
        rest = acceptGeneral(choices[0].key, amount);
        if (rest > 0) rest = acceptGeneral(choices[1].key, rest);
      } else {
        rest = acceptGeneral(category, amount);
      }
    }
    const overflow = substitute ? 0 : noFreeOverflow ? rest : take("free", rest, limits?.free ?? (category === "free" ? null : 0));
    // A course waiver satisfies the GE bucket without adding earned credits.
    take("total", totalBefore - overflow, limits?.total);
    return { applied, overflow };
  }

  function transcriptOutcome(row, context, index) {
    const original = transcriptIdentity(row);
    const special = transcriptKind(row) || Boolean(row.equivalentTo);
    const isExemption = /^(?:exemption|waiver|免修)$/.test(text(row.kind).toLowerCase());
    let credits = numeric(row.recognizedCredits ?? row.credits);
    const targetSource = row.equivalentTo
      ? (typeof row.equivalentTo === "string"
        ? { code: row.equivalentTo, term: row.term, academicYear: row.academicYear, semester: row.semester, ...(row.approvalTextOnly ? { approvalTextOnly: true } : {}) }
        : { term: row.term, academicYear: row.academicYear, semester: row.semester, ...(row.approvalTextOnly ? { approvalTextOnly: true } : {}), ...row.equivalentTo })
      : row;
    const target = transcriptIdentity(targetSource);
    const result = { course: original, credits, transfer: special };
    const issues = (code, message, affects = transcriptAffects({ ...original, category: row.category }, context)) => ({
      ...result, issue: { code, message, affects },
    });
    if (!original.name && !original.code) return issues("missing_identity", "請補上課程名稱或科目代號，才能比對採認紀錄。");
    if (special && row.recognized !== true) return issues("recognition_needed", "抵免、替代或免修項目須待校方核准後才納入計算。");
    if (special && isExemption && numeric(row.recognizedCredits) === null) {
      if (!(credits > 0)) {
        const tName = normalize(target.name || original.name);
        const tCode = normalize(target.code || original.code).toUpperCase();
        const pool = [
          ...(tCode ? (index.byCode.get(tCode) || []) : []),
          ...(tName ? (index.byName.get(tName) || []) : []),
        ];
        const matched = pool.filter((r) =>
          (!tName || normalize(r.name) === tName) &&
          (isGeneral(r) ? Boolean(context.general) : transcriptScope(r, context)) &&
          numeric(r.credits) > 0);
        const distinctCreds = unique(matched.map((r) => numeric(r.credits)).filter((n) => n > 0).map(String));
        if (distinctCreds.length === 1) {
          credits = Number(distinctCreds[0]);
          result.credits = credits;
        } else if (context.general && pool.some((r) =>
            isGeneral(r) && r.category === "english" && (!tName || normalize(r.name) === tName))) {
          credits = 2;
          result.credits = credits;
        } else if (!NON_GRADUATION_ELECTIVE.test(tName)) {
          return issues("missing_recognized_credits", "免修項目未標註採認學分，請向系辦／語文中心確認是否直接取得該課學分並於手動設定確認。");
        }
      }
    }
    if (credits === null) return issues("missing_credits", "請補上成績單的學分或校方核准的採認學分。");
    const rule = normalize(row.officialCategory);
    if (rule && BASELINE_KEYS.includes(rule) && row.recognized === true) {
      return { ...result, category: rule, target, ownElective: rule === "department_elective", sources: sourceOf(row) };
    }
    if (special && !row.equivalentTo && text(row.kind).toLowerCase() !== "transfer" && !(isExemption && (target.name || target.code))) {
      return issues("classification_needed", "請補上此抵免／免修項目對應的課程名稱、代號或畢業學分類別。");
    }
    const match = transcriptRecord(target, credits, index, context, special);
    if (!match.category) {
      const approvedExternal = target.code && array(context.program?.rules).some((r) =>
        r.key === "external_elective_course" && normalize(r.threshold).toUpperCase() === target.code,
      );
      if (approvedExternal) {
        return {
          ...result, target, category: "elective", record: null, records: [],
          sources: mergeSources(context.program), ownElective: false, external: true,
        };
      }
      const affects = credits === 0 ? [] : transcriptAffects({ ...target, category: row.category }, context);
      return issues(match.code, match.message, affects);
    }
    const resolvedCredits = match.effectiveCredits ?? credits;
    return {
      ...result, credits: resolvedCredits, target, category: match.category, record: match.record, records: match.records, sources: match.sources,
      ownElective: match.category === "elective" && (match.ownElective || (!match.external && match.records.every((r) => countsAsOwnElective(r, context)))),
      external: match.external, aiMajorElective: Boolean(match.aiMajorElective), csieUpperElective: Boolean(match.csieUpperElective),
      priority: match.priority, repeatable: match.repeatable, honorsAdvanced: match.honorsAdvanced,
      honorsRecognized: Boolean(match.honorsRecognized), noFreeOverflow: Boolean(match.noFreeOverflow),
      matchedTerm: match.matchedTerm || "", matchedAliasNote: match.matchedAliasNote || "",
      ...(match.partialCreditShortfall > 0 ? { partialCreditShortfall: match.partialCreditShortfall, expectedCredits: match.expectedCredits } : {}),
    };
  }

  function attemptKey(outcome) {
    const course = outcome.target || outcome.course;
    const code = course.code || normalize(outcome.record?.code).toUpperCase();
    const normName = normalize(outcome.record?.name || course.name);
    if (!outcome.repeatable && normName) {
      const provider = outcome.record && isGeneral(outcome.record)
        ? "general"
        : (outcome.record?.departmentId ?? course.departmentId ?? departmentName(outcome.record?.providerName || course.departmentName) ?? "");
      return ["title", normName, String(provider)].join(":");
    }
    if (code) return "code:" + code + (outcome.repeatable && course.term ? ":" + course.term : "");
    const provider = outcome.record?.departmentId ?? course.departmentId ?? departmentName(course.departmentName);
    return ["title", normName, provider, outcome.repeatable ? course.term : "", outcome.repeatable ? String(outcome.credits ?? "") : ""].join(":");
  }

  function completedCourse(outcome, extraCredits = {}) {
    const { course, target, category, record } = outcome;
    const aiMajorCredits = typeof extraCredits === "number" ? extraCredits : (extraCredits.aiMajorCredits || 0);
    const csieUpperCredits = typeof extraCredits === "object" ? (extraCredits.csieUpperCredits || 0) : 0;
    const honorsAdvancedOverflow = typeof extraCredits === "object" && Boolean(extraCredits.honorsAdvancedOverflow);
    return {
      ...course, code: target?.code || course.code, name: record?.name || target?.name || course.name,
      credits: outcome.credits,
      departmentId: record?.departmentId ?? target?.departmentId ?? course.departmentId,
      departmentName: record?.providerName || target?.departmentName || course.departmentName,
      category,
      ...(outcome.external ? { external: true } : {}),
      ...(aiMajorCredits > 0 ? { aiMajorCredits } : {}),
      ...(csieUpperCredits > 0 ? { csieUpperCredits } : {}),
      ...(honorsAdvancedOverflow ? { honorsAdvancedOverflow: true } : {}),
      ...(outcome.partialCreditShortfall > 0 ? { partialCreditShortfall: outcome.partialCreditShortfall, expectedCredits: outcome.expectedCredits } : {}),
      ...(course.inProgress ? { inProgress: true } : {}),
      ...(course.kind || outcome.transfer ? { kind: course.kind || "transfer" } : {}),
      ...(outcome.repeatable ? { repeatable: true } : {}),
      ...(outcome.transfer ? { transfer: true } : {}),
      ...(outcome.honorsRecognized ? { honorsRecognized: true } : {}),
      ...(outcome.matchedTerm ? { matchedTerm: outcome.matchedTerm } : {}),
      ...(outcome.matchedAliasNote ? { matchedAliasNote: outcome.matchedAliasNote } : {}),
      source: outcome.sources?.[0] || "",
    };
  }

  function analyzeTranscript(rules, profile, transcript) {
    const context = graduationContext(rules, profile);
    const { profile: safeProfile, program, general } = context;
    const scopePrograms = array(rules?.programs).filter((item) =>
      String(item.departmentId) === String(safeProfile.departmentId) &&
      String(item.entryYear) === String(safeProfile.entryYear),
    );
    context.oneProgram = scopePrograms.length === 1;
    context.departmentIds = new Set(array(rules?.departments).map(({ id }) => String(id)));
    const data = Array.isArray(transcript) ? { rows: transcript } : transcript || {};
    const rows = array(data.rows);
    const transcriptComplete = data.complete === true && Array.isArray(data.rows);
    const breakdown = Object.fromEntries(BASELINE_KEYS.map((key) => [key, { credits: 0, complete: transcriptComplete, source: "transcript" }]));
    const unresolved = [];
    const excluded = [];
    const completedCourses = [];
    const contributions = [];
    const attempts = new Map();
    const codeToAttemptKey = new Map();
    const overflowCredits = [];
    const partialTransfers = [];
    const index = transcriptIndex(rules, context);
    const flag = (issue, rowIndex, course) => {
      for (const key of issue.affects) breakdown[key].complete = false;
      unresolved.push({ ...issue, rowIndex, name: course?.name || "", courseCode: course?.code || "", term: course?.term || "" });
    };
    const isLegacyCohort = Boolean(safeProfile.entryYear && Number(safeProfile.entryYear) < 112);
    if (!program || program.coverage === "missing") {
      flag({
        code: "missing_program_rules",
        message: isLegacyCohort
          ? `目前內建簡章僅收錄 112–115 級入學規定，${safeProfile.entryYear} 級請透過下方連結查閱本系官網簡章人工核對。`
          : "請確認系所、入學年及修業組別，或開啟下方本系官網簡章連結核對。",
        affects: ["required", "elective", "department_elective"],
      }, null);
    }
    if (!general && !context.postBacNoGeneral) {
      flag({
        code: "missing_general_rules",
        message: isLegacyCohort
          ? `目前內建通識簡章僅收錄 112–115 級，${safeProfile.entryYear} 級通識門檻請對照通識中心官網公告。`
          : "目前缺少該入學年度的通識規則。",
        affects: GE_CREDIT_KEYS.slice(1),
      }, null);
    }
    rows.forEach((input, rowIndex) => {
      const row = input && typeof input === "object" ? input : {};
      const status = transcriptStatus(row);
      if (status === "excluded") {
        excluded.push({ rowIndex, code: "not_earned" });
        return;
      }
      if (status === "unknown") {
        const course = transcriptIdentity(row);
        flag({ code: "unknown_status", message: "成績單顯示審核中或結果未定（可能影響對應類別顯示「≥」或「？」），請於校方確認後重新同步。", affects: numeric(row.credits) === 0 ? [] : transcriptAffects({ ...course, category: row.category }, context) }, rowIndex, course);
        return;
      }
      const outcome = transcriptOutcome(row, context, index);
      if (outcome.issue) {
        flag(outcome.issue, rowIndex, outcome.course);
        if (outcome.issue.code !== "recognition_needed" && (outcome.course.code || outcome.course.name)) completedCourses.push(completedCourse(outcome));
        return;
      }
      if (outcome.category === "excluded_elective") {
        completedCourses.push(completedCourse(outcome));
        excluded.push({ rowIndex, code: "non_graduation_elective" });
        return;
      }
      let key = attemptKey(outcome);
      const outcomeCode = outcome.target?.code || outcome.course?.code || normalize(outcome.record?.code).toUpperCase();
      if (!outcome.repeatable && outcomeCode) {
        if (codeToAttemptKey.has(outcomeCode)) key = codeToAttemptKey.get(outcomeCode);
        else codeToAttemptKey.set(outcomeCode, key);
      }
      if (!attempts.has(key)) attempts.set(key, []);
      attempts.get(key).push({ ...outcome, rowIndex });
    });
    const recognized = [];
    for (const group of attempts.values()) {
      const first = group[0];
      if (group.some((item) => item.category !== first.category || item.credits !== first.credits ||
          item.ownElective !== first.ownElective || item.external !== first.external)) {
        const affects = unique(group.flatMap((item) => transcriptBuckets(item.category, item.ownElective, item.external)));
        flag({ code: "conflicting_repeat", message: "同科目有兩筆以上學分或採認類別不同的紀錄（系統無法自動擇一），請確認後核對學分。", affects }, first.rowIndex, first.course);
        completedCourses.push({ ...completedCourse(first), category: undefined });
        continue;
      }
      for (const duplicate of group.slice(1)) excluded.push({ rowIndex: duplicate.rowIndex, code: "repeat_counted_once" });
      recognized.push(first);
    }
    recognized.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) ||
      Number(!Number.isInteger(a.credits)) - Number(!Number.isInteger(b.credits)) || a.course.term.localeCompare(b.course.term));
    const waivers = applyWaivers(context, recognized.map(completedCourse));
    for (const waiver of waivers) {
      const totals = Object.fromEntries(Object.entries(breakdown).map(([key, item]) => [key, item.credits]));
      const { applied } = allocateCredits(context, totals, "multi_computing", waiver.credits, { substitute: true });
      for (const [key, value] of Object.entries(applied)) breakdown[key].credits += value;
    }
    let aiMajorUsed = 0;
    let csieUpperUsed = 0;
    for (const first of recognized) {
      const totals = Object.fromEntries(Object.entries(breakdown).map(([key, item]) => [key, item.credits]));
      let effectiveItem = first;
      let aiMajorCredits = 0;
      let csieUpperCredits = 0;
      let applied;
      let overflow;
      if (first.aiMajorElective && context.aiMajorElectiveMax > 0) {
        const room = Math.max(0, Number((context.aiMajorElectiveMax - aiMajorUsed).toFixed(6)));
        const ownPart = Math.min(first.credits, room);
        const extPart = Number((first.credits - ownPart).toFixed(6));
        aiMajorUsed = Number((aiMajorUsed + ownPart).toFixed(6));
        aiMajorCredits = ownPart;
        if (ownPart > 0 && extPart > 0) {
          const ownAlloc = allocateCredits(context, totals, "elective", ownPart, { ...first, ownElective: true, external: false });
          const midTotals = { ...totals };
          for (const [k, v] of Object.entries(ownAlloc.applied)) midTotals[k] = (midTotals[k] || 0) + v;
          const extAlloc = allocateCredits(context, midTotals, "elective", extPart, { ...first, ownElective: false, external: true });
          applied = { ...ownAlloc.applied };
          for (const [k, v] of Object.entries(extAlloc.applied)) applied[k] = Number(((applied[k] || 0) + v).toFixed(6));
          overflow = Number((ownAlloc.overflow + extAlloc.overflow).toFixed(6));
          effectiveItem = { ...first, ownElective: true, external: false };
        } else if (ownPart > 0) {
          effectiveItem = { ...first, ownElective: true, external: false };
          ({ applied, overflow } = allocateCredits(context, totals, effectiveItem.category, first.credits, effectiveItem));
        } else {
          effectiveItem = { ...first, ownElective: false, external: true };
          ({ applied, overflow } = allocateCredits(context, totals, effectiveItem.category, first.credits, effectiveItem));
        }
      } else if (first.csieUpperElective && context.aiCsieElectiveMax > 0) {
        const room = Math.max(0, Number((context.aiCsieElectiveMax - csieUpperUsed).toFixed(6)));
        const ownPart = Math.min(first.credits, room);
        const extPart = Number((first.credits - ownPart).toFixed(6));
        csieUpperUsed = Number((csieUpperUsed + ownPart).toFixed(6));
        csieUpperCredits = ownPart;
        if (ownPart > 0 && extPart > 0) {
          const ownAlloc = allocateCredits(context, totals, "elective", ownPart, { ...first, ownElective: true, external: false });
          const midTotals = { ...totals };
          for (const [k, v] of Object.entries(ownAlloc.applied)) midTotals[k] = (midTotals[k] || 0) + v;
          const extAlloc = allocateCredits(context, midTotals, "elective", extPart, { ...first, ownElective: false, external: true });
          applied = { ...ownAlloc.applied };
          for (const [k, v] of Object.entries(extAlloc.applied)) applied[k] = Number(((applied[k] || 0) + v).toFixed(6));
          overflow = Number((ownAlloc.overflow + extAlloc.overflow).toFixed(6));
          effectiveItem = { ...first, ownElective: true, external: false };
        } else if (ownPart > 0) {
          effectiveItem = { ...first, ownElective: true, external: false };
          ({ applied, overflow } = allocateCredits(context, totals, effectiveItem.category, first.credits, effectiveItem));
        } else {
          effectiveItem = { ...first, ownElective: false, external: true };
          ({ applied, overflow } = allocateCredits(context, totals, effectiveItem.category, first.credits, effectiveItem));
        }
      } else {
        ({ applied, overflow } = allocateCredits(context, totals, first.category, first.credits, first));
      }
      const keys = Object.keys(applied).filter((key) => applied[key] > 0 || first.credits === 0);
      for (const [key, value] of Object.entries(applied)) breakdown[key].credits += value;
      if (effectiveItem.category === "elective" && !effectiveItem.ownElective && !effectiveItem.external &&
          !first.records?.every((record) => !countsAsOwnElective(record, context)) && first.credits > 0) {
        flag({ code: "unknown_department_elective", message: "已知是選修學分，請核對是否列入系內選修最低學分。", affects: ["department_elective"] }, first.rowIndex, first.course);
      }
      if (effectiveItem.category === "general" && first.credits > 0) {
        flag({ code: "unknown_general_domain", message: "學分已認列為通識，請確認校方採認的領域。", affects: TRANSCRIPT_GE_KEYS }, first.rowIndex, first.course);
      }
      if (effectiveItem.category === "total" && first.credits > 0) {
        flag({ code: "unknown_credit_bucket", message: "學分已列入總學分，請確認校方採認的類別。", affects: BASELINE_KEYS.slice(1) }, first.rowIndex, first.course);
      }
      const honorsAdvancedOverflow = Boolean(effectiveItem.honorsAdvanced && overflow > 0);
      const course = completedCourse(effectiveItem, { aiMajorCredits, csieUpperCredits, honorsAdvancedOverflow });
      const waiver = waivers.find((item) => item.from === normalize(course.name));
      if (waiver) course.waivedCourse = waiver.to;
      completedCourses.push(course);
      if (effectiveItem.partialCreditShortfall > 0) {
        partialTransfers.push({
          course,
          earnedCredits: effectiveItem.credits,
          expectedCredits: effectiveItem.expectedCredits,
          shortfall: effectiveItem.partialCreditShortfall,
        });
      }
      contributions.push({
        rowIndex: first.rowIndex, course, credits: aiMajorCredits > 0 ? aiMajorCredits : first.credits, keys, applied, sources: first.sources,
        ...(first.matchedTerm ? { matchedTerm: first.matchedTerm } : {}),
        ...(first.honorsRecognized ? { honorsRecognized: true } : {}),
        ...(first.matchedAliasNote ? { matchedAliasNote: first.matchedAliasNote } : {}),
        ...majorCourseEvidence(context, first.records, effectiveItem.ownElective, aiMajorCredits > 0, course),
      });
      if (overflow > 0) {
        const overflowReason = first.noFreeOverflow
          ? "榮譽學程英文專修外加學分（超出通識英文 6 學分上限，依手冊不計入自由選修）"
          : honorsAdvancedOverflow
            ? "超過他系選修上限，未計入畢業總學分（仍符合榮譽學程跨院進階修課門檻）"
            : effectiveItem.external
              ? "超過他系選修上限（若為轉系原系課或專案抵修，請依系辦審核為準）"
              : ((first.record && isGeneral(first.record)) || GE_CREDIT_KEYS.includes(first.category))
                ? "超過通識領域或通識總學分上限"
                : "超過該類別或畢業總學分上限";
        overflowCredits.push({ course, credits: overflow, reason: overflowReason });
      }
    }
    const completed = {};
    const completedLowerBounds = {};
    for (const key of BASELINE_KEYS) {
      const item = breakdown[key];
      item.credits = Number(item.credits.toFixed(6));
      const official = numeric(data.totals?.[key]);
      if (official !== null) {
        item.transcriptCredits = item.credits;
        item.credits = official;
        item.complete = true;
        item.source = "official";
        if (official < item.transcriptCredits) {
          unresolved.push({ code: "official_total_conflict", rowIndex: null, name: "", affects: [key], message: "校方彙總低於逐筆核對學分，已保留校方數字，請確認重修或抵免的採認。" });
        }
      }
      completed[key] = item.complete ? item.credits : null;
      completedLowerBounds[key] = item.complete || item.credits > 0 ? item.credits : null;
    }
    const specialization = context.major ? majorProgress(context, {
      scope: context.major.scope,
      entries: contributions.filter((item) => item.keys.includes("department_elective")),
      complete: breakdown.department_elective.complete && breakdown.department_elective.source !== "official",
    }) : null;
    const recognizedNames = new Set(completedCourses.filter((course) => course.category === "required").map((course) => normalize(course.name)));
    const deptName = departmentName(context.department?.name);
    const satisfiedSubs = new Set();
    if (deptName === "醫務管理學系" && completedCourses.some((c) => normalize(c.name) === normalize("畢業專題研究"))) {
      satisfiedSubs.add(normalize("畢業專題"));
    }
    if (deptName === "醫學影像暨放射科學系") {
      const hasRes = completedCourses.filter((c) => /^專題研究/.test(normalize(c.name))).length >= 2;
      if (hasRes) satisfiedSubs.add(normalize("書報討論"));
    }
    if (deptName === "工商管理學系" && Number(safeProfile.entryYear) === 112) {
      const allNames = new Set(completedCourses.map((c) => normalize(c.name)));
      if (allNames.has(normalize("創新創業實務講座")) && allNames.has(normalize("策略管理"))) {
        satisfiedSubs.add(normalize("企業實習"));
      }
    }
    const requiredGroups = computeRequiredGroups(context, completedCourses, []);
    const studyProgramProgress = computeStudyProgramProgress(rules, context, completedCourses, []);
    const requiredNames = unique(array(program?.requiredCourses)
      .filter((course) => departmentBucket(course, context) === "required" && !isCourseInGroup(course, context))
      .map((course) => course.name));
    const hasUnresolvedRequired = unresolved.some((u) => array(u.affects).includes("required"));
    const completeRequired = Boolean(program?.requiredCourses?.length) &&
      breakdown.required.source !== "official" &&
      !hasUnresolvedRequired &&
      (transcriptComplete || rows.length > 0);
    const missingRequired = completeRequired ? requiredNames.filter((name) => {
      const normalized = normalize(name);
      if (recognizedNames.has(normalized) || satisfiedSubs.has(normalized)) return false;
      const zeroCreditGroup = /^(?:體育|深耕學園)/.test(normalized) && !normalized.includes("(");
      if (zeroCreditGroup && completedCourses.some(({ name }) => normalize(name).startsWith(normalized))) return false;
      const peTypo = /^.{0,2}體育$/.test(normalized) &&
        array(program?.requiredCourses).some((course) => normalize(course.name) === normalized && numeric(course.credits) === 0);
      return !peTypo || !completedCourses.some(({ name, credits }) => /^體育/.test(normalize(name)) && numeric(credits) === 0);
    }) : [];
    return {
      completed, completedLowerBounds, breakdown, unresolved, completedCourses, contributions, excluded, overflowCredits,
      partialTransfers, missingRequired, missingRequiredIncomplete: !transcriptComplete, requiredGroups, studyProgramProgress, program, general, specialization,
      coverage: {
        transcriptComplete, rowCount: rows.length, countedCount: contributions.length,
        unresolvedCount: unresolved.length, program: program?.coverage || (program ? "source_backed" : "missing"),
        general: general ? "source_backed" : "missing",
      },
    };
  }

  return { analyzeTranscript, assessCandidate, evaluate };
});
