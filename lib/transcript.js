(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CGUTranscript = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";

  const tidy = (value) => String(value ?? "").normalize("NFKC").trim();
  const normalized = (value) => tidy(value).replace(/\s+/g, "").replace(/台/g, "臺").toLowerCase();
  const HEADINGS = {
    year: ["年", "學年", "學年度", "year"],
    semester: ["學期", "semester"],
    code: ["科目代號", "課程代碼", "coursecode"],
    name: ["課程名稱", "科目名稱", "coursetitle"],
    score: ["成績", "grade", "score"],
    credits: ["實得學分", "realcredits", "earnedcredits"],
    transferCredits: ["學分", "credits"],
    approval: ["核准", "核准結果", "approved"],
  };

  function amount(value) {
    const raw = tidy(value);
    if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
    const number = Number(raw);
    return Number.isFinite(number) && number <= 40 ? number : null;
  }

  function matchColumns(table, names) {
    const headers = [...(table?.tHead?.rows[0]?.cells || [])].map((cell) => normalized(cell.textContent));
    const columns = Object.fromEntries(names.map((key) => [key, headers.findIndex((value) => HEADINGS[key].includes(value))]));
    return Object.values(columns).every((index) => index >= 0) ? columns : null;
  }

  function parseTable(table, transfer = false) {
    const creditsKey = transfer ? "transferCredits" : "credits";
    const columns = matchColumns(table, ["year", "semester", "code", "name", creditsKey, transfer ? "approval" : "score"]);
    if (!columns) return null;
    const result = { rows: [], skipped: 0 };
    for (const body of table.tBodies) for (const row of body.rows) {
      if (row.cells.length <= 1) continue;
      const get = (key) => tidy(row.cells[columns[key]]?.textContent);
      const code = get("code").toUpperCase();
      const name = get("name");
      if (!name || !/^[a-z0-9]{3,12}$/i.test(code)) {
        result.skipped += 1;
        continue;
      }
      const year = get("year");
      const semester = get("semester");
      const term = /^\d{2,3}$/.test(year) && /^[123]$/.test(semester) ? `${year}-${semester}` : "";
      const displayedCredit = get(creditsKey);
      const credits = amount(displayedCredit);
      const record = { code, name, term, credits };
      if (transfer) {
        const status = normalized(get("approval"));
        const textApproved = /^(已核准|核准|通過|approved|yes|y|true)$/.test(status);
        const rejected = /^(未核准|未通過|不核准|駁回|rejected|denied|no|n|false)$/.test(status);
        const approved = amount(status) ?? (textApproved ? credits : null);
        if (approved > 0 || (approved === 0 && !rejected && (credits === 0 || textApproved))) result.rows.push({
          ...record,
          credits: approved,
          ...(credits !== null ? { originalCredits: credits } : {}),
          ...(textApproved ? { approvalTextOnly: true } : {}),
          kind: "transfer", status: "approved", passed: true, recognized: true,
        });
        else if (approved === null && !rejected) {
          result.rows.push({ ...record, kind: "transfer", status: "unconfirmed" });
        }
        continue;
      }
      const rawScore = get("score");
      const grade = normalized(rawScore);
      const numericGrade = /^\d+(?:\.\d+)?$/.test(grade) ? Number(grade) : null;
      if (numericGrade !== null) record.score = numericGrade;
      else if (rawScore) record.gradeText = rawScore;
      if (/^(免修|抵免|exempt|exempted|waived)$/.test(grade)) {
        record.passed = true;
        record.kind = "exemption";
        record.recognized = true;
        if (credits > 0) record.recognizedCredits = credits;
        else record.credits = credits ?? 0;
      } else if (credits > 0) record.passed = true;
      else if (credits === 0 && (/^(p|pass|passed|通過|及格|合格)$/.test(grade) || (numericGrade !== null && numericGrade >= 60))) {
        record.passed = true;
      } else if (/^(f|w|fail|failed|withdrawn|withdrawal|未通過|不及格|不合格|退選|停修)$/.test(grade) ||
          (displayedCredit === "--" && numericGrade !== null) ||
          (credits === 0 && numericGrade !== null && numericGrade < 60)) {
        record.credits = 0;
        record.passed = false;
      }
      result.rows.push(record);
    }
    return result;
  }

  function readPage(doc) {
    const grades = parseTable(doc.querySelector("main #tab0 table.mt1, main #tab0 table"));
    if (!grades?.rows.length) return null;
    const transfers = parseTable(doc.querySelector("main #tab1 table.mt2, main #tab1 table"), true);
    const passedWithKnownCredits = grades.rows.filter((row) => row.passed === true && row.credits >= 0);
    const known = new Set(passedWithKnownCredits.map((row) => `${row.code}:${row.credits}`));
    const credited = passedWithKnownCredits.filter((row) => row.credits > 0);
    const reportedCredits = Number(credited.reduce((sum, row) => sum + row.credits, 0).toFixed(6));
    const rows = [
      ...grades.rows,
      ...(transfers?.rows || []).filter((row) => !known.has(`${row.code}:${row.credits}`)),
    ];
    return {
      rows, complete: grades.skipped === 0 && transfers != null && transfers.skipped === 0,
      reportedCredits, importedAt: Date.now(), skipped: grades.skipped + (transfers?.skipped ?? 0),
    };
  }

  function fromApi(gradeData, transferData = null) {
    if (!Array.isArray(gradeData) || !gradeData.length) return null;
    const gradeRows = [];
    let skipped = 0;
    for (const item of gradeData) {
      const code = tidy(item?.CALL_ID).toUpperCase();
      const name = tidy(item?.CCOURSENAME);
      if (!name || !/^[a-z0-9]{3,12}$/i.test(code)) {
        skipped += 1;
        continue;
      }
      const year = tidy(item?.ACADMICYEAR);
      const semester = tidy(item?.ACADMICTERM);
      const term = /^\d{2,3}$/.test(year) && /^[123]$/.test(semester) ? `${year}-${semester}` : "";
      const rawCredit = tidy(item?.CREDIT);
      const credits = amount(rawCredit);
      const courseCredits = amount(item?.COURSECREDITS);
      const passFlag = tidy(item?.PASS);
      const rawScore = tidy(item?.SCORE);
      const score = normalized(rawScore);
      const numericScore = /^\d+(?:\.\d+)?$/.test(score) ? Number(score) : null;
      const record = { code, name, term, credits };
      if (numericScore !== null) record.score = numericScore;
      else if (rawScore) record.gradeText = rawScore;
      if (/^(免修|抵免|exempt|exempted|waived)$/.test(score)) {
        record.passed = true;
        record.kind = "exemption";
        record.recognized = true;
        const recognizedCreds = credits > 0 ? credits : (courseCredits > 0 ? courseCredits : null);
        if (recognizedCreds > 0) {
          record.credits = recognizedCreds;
          record.recognizedCredits = recognizedCreds;
        } else {
          record.credits = credits ?? 0;
        }
      } else if (passFlag === "1") {
        record.credits = credits ?? 0;
        record.passed = true;
      } else if (passFlag === "0" || rawCredit === "--" || /^(f|w|fail|failed|withdrawn|withdrawal|未通過|不及格|不合格|退選|停修)$/.test(score)) {
        record.credits = 0;
        record.passed = false;
      } else if (credits > 0) {
        record.passed = true;
      } else if (credits === 0 && (/^(p|pass|passed|通過|及格|合格)$/.test(score) || (numericScore !== null && numericScore >= 60))) {
        record.passed = true;
      } else if (credits === 0 && numericScore !== null && numericScore < 60) {
        record.passed = false;
      }
      if (record.passed === false && courseCredits > 0) {
        record.courseCredits = courseCredits;
      }
      gradeRows.push(record);
    }
    if (!gradeRows.length) return null;

    const transferRows = [];
    const transfersLoaded = Array.isArray(transferData);
    if (transfersLoaded) {
      for (const item of transferData) {
        const code = tidy(item?.CALL_ID).toUpperCase();
        const name = tidy(item?.CCOURSENAME);
        if (!name || !/^[a-z0-9]{3,12}$/i.test(code)) {
          skipped += 1;
          continue;
        }
        const year = tidy(item?.ACADMICYEAR);
        const semester = tidy(item?.ACADMICTERM);
        const term = /^\d{2,3}$/.test(year) && /^[123]$/.test(semester) ? `${year}-${semester}` : "";
        const origCredits = amount(item?.CREDITS ?? item?.COURSECREDITS ?? item?.CREDIT);
        const rawApproved = tidy(item?.APPROVED);
        const statusText = normalized(item?.STATUS || item?.APPROVAL || rawApproved);
        const textApproved = /^(已核准|核准|通過|approved|yes|y|true)$/.test(statusText);
        const approved = amount(rawApproved) ?? (textApproved ? origCredits : null);
        const rejected = /^(未核准|未通過|不核准|駁回|rejected|denied|no|n|false)$/.test(statusText) ||
          (approved === 0 && !textApproved && origCredits !== 0);
        const deptName = tidy(item?.DEPARTMENTNAME_C || item?.DEPTNAME || "");
        if (approved > 0 || (approved === 0 && !rejected && (origCredits === 0 || textApproved))) {
          transferRows.push({
            code, name, term, credits: approved,
            ...(origCredits !== null ? { originalCredits: origCredits } : {}),
            ...(textApproved && amount(rawApproved) === null ? { approvalTextOnly: true } : {}),
            ...(deptName ? { departmentName: deptName } : {}),
            kind: "transfer", status: "approved", passed: true, recognized: true,
          });
        } else if (approved === null && !rejected) {
          transferRows.push({
            code, name, term, credits: origCredits,
            ...(deptName ? { departmentName: deptName } : {}),
            kind: "transfer", status: "unconfirmed",
          });
        }
      }
    }

    const passedWithKnownCredits = gradeRows.filter((row) => row.passed === true && row.credits >= 0);
    const known = new Set(passedWithKnownCredits.map((row) => `${row.code}:${row.credits}`));
    const credited = passedWithKnownCredits.filter((row) => row.credits > 0);
    const reportedCredits = Number(credited.reduce((sum, row) => sum + row.credits, 0).toFixed(6));
    const rows = [
      ...gradeRows,
      ...transferRows.filter((row) => !known.has(`${row.code}:${row.credits}`)),
    ];
    return {
      rows,
      complete: skipped === 0 && transfersLoaded,
      reportedCredits,
      importedAt: Date.now(),
      skipped,
      source: "api",
    };
  }

  function catalogCourseInfo(row, data) {
    if (!Array.isArray(data)) return { departmentName: "", credits: null };
    const allowAnyCredits = row.passed === false;
    const records = data.filter((item) =>
      tidy(item.CALL_ID).toUpperCase() === row.code &&
      (normalized(item.CCOURSENAME) === normalized(row.name) || normalized(item.ECOURSENAME) === normalized(row.name)) &&
      `${item.ACADMICYEAR}-${item.ACADMICTERM}` === row.term &&
      (allowAnyCredits || amount(item.CREDITS) === null || amount(item.CREDITS) === row.credits),
    );
    const providers = [...new Set(records.map((item) => tidy(item.DEPARTMENTNAME_C)).filter(Boolean))];
    const creditValues = [...new Set(records.map((item) => amount(item.CREDITS)).filter((v) => v !== null && v > 0))];
    return {
      departmentName: providers.length === 1 ? providers[0] : "",
      credits: creditValues.length === 1 ? creditValues[0] : null,
    };
  }

  function catalogProvider(row, data) {
    return catalogCourseInfo(row, data).departmentName;
  }

  async function enrichProviders(record, catalogApi, fetchJson, indexes = null) {
    const rowTargets = record.rows.filter((row, index) => {
      if (indexes !== null && !indexes.has(index)) return false;
      if (row.kind || !row.code || !row.term) return false;
      if (row.passed === true && row.credits >= 0 && !row.departmentName) return true;
      return row.passed === false && typeof row.score === "number" && !(row.courseCredits > 0);
    });
    const currentList = Array.isArray(record.currentCourses) ? record.currentCourses : [];
    const currentTargets = currentList.filter((row) =>
      !row.departmentName && row.credits >= 0 && row.code && row.term);
    const targets = [...rowTargets, ...currentTargets];
    if (!targets.length) return record;
    let semesterRows;
    try {
      semesterRows = await fetchJson(new URL("Course/GetSemester", catalogApi));
    } catch (_) {
      return record;
    }
    const termIds = new Map((Array.isArray(semesterRows) ? semesterRows : []).map((term) =>
      [`${term.ACADMICYEAR}-${term.ACADMICTERM}`, term.TERMID]));
    const rows = record.rows.map((row) => ({ ...row }));
    const currentCourses = currentList.map((row) => ({ ...row }));
    const lookups = [];
    const seen = new Set();
    for (const row of targets) {
      const termId = termIds.get(row.term);
      const key = `${row.term}:${row.code}`;
      if (!termId || seen.has(key)) continue;
      seen.add(key);
      lookups.push({ term: row.term, code: row.code, termId });
    }
    for (let offset = 0; offset < lookups.length; offset += 4) {
      await Promise.all(lookups.slice(offset, offset + 4).map(async ({ term, code, termId }) => {
        const url = new URL("Course/GetCourseSections", catalogApi);
        url.searchParams.set("termid", termId);
        url.searchParams.set("call_id", code);
        try {
          const data = await fetchJson(url);
          for (const row of rows) {
            if (row.term !== term || row.code !== code || row.kind) continue;
            const info = catalogCourseInfo(row, data);
            if (!row.departmentName && info.departmentName) row.departmentName = info.departmentName;
            if (row.passed === false && !(row.courseCredits > 0) && info.credits > 0) {
              row.courseCredits = info.credits;
            }
          }
          for (const row of currentCourses) {
            if (row.term !== term || row.code !== code) continue;
            const info = catalogCourseInfo(row, data);
            if (!row.departmentName && info.departmentName) row.departmentName = info.departmentName;
          }
        } catch (_) {
          // A failed catalogue match leaves the course available for manual review.
        }
      }));
    }
    return { ...record, rows, ...(Array.isArray(record.currentCourses) ? { currentCourses } : {}) };
  }

  function mergePreserved(nextRecord, previous) {
    if (!nextRecord || !previous) return nextRecord;
    const prevByKey = new Map();
    for (const row of Array.isArray(previous.rows) ? previous.rows : []) {
      if (!row) continue;
      const key = `${row.term || ""}:${tidy(row.code).toUpperCase()}:${normalized(row.name)}:${row.kind || ""}`;
      if (!prevByKey.has(key)) prevByKey.set(key, row);
    }
    const rows = (Array.isArray(nextRecord.rows) ? nextRecord.rows : []).map((row) => {
      if (!row) return row;
      const key = `${row.term || ""}:${tidy(row.code).toUpperCase()}:${normalized(row.name)}:${row.kind || ""}`;
      const prevRow = prevByKey.get(key);
      if (!prevRow) return row;
      const extras = {};
      if (!row.departmentName && prevRow.departmentName) extras.departmentName = prevRow.departmentName;
      if (row.passed === false && !(row.courseCredits > 0) && prevRow.courseCredits > 0) {
        extras.courseCredits = prevRow.courseCredits;
      }
      if (row.score == null && !row.gradeText) {
        if (typeof prevRow.score === "number") extras.score = prevRow.score;
        else if (prevRow.gradeText) extras.gradeText = prevRow.gradeText;
      }
      return Object.keys(extras).length ? { ...row, ...extras } : row;
    });
    const merged = { ...nextRecord, rows };
    if (!Array.isArray(nextRecord.currentCourses) && Array.isArray(previous.currentCourses) && previous.currentCourses.length) {
      const gradedKeys = new Set(rows.map((row) => `${row.term}:${tidy(row.code).toUpperCase()}`));
      const remaining = previous.currentCourses.filter((course) => !gradedKeys.has(`${course.term}:${tidy(course.code).toUpperCase()}`));
      if (remaining.length) {
        merged.currentCourses = remaining;
        if (previous.currentTerm && !merged.currentTerm) merged.currentTerm = previous.currentTerm;
      }
    }
    return merged;
  }

  return { readPage, fromApi, enrichProviders, mergePreserved };
});
