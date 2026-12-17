(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUGpa = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const SCALES = {
    cgu4: {
      id: "cgu4",
      label: "長庚 4.0 制",
      max: 4.0,
      fullScoreThreshold: 80,
      cutoffs: [
        { min: 80, gp: 4.0, letter: "A" },
        { min: 70, gp: 3.0, letter: "B" },
        { min: 60, gp: 2.0, letter: "C" },
        { min: 50, gp: 1.0, letter: "D" },
        { min: 0, gp: 0.0, letter: "F" },
      ],
    },
    tw43: {
      id: "tw43",
      label: "4.3 制對照",
      max: 4.3,
      fullScoreThreshold: 90,
      cutoffs: [
        { min: 90, gp: 4.3, letter: "A+" },
        { min: 85, gp: 4.0, letter: "A" },
        { min: 80, gp: 3.7, letter: "A-" },
        { min: 77, gp: 3.3, letter: "B+" },
        { min: 73, gp: 3.0, letter: "B" },
        { min: 70, gp: 2.7, letter: "B-" },
        { min: 67, gp: 2.3, letter: "C+" },
        { min: 63, gp: 2.0, letter: "C" },
        { min: 60, gp: 1.7, letter: "C-" },
        { min: 50, gp: 1.0, letter: "D" },
        { min: 0, gp: 0.0, letter: "F" },
      ],
    },
  };

  function resolveScale(scaleId) {
    return SCALES[scaleId] || SCALES.cgu4;
  }

  function scoreToGrade(score, scaleId = "cgu4") {
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100) {
      return null;
    }
    const scale = resolveScale(scaleId);
    for (const band of scale.cutoffs) {
      if (score >= band.min) return { gp: band.gp, letter: band.letter };
    }
    return { gp: 0.0, letter: "F" };
  }

  function parseTermKey(term) {
    const match = /^(\d{2,3})-(\d)$/.exec(String(term || ""));
    if (!match) return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, String(term || "")];
    return [Number(match[1]), Number(match[2]), String(term)];
  }

  function compareTerms(a, b) {
    const [ay, as, al] = parseTermKey(a);
    const [by, bs, bl] = parseTermKey(b);
    if (ay !== by) return ay - by;
    if (as !== bs) return as - bs;
    return al.localeCompare(bl);
  }

  function normalizeCourseText(value) {
    return String(value ?? "").normalize("NFKC").replace(/\s+/g, "").replace(/台/g, "臺").toLowerCase();
  }

  function resolveFailedCourseCredits(row, rules) {
    const courses = Array.isArray(rules?.courses) ? rules.courses : [];
    if (!courses.length) return 0;
    const code = normalizeCourseText(row.code).toUpperCase();
    const name = normalizeCourseText(row.name);
    const dept = normalizeCourseText(row.departmentName);
    let matches = code
      ? courses.filter((c) => normalizeCourseText(c.code).toUpperCase() === code && (!name || normalizeCourseText(c.name) === name))
      : [];
    if (!matches.length && name) {
      matches = courses.filter((c) => normalizeCourseText(c.name) === name &&
        (!dept || !c.providerName || normalizeCourseText(c.providerName) === dept));
    }
    const creditValues = [...new Set(matches.map((c) => Number(c.credits)).filter((v) => Number.isFinite(v) && v > 0))];
    return creditValues.length === 1 ? creditValues[0] : 0;
  }

  function evaluate(transcript, scaleId = "cgu4", rules = null) {
    const scale = resolveScale(scaleId);
    const rows = Array.isArray(transcript?.rows) ? transcript.rows : [];
    let excludedTransferCount = 0;
    let excludedNonNumericCount = 0;
    let excludedZeroCreditCount = 0;
    let failedWithKnownCredits = 0;
    let failedMissingCredits = 0;
    let hasNumericNonTransfer = false;
    let hasPassedCreditedNonTransfer = false;

    const grouped = new Map();

    for (const row of rows) {
      if (!row) continue;
      if (row.kind === "transfer" ||
          /^(?:exemption|waiver|免修)$/.test(String(row.kind || "").toLowerCase()) ||
          /^(?:免修|抵免|exempt|exempted|waived)$/.test(normalizeCourseText(row.gradeText))) {
        excludedTransferCount += 1;
        continue;
      }

      const hasNumericScore = typeof row.score === "number" && Number.isFinite(row.score);
      if (hasNumericScore) hasNumericNonTransfer = true;
      if (row.passed === true && row.credits > 0) hasPassedCreditedNonTransfer = true;

      if (!hasNumericScore) {
        if (row.passed === true && row.credits > 0) excludedNonNumericCount += 1;
        continue;
      }

      let weight = 0;
      if (row.passed === false) {
        weight = row.courseCredits > 0 ? row.courseCredits : resolveFailedCourseCredits(row, rules);
        if (weight <= 0) {
          failedMissingCredits += 1;
          continue;
        }
        failedWithKnownCredits += 1;
      } else if (row.passed === true) {
        weight = row.credits > 0 ? row.credits : 0;
        if (weight <= 0) {
          excludedZeroCreditCount += 1;
          continue;
        }
      } else {
        continue;
      }

      const grade = scoreToGrade(row.score, scale.id);
      if (!grade) continue;

      const termKey = row.term || "未分類";
      if (!grouped.has(termKey)) grouped.set(termKey, []);
      grouped.get(termKey).push({
        code: row.code || "",
        name: row.name || "",
        score: row.score,
        credits: weight,
        gp: grade.gp,
        letter: grade.letter,
        passed: row.passed,
        belowTop: grade.gp < scale.max,
      });
    }

    const needsResync = hasPassedCreditedNonTransfer && !hasNumericNonTransfer;
    const sortedTermKeys = [...grouped.keys()].sort(compareTerms);
    const terms = [];
    const belowTopCourses = [];
    let cumCredits = 0;
    let cumGradePoints = 0;
    let cumWeightedScore = 0;
    let courseCount = 0;

    for (const term of sortedTermKeys) {
      const courses = grouped.get(term);
      let termCredits = 0;
      let termGradePoints = 0;
      let termWeightedScore = 0;
      for (const course of courses) {
        termCredits += course.credits;
        termGradePoints += course.gp * course.credits;
        termWeightedScore += course.score * course.credits;
        courseCount += 1;
        if (course.belowTop) belowTopCourses.push({ term, ...course });
      }
      cumCredits += termCredits;
      cumGradePoints += termGradePoints;
      cumWeightedScore += termWeightedScore;
      terms.push({
        term,
        credits: termCredits,
        termGpa: termCredits > 0 ? termGradePoints / termCredits : 0,
        cumulativeGpa: cumCredits > 0 ? cumGradePoints / cumCredits : 0,
        averageScore: termCredits > 0 ? termWeightedScore / termCredits : 0,
        courses,
      });
    }

    return {
      scale,
      gpa: cumCredits > 0 ? cumGradePoints / cumCredits : 0,
      averageScore: cumCredits > 0 ? cumWeightedScore / cumCredits : 0,
      totalCredits: cumCredits,
      totalGradePoints: cumGradePoints,
      courseCount,
      terms,
      belowTopCourses,
      failedWithKnownCredits,
      failedMissingCredits,
      excludedZeroCreditCount,
      excludedTransferCount,
      excludedNonNumericCount,
      needsResync,
    };
  }

  function simulate(summary, addedCredits, expectedScore, scaleId) {
    if (!summary || !(summary.totalCredits > 0)) return null;
    if (typeof addedCredits !== "number" || !Number.isFinite(addedCredits) || addedCredits <= 0) return null;
    const resolvedScaleId = scaleId || summary.scale?.id || "cgu4";
    const grade = scoreToGrade(expectedScore, resolvedScaleId);
    if (!grade) return null;
    const totalCredits = summary.totalCredits + addedCredits;
    const totalGradePoints = summary.totalGradePoints + grade.gp * addedCredits;
    const gpa = totalGradePoints / totalCredits;
    const averageScore = (summary.averageScore * summary.totalCredits + expectedScore * addedCredits) / totalCredits;
    return {
      gpa,
      delta: gpa - summary.gpa,
      totalCredits,
      averageScore,
      addedGp: grade.gp,
      addedLetter: grade.letter,
    };
  }

  return { SCALES, scoreToGrade, evaluate, simulate };
});
