const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreToGrade, evaluate, simulate } = require("../lib/gpa.js");

const USER_ROWS = [
  { term: "114-2", code: "HN0003", name: "英文專修學習", score: 85, credits: 1, passed: true },
  { term: "114-2", code: "IT3004", name: "物件導向軟體設計", score: 92, credits: 3, passed: true },
  { term: "114-2", code: "IT3028", name: "作業系統實務", score: 82, credits: 3, passed: true },
  { term: "114-2", code: "IT3033", name: "軟硬體專題(2)", score: 86, credits: 1, passed: true },
  { term: "114-2", code: "IT3035", name: "平行程式設計", score: 98, credits: 3, passed: true },
  { term: "114-2", code: "IT3036", name: "人工智慧", score: 90, credits: 3, passed: true },
  { term: "114-2", code: "IT3039", name: "編譯器設計", score: 96, credits: 3, passed: true },
  { term: "114-1", code: "HN0003", name: "英文專修學習", score: 81, credits: 1, passed: true },
  { term: "114-1", code: "IT3001", name: "計算機架構", score: 100, credits: 3, passed: true },
  { term: "114-1", code: "IT3002", name: "作業系統", score: 89, credits: 3, passed: true },
  { term: "114-1", code: "IT3003", name: "微算機實驗", score: 97, credits: 1, passed: true },
  { term: "114-1", code: "IT3007", name: "計算機網路", score: 98, credits: 3, passed: true },
  { term: "114-1", code: "IT3011", name: "軟體工程", score: 92, credits: 3, passed: true },
  { term: "114-1", code: "IT3026", name: "軟硬體專題(1)", score: 90, credits: 0, passed: true },
  { term: "114-1", code: "IT3032", name: "Unix程式設計", score: 80, credits: 3, passed: true },
  { term: "113-2", code: "GH0066", name: "道家思想導論與導讀", score: 86, credits: 2, passed: true },
  { term: "113-2", code: "GT0155", name: "瘟癘瘴蠱", score: 85, credits: 2, passed: true },
  { term: "113-2", code: "HN0003", name: "英文專修學習", score: 92, credits: 1, passed: true },
  { term: "113-2", code: "HN2003", name: "自然語言處理", score: 100, credits: 3, passed: true },
  { term: "113-2", code: "IT2001", name: "資料庫系統設計", score: 77, credits: 3, passed: true },
  { term: "113-2", code: "IT2011", name: "資料結構與演算法(2)", score: 82, credits: 3, passed: true },
  { term: "113-2", code: "IT2016", name: "訊號與系統", score: 90, credits: 3, passed: true },
  { term: "113-2", code: "IT2017", name: "系統程式", score: 89, credits: 3, passed: true },
  { term: "113-2", code: "IT3006", name: "機率與統計", score: 91, credits: 3, passed: true },
  { term: "113-2", code: "SP2004", name: "體育大二(2)", score: 80, credits: 0, passed: true },
  { term: "113-1", code: "AI2110", name: "Web應用程式開發", score: 96, credits: 3, passed: true },
  { term: "113-1", code: "FT2004", name: "大數據分析方法", score: 91, credits: 3, passed: true },
  { term: "113-1", code: "GS0407", name: "經濟學與現代社會", score: 85, credits: 3, passed: true },
  { term: "113-1", code: "GT0078", name: "個人理財與投資", score: 94, credits: 2, passed: true },
  { term: "113-1", code: "HN0002", name: "青年領袖論壇", score: 93, credits: 2, passed: true },
  { term: "113-1", code: "HN0003", name: "英文專修學習", score: 95, credits: 1, passed: true },
  { term: "113-1", code: "IT2006", name: "工程數學", score: 86, credits: 3, passed: true },
  { term: "113-1", code: "IT2007", name: "資料結構與演算法(1)", score: 84, credits: 3, passed: true },
  { term: "113-1", code: "IT2009", name: "計算機組織", score: 100, credits: 3, passed: true },
  { term: "113-1", code: "IT2012", name: "線性代數", score: 75, credits: 3, passed: true },
  { term: "113-1", code: "SP2003", name: "體育大二(1)", score: 87, credits: 0, passed: true },
  { term: "112-2", code: "GD0058", name: "歌劇與歌劇院", score: 79, credits: 3, passed: true },
  { term: "112-2", code: "HN0003", name: "英文專修學習", score: 97, credits: 1, passed: true },
  { term: "112-2", code: "IT1007", name: "普通物理學(2)", score: 90, credits: 3, passed: true },
  { term: "112-2", code: "IT1008", name: "普通物理學實驗(2)", score: 88, credits: 1, passed: true },
  { term: "112-2", code: "IT1017", name: "計算機概論(2)", score: 100, credits: 3, passed: true },
  { term: "112-2", code: "IT1018", name: "離散數學", score: 96, credits: 3, passed: true },
  { term: "112-2", code: "IT1020", name: "微積分(2)", score: 82, credits: 3, passed: true },
  { term: "112-2", code: "IT2004", name: "數位電路", score: 100, credits: 3, passed: true },
  { term: "112-2", code: "IT2005", name: "數位電路實驗", score: 97, credits: 1, passed: true },
  { term: "112-2", code: "SP1002", name: "體育大一(2)", score: 86, credits: 0, passed: true },
  { term: "112-1", code: "GE1001", name: "基礎英文(A)", score: 86, credits: 2, passed: true },
  { term: "112-1", code: "GI1001", name: "人工智慧概論", score: 91, credits: 1, passed: true },
  { term: "112-1", code: "GS0504", name: "社會心理學", score: 93, credits: 3, passed: true },
  { term: "112-1", code: "HN0001", name: "批判性思考：品德與幸福", score: 67, credits: 3, passed: true },
  { term: "112-1", code: "HN0003", name: "英文專修學習", score: 89, credits: 1, passed: true },
  { term: "112-1", code: "IT1011", name: "普通物理學(1)", score: 71, credits: 3, passed: true },
  { term: "112-1", code: "IT1012", name: "普通物理學實驗(1)", score: 91, credits: 1, passed: true },
  { term: "112-1", code: "IT1015", name: "計算機概論(1)", score: 94, credits: 3, passed: true },
  { term: "112-1", code: "IT1019", name: "微積分(1)", score: 67, credits: 3, passed: true },
  { term: "112-1", code: "SP1001", name: "體育大一(1)", score: 87, credits: 0, passed: true },
];

test("evaluates full 6-semester CGU transcript on 4.0 and 4.3 scales", () => {
  const cgu4 = evaluate({ rows: USER_ROWS }, "cgu4");
  assert.equal(cgu4.totalCredits, 124);
  assert.equal(cgu4.totalGradePoints, 472);
  assert.equal(cgu4.gpa.toFixed(2), "3.81");
  assert.equal(cgu4.belowTopCourses.length, 6);
  assert.equal(cgu4.excludedZeroCreditCount, 5);
  assert.equal(cgu4.needsResync, false);

  const expectedProgression = [
    ["112-1", "3.25"],
    ["112-2", "3.56"],
    ["113-1", "3.69"],
    ["113-2", "3.73"],
    ["114-1", "3.78"],
    ["114-2", "3.81"],
  ];
  assert.deepEqual(
    cgu4.terms.map((t) => [t.term, t.cumulativeGpa.toFixed(2)]),
    expectedProgression,
  );

  const tw43 = evaluate({ rows: USER_ROWS }, "tw43");
  assert.equal(tw43.gpa.toFixed(2), "3.95");
});

test("maps score boundaries accurately on cgu4 and tw43", () => {
  const scores = [100, 80, 79, 70, 69, 60, 59, 50, 49, 0];
  assert.deepEqual(
    scores.map((s) => scoreToGrade(s, "cgu4")),
    [
      { gp: 4.0, letter: "A" },
      { gp: 4.0, letter: "A" },
      { gp: 3.0, letter: "B" },
      { gp: 3.0, letter: "B" },
      { gp: 2.0, letter: "C" },
      { gp: 2.0, letter: "C" },
      { gp: 1.0, letter: "D" },
      { gp: 1.0, letter: "D" },
      { gp: 0.0, letter: "F" },
      { gp: 0.0, letter: "F" },
    ],
  );
  assert.deepEqual(
    scores.map((s) => scoreToGrade(s, "tw43")),
    [
      { gp: 4.3, letter: "A+" },
      { gp: 3.7, letter: "A-" },
      { gp: 3.3, letter: "B+" },
      { gp: 2.7, letter: "B-" },
      { gp: 2.3, letter: "C+" },
      { gp: 1.7, letter: "C-" },
      { gp: 1.0, letter: "D" },
      { gp: 1.0, letter: "D" },
      { gp: 0.0, letter: "F" },
      { gp: 0.0, letter: "F" },
    ],
  );
  assert.equal(scoreToGrade(-1, "cgu4"), null);
  assert.equal(scoreToGrade(101, "cgu4"), null);
  assert.equal(scoreToGrade(Number.NaN, "cgu4"), null);
});

test("handles failed courses with and without known courseCredits", () => {
  const summary = evaluate({
    rows: [
      { term: "112-1", code: "CS101", name: "程式設計", score: 85, credits: 3, passed: true },
      { term: "112-1", code: "CS102", name: "微積分", score: 52, credits: 0, passed: false, courseCredits: 3 },
      { term: "112-1", code: "CS103", name: "物理", score: 45, credits: 0, passed: false },
    ],
  }, "cgu4");

  assert.equal(summary.failedWithKnownCredits, 1);
  assert.equal(summary.failedMissingCredits, 1);
  assert.equal(summary.totalCredits, 6);
  // (4.0*3 + 1.0*3) / 6 = 15 / 6 = 2.5
  assert.equal(summary.gpa, 2.5);
});

test("excludes transfer and non-numeric courses and flags legacy records needing resync", () => {
  const summary = evaluate({
    rows: [
      { term: "112-1", code: "GE101", name: "英文", credits: 2, kind: "transfer", passed: true, recognized: true },
      { term: "112-1", code: "PE101", name: "體育", credits: 2, gradeText: "通過", passed: true },
      { term: "112-1", code: "CS101", name: "程式設計", credits: 3, passed: true },
    ],
  }, "cgu4");

  assert.equal(summary.excludedTransferCount, 1);
  assert.equal(summary.excludedNonNumericCount, 2);
  assert.equal(summary.needsResync, true);
  assert.equal(summary.totalCredits, 0);
  assert.equal(summary.gpa, 0);
});

test("simulates projected GPA and rejects invalid simulation inputs", () => {
  const summary = evaluate({ rows: USER_ROWS }, "cgu4");
  const sim = simulate(summary, 16, 85, "cgu4");
  assert.ok(sim);
  assert.equal(sim.addedGp, 4.0);
  assert.equal(sim.addedLetter, "A");
  assert.equal(sim.totalCredits, 140);
  // (472 + 4*16) / 140 = 536 / 140 = 3.828571...
  assert.equal(sim.gpa.toFixed(2), "3.83");
  assert.ok(sim.delta > 0);

  assert.equal(simulate(summary, 0, 85, "cgu4"), null);
  assert.equal(simulate(summary, -3, 85, "cgu4"), null);
  assert.equal(simulate(summary, 3, 105, "cgu4"), null);
  assert.equal(simulate({ totalCredits: 0, totalGradePoints: 0, gpa: 0, averageScore: 0 }, 3, 85, "cgu4"), null);
});

test("Wave 8: recovers failed courseCredits from rules.courses and excludes exemptions from GPA", () => {
  const rules = {
    courses: [
      { code: "IT1019", name: "微積分(1)", credits: 3, providerName: "資訊工程學系" },
      { code: "IT1015", name: "計算機概論(1)", credits: 3, providerName: "資訊工程學系" },
    ],
  };
  const summary = evaluate({
    rows: [
      { term: "114-1", code: "IT1019", name: "微積分(1)", score: 45, credits: 0, passed: false },
      { term: "114-2", code: "IT1019", name: "微積分(1)", score: 75, credits: 3, passed: true },
      { term: "114-1", code: "GE1001", name: "基礎英文(A)", score: 80, credits: 2, kind: "exemption", passed: true, recognized: true },
      { term: "114-1", code: "GE1002", name: "英文二", gradeText: "免修", credits: 0, passed: true },
    ],
  }, "cgu4", rules);

  assert.equal(summary.failedWithKnownCredits, 1);
  assert.equal(summary.failedMissingCredits, 0);
  assert.equal(summary.excludedTransferCount, 2);
  assert.equal(summary.totalCredits, 6);
  // (0.0 * 3 + 3.0 * 3) / 6 = 1.5
  assert.equal(summary.gpa, 1.5);
});
