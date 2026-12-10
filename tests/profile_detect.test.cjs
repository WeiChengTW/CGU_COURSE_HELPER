const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseCohortText,
  extractCohortFromHtml,
  matchDepartmentId,
} = require("../lib/profile_detect.js");

const departments = [
  { id: 1, name: "化工與材料工程學系" },
  { id: 4, name: "資訊工程學系" },
  { id: 6, name: "電機工程學系" },
  { id: 11, name: "資訊管理學系" },
  { id: 13, name: "中醫學系(雙主修_單修)" },
  { id: 17, name: "生物醫學系" },
  { id: 21, name: "醫學生物技術暨檢驗學系" },
  { id: 23, name: "醫學系" },
];

test("parses department abbreviation and ROC entry year from /stucourse banner without keeping PII", () => {
  const result = parseCohortText("資工系12級甲班 B1229012 洪偉城");
  assert.deepEqual(result, { departmentRaw: "資工系", entryYear: 112 });
  assert.equal("studentId" in result, false);
  assert.equal("name" in result, false);
});

test("extracts cohort from HTML snippet matching catalog.cgu.edu.tw/stucourse", () => {
  const html = `<div class="col-lg-6" style="margin-top: 35px; padding-left: 20px;">資工系12級甲班 B1229012 洪偉城</div>`;
  const result = extractCohortFromHtml(html);
  assert.deepEqual(result, { departmentRaw: "資工系", entryYear: 112 });
});

test("matches CGU department abbreviations and full names accurately", () => {
  assert.equal(matchDepartmentId("資工系", departments), "4");
  assert.equal(matchDepartmentId("資訊工程學系", departments), "4");
  assert.equal(matchDepartmentId("化材系", departments), "1");
  assert.equal(matchDepartmentId("電機系", departments), "6");
  assert.equal(matchDepartmentId("資管系", departments), "11");
  assert.equal(matchDepartmentId("中醫系", departments), "13");
  assert.equal(matchDepartmentId("生醫系", departments), "17");
  assert.equal(matchDepartmentId("醫技系", departments), "21");
  assert.equal(matchDepartmentId("醫學系", departments), "23");
});
