const test = require("node:test");
const assert = require("node:assert/strict");
const { readPage, fromApi, enrichProviders, mergePreserved } = require("../lib/transcript.js");

const table = (headers, rows) => ({
  tHead: { rows: [{ cells: headers.map((textContent) => ({ textContent })) }] },
  tBodies: [{ rows: rows.map((values) => ({ cells: values.map((textContent) => ({ textContent })) })) }],
});

test("imports school earned credits and preserves distinct transfer records for review", () => {
  const grades = table(["學年", "學期", "科目代號", "課程名稱", "成績", "實得學分"], [
    ["114", "1", "CS101", "程式設計", "81", "3"],
    ["114", "1", "CS102", "資料結構", "不及格", "0"],
    ["114", "2", "PE001", "體育", "通過", "0"],
    ["114", "2", "PE002", "體育二", "81", "0"],
    ["115", "1", "CS111", "軟體工程", "", ""],
  ]);
  const transfers = table(["Year", "Semester", "Course Code", "Course Title", "Credits", "Approved"], [
    ["114", "1", "CS101", "程式設計", "3", "核准"],
    ["114", "2", "GE001", "藝術概論", "2", "Approved"],
    ["114", "2", "GE002", "社會學", "2", "待審"],
    ["114", "2", "GE003", "哲學概論", "2", "Rejected"],
  ]);
  const record = readPage({ querySelector: (selector) => selector.includes("#tab0") ? grades : transfers });
  assert.equal(record.complete, true);
  assert.equal(record.reportedCredits, 3);
  assert.equal(record.rows.length, 7);
  assert.deepEqual(record.rows[0], { code: "CS101", name: "程式設計", term: "114-1", credits: 3, score: 81, passed: true });
  assert.equal(record.rows[1].passed, false);
  assert.equal(record.rows[1].gradeText, "不及格");
  assert.equal(record.rows[2].passed, true);
  assert.equal(record.rows[2].gradeText, "通過");
  assert.equal(record.rows[3].passed, true);
  assert.equal(record.rows[3].score, 81);
  assert.equal(record.rows[4].passed, undefined);
  assert.equal(record.rows[5].recognized, true);
  assert.equal(record.rows[6].status, "unconfirmed");
});

test("rejects a table without the earned credit label instead of treating registered credits as earned", () => {
  const grades = table(["Year", "Semester", "Course Code", "Course Title", "Grade", "Credits"], [
    ["114", "1", "CS101", "Programming", "81", "3"],
  ]);
  assert.equal(readPage({ querySelector: () => grades }), null);
});

test("reads the numeric approved transfer amount and ignores failed grades with a dash", () => {
  const grades = table(["學年", "學期", "科目代號", "課程名稱", "成績", "實得學分"], [
    ["114", "1", "IT1018", "離散數學", "53", "--"],
  ]);
  const transfers = table(["學年", "學期", "科目代號", "課程名稱", "學分", "核准"], [
    ["114", "1", "CE1001", "微積分(1)", "3", "２"],
    ["114", "1", "CE1002", "普通物理(1)", "3", "0"],
  ]);
  const record = readPage({ querySelector: (selector) => selector.includes("#tab0") ? grades : transfers });
  assert.equal(record.complete, true);
  assert.equal(record.rows.length, 2);
  assert.equal(record.rows[0].passed, false);
  assert.equal(record.rows[0].credits, 0);
  assert.equal(record.rows[1].recognized, true);
  assert.equal(record.rows[1].credits, 2);
});

test("uses only a unique historical provider matching term, code, title and credits", async () => {
  const record = { rows: [{ code: "GE001", name: "藝術 概論", term: "114-1", credits: 2, passed: true }] };
  const seen = [];
  const fetchJson = async (url) => {
    seen.push(url);
    if (url.pathname.endsWith("GetSemester")) return [{ ACADMICYEAR: 114, ACADMICTERM: 1, TERMID: 69 }];
    return [
      { CALL_ID: "GE001", CCOURSENAME: "藝術概論", ACADMICYEAR: 114, ACADMICTERM: 1, CREDITS: 2, DEPARTMENTNAME_C: "通識中心" },
      { CALL_ID: "GE001", CCOURSENAME: "藝術概論", ACADMICYEAR: 113, ACADMICTERM: 1, CREDITS: 2, DEPARTMENTNAME_C: "藝術學系" },
    ];
  };
  const enriched = await enrichProviders(record, "https://catalog.cgu.edu.tw/IsService/api/", fetchJson);
  assert.equal(enriched.rows[0].departmentName, "通識中心");
  assert.equal(record.rows[0].departmentName, undefined);
  assert.deepEqual([...seen[1].searchParams], [["termid", "69"], ["call_id", "GE001"]]);
});

test("parses GetStudentGrade and GetStudentUnderStudies API payloads", () => {
  const result = fromApi(
    [
      { ACADMICYEAR: "112", ACADMICTERM: "1", CALL_ID: "IT1001", CCOURSENAME: "計算機概論", SCORE: "90", PASS: "1", CREDIT: "3" },
      { ACADMICYEAR: "112", ACADMICTERM: "1", CALL_ID: "IT1002", CCOURSENAME: "微積分", SCORE: "52", PASS: "0", CREDIT: "--", COURSECREDITS: "3" },
      { ACADMICYEAR: "112", ACADMICTERM: "1", CALL_ID: "PE1001", CCOURSENAME: "體育大一(1)", SCORE: "P", PASS: "1", CREDIT: "0" },
    ],
    [
      { ACADMICYEAR: "112", ACADMICTERM: "1", CALL_ID: "GE1001", CCOURSENAME: "基礎英文", APPROVED: "2" },
      { ACADMICYEAR: "112", ACADMICTERM: "1", CALL_ID: "GE1002", CCOURSENAME: "未核准課程", APPROVED: "0" },
    ],
  );
  assert.equal(result.complete, true);
  assert.equal(result.reportedCredits, 3);
  assert.equal(result.rows.length, 4);
  assert.deepEqual(result.rows[0], { code: "IT1001", name: "計算機概論", term: "112-1", credits: 3, score: 90, passed: true });
  assert.deepEqual(result.rows[1], { code: "IT1002", name: "微積分", term: "112-1", credits: 0, score: 52, passed: false, courseCredits: 3 });
  assert.deepEqual(result.rows[2], { code: "PE1001", name: "體育大一(1)", term: "112-1", credits: 0, gradeText: "P", passed: true });
  assert.equal(result.rows[3].kind, "transfer");
  assert.equal(result.rows[3].credits, 2);
});

test("treats 0-credit courses with numeric passing grade >= 60 as passed", () => {
  const doc = {
    querySelector: (sel) => sel.includes("#tab0") ? table(
      ["學年", "學期", "科目代號", "課程名稱", "成績", "實得學分"],
      [
        ["112", "1", "SP1001", "體育大一(1)", "85", "0"],
        ["114", "1", "IT3026", "軟硬體專題(1)", "92", "0"],
        ["112", "2", "SP1002", "體育大一(2)", "50", "0"],
      ],
    ) : null,
  };
  const result = readPage(doc);
  assert.equal(result.rows[0].passed, true);
  assert.equal(result.rows[1].passed, true);
  assert.equal(result.rows[2].passed, false);
});

test("mergePreserved keeps currentCourses, currentTerm, enriched providers, and failed courseCredits when re-importing from stugrade", () => {
  const previous = {
    rows: [
      { code: "IT3001", name: "計算機架構", term: "114-1", credits: 3, score: 95, passed: true, departmentName: "資訊工程學系" },
      { code: "IT1002", name: "微積分", term: "112-1", credits: 0, score: 52, passed: false, courseCredits: 3 },
    ],
    currentTerm: "115-1",
    currentCourses: [
      { code: "IT4001", name: "軟硬體專題(3)", term: "115-1", credits: 1, enrolled: true },
      { code: "IT3001", name: "計算機架構", term: "114-1", credits: 3, enrolled: true },
    ],
  };
  const nextRecord = {
    rows: [
      { code: "IT3001", name: "計算機架構", term: "114-1", credits: 3, score: 95, passed: true },
      { code: "IT1002", name: "微積分", term: "112-1", credits: 0, score: 52, passed: false },
    ],
    reportedCredits: 3,
  };
  const merged = mergePreserved(nextRecord, previous);
  assert.equal(merged.rows[0].departmentName, "資訊工程學系");
  assert.equal(merged.rows[1].courseCredits, 3);
  assert.equal(merged.currentTerm, "115-1");
  assert.equal(merged.currentCourses.length, 1);
  assert.equal(merged.currentCourses[0].code, "IT4001");
});

test("treats W / Withdrawn / Withdrawal grades with '--' credits as failed/excluded instead of unknown", () => {
  const doc = {
    querySelector: (sel) => sel.includes("#tab0") ? table(
      ["學年", "學期", "科目代號", "課程名稱", "成績", "實得學分"],
      [
        ["114", "1", "IT3001", "編譯器設計", "85", "3"],
        ["114", "1", "IT3002", "資料庫系統設計", "W", "--"],
        ["114", "2", "IT3003", "平行程式設計", "Withdrawal", "--"],
      ],
    ) : table(["學年", "學期", "科目代號", "課程名稱", "學分", "核准"], []),
  };
  const page = readPage(doc);
  assert.equal(page.complete, true);
  assert.equal(page.reportedCredits, 3);
  assert.equal(page.rows[1].passed, false);
  assert.equal(page.rows[1].credits, 0);
  assert.equal(page.rows[1].gradeText, "W");
  assert.equal(page.rows[2].passed, false);
  assert.equal(page.rows[2].credits, 0);

  const api = fromApi([
    { ACADMICYEAR: "114", ACADMICTERM: "1", CALL_ID: "IT3001", CCOURSENAME: "編譯器設計", SCORE: "85", PASS: "1", CREDIT: "3" },
    { ACADMICYEAR: "114", ACADMICTERM: "1", CALL_ID: "IT3002", CCOURSENAME: "資料庫系統設計", SCORE: "W", PASS: "", CREDIT: "--" },
  ], []);
  assert.equal(api.rows[1].passed, false);
  assert.equal(api.rows[1].credits, 0);
});

test("Wave 8: preserves 0-credit transfers, approvalTextOnly flag, exemption grades, and enriches failed courseCredits", async () => {
  const doc = {
    querySelector: (sel) => sel.includes("#tab0") ? table(
      ["學年", "學期", "科目代號", "課程名稱", "成績", "實得學分"],
      [
        ["114", "1", "IT1019", "微積分(1)", "45", "--"],
        ["114", "1", "GE1001", "基礎英文(A)", "免修", "--"],
      ],
    ) : table(
      ["學年", "學期", "科目代號", "課程名稱", "學分", "核准"],
      [
        ["114", "1", "PE1001", "體育(一)", "0", "0"],
        ["114", "1", "MA1001", "高等微積分", "4", "核准"],
      ],
    ),
  };
  const page = readPage(doc);
  assert.equal(page.rows.length, 4);
  assert.equal(page.rows[1].kind, "exemption");
  assert.equal(page.rows[1].recognized, true);
  assert.equal(page.rows[2].code, "PE1001");
  assert.equal(page.rows[2].credits, 0);
  assert.equal(page.rows[2].recognized, true);
  assert.equal(page.rows[3].approvalTextOnly, true);
  assert.equal(page.rows[3].originalCredits, 4);

  const api = fromApi(
    [{ ACADMICYEAR: "114", ACADMICTERM: "1", CALL_ID: "GE1001", CCOURSENAME: "基礎英文(A)", SCORE: "免修", PASS: "1", CREDIT: "2" }],
    [
      { ACADMICYEAR: "114", ACADMICTERM: "1", CALL_ID: "PE1001", CCOURSENAME: "體育(一)", CREDITS: "0", APPROVED: "0" },
      { ACADMICYEAR: "114", ACADMICTERM: "1", CALL_ID: "IT2013", CCOURSENAME: "演算法", CREDITS: "3", APPROVED: "審核中" },
    ],
  );
  assert.equal(api.rows[0].kind, "exemption");
  assert.equal(api.rows[0].recognizedCredits, 2);
  assert.equal(api.rows[1].credits, 0);
  assert.equal(api.rows[1].status, "approved");
  assert.equal(api.rows[2].status, "unconfirmed");

  const enriched = await enrichProviders(
    { rows: [{ code: "IT1019", name: "微積分(1)", term: "114-1", credits: 0, score: 45, passed: false }] },
    "https://catalog.cgu.edu.tw/IsService/api/",
    async (url) => {
      if (url.pathname.endsWith("GetSemester")) return [{ ACADMICYEAR: 114, ACADMICTERM: 1, TERMID: 69 }];
      return [{ CALL_ID: "IT1019", CCOURSENAME: "微積分(1)", ACADMICYEAR: 114, ACADMICTERM: 1, CREDITS: 3, DEPARTMENTNAME_C: "資訊工程學系" }];
    },
  );
  assert.equal(enriched.rows[0].courseCredits, 3);
  assert.equal(enriched.rows[0].departmentName, "資訊工程學系");
});
