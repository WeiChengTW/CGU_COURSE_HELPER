(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUProfileDetect = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const ALIASES = {
    化材系: "化工與材料工程學系",
    化工系: "化工與材料工程學系",
    化工與材料系: "化工與材料工程學系",
    機械系: "機械工程學系",
    醫工系: "生物醫學工程學系",
    生醫工程系: "生物醫學工程學系",
    資工系: "資訊工程學系",
    電子系: "電子工程學系",
    電機系: "電機工程學系",
    人工智慧系: "人工智慧學系",
    AI系: "人工智慧學系",
    工管系: "工商管理學系",
    工設系: "工業設計學系",
    數金系: "數位金融科技學系",
    數位金融系: "數位金融科技學系",
    資管系: "資訊管理學系",
    醫管系: "醫務管理學系",
    中醫系: "中醫學系(雙主修_單修)",
    中醫學系: "中醫學系(雙主修_單修)",
    呼治系: "呼吸治療學系",
    後護系: "學士後護理學系",
    學士後護理系: "學士後護理學系",
    物治系: "物理治療學系",
    生醫系: "生物醫學系",
    職治系: "職能治療學系",
    護理系: "護理學系",
    醫放系: "醫學影像暨放射科學系",
    放射系: "醫學影像暨放射科學系",
    醫技系: "醫學生物技術暨檢驗學系",
    醫檢系: "醫學生物技術暨檢驗學系",
    醫科學程: "醫學科學學士學位學程",
    醫學科學學程: "醫學科學學士學位學程",
    醫學系: "醫學系",
  };

  function normalize(value) {
    return String(value || "").replace(/\s+/g, "").trim();
  }

  function toRocYear(rawYear) {
    const num = Number(rawYear);
    if (!Number.isInteger(num)) return null;
    if (num >= 100 && num <= 199) return num;
    if (num >= 1 && num <= 99) return 100 + num;
    return null;
  }

  /**
   * Parse CGU student banner text such as:
   *   "資工系12級甲班 B1229012 洪偉城"
   * Returns only { departmentRaw, entryYear } without retaining student ID or name.
   */
  function parseCohortText(text) {
    const raw = String(text || "").trim();
    if (!raw) return null;

    const cohortMatch = raw.match(/([\u4e00-\u9fffA-Za-z]+?(?:學系|學程|系))\s*(\d{2,3})\s*級/);
    if (cohortMatch) {
      const departmentRaw = normalize(cohortMatch[1]);
      const entryYear = toRocYear(cohortMatch[2]);
      if (departmentRaw && entryYear) {
        return { departmentRaw, entryYear };
      }
    }

    const idMatch = raw.match(/([\u4e00-\u9fffA-Za-z]+?(?:學系|學程|系)).*?\b[BDM](\d{2})\d{5}\b/i);
    if (idMatch) {
      const departmentRaw = normalize(idMatch[1]);
      const entryYear = toRocYear(idMatch[2]);
      if (departmentRaw && entryYear) {
        return { departmentRaw, entryYear };
      }
    }

    return null;
  }

  function extractCohortFromDocument(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") return null;
    const selectors = [".col-lg-6", "main div", "h4", "h5", "p"];
    for (const selector of selectors) {
      for (const node of doc.querySelectorAll(selector)) {
        const text = node?.textContent;
        if (!text || text.length > 120) continue;
        const parsed = parseCohortText(text);
        if (parsed) return parsed;
      }
    }
    return null;
  }

  function extractCohortFromHtml(html) {
    const source = String(html || "");
    if (!source) return null;
    if (typeof DOMParser === "function") {
      try {
        const doc = new DOMParser().parseFromString(source, "text/html");
        const found = extractCohortFromDocument(doc);
        if (found) return found;
      } catch (_) {
        // Fallback to regex scan below.
      }
    }
    const stripped = source.replace(/<[^>]+>/g, " ");
    return parseCohortText(stripped);
  }

  function isSubsequence(needle, haystack) {
    let i = 0;
    for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
      if (haystack[j] === needle[i]) i += 1;
    }
    return i === needle.length;
  }

  function matchDepartmentId(departmentRaw, departments) {
    if (!departmentRaw || !Array.isArray(departments) || !departments.length) return "";
    const key = normalize(departmentRaw);
    const exact = departments.find((dept) => normalize(dept.name) === key);
    if (exact) return String(exact.id);

    const aliasTarget = ALIASES[key];
    if (aliasTarget) {
      const aliased = departments.find((dept) => normalize(dept.name) === normalize(aliasTarget));
      if (aliased) return String(aliased.id);
    }

    const stem = key.replace(/(?:學系|學程|系)$/, "");
    if (stem.length >= 2) {
      const matches = departments.filter((dept) => isSubsequence(stem, normalize(dept.name)));
      if (matches.length === 1) return String(matches[0].id);
    }

    return "";
  }

  return {
    parseCohortText,
    extractCohortFromDocument,
    extractCohortFromHtml,
    matchDepartmentId,
  };
});
