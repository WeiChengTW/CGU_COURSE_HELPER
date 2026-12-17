(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUSqliteRules = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const BASELINE_YEARS = [112, 113, 114, 115];
  const FIELDS = {
    graduation_credits: "total",
    required_credits: "required",
    elective_credits: "elective",
    general_education_credits: "general",
  };
  const GENERAL_LABELS = {
    whole_person: "全人領域",
    english: "英文領域",
    core: "核心課程",
    core_arts_credits: "核心課程：藝術與人文思維",
    core_civic_credits: "核心課程：公民與社會探究",
    core_chinese_requirement: "核心課程華語要求",
    core_minimum: "核心課程最低門檻",
    core_semester_limit: "核心課程修課學期上限",
    multi: "多元選修課程",
    multi_minimum: "多元選修最低門檻",
    multi_semester_limit: "多元選修修課學期上限",
    cross_domain_first_year: "跨域學習與實踐大一要求",
    computing_required_ai: "運算思維／人工智慧要求",
    computing_required_health: "運算思維／健康要求",
    computing_required_medical: "運算思維／醫學要求",
    honors_core_substitution: "榮譽學程核心抵免",
    honors_english_substitution: "榮譽學程英文抵免",
    honors_multi_substitution: "榮譽學程多元抵免",
  };
  const HONORS_LABELS = {
    credit_limit_exemption: "學分上限豁免",
    advanced_professional: "進階專業課程",
    scholarship_duration: "獎學金期間",
    course_completion: "課程完成期限",
    certificate: "證書資格",
    gold_continuation: "金質獎續獎門檻",
    silver_continuation: "銀質獎續獎門檻",
  };
  const HONORS_TARGETS = { 核心: "core", 多元: "multi", 英文: "english" };
  const STUDY_PROGRAMS = {
    先進製程設計學程必修: [1, "先進製程設計學程"],
    先進製程設計學程必選: [1, "先進製程設計學程"],
    電子智慧學程: [5, "電子智慧學程"],
    智慧通訊與IoT系統應用技術學程: [6, "智慧通訊與IoT系統應用技術學程"],
    生技產業專業學程: [17, "生技產業專業學程"],
    臨床試驗專業學程: [17, "臨床試驗專業學程"],
    生醫研究專業學程: [17, "生醫研究專業學程"],
    全英生資專業學程: [17, "全英生資專業學程"],
    全英生物資訊專業學程: [17, "全英生資專業學程"],
  };
  // 112/113 生醫系科目表的「生醫研究專業學程」欄被解析進「生技產業專業學程」，
  // 112 的第二頁續表則被標成 department。名單照原始 PDF 該欄抄錄。
  const BIOMEDICAL_RESEARCH = new Set([
    "高等生物化學", "科學寫作", "專題討論(3)", "專題討論(4)", "研究實作(1)", "研究實作(2)", "心血管生理學",
    "學士論文(1)", "學士論文(2)", "神經科學導論", "神經科學導論(奇數年開課)", "細胞與突觸神經生理學(偶數年開課)",
    "生物資訊學", "基因工程與原理", "英文科學寫作與報告", "腫瘤生物學及癌症治療", "胚胎學", "代謝體學", "表觀遺傳學",
    "蛋白質體學", "高等微生物學", "人類分子遺傳學", "細胞分化的生物模式", "發育生物學概論", "藥理學概論",
    "生物演化", "分子病毒學概論", "生命科學研究導論", "量化大數據分析與繪圖",
  ]);
  // 兩個學程欄都列出的課，生技產業專業學程也要保留。
  const BIOMEDICAL_SHARED = new Set(["高等生物化學", "研究實作(1)", "研究實作(2)", "基因工程與原理", "藥理學概論", "高等微生物學"]);
  const STUDY_SUSPENSION = "管理學院/工商管理學系/暑期跨領域學分學程_0bfa35131e36.tables.csv";
  const CHEMICAL_SOURCES = {
    112: "工程學院/化工與材料工程學系/112大學部.pdf_097101d94c51.pdf",
    113: "工程學院/化工與材料工程學系/113大學部.pdf_4baab4da433f.pdf",
    114: "工程學院/化工與材料工程學系/114大學部.pdf_783be841a40e.pdf",
    115: "工程學院/化工與材料工程學系/115大學部.pdf_2482a8272471.pdf",
  };
  const COMPUTER_SOURCES = {
    112: "工程學院/資訊工程學系/112資工系_必選修科目表_1140414系課委會_(修正通過)_1140424.pdf",
    113: "工程學院/資訊工程學系/113資工系_必選修科目表_1140414系課委會_(修正通過)_1140424.pdf",
    114: "工程學院/資訊工程學系/114資工系_必選修科目表_1140414系課委會_(修正通過)_1140424_New.pdf",
    115: "工程學院/資訊工程學系/115資工系大學部_必選修科目表_1150416系課委會_(通過).pdf",
  };

  function splitBiomedicalResearch(rows) {
    return rows.flatMap((row) => {
      if (row.departmentId !== 17 || ![112, 113].includes(row.entryYear)) return [row];
      const research = { ...row, category: "生醫研究專業學程", requirement: "required" };
      if (row.category === "department" && row.entryYear === 112) return [research];
      if (row.category !== "生技產業專業學程" || !BIOMEDICAL_RESEARCH.has(row.name)) return [row];
      return BIOMEDICAL_SHARED.has(row.name) ? [row, research] : [research];
    });
  }

  const identify = (...values) => JSON.stringify(values);
  const distinct = (rows) => [...new Map(rows.map((row) => [JSON.stringify(row), row])).values()];
  const sortedSources = (sources) => [...new Set(sources.filter(Boolean))].sort();
  const compareCohort = (a, b) => a.departmentId - b.departmentId || a.entryYear - b.entryYear || compareText(a.programName, b.programName);

  function compareText(a, b) {
    a ??= "";
    b ??= "";
    return a < b ? -1 : a > b ? 1 : 0;
  }

  function query(db, sql, params = []) {
    const [result] = db.exec(sql, params);
    return result ? result.values.map((values) =>
      Object.fromEntries(result.columns.map((name, index) => [name, values[index]]))) : [];
  }

  function grouped(rows, keyFor) {
    const groups = new Map();
    for (const row of rows) {
      const key = keyFor(row);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return groups;
  }

  function agreed(values) {
    const known = new Set(values.filter((value) => value != null));
    return known.size === 1 ? known.values().next().value : null;
  }

  function supplementalRules(year, sources) {
    const chemical = CHEMICAL_SOURCES[year];
    const computer = COMPUTER_SOURCES[year];
    const source = sources.includes(chemical) ? chemical : sources.includes(computer) ? computer : null;
    if (!source) return [];
    const early = year <= 113;
    const isChemical = source === chemical;
    const [minimum, outsideLimit] = isChemical ? (early ? [13, 4] : [18, 3]) : (early ? [30, 6] : [30, 9]);
    let distribution;
    let outside;
    if (isChemical) {
      const materialCourse = year === 115 ? "碩士班課程「物理冶金」" : "「物理冶金」";
      distribution = early ? "專業選修須包含「綠色製程」、「材料科技」、「生化科技」中的任二領域。" :
        `依就讀組別確認。化學工程組至少選修「綠色製程」及「生化科技」領域課程 5 門，其中須修「單元操作與輸送現象(3)」。材料工程組至少選修「材料科技」領域課程 5 門，其中須修${materialCourse}。`;
      outside = `他系選修至多認列 ${outsideLimit} 學分，包含學院共構選修。體育及全民國防教育軍事訓練選修課程不列入。`;
    } else {
      distribution = "須在「資訊系統設計」、「資訊應用技術」、「計算機網路技術」、「人工智慧」四領域中選二，每個選定領域至少修滿 12 學分。跨領域課程只擇一領域認列。";
      outside = `他系選修及學院共構課程合計至多認列 ${outsideLimit} 學分。通識、體育選修及全民國防教育軍事訓練課程不列入。`;
      if (!early) outside += "人工智慧學系開設的大三以上課程可認列為資工系「人工智慧」領域選修，最多 12 學分，另計於上述 9 學分上限之外。";
    }
    const checks = [
      ["department_elective_minimum", "系選修最低學分", minimum, `系選修至少修滿 ${minimum} 學分。`],
      ["major_field_distribution", "專業選修領域", null, distribution],
      ["other_department_elective_limit", "他系選修採認上限", outsideLimit, outside],
      ["physical_education", "體育必修", 0, "大一、大二須完成體育必修，課程為 0 學分。"],
    ];
    if (early) checks.push(["deep_cultivation", "深耕學園必修", 0, "須完成深耕學園必修，課程為 0 學分。"]);
    return checks.map(([key, label, credits, description]) => ({
      key, label, credits, threshold: null, unit: credits == null ? null : "學分", description, source,
    }));
  }

  function requiredCourses(db) {
    const rows = query(db, `
      SELECT o.department_id AS departmentId, o.applicable_entry_year AS entryYear,
             COALESCE(cr.program_name, '大學部') AS programName,
             c.course_code AS code, c.name, COALESCE(o.credits, c.credits) AS credits,
             o.category, o.requirement, o.grade_year AS gradeYear, o.semester, o.notes, s.path AS source
      FROM course_offerings AS o
      JOIN courses AS c ON c.id = o.course_id
      LEFT JOIN curricula AS cr ON cr.id = o.curriculum_id
      LEFT JOIN source_documents AS s ON s.id = o.source_document_id
      WHERE c.provider_unit_type = 'department' AND o.requirement = 'required'
        AND o.department_id IS NOT NULL AND o.applicable_entry_year IS NOT NULL
      ORDER BY o.department_id, o.applicable_entry_year, c.name, c.course_code, o.category, o.id
    `);
    const groups = grouped(rows, (row) => identify(row.departmentId, row.entryYear, row.programName));
    for (const [key, group] of groups) {
      const courses = grouped(group, (row) => identify(
        row.code, row.name, row.credits, row.category, row.gradeYear, row.semester, row.notes,
      ));
      groups.set(key, [...courses.values()].map(([first, ...others]) => {
        const { departmentId, entryYear, programName, source, ...course } = first;
        return { ...course, sources: [...new Set([source, ...others.map((row) => row.source)].filter(Boolean))] };
      }).sort((a, b) => compareText(a.name, b.name) || compareText(a.code, b.code) || compareText(a.category, b.category)));
    }
    return groups;
  }

  function programs(db, departments, general) {
    const curricula = query(db, `
      SELECT c.id, c.department_id, c.applicable_entry_year, c.program_name, c.source_document_id,
             c.graduation_credits, c.required_credits, c.elective_credits, c.general_education_credits, s.path AS source
      FROM curricula AS c LEFT JOIN source_documents AS s ON s.id = c.source_document_id
      ORDER BY c.department_id, c.applicable_entry_year, c.program_name, c.id
    `);
    const requirements = query(db, `
      SELECT p.*, s.path AS source
      FROM program_requirements AS p LEFT JOIN source_documents AS s ON s.id = p.source_document_id
      ORDER BY p.department_id, p.applicable_entry_year, p.requirement_type, p.id
    `);
    const groups = new Map();
    const byCurriculum = new Map();
    const bySource = new Map();
    const coverage = new Set();
    function group(departmentId, entryYear, programName = "大學部") {
      const key = identify(departmentId, entryYear, programName);
      if (!groups.has(key)) groups.set(key, { departmentId, entryYear, programName, curricula: [], rules: [] });
      coverage.add(identify(departmentId, entryYear));
      return groups.get(key);
    }
    for (const row of curricula) {
      const record = group(row.department_id, row.applicable_entry_year, row.program_name);
      record.curricula.push(row);
      byCurriculum.set(row.id, record);
      const sourceKey = identify(record.departmentId, record.entryYear, row.source_document_id);
      if (!bySource.has(sourceKey)) bySource.set(sourceKey, new Set());
      bySource.get(sourceKey).add(record);
    }
    for (const row of requirements) {
      const { department_id: departmentId, applicable_entry_year: entryYear, source_document_id: sourceId } = row;
      const known = byCurriculum.get(row.curriculum_id);
      const targets = known?.departmentId === departmentId && known.entryYear === entryYear
        ? [known] : bySource.get(identify(departmentId, entryYear, sourceId)) || [group(departmentId, entryYear)];
      for (const record of targets) record.rules.push(row);
    }
    const years = new Set([...BASELINE_YEARS, ...general.map((row) => row.entryYear)]);
    for (const { id } of departments) for (const year of years) {
      if (!coverage.has(identify(id, year))) group(id, year);
    }
    const required = requiredCourses(db);
    return [...groups.values()].map((record) => {
      const { departmentId, entryYear, programName, curricula, rules } = record;
      const sources = sortedSources([...curricula, ...rules].map((row) => row.source));
      const requirements = Object.fromEntries(Object.entries(FIELDS).map(([column, key]) => [key, agreed([
        ...curricula.map((row) => row[column]),
        ...rules.filter((row) => row.requirement_type === column).map((row) => row.required_credits),
      ])]));
      if (entryYear === 113 && sources.includes(CHEMICAL_SOURCES[113]) && requirements.general === 28) requirements.general = 29;
      const programRules = distinct(rules.map((row) => ({
        key: row.requirement_type, credits: row.required_credits, threshold: row.threshold_value,
        unit: row.unit, description: row.description, source: row.source,
      })));
      return {
        departmentId, entryYear, programName, requirements, sources,
        rules: [...programRules, ...supplementalRules(entryYear, sources)],
        requiredCourses: required.get(identify(departmentId, entryYear, programName)) || [],
        coverage: curricula.length || rules.length ? "source_backed" : "missing",
      };
    }).sort(compareCohort);
  }

  function generalRules(db) {
    const rows = query(db, `
      SELECT g.academic_year, g.requirement_type, g.required_credits, g.threshold_value, g.description, s.path AS source
      FROM general_requirements AS g LEFT JOIN source_documents AS s ON s.id = g.source_document_id
      ORDER BY g.academic_year, g.requirement_type, g.id
    `);
    return [...grouped(rows, (row) => row.academic_year)].map(([entryYear, group]) => {
      const requirements = [...grouped(group, (row) => row.requirement_type)].map(([key, items]) => {
        const descriptions = grouped(items, (row) => row.description.replace(/\s/g, ""));
        return {
          key, label: GENERAL_LABELS[key] || key,
          credits: agreed(items.map((row) => row.required_credits)),
          threshold: agreed(items.map((row) => row.threshold_value)),
          description: [...descriptions.values()].map(([row]) => row.description).join("\n"),
          sources: sortedSources(items.map((row) => row.source)),
        };
      });
      const substitutions = requirements.flatMap((rule) => {
        const match = /^honors_(core|multi|english)_substitution$/.exec(rule.key);
        return match ? [{
          key: rule.key, target: match[1], credits: rule.credits,
          eligibilityText: rule.description, sources: rule.sources,
        }] : [];
      });
      return { entryYear, requirements, substitutions, sources: sortedSources(group.map((row) => row.source)) };
    });
  }

  function honorsPrograms(db) {
    const programs = query(db, `
      SELECT h.id, h.academic_year AS entryYear, h.program_name AS programName, h.notes, s.path AS source
      FROM honors_programs AS h LEFT JOIN source_documents AS s ON s.id = h.source_document_id
      ORDER BY h.academic_year, h.id
    `);
    const requirements = grouped(query(db, `
      SELECT h.id AS programId, r.requirement_type AS key, r.required_credits AS credits,
             r.threshold_value AS threshold, r.description, s.path AS source
      FROM honors_programs AS h
      JOIN honors_requirements AS r ON r.honors_program_id = h.id
      LEFT JOIN source_documents AS s ON s.id = h.source_document_id
      ORDER BY h.academic_year, r.id
    `), (row) => row.programId);
    const courses = grouped(query(db, `
      SELECT h.id AS programId, c.name, COALESCE(o.credits, c.credits) AS credits, o.requirement, o.category,
             c.provider_name AS providerName, o.grade_year AS gradeYear, o.semester, o.notes, s.path AS source
      FROM honors_programs AS h
      JOIN course_offerings AS o ON o.academic_year = h.academic_year AND o.source_document_id = h.source_document_id
      JOIN courses AS c ON c.id = o.course_id
      LEFT JOIN source_documents AS s ON s.id = o.source_document_id
      WHERE c.provider_unit_type = 'honors'
      ORDER BY h.academic_year, o.id
    `), (row) => row.programId);
    return programs.map(({ id, source, ...program }) => {
      const required = distinct((requirements.get(id) || []).map(({ programId, ...row }) => ({
        ...row, label: HONORS_LABELS[row.key] || row.key,
      })));
      const offered = (courses.get(id) || []).map(({ programId, ...row }) => row);
      const substitutions = offered.flatMap((course) => {
        const match = /(?:抵修|抵免|抵)\s*通識\s*(核心|多元|英文)[^。；，、]*?(\d+(?:\.\d+)?)\s*學分/.exec(course.notes || "");
        return match ? [{
          courseName: course.name, target: HONORS_TARGETS[match[1]], credits: Number(match[2]),
          courseCredits: course.credits, eligibilityText: course.notes, source: course.source,
        }] : [];
      });
      return {
        ...program, sources: sortedSources([source, ...required.map((row) => row.source)]),
        requirements: required, courses: offered, substitutions,
      };
    });
  }

  function studyPrograms(db) {
    const categories = Object.keys(STUDY_PROGRAMS);
    const rows = splitBiomedicalResearch(query(db, `
      SELECT o.department_id AS departmentId, o.applicable_entry_year AS entryYear, o.category, c.course_code AS code, c.name,
             COALESCE(o.credits, c.credits) AS credits, o.requirement, o.grade_year AS gradeYear,
             o.semester, o.notes, s.path AS source
      FROM course_offerings AS o JOIN courses AS c ON c.id = o.course_id
      LEFT JOIN source_documents AS s ON s.id = o.source_document_id
      WHERE o.applicable_entry_year >= 112 AND (o.category IN (${categories.map(() => "?").join(",")})
        OR (o.department_id = 17 AND o.applicable_entry_year = 112 AND o.category = 'department'))
      ORDER BY o.department_id, o.applicable_entry_year, o.category, c.name, c.course_code, o.id
    `, categories));
    const groups = grouped(rows, (row) => identify(...STUDY_PROGRAMS[row.category], row.entryYear));
    const paused = query(db, "SELECT 1 FROM source_documents WHERE path = ?", [STUDY_SUSPENSION]).length > 0;
    const payload = [...groups.values()].map((group) => {
      const selected = group[0];
      const [departmentId, programName] = STUDY_PROGRAMS[selected.category];
      const { entryYear } = selected;
      let recommendation = {
        signal: "exact_cohort_and_source_category", eligible: true,
        note: "來源列出此系所與入學年度的學程課程。是否能申請或完成學程仍須依系所公告確認。",
      };
      let creditTreatment = {
        kind: "course_rows_only", totalCredits: null, note: "來源未提供可安全彙總的學程總學分，介面不得自行推導。",
      };
      const sources = sortedSources(group.map((row) => row.source));
      if (programName === "電子智慧學程") {
        const [gate] = query(db, `
          SELECT p.required_credits AS totalCredits, p.threshold_value AS threshold, p.description AS note, s.path AS source
          FROM program_requirements AS p LEFT JOIN source_documents AS s ON s.id = p.source_document_id
          WHERE p.department_id = ? AND p.applicable_entry_year = ?
            AND p.requirement_type IN ('e_wise_credits', 'summer_ewise')
          ORDER BY p.id LIMIT 1
        `, [departmentId, entryYear]);
        if (gate) {
          creditTreatment = { kind: "explicit_gate", ...gate };
          Object.assign(recommendation, {
            signal: "explicit_source_gate", track: "暑期學制",
            eligibility: "常規學制與暑期學制二擇一，電子智慧學程門檻只適用於暑期學制。",
          });
          if (gate.source && !sources.includes(gate.source)) sources.push(gate.source);
          sources.sort();
        }
      }
      if (programName === "先進製程設計學程") {
        if (entryYear <= 114) Object.assign(recommendation, {
          signal: "explicit_source_gate", eligibility: "申請後可選修學程課程，以抵免灰格內系定必修。",
          requiredCredits: 12, choiceCredits: 5,
          incompleteTreatment: "未完成時「工廠操作實務」可抵「程序設計」，其他課程學分列為「綠色製程」領域專業選修。",
        });
        if (paused) {
          Object.assign(recommendation, {
            signal: "conflicting_sources", eligible: false,
            note: "入學年度科目表列有學程及抵免方式，暑期跨領域學程清單則列為 112 入學年起停辦。請向系辦確認目前適用方式。",
          });
          sources.push(STUDY_SUSPENSION);
        }
      }
      return {
        departmentId, entryYear, programName, sources,
        sourceCategories: [...new Set(group.map((row) => row.category))],
        courses: distinct(group.map(({ entryYear, departmentId, ...course }) => course)), recommendation, creditTreatment,
      };
    });
    const biomedicalSources = query(db, `
      SELECT applicable_entry_year AS entryYear, path FROM source_documents
      WHERE department_id = 17 AND document_kind = 'department_curriculum' AND path LIKE '%.pdf%'
      ORDER BY path
    `);
    for (const [entryYear, sources] of grouped(biomedicalSources, (row) => row.entryYear)) {
      if (!BASELINE_YEARS.includes(entryYear)) continue;
      const choices = ["生醫研究專業學程", "生技產業專業學程", "臨床試驗專業學程", "全英生物資訊專業學程"];
      if (entryYear <= 113) choices.push("基礎臨床試驗學程(暑期制)");
      payload.push({
        departmentId: 17, entryYear, programName: "生醫系專業學程", sourceCategories: [], courses: [],
        sources: sources.map((row) => row.path),
        recommendation: {
          signal: "explicit_source_gate", eligible: true, eligibility: "畢業前至少完成一個生醫系專業學程。", choices,
          note: "這是至少完成一個選項的 OR 門檻，不能把所有選項學分相加。雙主修例外與系辦審核依來源文字辦理。",
        },
        creditTreatment: {
          kind: "choice_gate", totalCredits: null, note: "來源要求至少完成一個列出的學程，未提供可安全合併的共同總學分。",
        },
      });
    }
    return payload.sort(compareCohort);
  }

  function catalogCourses(db) {
    return splitBiomedicalResearch(query(db, `
      SELECT DISTINCT c.course_code AS code, c.name, o.department_id AS departmentId,
             o.applicable_entry_year AS entryYear, o.category, o.requirement,
             COALESCE(o.credits, c.credits) AS credits, o.academic_year AS academicYear, o.semester,
             CASE WHEN c.provider_unit_type = 'department' THEN cr.program_name END AS programName,
             c.provider_unit_type AS providerType, c.provider_name AS providerName,
             CASE WHEN c.provider_unit_type = 'general_center' THEN o.notes END AS notes,
             CASE WHEN c.provider_unit_type = 'general_center' THEN o.instructor END AS instructor,
             CASE WHEN c.provider_unit_type = 'general_center' THEN s.path END AS source
      FROM courses AS c
      JOIN course_offerings AS o ON o.course_id = c.id
      LEFT JOIN curricula AS cr ON cr.id = o.curriculum_id
      LEFT JOIN source_documents AS s ON s.id = o.source_document_id
      ORDER BY c.name, code, departmentId, entryYear, academicYear, o.semester, o.category, o.requirement,
               credits, providerType, providerName, programName
    `));
  }

  function departmentUrls(db) {
    const urls = new Map();
    const manifests = query(db, "SELECT department_id AS departmentId, extracted_text AS extractedText FROM source_documents WHERE file_name = 'manifest.json'");
    for (const row of manifests) {
      if (!row.extractedText) continue;
      try {
        const items = JSON.parse(row.extractedText);
        if (!Array.isArray(items)) continue;
        const start = items.find((item) => item && item.source === "start" && item.final_url);
        if (start && !urls.has(row.departmentId)) urls.set(row.departmentId, String(start.final_url));
      } catch (_) {
        // Ignore malformed manifest entries.
      }
    }
    return urls;
  }

  function readRules(db, source) {
    const officialUrls = departmentUrls(db);
    const departments = query(db, "SELECT id, name, college FROM departments ORDER BY id")
      .map((dept) => ({ ...dept, officialUrl: officialUrls.get(dept.id) || "" }));
    const general = generalRules(db);
    const payload = {
      version: 1, source, departments, general,
      programs: programs(db, departments, general),
      honors: honorsPrograms(db), studyPrograms: studyPrograms(db), courses: catalogCourses(db),
    };
    if (["departments", "programs", "general", "courses"].some((key) => !payload[key].length)) {
      throw new Error("SQLite 缺少系所、通識或課程資料");
    }
    return payload;
  }

  let sqliteModule;

  async function open(bytes, initialize, source) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const header = new TextDecoder().decode(data.subarray(0, 16));
    if (header !== "SQLite format 3\0") throw new Error("檔案格式不是 SQLite");
    if (typeof initialize !== "function") throw new Error("SQLite 元件尚未載入，請重新載入擴充功能");
    sqliteModule ??= initialize().catch((error) => {
      sqliteModule = undefined;
      throw error;
    });
    const SQLite = await sqliteModule;
    const db = new SQLite.Database(data);
    try {
      db.run("PRAGMA trusted_schema = OFF; PRAGMA query_only = ON");
      return readRules(db, source);
    } finally {
      db.close();
    }
  }

  return { open };
});
