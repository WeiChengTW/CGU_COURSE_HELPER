const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { analyzeTranscript, assessCandidate, evaluate } = require('../lib/graduation.js');

const rules = {
  programs: [{ departmentId: 1, entryYear: 115, programName: '大學部', requirements: { total: 128, required: 82, elective: 21, general: 25 }, sources: ['dept.pdf'], rules: [{ key: 'english', threshold: '英文門檻', description: '英文門檻', source: 'dept.pdf' }] }],
  general: [{ entryYear: 115, requirements: [
    { key: 'core', label: '核心課程', credits: 9, description: '核心9', sources: ['ge.pdf'] },
    { key: 'core_arts_credits', label: '藝術與人文思維', credits: 3, description: '藝術3', sources: ['ge.pdf'] },
    { key: 'core_civic_credits', label: '公民與社會探究', credits: 3, description: '公民3', sources: ['ge.pdf'] },
    { key: 'multi', label: '多元', credits: 9, description: '多元9', sources: ['ge.pdf'] },
    { key: 'multi_minimum', label: '多元至少三領域', description: '至少三領域', sources: ['ge.pdf'] },
  ], courseRecommendations: [
    { name: '自然課', code: 'N1', category: 'multi_natural_sciences', credits: 2, term: '115-1', notes: '請確認限制', sources: ['ge.pdf'] },
    { name: '下學期自然課', code: 'N2', category: 'multi_natural_sciences', credits: 2, term: '115-2', sources: ['ge2.pdf'] },
  ], substitutions: [] }],
  courses: [
    { name: '必修甲', code: 'R1', departmentId: 1, entryYear: 115, category: 'department', requirement: 'required', credits: 3, providerType: 'department' },
    { name: '藝術課', code: 'A1', departmentId: 1, entryYear: 115, category: 'core_arts_humanities', requirement: 'required_choice', credits: 3, providerType: 'general_center' },
    { name: '自然課', code: 'N1', departmentId: 1, entryYear: 115, category: 'multi_natural_sciences', requirement: 'elective', credits: 2, providerType: 'general_center' },
  ],
  honors: [{ entryYear: 115, programName: '榮譽學程', sources: ['honors.pdf'], substitutions: [{ target: 'core', credits: 3, eligibilityText: '抵修核心', source: 'honors.pdf' }] }],
};

const profile = { departmentId: 1, entryYear: 115, programName: '大學部', completed: { total: 100, required: 80, elective: 15, general: 5, core_arts_humanities: 0, core_civic_social: 0, multi_humanities_arts: 2, multi_social_sciences: 0, multi_natural_sciences: 0, multi_computing: 0, cross_domain: 0, english: 0 }, confirmations: {} };

test('selects exact cohort and separates actual from projected credits', () => {
  const result = evaluate(rules, profile, [{ name: '必修甲', code: 'R1', departmentId: 1, credits: 3, term: '115-1' }], '115-1');
  assert.equal(result.program.entryYear, 115);
  assert.equal(result.numeric.find((row) => row.key === 'required').earned, 80);
  assert.equal(result.numeric.find((row) => row.key === 'required').projected, 82);
  assert.equal(result.numeric.find((row) => row.key === 'total').projected, 102);
  assert.equal(result.numeric.find((row) => row.key === 'required').missing, 2);
});

test('uses exact catalog evidence for candidate contribution', () => {
  const result = evaluate(rules, profile, [{ name: '陌生課', code: 'X', departmentId: 1, credits: 99, term: '115-1' }], '115-1');
  assert.equal(result.projected.required, 80);
  assert.equal(result.usableCandidates.length, 0);
});

test('does not count a different term candidate', () => {
  const result = evaluate(rules, profile, [{ name: '必修甲', code: 'R1', departmentId: 1, credits: 3, term: '115-2' }], '115-1');
  assert.equal(result.projected.required, 80);
});

test('returns unknown status when a baseline or textual rule is unresolved', () => {
  const result = evaluate(rules, { ...profile, completed: { total: 100 } }, [], '115-1');
  assert.equal(result.numeric.find((row) => row.key === 'required').status, 'unknown');
  assert.equal(result.manual[0].status, 'unknown');
});

test('manual confirmation can resolve textual rule without inventing a numeric value', () => {
  const result = evaluate(rules, { ...profile, confirmations: { 'program-english-0': 'met' } }, [], '115-1');
  assert.equal(result.manual.find((row) => row.id === 'program-english-0').status, 'met');
});

test('recommendations retain exact term, notes, and source', () => {
  const result = evaluate(rules, profile, [], '115-1');
  const recommendation = result.recommendations.find((item) => item.name === '自然課');
  assert.equal(recommendation.notes, '請確認限制');
  assert.equal(recommendation.source, 'ge.pdf');
  assert.equal(result.recommendations.some((item) => item.name === '下學期自然課'), false);
});

test('honors study program is offered only when it addresses an active gap', () => {
  const result = evaluate(rules, profile, [], '115-1');
  assert.equal(result.studyPrograms[0].name, '榮譽學程');
  assert.match(result.studyPrograms[0].reason, /資格/);
});

test('honors program is omitted when no relevant gap remains', () => {
  const complete = { ...profile, completed: { ...profile.completed, core_arts_humanities: 6, core_civic_social: 3, english: 6 } };
  const result = evaluate(rules, complete, [], '115-1');
  assert.deepEqual(result.studyPrograms, []);
});

test('unknown program totals do not become zero', () => {
  const unknownRules = { ...rules, programs: [{ ...rules.programs[0], requirements: { total: null, required: null, elective: null, general: null } }] };
  const result = evaluate(unknownRules, profile, [], '115-1');
  assert.equal(result.numeric.some((row) => row.target === 0), false);
});

test('counts cross-domain credits and distinct multi domains', () => {
  const completed = { ...profile.completed, cross_domain: 2, multi_natural_sciences: 2 };
  const result = evaluate(rules, { ...profile, completed }, [], '115-1');
  assert.equal(result.numeric.find((row) => row.key === 'multi').earned, 6);
  assert.equal(result.numeric.find((row) => row.key === 'multi_minimum').earned, 3);
});

test('holds insufficient incomplete domain totals unknown', () => {
  const completed = { ...profile.completed, cross_domain: null };
  const result = evaluate(rules, { ...profile, completed }, [], '115-1');
  assert.equal(result.numeric.find((row) => row.key === 'multi').status, 'unknown');
  assert.equal(result.numeric.find((row) => row.key === 'multi_minimum').status, 'unknown');
});

test('does not project ambiguous or off-department curriculum courses', () => {
  const ambiguous = { ...rules.courses[0], departmentId: 1, credits: 4 };
  const offDepartment = { ...rules.courses[0], departmentId: 2, name: '外系課', code: 'E' };
  const data = { ...rules, courses: [...rules.courses, ambiguous, offDepartment] };
  const candidates = [
    { name: '必修甲', code: 'R1', departmentId: 1, credits: 3, term: '115-1' },
    { name: '外系課', code: 'E', departmentId: 2, credits: 3, term: '115-1' },
  ];
  const result = evaluate(data, profile, candidates, '115-1');
  assert.equal(result.projected.required, 80);
  assert.equal(result.usableCandidates.length, 0);
});

test('blocks restricted offerings and courses from a different term', () => {
  const data = { ...rules, courses: [
    { name: '今年跨域課', credits: 1, providerType: 'general_center', category: 'cross_domain', academicYear: 115, semester: '1' },
    { name: '前期跨域課', credits: 1, providerType: 'general_center', category: 'cross_domain', academicYear: 114, semester: '1' },
    { name: '限選跨域課', credits: 1, providerType: 'general_center', category: 'cross_domain', academicYear: 115, semester: '1', notes: '限大二以上選修' },
  ] };
  const result = evaluate(data, profile, [], '115-1');
  assert.equal(result.recommendations.some((item) => item.name === '今年跨域課'), true);
  assert.equal(result.recommendations.some((item) => item.name === '前期跨域課' || item.name === '限選跨域課'), false);
});

test('counts an exact-term GE course without adding it to departmental elective credits', () => {
  const data = { ...rules, courses: [
    { name: '今年跨域課', credits: 1, providerType: 'general_center', category: 'cross_domain', academicYear: 115, semester: '1' },
  ] };
  const candidates = [{ name: '今年跨域課', departmentName: '通識中心', credits: 1, term: '115-1' }];
  const result = evaluate(data, profile, candidates, '115-1');
  assert.equal(result.projected.general, 6);
  assert.equal(result.projected.elective, 15);
  assert.equal(result.numeric.find((row) => row.key === 'multi_minimum').projected, 2);
});

test('uses exact-cohort programs and counts only mandatory program options as gates', () => {
  const data = { ...rules, studyPrograms: [
    { departmentId: 1, entryYear: 115, programName: '本系學程', sources: ['dep.pdf'], recommendation: { eligibility: '申請後認列' }, courses: [{ name: '學程課' }] },
    { departmentId: 1, entryYear: 115, programName: '專業學程', sources: ['dep.pdf'], recommendation: { eligibility: '擇一完成' }, creditTreatment: { kind: 'choice_gate' } },
    { departmentId: 1, entryYear: 114, programName: '舊學程' },
    { departmentId: 2, entryYear: 115, programName: '外系學程' },
  ] };
  const result = evaluate(data, profile, [], '115-1');
  assert.equal(result.studyPrograms.find((item) => item.name === '本系學程').courses[0].name, '學程課');
  assert.equal(result.studyPrograms.some((item) => item.name === '舊學程' || item.name === '外系學程'), false);
  assert.equal(result.manual.some((row) => row.id === 'study-本系學程'), false);
  assert.equal(result.manual.find((row) => row.id === 'study-專業學程').status, 'unknown');
});

const transcriptRules = {
  ...rules,
  departments: [{ id: 1, name: '化工與材料工程學系', college: '工程學院' }, { id: 2, name: '資訊工程學系', college: '工程學院' }],
  courses: [
    { ...rules.courses[0], providerName: '化工與材料工程學系', source: 'dept.pdf' },
    { ...rules.courses[2], departmentId: null, academicYear: 115, semester: '1', providerName: '通識中心', source: 'ge.pdf' },
    { name: '系選修甲', code: 'E1', departmentId: 1, entryYear: 115, programName: '大學部', requirement: 'elective', category: 'department', credits: 2, providerType: 'department', providerName: '化工與材料工程學系' },
  ],
};

const requiredRow = { name: '必修甲', code: 'R1', term: '115-1', credits: 3, passed: true };
const electiveRow = { name: '系選修甲', code: 'E1', term: '115-1', credits: 2, status: '及格' };
const generalRow = { name: '自然課', code: 'N1', term: '115-1', credits: 2, status: 'Pass', departmentName: '通識中心' };

test('transcript maps passed courses to exact cohort and historical term sources', () => {
  const result = analyzeTranscript(transcriptRules, profile, { complete: true, rows: [requiredRow, electiveRow, generalRow] });
  assert.equal(result.completed.total, 7);
  assert.equal(result.completed.required, 3);
  assert.equal(result.completed.elective, 2);
  assert.equal(result.completed.general, 2);
  assert.equal(result.completed.multi_natural_sciences, 2);
  assert.equal(result.completed.multi_humanities_arts, 0);
  assert.equal(result.unresolved.length, 0);
  assert.deepEqual(result.contributions[2].sources, ['ge.pdf']);
});

test('transcript keeps partial datasets unknown and official totals independently authoritative', () => {
  const result = analyzeTranscript(transcriptRules, profile, { rows: [requiredRow], totals: { total: 8, elective: 0 } });
  assert.equal(result.completed.total, 8);
  assert.equal(result.completed.elective, 0);
  assert.equal(result.completed.required, null);
  assert.deepEqual(result.breakdown.required, { credits: 3, complete: false, source: 'transcript' });
  assert.deepEqual(result.breakdown.total, { credits: 8, complete: true, source: 'official', transcriptCredits: 3 });
});

test('transcript excludes failed, dropped and unfinished attempts; matching repeats count once', () => {
  const rows = [
    { ...requiredRow, passed: false, term: '114-2' },
    requiredRow,
    { ...requiredRow, term: '115-2' },
    { ...electiveRow, status: 'withdrawn', passed: true },
    { ...generalRow, status: 'in_progress' },
  ];
  const result = analyzeTranscript(transcriptRules, profile, { rows, complete: true });
  assert.equal(result.completed.total, 3);
  assert.equal(result.completed.elective, 0);
  assert.equal(result.contributions.length, 1);
  assert.equal(result.excluded.filter((row) => row.code === 'not_earned').length, 3);
  assert.equal(result.excluded.some((row) => row.code === 'repeat_counted_once'), true);
});

test('transcript holds unresolved credits apart from confirmed credits and classifies no guessed category', () => {
  const unknown = { name: '來源未列通識', code: 'N99', credits: 2, status: 'passed', departmentName: '通識中心', term: '115-1' };
  const missingStatus = { ...electiveRow, status: '不明' };
  const result = analyzeTranscript(transcriptRules, profile, { complete: true, rows: [requiredRow, generalRow, unknown, missingStatus] });
  assert.equal(result.completed.total, null);
  assert.equal(result.breakdown.total.credits, 5);
  assert.equal(result.completed.general, null);
  assert.equal(result.coverage.unresolvedCount, 2);
  assert.deepEqual(result.unresolved.map((item) => item.code), ['course_not_found', 'unknown_status']);
});

test('transcript suppresses ambiguous same-title matches until provider is supplied', () => {
  const [known] = transcriptRules.courses;
  const courses = [
    { ...known, code: null },
    { ...known, code: null, departmentId: 2, providerName: '資訊工程學系' },
  ];
  const data = { ...transcriptRules, courses };
  const row = { ...requiredRow, code: 'SHARED' };
  const unresolved = analyzeTranscript(data, profile, { complete: true, rows: [row] });
  assert.equal(unresolved.unresolved[0].code, 'ambiguous_course');
  const resolved = analyzeTranscript(data, profile, { complete: true, rows: [{ ...row, departmentName: '化材系' }] });
  assert.equal(resolved.completed.required, 3);
});

test('transcript never carries GE from another term or courses from another entry cohort', () => {
  const oldCohort = { ...transcriptRules.courses[0], entryYear: 114 };
  const data = { ...transcriptRules, courses: [oldCohort, transcriptRules.courses[1]] };
  const result = analyzeTranscript(data, profile, { complete: true, rows: [requiredRow, { ...generalRow, term: '115-2' }] });
  assert.equal(result.contributions.length, 0);
  assert.equal(result.completed.total, null);
  assert.deepEqual(result.unresolved.map((item) => item.code), ['course_not_found', 'course_not_found']);
});

test('transcript requires the exact program when cohorts have multiple groups', () => {
  const data = {
    ...transcriptRules,
    programs: [...transcriptRules.programs, { ...transcriptRules.programs[0], programName: '進階班' }],
    courses: [{ ...transcriptRules.courses[0], programName: '進階班' }],
  };
  const unselected = analyzeTranscript(data, { ...profile, programName: '' }, { rows: [requiredRow], complete: true });
  assert.equal(unselected.completed.required, null);
  assert.equal(unselected.unresolved[0].code, 'missing_program_rules');
  const anotherProgram = analyzeTranscript(data, profile, { rows: [requiredRow], complete: true });
  assert.equal(anotherProgram.completed.required, null);
  const selected = analyzeTranscript(data, { ...profile, programName: '進階班' }, { rows: [requiredRow], complete: true });
  assert.equal(selected.completed.required, 3);
});

test('transcript applies only confirmed substitutions and deduplicates the equivalent course', () => {
  const transfer = {
    name: '轉入課程', code: 'TRANSFER', credits: 5, recognizedCredits: 3, kind: 'transfer', passed: true,
    equivalentTo: { name: requiredRow.name, code: requiredRow.code },
  };
  const unconfirmed = analyzeTranscript(transcriptRules, profile, { complete: true, rows: [transfer] });
  assert.equal(unconfirmed.completed.required, null);
  assert.equal(unconfirmed.unresolved[0].code, 'recognition_needed');
  const accepted = analyzeTranscript(transcriptRules, profile, { complete: true, rows: [{ ...transfer, recognized: true }, requiredRow] });
  assert.equal(accepted.completed.required, 3);
  assert.equal(accepted.completed.total, 3);
  assert.equal(accepted.excluded[0].code, 'repeat_counted_once');
});

test('transcript official GE totals do not guess how undesignated credits fill domains', () => {
  const course = { name: '已認列通識', credits: 2, passed: true, kind: 'transfer', recognized: true, officialCategory: 'general' };
  const result = analyzeTranscript(transcriptRules, profile, { rows: [course], complete: true, totals: { general: 2, multi_natural_sciences: 0 } });
  assert.equal(result.completed.general, 2);
  assert.equal(result.completed.total, 2);
  assert.equal(result.completed.multi_humanities_arts, null);
  assert.equal(result.completed.multi_natural_sciences, 0);
  assert.equal(result.unresolved[0].code, 'unknown_general_domain');
});

test('candidate assessment reports fulfilled, unknown, and exact confirmed elective deficits', () => {
  const course = { ...electiveRow, departmentName: '化材系' };
  const analyze = (elective) => assessCandidate(transcriptRules, { ...profile, completed: { ...profile.completed, elective } }, course, '115-1');
  assert.equal(analyze(22).status, 'fulfilled');
  assert.equal(analyze(null).status, 'unknown');
  assert.deepEqual(analyze(19).fit, { distance: 0, meets: true, exact: true });
  assert.equal(analyze(19).assessments[0].missing, 2);
});

test('candidate assessment withholds repeat recommendations and separates domain breadth', () => {
  const duplicate = analyzeTranscript(transcriptRules, profile, { complete: true, rows: [electiveRow] });
  const candidate = assessCandidate(transcriptRules, { ...profile, completedCourses: duplicate.completedCourses }, electiveRow, '115-1');
  assert.equal(candidate.status, 'completed');
  const result = assessCandidate(transcriptRules, profile, generalRow, '115-1');
  assert.equal(result.status, 'recommended');
  assert.deepEqual(result.assessments.map((row) => [row.key, row.unit]), [['multi', '學分'], ['multi_minimum', '領域']]);
  const breadth = assessCandidate(transcriptRules, {
    ...profile, completed: { ...profile.completed, multi_humanities_arts: 8, multi_natural_sciences: 1 },
  }, generalRow, '115-1');
  assert.equal(breadth.assessments.find((row) => row.key === 'multi_minimum').wouldApply, false);
  assert.equal(breadth.status, 'fulfilled');
});

test('selects one closest elective per category and favors filling the gap on equal distances', () => {
  const original = transcriptRules.courses[2];
  const alternate = { ...original, name: '系選修乙', code: 'E2', credits: 4 };
  const data = { ...transcriptRules, courses: [...transcriptRules.courses, alternate] };
  const setElective = (elective) => evaluate(data, { ...profile, completed: { ...profile.completed, elective } }, [], '115-1');
  assert.deepEqual(setElective(18).recommendations.filter((item) => item.category === 'elective').map((item) => item.code), ['E2']);
  assert.deepEqual(setElective(19).recommendations.filter((item) => item.category === 'elective').map((item) => item.code), ['E1']);
  assert.equal(setElective(21).recommendations.some((item) => item.category === 'elective'), false);
});

test('uses planned credits to target the remaining elective deficit in row advice', () => {
  const elective = transcriptRules.courses[2];
  const oneCredit = { ...elective, name: '計畫選修', code: 'E2', credits: 1 };
  const data = { ...transcriptRules, courses: [...transcriptRules.courses, oneCredit] };
  const profileWithGap = { ...profile, completed: { ...profile.completed, elective: 18 } };
  const term = '115-1';
  const evaluation = evaluate(data, profileWithGap, [{ ...oneCredit, term }], term);
  const candidate = assessCandidate(data, profileWithGap, { ...elective, term }, term, evaluation);
  assert.equal(candidate.assessments[0].missing, 3);
  assert.equal(candidate.assessments[0].projectedMissing, 2);
  assert.deepEqual(candidate.fit, { distance: 0, meets: true, exact: true });
});

test('proves a credit threshold from known lower bounds without turning other unknowns into gaps', () => {
  const changed = {
    ...profile,
    completed: { required: null, elective: null, multi_humanities_arts: null, multi_social_sciences: null, cross_domain: null },
    completedLowerBounds: { required: 84, elective: 9, multi_humanities_arts: 4, multi_social_sciences: 3, cross_domain: 2 },
  };
  const result = evaluate(rules, changed, [], '115-1');
  const required = result.numeric.find((row) => row.key === 'required');
  assert.equal(required.earned, null);
  assert.equal(required.completedLowerBound, 84);
  assert.equal(required.status, 'met');
  assert.equal(required.missing, 0);
  const elective = result.numeric.find((row) => row.key === 'elective');
  assert.equal(elective.status, 'unknown');
  assert.equal(elective.missing, null);
  assert.equal(result.recommendations.some((item) => item.category === 'elective'), false);
  assert.equal(result.numeric.find((row) => row.key === 'multi').status, 'met');
  assert.equal(result.numeric.find((row) => row.key === 'multi_minimum').status, 'met');
  assert.equal(result.generalDomains.find((row) => row.key === 'cross_domain').completedLowerBound, 2);
  assert.equal(result.generalDomains.find((row) => row.key === 'cross_domain').target, null);
});

const majorRule = {
  key: 'major_field_distribution',
  description: '須在「資訊系統設計」、「資訊應用技術」、「計算機網路技術」、「人工智慧」四領域中選二，每個選定領域至少修滿 12 學分。跨領域課程只擇一領域認列。',
  source: 'major.pdf',
};

const majorProfile = { departmentId: 4, entryYear: 115, programName: '大學部' };
const majorRecord = (name, category, credits = 3, programName = majorProfile.programName) => ({
  name, category, credits, departmentId: 4, entryYear: 115, programName, providerType: 'department',
  providerName: '資訊工程學系', requirement: 'elective',
});
const majorRows = (courses) => courses.map((course) => ({
  name: course.name, credits: course.credits, departmentName: '資工系', term: '115-1', passed: true,
}));
const majorRules = {
  ...rules,
  departments: [{ id: 4, name: '資訊工程學系' }],
  programs: [{
    ...rules.programs[0], departmentId: 4, rules: [majorRule,
      { key: 'department_elective_minimum', credits: 30, description: '系選修至少30學分。', source: 'major.pdf' },
    ],
  }],
  courses: [
    majorRecord('軟體系統', '選修 資訊系統設計'),
    majorRecord('進階網路', '計算機網路技術'),
    majorRecord('智慧控制', '人工智慧'),
    majorRecord('資訊應用', '資訊應用技術'),
    majorRecord('跨領域選修', '資訊系統設計'),
    majorRecord('跨領域選修', '計算機網路技術'),
    majorRecord('院共構', '選修 學院共構課程'),
  ],
};

test('professional electives accrue once as credits and overlapping domains require explicit allocation', () => {
  const rows = majorRows([majorRules.courses[0], majorRules.courses[4], majorRules.courses[6]]);
  const analysis = analyzeTranscript(majorRules, majorProfile, { complete: true, rows });
  assert.equal(analysis.completed.elective, 9);
  assert.equal(analysis.completed.department_elective, 6);
  const before = analysis.specialization;
  assert.equal(before.domains.find((row) => row.label === '資訊系統設計').completedLowerBound, 3);
  assert.equal(before.domains.find((row) => row.label === '計算機網路技術').earned, null);
  assert.deepEqual(before.allocations[0].domains, ['資訊系統設計', '計算機網路技術']);
  const assigned = { ...majorProfile, transcriptSpecialization: before, domainAllocations: { [before.allocations[0].id]: '計算機網路技術' } };
  const after = evaluate(majorRules, assigned, [], '115-1');
  assert.equal(after.specialization.find((row) => row.label === '計算機網路技術').earned, 3);
  assert.equal(after.specialization.find((row) => row.label === '資訊系統設計').earned, 3);
  assert.equal(after.specializationDetails.allocations.length, 0);
});

test('named professional fields and minimum are incomplete if older catalog labels were damaged', () => {
  const damaged = { ...majorRules, courses: [majorRules.courses[0], majorRecord('簡化課名', '工智慧')] };
  const analysis = analyzeTranscript(damaged, majorProfile, { complete: true, rows: [] });
  assert.equal(analysis.specialization.domains.find((row) => row.label === '人工智慧').coverage, 'missing');
  assert.equal(analysis.specialization.domains.find((row) => row.label === '人工智慧').missing, null);
  assert.equal(analysis.specialization.gate.status, 'unknown');
});

test('exact professional domain coverage is not inherited from another program or entry year', () => {
  const cohort = { ...majorRules, courses: [
    majorRecord('舊組適用', '資訊系統設計', 3, '其他組'),
    { ...majorRules.courses[0], entryYear: 114 },
  ] };
  const result = evaluate(cohort, majorProfile, [], '115-1');
  assert.equal(result.specializationDetails, null);
  assert.deepEqual(result.specialization, []);
});

test('confirmed professional field credits can establish the two-domain gate from partial history', () => {
  const courses = [
    ...majorRules.courses,
    majorRecord('大型系統專題', '資訊系統設計', 12),
    majorRecord('大型網路專題', '計算機網路技術', 12),
  ];
  const data = { ...majorRules, courses };
  const partial = analyzeTranscript(data, majorProfile, majorRows(courses.slice(-2)));
  assert.equal(partial.completed.department_elective, null);
  assert.equal(partial.completedLowerBounds.department_elective, 24);
  assert.equal(partial.specialization.gate.status, 'met');
  assert.equal(partial.specialization.gate.earned, null);
  assert.equal(partial.specialization.gate.completedLowerBound, 2);
});

test('suggests a course for a verified professional field gap after elective credits are met', () => {
  const network = majorRecord('網路系統專題', '計算機網路技術', 10);
  const software = majorRecord('軟體系統專題', '資訊系統設計', 12);
  const oneCredit = majorRecord('網路分析', '計算機網路技術', 1);
  const twoCredits = majorRecord('網路程式', '計算機網路技術', 2);
  const data = { ...majorRules, courses: [...majorRules.courses, network, software, oneCredit, twoCredits] };
  const rows = majorRows([network, software]);
  const complete = analyzeTranscript(data, majorProfile, { complete: true, rows });
  const filled = { ...majorProfile, completed: { elective: 31, department_elective: 30 },
    completedCourses: complete.completedCourses, transcriptSpecialization: complete.specialization };
  const term = '115-1';
  const candidate = { ...twoCredits, departmentName: '資工系', term };
  const current = evaluate(data, filled, [], term);
  const advice = assessCandidate(data, filled, candidate, term, current);
  assert.equal(advice.recommendationKey, 'major-計算機網路技術');
  assert.deepEqual(advice.fit, { distance: 0, meets: true, exact: true });
  assert.equal(current.recommendations.find((item) => item.gapKey === advice.recommendationKey).name, twoCredits.name);
  const crossListed = { ...majorRules.courses[4], departmentName: '資工系', term };
  assert.equal(assessCandidate(data, filled, crossListed, term, current).status, 'unknown');
  assert.equal(current.recommendations.some((item) => item.name === crossListed.name), false);
  const projected = evaluate(data, filled, [candidate], term);
  assert.equal(projected.specializationDetails.gate.projectedMissing, 0);
  assert.equal(projected.recommendations.some((item) => item.specialization), false);
  assert.equal(assessCandidate(data, filled, { ...oneCredit, term }, term, projected).status, 'fulfilled');

  const partial = analyzeTranscript(data, majorProfile, { rows });
  const uncertain = { ...filled, transcriptSpecialization: partial.specialization };
  assert.equal(assessCandidate(data, uncertain, candidate, term).status, 'unknown');
  assert.equal(evaluate(data, uncertain, [], term).recommendations.some((item) => item.specialization), false);
});

test('regular Electronics counts its nine-credit fields while retaining manual lab verification', () => {
  const departmentId = 5;
  const departmentName = '電子工程學系';
  const labels = ['人工智慧與晶片系統領域', '奈米材料製程領域', '綠能照明領域', '高頻通訊電子領域'];
  const regular = '大學部（常規學制）';
  const summer = '大學部（暑期學制）';
  const data = { ...majorRules, departments: [{ id: departmentId, name: departmentName }], programs: [regular, summer].map((programName) => ({
    ...majorRules.programs[0], departmentId, entryYear: 113, programName,
    rules: [{ key: majorRule.key, source: 'electronics.pdf', credits: 9, description: programName === regular
      ? '常規學制四大領域選二，每領域至少9學分，應通過一門選修實驗課。'
      : '暑期學制至少涵蓋四大領域之一，該領域系選修暨電子智慧學程至少9學分，應通過一門選修實驗課。' }],
  })), courses: labels.map((label) => ({ ...majorRecord(label, label, 9, regular), departmentId, entryYear: 113, providerName: departmentName })) };
  const scope = { departmentId, entryYear: 113, programName: regular };
  const history = analyzeTranscript(data, scope, { complete: true, rows: data.courses.slice(0, 2).map((record) => ({
    name: record.name, credits: 9, term: '113-1', passed: true, departmentName,
  })) });
  assert.equal(history.specialization.gate.status, 'met');
  assert.equal(history.specialization.domains[0].target, 9);
  const result = evaluate(data, { ...scope, transcriptSpecialization: history.specialization }, [], '113-1');
  assert.equal(result.manual.find((row) => row.key === majorRule.key).status, 'unknown');
  assert.equal(evaluate(data, { ...scope, programName: summer }, [], '113-1').specializationDetails, null);
});

test('track counts and its named course remain separate when the catalog lacks the named course', () => {
  const departmentId = 1;
  const departmentName = '化工與材料工程學系';
  const data = { ...majorRules, departments: [{ id: departmentId, name: departmentName }], programs: [{
    ...majorRules.programs[0], departmentId, rules: [{ key: majorRule.key, source: 'materials.pdf',
      description: '化學工程組至少選修「綠色製程」及「生化科技」領域課程 5 門。材料工程組至少選修「材料科技」領域課程 5 門，其中須修碩士班課程「物理冶金」。' }],
  }], courses: Array.from({ length: 5 }, (_, i) => ({
    ...majorRecord(`材料選修${i + 1}`, '材料科技'), departmentId, providerName: departmentName,
  })) };
  const scope = { departmentId, entryYear: 115, programName: '大學部' };
  const history = { complete: true, rows: data.courses.map((record) => ({
    name: record.name, credits: 3, term: '115-1', passed: true, departmentName,
  })) };
  assert.equal(analyzeTranscript(data, scope, history).specialization.trackRequired, true);
  const analysis = analyzeTranscript(data, { ...scope, trackName: '材料工程組' }, history);
  assert.equal(analysis.specialization.gate.status, 'met');
  assert.equal(analysis.specialization.gate.requiredCourse, '物理冶金');
  assert.equal(analysis.specialization.gate.requiredCourseStatus, 'unknown');
});

test('William course-name normalization and an exact required alias apply to approved transfer credits', () => {
  const required = { ...transcriptRules.courses[0], name: '臺灣物理(1)', code: null };
  const data = { ...transcriptRules, courses: [required] };
  const row = { ...requiredRow, name: '台灣物理學（１）', code: 'TRANSFER', credits: 2,
    kind: 'transfer', passed: true, recognized: true };
  const result = analyzeTranscript(data, profile, { complete: true, rows: [row] });
  assert.equal(result.completed.required, 2);
  assert.equal(result.completed.total, 2);
  assert.equal(result.completedCourses[0].name, required.name);
  const wrongPart = analyzeTranscript(data, profile, { complete: true, rows: [{ ...row, name: '台灣物理學（２）' }] });
  assert.equal(wrongPart.completed.required, null);
});

test('recognized outside electives and overflow respect the SQLite cap and do not add credits twice', () => {
  const campusCourse = (name, category) => ({
    ...transcriptRules.courses[2], name, category, code: null, credits: 3, providerName: '化工與材料工程學系',
  });
  const internal = campusCourse('本系課', '系選修');
  const shared = campusCourse('學院共構課', '學院共構');
  const outside = { ...campusCourse('跨系課', '系選修'), departmentId: 2, providerName: '材料系' };
  const data = { ...transcriptRules, programs: [{ ...transcriptRules.programs[0],
    requirements: { total: 11, required: 0, elective: 4, general: 6 },
    rules: [{ key: 'external_elective_max', credits: 1 }, { key: 'own_elective_min', credits: 2 }],
  }], courses: [internal, shared, outside], general: [{ entryYear: 115, requirements: [
    { key: 'english', credits: 2 }, { key: 'core', credits: 2 }, { key: 'multi', credits: 2 },
  ] }] };
  const history = { complete: true, rows: [internal, shared, outside].map((course) => ({
    name: course.name, departmentName: course.providerName, term: '115-1', credits: 3, passed: true,
  })) };
  const result = analyzeTranscript(data, profile, history);
  assert.equal(result.completed.elective, 4);
  assert.equal(result.completed.external_elective, 1);
  assert.equal(result.completed.department_elective, 3);
  assert.equal(result.completed.free, 1);
  assert.equal(result.completed.total, 5);
  assert.equal(result.overflowCredits.reduce((sum, item) => sum + item.credits, 0), 4);
  const progress = evaluate(data, { ...profile, completed: result.completed }, [], '115-1');
  assert.equal(progress.numeric.find((item) => item.key === 'external_elective').maximum, true);
  assert.equal(progress.numeric.find((item) => item.key === 'department_elective').status, 'met');
});

test('automatic domain assignments use typed SQLite rules and respect manual changes', () => {
  const fields = ['資訊系統設計', '資訊應用技術', '計算機網路技術', '人工智慧'];
  const courses = [...majorRules.courses,
    majorRecord('系統基礎', fields[0], 12),
    majorRecord('網路基礎', fields[2], 9),
  ];
  const program = { ...majorRules.programs[0], requirements: { total: 128, required: 64, elective: 39, general: 25 }, rules: [
    ...fields.map((threshold) => ({ key: 'elective_domain', threshold })),
    { key: 'elective_domain_min_count', credits: 2 },
    { key: 'elective_domain_min_credits', credits: 12 },
  ] };
  const data = { ...majorRules, programs: [program], courses };
  const history = { complete: true, rows: majorRows([courses[4], courses.at(-1), courses.at(-2)]) };
  const result = analyzeTranscript(data, majorProfile, history);
  assert.equal(result.completed.elective, 24);
  assert.equal(result.specialization.gate.status, 'met');
  const [allocation] = result.specialization.allocations;
  assert.equal(allocation.selected, fields[2]);
  assert.equal(allocation.automatic, true);
  const overridden = analyzeTranscript(data, { ...majorProfile, domainAllocations: { [allocation.id]: fields[0] } }, history);
  assert.equal(overridden.specialization.gate.status, 'missing');
  assert.equal(overridden.specialization.domains[0].earned, 15);
  assert.equal(overridden.specialization.domains[2].earned, 9);
});

test('approved AI waivers satisfy GE while leaving the same earned credit in the graduation total once', () => {
  const course = { ...transcriptRules.courses[0], name: 'AI程式語言', credits: 2 };
  const data = { ...transcriptRules, courses: [course], programs: [{
    ...transcriptRules.programs[0], rules: [
      { key: 'general_course_waiver', credits: 1, threshold: 'AI程式語言→人工智慧概論' },
    ],
  }], general: [{ entryYear: 115, requirements: [{ key: 'computing_required_ai', credits: 1, description: '人工智慧概論' }] }] };
  const row = { ...requiredRow, name: 'ＡＩ程式語言', credits: 2 };
  const result = analyzeTranscript(data, profile, { complete: true, rows: [row] });
  assert.equal(result.completed.required, 2);
  assert.equal(result.completed.general, 1);
  assert.equal(result.completed.total, 2);
  assert.equal(result.completed.multi_computing, 1);
  const progress = evaluate(data, { ...profile, completed: result.completed, completedCourses: result.completedCourses }, [], '115-1');
  assert.equal(progress.manual.find((item) => item.key === 'computing_required_ai').status, 'met');
});

test('honors English can be repeated across terms and honors substitution does not invent a new multi domain', () => {
  const english = { name: '英文專修學習', credits: 6, category: 'common_required', providerType: 'honors' };
  const forum = { name: '青年領袖論壇', credits: 2, category: 'common_required', providerType: 'honors' };
  const data = { ...transcriptRules, courses: [...transcriptRules.courses, english, forum],
    honors: [{ entryYear: 115, programName: '榮譽學程', courses: [english, forum] }] };
  const result = analyzeTranscript(data, { ...profile, honors: true }, { complete: true, rows: [
    { ...requiredRow, name: english.name, code: 'HN0003', term: '114-1', credits: 1 },
    { ...requiredRow, name: english.name, code: 'HN0003', term: '114-2', credits: 1 },
    { ...requiredRow, name: forum.name, code: 'HN0004', credits: 2 },
  ] });
  assert.equal(result.completed.english, 2);
  assert.equal(result.completed.multi_substitution, 2);
  assert.equal(result.completed.total, 4);
  const progress = evaluate(data, { ...profile, completed: result.completed }, [], '115-1');
  assert.equal(progress.numeric.find((item) => item.key === 'multi').earned, 2);
  assert.equal(progress.numeric.find((item) => item.key === 'multi_minimum').earned, 0);
});

test('GI1001 counts toward multi_computing domain and credits, own-dept honors shared elective counts as department_elective, and inProgress + PE are preserved', () => {
  const aiIntro = { name: '人工智慧概論', code: 'GI1001', credits: 1, term: '112-1', category: 'multi_computing', providerType: 'general_center', providerName: '通識教育中心' };
  const ownElective = { name: '人工智慧', credits: 3, category: '專業選修', requirement: 'elective', providerType: 'department', departmentId: 1, programName: '大學部', entryYear: 115, providerName: '資工系' };
  const honorsAdv = { name: '人工智慧', credits: 3, category: 'college_advanced', providerType: 'honors', providerName: '榮譽學程' };
  const data = {
    ...transcriptRules,
    departments: [{ id: 1, name: '資訊工程學系' }],
    programs: [{
      ...transcriptRules.programs[0],
      rules: [
        ...transcriptRules.programs[0].rules,
        { key: 'physical_education', credits: 0, label: '體育必修', description: '大一、大二須完成體育必修' },
      ],
    }],
    courses: [...transcriptRules.courses, aiIntro, ownElective, honorsAdv],
    honors: [{ entryYear: 115, programName: '榮譽學程', courses: [honorsAdv] }],
  };
  const result = analyzeTranscript(data, { ...profile, honors: true }, { complete: true, rows: [
    { term: '112-1', code: 'GI1001', name: '人工智慧概論', credits: 1, departmentName: '通識教育中心', passed: true },
    { term: '114-2', code: 'IT3036', name: '人工智慧', credits: 3, departmentName: '資工系', passed: true },
    { term: '115-1', code: 'IT4099', name: '新開專題選修', credits: 3, departmentName: '資工系', passed: true, inProgress: true },
    { term: '112-1', code: 'SP1001', name: '體育大一(1)', credits: 0, departmentName: '體育室', passed: true },
    { term: '112-2', code: 'SP1002', name: '體育大一(2)', credits: 0, departmentName: '體育室', passed: true },
    { term: '113-1', code: 'SP2003', name: '體育大二(1)', credits: 0, departmentName: '體育室', passed: true },
    { term: '113-2', code: 'SP2004', name: '體育大二(2)', credits: 0, departmentName: '體育室', passed: true },
  ] });
  assert.equal(result.unresolved.length, 0);
  assert.equal(result.completed.multi_computing, 1);
  assert.equal(result.completed.department_elective, 6);
  assert.equal(result.completed.elective, 6);
  assert.equal(result.completed.honors_advanced, 3);
  const inProgEntry = result.contributions.find((c) => c.course.code === 'IT4099');
  assert.equal(inProgEntry.course.inProgress, true);
  const progress = evaluate(data, { ...profile, honors: true, completed: result.completed, completedCourses: result.completedCourses, analysis: result }, [], '115-1');
  assert.equal(progress.manual.find((m) => m.key === 'physical_education').status, 'met');
});

test('code-prefix provider inference and graduate institute alias resolve ambiguous current courses cleanly', () => {
  const ownDL = { name: '深度學習', credits: 3, category: '計算機網路技術', requirement: 'elective', providerType: 'department', departmentId: 1, programName: '大學部', entryYear: 115, providerName: '資訊工程學系' };
  const otherDL = { name: '深度學習', credits: 3, category: '必修', requirement: 'required', providerType: 'department', departmentId: 7, programName: '大學部', entryYear: 115, providerName: '人工智慧學系' };
  const ownCV = { name: '電腦視覺', credits: 3, category: '計算機網路技術', requirement: 'elective', providerType: 'department', departmentId: 1, programName: '大學部', entryYear: 115, providerName: '資訊工程學系' };
  const otherCV = { name: '電腦視覺', credits: 3, category: '必修', requirement: 'required', providerType: 'department', departmentId: 7, programName: '大學部', entryYear: 115, providerName: '人工智慧學系' };
  const data = {
    ...transcriptRules,
    departments: [{ id: 1, name: '資訊工程學系' }, { id: 7, name: '人工智慧學系' }],
    courses: [...transcriptRules.courses, ownDL, otherDL, ownCV, otherCV],
  };
  const result = analyzeTranscript(data, profile, { complete: true, rows: [
    { term: '115-1', code: 'IT3042', name: '深度學習', credits: 3, departmentName: '', passed: true, inProgress: true },
    { term: '115-1', code: 'ITM152', name: '電腦視覺', credits: 3, departmentName: '資工所', passed: true, inProgress: true },
  ] });
  assert.equal(result.unresolved.length, 0);
  assert.equal(result.completed.elective, 6);
  assert.equal(result.completed.department_elective, 6);
});

test('biomedical 112 lists the research program and counts its courses as department electives', () => {
  const bundled = require('../data/rules.json');
  const biomedical = { departmentId: 17, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const names = evaluate(bundled, biomedical, [], '114-2').studyPrograms.map((item) => item.name);
  assert.ok(names.includes('生醫研究專業學程'));
  const rows = ['科學寫作', '心血管生理學', '代謝體學', '生物演化'].map((name) => ({ name, term: '114-1', credits: 2, passed: true }));
  const result = analyzeTranscript(bundled, biomedical, { rows, complete: true });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.elective, 8);
});

test('creditCaps deducts general_course_waiver overlap so excess electives do not mask missing required credits', () => {
  const bundled = require('../data/rules.json');
  const imProfile = { departmentId: 11, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const imProg = bundled.programs.find((p) => p.departmentId === 11 && p.entryYear === 114);
  const reqRows = imProg.requiredCourses.slice(0, -1).map((c, idx) => ({
    code: `IM${1000 + idx}`, name: c.name, term: '114-1', credits: c.credits, departmentName: '資訊管理學系', passed: true,
  }));
  const elecNames = bundled.courses
    .filter((c) => c.departmentId === 11 && c.entryYear === 114 && c.requirement === 'elective')
    .slice(0, 16);
  const elecRows = elecNames.map((c, idx) => ({
    code: `IM${3000 + idx}`, name: c.name, term: '114-2', credits: c.credits, departmentName: '資訊管理學系', passed: true,
  }));
  const result = analyzeTranscript(bundled, imProfile, { rows: [...reqRows, ...elecRows], complete: true });
  assert.equal(result.completed.elective, 43);
  assert.ok(result.completed.required < 61);
  assert.ok(result.completed.total < 128);
  assert.ok(result.overflowCredits.length > 0);
  const progress = evaluate(bundled, { ...imProfile, completed: result.completed }, [], '114-2');
  assert.equal(progress.numeric.some((r) => r.key === 'free'), false);
  assert.equal(progress.numeric.find((r) => r.key === 'total').status, 'missing');
});

test('CSIE 114 recognizes up to 12 AI-dept upper-division credits in AI domain outside the 9-credit external cap', () => {
  const bundled = require('../data/rules.json');
  const csie114 = { departmentId: 4, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const rows = [
    // 12 credits AI-dept upper-division (mix of elective by AI3xxx code & required gradeYear>=3)
    { code: 'AI3001', name: 'AI晶片設計', term: '114-1', credits: 3, departmentName: '人工智慧學系', passed: true },
    { code: 'AI3002', name: '生成式人工智慧應用', term: '114-1', credits: 3, departmentName: '人工智慧學系', passed: true },
    { code: 'AI3003', name: '資料分析', term: '114-2', credits: 3, departmentName: '人工智慧學系', passed: true },
    { code: 'AI4001', name: '多代理人系統導論', term: '114-2', credits: 3, departmentName: '人工智慧學系', passed: true },
    // 5th AI-dept upper-division (3cr, exceeds 12cr quota -> becomes normal external elective)
    { code: 'AI4002', name: '資訊檢索與擷取', term: '115-1', credits: 3, departmentName: '人工智慧學系', passed: true },
    // Lower-division AI-dept course (gradeYear 1) -> normal external elective
    { code: 'AI1001', name: '智慧計算導論', term: '114-1', credits: 3, departmentName: '人工智慧學系', passed: true },
    // Normal external elective (3cr) -> total normal external = 3 + 3 + 3 = 9 (within 9cr cap)
    { code: 'EE3001', name: '自動控制', term: '114-2', credits: 3, departmentName: '電機工程學系', passed: true },
  ];
  const result = analyzeTranscript(bundled, csie114, { rows, complete: true });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.department_elective, 12);
  assert.equal(result.completed.external_elective, 9);
  assert.equal(result.completed.elective, 21);
  assert.equal(result.specialization.domains.find((d) => d.label === '人工智慧').earned, 12);

  // Also check evaluate() + assessCandidate() when 9cr AI-major already completed and 3cr AI-major planned
  const partialRows = rows.slice(0, 3);
  const partial = analyzeTranscript(bundled, csie114, { rows: partialRows, complete: true });
  const partialProfile = { ...csie114, completed: partial.completed, completedCourses: partial.completedCourses, transcriptSpecialization: partial.specialization };
  const candidate = { code: 'AI4001', name: '多代理人系統導論', term: '115-1', credits: 3, departmentName: '人工智慧學系', courseType: '選修' };
  const evalWithCand = evaluate(bundled, partialProfile, [candidate], '115-1');
  assert.equal(evalWithCand.projected.department_elective, 12);
  assert.equal(evalWithCand.projected.external_elective, 0);
  assert.equal(evalWithCand.specializationDetails.domains.find((d) => d.label === '人工智慧').projected, 12);
  const assessed = assessCandidate(bundled, partialProfile, candidate, '115-1');
  assert.equal(assessed.status, 'recommended');
  assert.equal(assessed.recommendationKey, 'major-人工智慧');
});

test('ChemE handles track-specific required courses and dual-identity program electives cleanly', () => {
  const bundled = require('../data/rules.json');
  const chem114 = { departmentId: 1, entryYear: 114, programName: '大學部', trackName: '化學工程組', completed: {}, confirmations: {} };
  const chem114Prog = bundled.programs.find((p) => p.departmentId === 1 && p.entryYear === 114);
  const trackReqs = chem114Prog.requiredCourses
    .filter((c) => c.category === '化學工程組')
    .map((c, idx) => ({ code: `CM3${100 + idx}`, name: c.name, term: '114-1', credits: c.credits, departmentName: '化工與材料工程學系', passed: true }));
  const res114 = analyzeTranscript(bundled, chem114, { rows: trackReqs, complete: true });
  assert.deepEqual(res114.unresolved, []);
  assert.equal(res114.completed.required, 13);
  assert.equal(res114.missingRequired.some((n) => n === '物理冶金'), false);

  const chem112 = { departmentId: 1, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const res112 = analyzeTranscript(bundled, chem112, {
    rows: [
      { code: 'CM3010', name: '儀控系統設計', term: '113-1', credits: 3, departmentName: '化工與材料工程學系', passed: true },
      { code: 'CM3011', name: '化工製程模擬實務', term: '113-2', credits: 3, departmentName: '化工與材料工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(res112.unresolved, []);
  assert.equal(res112.completed.elective, 6);
  assert.equal(res112.completed.department_elective, 6);
});

test('majorProgress outputs course details, autoMetCount, unclearCourses, cross-key domainAllocations, and improved greedy fallback', () => {
  const fields = ['資訊系統設計', '資訊應用技術', '計算機網路技術', '人工智慧'];
  const bundled = require('../data/rules.json');
  const csie114 = { departmentId: 4, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const rows = [
    { code: 'IT3001', name: '編譯器設計', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3002', name: '作業系統實務', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3003', name: '物件導向軟體設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3004', name: '網路安全與管理', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3005', name: '高等計算機網路', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3010', name: '資料庫系統設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3011', name: 'Unix 程式設計', term: '114-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3012', name: '平行程式設計', term: '114-2', credits: 3, departmentName: '資訊工程學系', passed: true, inProgress: true },
  ];
  const autoAnalysis = analyzeTranscript(bundled, csie114, { rows, complete: true });
  assert.equal(autoAnalysis.specialization.gate.status, 'met');
  assert.equal(autoAnalysis.specialization.gate.hasManualAllocations, false);
  assert.equal(autoAnalysis.specialization.gate.autoMetCount, 2);
  const sysDomain = autoAnalysis.specialization.domains.find((d) => d.label === '資訊系統設計');
  assert.equal(sysDomain.courses.length, 4);
  const parallelDetail = sysDomain.courses.find((c) => c.name === '平行程式設計');
  assert.deepEqual(parallelDetail, {
    id: 'code:IT3012', code: 'IT3012', name: '平行程式設計', term: '114-2',
    credits: 3, crossDomain: true, automatic: true, inProgress: true, planned: false,
  });
  assert.deepEqual(autoAnalysis.specialization.unclearCourses, []);

  // Name-key domainAllocations breaks met state and reports autoMetCount: 2
  const manualProfile = {
    ...csie114,
    domainAllocations: { 'name:平行程式設計': '計算機網路技術', 'code:IT3011': '人工智慧' },
  };
  const manualAnalysis = analyzeTranscript(bundled, manualProfile, { rows, complete: true });
  assert.equal(manualAnalysis.specialization.gate.status, 'missing');
  assert.equal(manualAnalysis.specialization.gate.hasManualAllocations, true);
  assert.equal(manualAnalysis.specialization.gate.autoMetCount, 2);
  assert.equal(manualAnalysis.specialization.gate.autoProjectedMetCount, 2);

  // Code-key domainAllocations also applies to evaluate() candidate without code when completedCourses carries the code
  const withoutParallel = analyzeTranscript(bundled, csie114, { rows: rows.slice(0, 7), complete: true });
  const evalManual = evaluate(
    bundled,
    {
      ...csie114,
      completedCourses: [...withoutParallel.completedCourses, { code: 'IT3012', name: '平行程式設計' }],
      transcriptSpecialization: withoutParallel.specialization,
      domainAllocations: { 'code:IT3012': '資訊系統設計' },
    },
    [{ name: '平行程式設計', term: '115-1', credits: 3, departmentName: '資訊工程學系' }],
    '115-1',
  );
  const plannedSys = evalManual.specializationDetails.domains.find((d) => d.label === '資訊系統設計');
  assert.equal(plannedSys.projectedCourses.some((c) => c.name === '平行程式設計' && c.planned === true && c.automatic === false), true);

  // Uncataloged CSIE elective populates unclearCourses
  const unclearAnalysis = analyzeTranscript(bundled, csie114, {
    rows: [...rows, { code: 'IT3999', name: '未列科目表專題', term: '114-2', credits: 3, departmentName: '資訊工程學系', passed: true }],
    complete: true,
  });
  assert.deepEqual(unclearAnalysis.specialization.unclearCourses, [
    { name: '未列科目表專題', code: 'IT3999', term: '114-2', credits: 3 },
  ]);

  // Greedy fallback (> 200,000 combinations): 2 trap courses (3 domains, 3cr) + 16 binary courses (0.5cr)
  const trapCourses = [];
  const trapRows = [];
  // Base single-domain: 系統 6cr, 網路 9cr, 應用 6cr, AI 2cr
  trapCourses.push(majorRecord('基底系統', fields[0], 6), majorRecord('基底網路', fields[2], 9), majorRecord('基底應用', fields[1], 6), majorRecord('基底AI', fields[3], 2));
  trapRows.push(...majorRows(trapCourses));
  // 2 3-domain courses (3cr each) + 16 2-domain courses (0.5cr each -> 3^2 * 2^16 = 589,824 > 200,000)
  for (let i = 0; i < 2; i++) {
    const name = `三域課${i + 1}`;
    trapCourses.push(majorRecord(name, fields[0], 3), majorRecord(name, fields[1], 3), majorRecord(name, fields[3], 3));
    trapRows.push({ name, credits: 3, departmentName: '資工系', term: '115-1', passed: true });
  }
  for (let i = 0; i < 16; i++) {
    const name = `半學分課${i + 1}`;
    const d1 = i < 6 ? fields[2] : fields[3];
    const d2 = fields[1];
    trapCourses.push(majorRecord(name, d1, 0.5), majorRecord(name, d2, 0.5));
    trapRows.push({ name, credits: 0.5, departmentName: '資工系', term: '115-1', passed: true });
  }
  const trapData = {
    ...majorRules,
    programs: [{
      ...majorRules.programs[0],
      rules: [
        ...fields.map((threshold) => ({ key: 'elective_domain', threshold })),
        { key: 'elective_domain_min_count', credits: 2 },
        { key: 'elective_domain_min_credits', credits: 12 },
      ],
    }],
    courses: trapCourses,
  };
  const trapAnalysis = analyzeTranscript(trapData, majorProfile, { complete: true, rows: trapRows });
  assert.equal(trapAnalysis.specialization.gate.status, 'met');
});

test('BA recognizes 平台策略 as own department elective across 台/臺 normalization', () => {
  const bundled = require('../data/rules.json');
  const ba115 = { departmentId: 8, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const result = analyzeTranscript(bundled, ba115, {
    rows: [{ code: 'ID3001', name: '平台策略', term: '115-1', credits: 3, departmentName: '工業設計學系', passed: true }],
    complete: true,
  });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.department_elective, 3);
  assert.equal(result.completed.external_elective, 0);
});

test('post-baccalaureate nursing skips undergraduate GE rules while retaining creditCaps protection', () => {
  const bundled = require('../data/rules.json');
  const pbn = { departmentId: 15, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const pbnProg = bundled.programs.find((p) => p.departmentId === 15 && p.entryYear === 114);
  const reqRows = pbnProg.requiredCourses.slice(0, -1).map((c, i) => ({
    code: `PB${1000 + i}`, name: c.name, term: '114-1', credits: c.credits, departmentName: '學士後護理學系', passed: true,
  }));
  const elecRows = bundled.courses
    .filter((c) => c.departmentId === 15 && c.entryYear === 114 && c.requirement === 'elective' && c.credits > 0)
    .slice(0, 3)
    .map((c, i) => ({
      code: `PB${3000 + i}`, name: c.name, term: '114-2', credits: c.credits, departmentName: '學士後護理學系', passed: true,
    }));
  const result = analyzeTranscript(bundled, pbn, { rows: [...reqRows, ...elecRows], complete: true });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.elective, 5);
  assert.ok(result.completed.required < 83);
  assert.ok(result.completed.total < 88);
  assert.ok(result.overflowCredits.length > 0);
  const progress = evaluate(bundled, { ...pbn, completed: result.completed }, [], '114-2');
  assert.equal(progress.general, null);
  assert.deepEqual(progress.generalDomains, []);
  assert.equal(progress.numeric.some((r) => r.key === 'general' || r.key === 'core' || r.key === 'multi'), false);
});

test('FT 114 applies inferred Management AI waiver and creditCaps', () => {
  const bundled = require('../data/rules.json');
  const ft114 = { departmentId: 10, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const result = analyzeTranscript(bundled, ft114, {
    rows: [{ code: 'MC1016', name: '人工智慧語言與產業應用', term: '114-1', credits: 3, departmentName: '數位金融科技學系', passed: true }],
    complete: true,
  });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.required, 3);
  assert.equal(result.completed.general, 1);
  assert.equal(result.completed.multi_computing, 1);
  assert.equal(result.completed.total, 3);
});

test('honors matches 批判性思考 against subtitle variants as core_any', () => {
  const bundled = require('../data/rules.json');
  const csie113 = { departmentId: 4, entryYear: 113, programName: '大學部', honors: true, completed: {}, confirmations: {} };
  const result = analyzeTranscript(bundled, csie113, {
    rows: [
      { code: 'HN1001', name: '批判性思考', term: '113-1', credits: 3, departmentName: '榮譽學程', passed: true },
      { code: 'HN1002', name: '先進科技時代的批判性思考', term: '113-2', credits: 3, departmentName: '榮譽學程', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(result.unresolved, []);
  assert.equal(result.completed.core, undefined);
  assert.equal(result.completed.general, 6);
  assert.equal(result.completed.core_arts_humanities + result.completed.core_civic_social, 6);
});

test('unique code prefixes infer department providers and ECM301 projects as external elective', () => {
  const bundled = require('../data/rules.json');
  const rs114 = { departmentId: 20, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const rsElective = bundled.courses.find((c) => c.departmentId === 20 && c.entryYear === 114 && c.requirement === 'elective');
  const rsResult = analyzeTranscript(bundled, rs114, {
    rows: [{ code: 'RS3001', name: rsElective.name, term: '114-1', credits: rsElective.credits, passed: true }],
    complete: true,
  });
  assert.deepEqual(rsResult.unresolved, []);
  assert.equal(rsResult.completed.elective, rsElective.credits);

  const me112 = { departmentId: 2, entryYear: 112, programName: '大學部', completed: { total: 0, required: 0, elective: 0, external_elective: 0, general: 0 }, confirmations: {} };
  const candidate = { code: 'ECM301', name: '有機材料及其光電製程', term: '112-2', credits: 3, departmentName: '化工與材料工程學系' };
  const evalResult = evaluate(bundled, me112, [candidate], '112-2');
  assert.equal(evalResult.projected.external_elective, 3);
  assert.equal(evalResult.projected.elective, 3);
  assert.equal(assessCandidate(bundled, me112, candidate, '112-2').status, 'recommended');
});

test('0-credit 深耕學園 resolves without course_not_found and satisfies deep_cultivation manual gate', () => {
  const bundled = require('../data/rules.json');
  const csie112 = { departmentId: 4, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const result = analyzeTranscript(bundled, csie112, {
    rows: [{ code: 'GE0099', name: '深耕學園(1)', term: '112-1', credits: 0, passed: true }],
    complete: true,
  });
  assert.deepEqual(result.unresolved, []);
  const evalResult = evaluate(bundled, {
    ...csie112,
    completed: result.completed,
    completedCourses: result.completedCourses,
    analysis: result,
  }, [], '112-1');
  assert.equal(evalResult.manual.find((m) => m.key === 'deep_cultivation').status, 'met');
});

test('preselect stabilizes tied domain allocations, flags reallocated courses, deduplicates diff-code repeats, and assesses cross-domain CSIE candidates', () => {
  const bundled = require('../data/rules.json');
  const csie114 = { departmentId: 4, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };

  // P2: tied score preserves state allocation without jumping
  const p2Rows = [
    { code: 'IT3004', name: '網路安全與管理', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3005', name: '高等計算機網路', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3007', name: '物聯網', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3001', name: '編譯器設計', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3002', name: '作業系統實務', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3003', name: '物件導向軟體設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3010', name: '資料庫系統設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3012', name: '平行程式設計', term: '114-1', credits: 3, departmentName: '資訊工程學系', passed: true },
  ];
  const p2Analysis = analyzeTranscript(bundled, csie114, { rows: p2Rows, complete: true });
  const p2Profile = {
    ...csie114,
    completed: p2Analysis.completed,
    completedCourses: p2Analysis.completedCourses,
    transcriptSpecialization: p2Analysis.specialization,
  };
  const p2Eval = evaluate(bundled, p2Profile, [
    { code: 'IT3013', name: '人工智慧', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
    { code: 'IT3011', name: 'Unix 程式設計', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
  ], '114-2');
  const parallelAfter = p2Eval.specializationDetails.projectedAllocations.find((a) => a.course.name === '平行程式設計');
  assert.equal(parallelAfter.actualSelected, '資訊系統設計');
  assert.equal(parallelAfter.selected, '資訊系統設計');
  assert.equal(parallelAfter.reallocated, false);

  // P1: reallocation needed for 2x12 sets actualSelected + reallocated: true
  const p1Rows = [
    { code: 'IT3004', name: '網路安全與管理', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3005', name: '高等計算機網路', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3001', name: '編譯器設計', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3002', name: '作業系統實務', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3006', name: '計算機圖學', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3010', name: '資料庫系統設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3012', name: '平行程式設計', term: '114-1', credits: 3, departmentName: '資訊工程學系', passed: true },
  ];
  const p1Analysis = analyzeTranscript(bundled, csie114, { rows: p1Rows, complete: true });
  const p1Profile = {
    ...csie114,
    completed: p1Analysis.completed,
    completedCourses: p1Analysis.completedCourses,
    transcriptSpecialization: p1Analysis.specialization,
  };
  const p1Eval = evaluate(bundled, p1Profile, [
    { code: 'IT3020', name: '機器學習', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
    { code: 'IT3021', name: '訊號與系統', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
    { code: 'IT3003', name: '物件導向軟體設計', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
  ], '114-2');
  assert.equal(p1Eval.specializationDetails.gate.projected, 2);
  const reallocatedDb = p1Eval.specializationDetails.projectedAllocations.find((a) => a.course.name === '資料庫系統設計');
  assert.equal(reallocatedDb.actualSelected, '計算機網路技術');
  assert.equal(reallocatedDb.selected, '資訊應用技術');
  assert.equal(reallocatedDb.reallocated, true);

  // P3: same course with different section code is blocked as already completed
  const dupEval = evaluate(bundled, p2Profile, [
    { code: 'IT3012B', name: '平行程式設計', term: '114-2', credits: 3, departmentName: '資訊工程學系' },
  ], '114-2');
  assert.equal(dupEval.projected.elective, p2Profile.completed.elective);
  assert.equal(dupEval.specializationDetails.projectedAllocations.filter((a) => a.course.name === '平行程式設計').length, 1);
  assert.equal(assessCandidate(bundled, p2Profile, { code: 'IT3012B', name: '平行程式設計', term: '114-2', credits: 3, departmentName: '資訊工程學系' }, '114-2').status, 'completed');

  // P4: assessCandidate recommends best overlapping domain for unselected cross-domain CSIE candidate
  const p4Rows = [
    { code: 'IT3001', name: '編譯器設計', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3002', name: '作業系統實務', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3003', name: '物件導向軟體設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3008', name: '嵌入式軟體設計', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3004', name: '網路安全與管理', term: '113-1', credits: 3, departmentName: '資訊工程學系', passed: true },
    { code: 'IT3005', name: '高等計算機網路', term: '113-2', credits: 3, departmentName: '資訊工程學系', passed: true },
  ];
  const p4Analysis = analyzeTranscript(bundled, csie114, { rows: p4Rows, complete: true });
  const p4Profile = {
    ...csie114,
    completed: p4Analysis.completed,
    completedCourses: p4Analysis.completedCourses,
    transcriptSpecialization: p4Analysis.specialization,
  };
  const dbAssessed = assessCandidate(bundled, p4Profile, { code: 'IT3010', name: '資料庫系統設計', term: '114-2', credits: 3, departmentName: '資訊工程學系' }, '114-2');
  assert.equal(dbAssessed.status, 'recommended');
  assert.equal(dbAssessed.recommendationKey, 'major-計算機網路技術');
});

test('Biomed 112 tolerates 0-credit 門體育 typo when PE completed and ChemE 115 recognizes 物理冶金', () => {
  const bundled = require('../data/rules.json');
  const biomed112 = { departmentId: 17, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const biomedProg = bundled.programs.find((p) => p.departmentId === 17 && p.entryYear === 112);
  const reqRows = biomedProg.requiredCourses
    .filter((c) => c.name !== '門體育')
    .map((c, i) => ({ code: `LS${1000 + i}`, name: c.name, term: '112-1', credits: c.credits, departmentName: '生物醫學系', passed: true }));
  reqRows.push({ code: 'SP1001', name: '體育大一(1)', term: '112-1', credits: 0, departmentName: '體育室', passed: true });
  const bioRes = analyzeTranscript(bundled, biomed112, { rows: reqRows, complete: true });
  assert.equal(bioRes.missingRequired.includes('門體育'), false);

  const chem115 = { departmentId: 1, entryYear: 115, programName: '大學部', trackName: '材料工程組', completed: {}, confirmations: {} };
  const matElectives = bundled.courses
    .filter((c) => c.departmentId === 1 && c.entryYear === 115 && c.category === '材料科技')
    .slice(0, 4)
    .map((c, i) => ({ code: `CM${3000 + i}`, name: c.name, term: '115-1', credits: c.credits, departmentName: '化工與材料工程學系', passed: true }));
  matElectives.push({ code: 'CM5001', name: '物理冶金', term: '115-2', credits: 3, departmentName: '化工與材料工程學系', passed: true });
  const chemRes = analyzeTranscript(bundled, chem115, { rows: matElectives, complete: true });
  assert.deepEqual(chemRes.unresolved, []);
  assert.deepEqual(chemRes.specialization.unclearCourses, []);
  assert.equal(chemRes.specialization.gate.status, 'met');
  assert.equal(chemRes.specialization.gate.requiredCourseStatus, 'met');
});

test('Wave 5 A: cross-year honors, whole_person overflow for 112/113, GE aliases, and summer/out-of-range fallback', () => {
  const bundled = require('../data/rules.json');

  // 1. 112 級榮譽生修 113 版「先進科技時代的批判性思考」(3 學分) 應認列 core_any + honorsRecognized，不得歸入 free 變 0
  const honors112 = { departmentId: 4, entryYear: 112, programName: '大學部', honors: true, completed: {}, confirmations: {} };
  const hRes = analyzeTranscript(bundled, honors112, {
    rows: [{ code: 'HN1005', name: '先進科技時代的批判性思考', term: '113-1', credits: 3, departmentName: '榮譽學程', passed: true }],
    complete: true,
  });
  assert.deepEqual(hRes.unresolved, []);
  assert.equal(hRes.completed.total, 3);
  assert.equal(hRes.completed.general, 3);
  assert.equal(hRes.completed.core_arts_humanities + hRes.completed.core_civic_social, 3);
  assert.equal(hRes.completedCourses[0].honorsRecognized, true);

  // 2. 112 級舊制生（無 whole_person 目標）修 114-1 全人課「深耕學園-公共參與及自我提升」(1 學分)，不可佔用通識 29 學分額度
  const csie112 = { departmentId: 4, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const wpRes = analyzeTranscript(bundled, csie112, {
    rows: [
      { code: 'GE0101', name: '深耕學園-公共參與及自我提升', term: '114-1', credits: 1, departmentName: '通識中心', passed: true },
      { code: 'GE0201', name: '管理與現代社會', term: '113-2', credits: 3, departmentName: '通識中心', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(wpRes.unresolved, []);
  assert.equal(wpRes.completed.whole_person, 0);
  assert.equal(wpRes.completed.general, 3);
  assert.equal(wpRes.completed.core_civic_social, 3);
  assert.equal(wpRes.completed.total, 3);

  // 3. 通識改名別名（(一)↔1-）與暑修（-3）唯一類別安全回退、及 113-2「管理與現代社會」修復
  const ge114 = { departmentId: 4, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const aliasRes = analyzeTranscript(bundled, ge114, {
    rows: [
      { code: 'GE0301', name: '服務學習與營隊活動導論 (一) USR與SDGs', term: '114-1', credits: 0.3, departmentName: '通識中心', passed: true },
      { code: 'GE0302', name: '1960 年代專題', term: '114-3', credits: 2, departmentName: '通識中心', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(aliasRes.unresolved, []);
  assert.equal(aliasRes.completed.cross_domain, 0.3);
  assert.equal(aliasRes.completed.multi_social_sciences, 2);
  const aliasCourse = aliasRes.completedCourses.find((c) => c.name.includes('服務學習'));
  const summerCourse = aliasRes.completedCourses.find((c) => c.name === '1960 年代專題');
  assert.equal(aliasCourse.matchedTerm, '114-1');
  assert.ok(aliasCourse.matchedAliasNote);
  assert.ok(summerCourse.matchedTerm);
});

test('Wave 5 B: BME choice/domains, Biomed studyProgramProgress, Med duplicates/y6, AI 12cr+choice, ID/HM/EE/IM checks', () => {
  const bundled = require('../data/rules.json');

  // 1. 醫工(3) 114：實務研究必選(三選一) + 二領域合計 >= 23；115：單領域 >= 21
  const bme114 = { departmentId: 3, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const bme114Res = analyzeTranscript(bundled, bme114, {
    rows: [
      { code: 'BM4999', name: '學士論文', term: '117-1', credits: 1, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3001', name: '電路學(2)', term: '115-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3002', name: '材料力學', term: '115-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3003', name: '儀器分析', term: '115-2', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3004', name: '生物力學導論', term: '115-2', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3005', name: '有機化學(1)', term: '115-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3006', name: '表面分析技術', term: '115-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3007', name: '有機化學(2)', term: '115-2', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3008', name: '高分子材料導論', term: '115-2', credits: 2, departmentName: '生物醫學工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(bme114Res.unresolved, []);
  assert.equal(bme114Res.requiredGroups.find((g) => g.id === 'bme-practice-choice').status, 'met');
  assert.equal(bme114Res.specialization.gate.status, 'met');
  assert.equal(bme114Res.specialization.gate.earned, 23);

  const bme115 = { departmentId: 3, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const bme115Res = analyzeTranscript(bundled, bme115, {
    rows: [
      { code: 'BM3101', name: '有機化學(1)', term: '116-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3102', name: '儀器分析', term: '116-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3103', name: '有機化學(2)', term: '116-2', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3104', name: '有機化學實驗', term: '116-2', credits: 1, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3105', name: '生物力學導論', term: '116-2', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3106', name: '生醫材料概論', term: '116-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3107', name: '材料力學', term: '116-1', credits: 3, departmentName: '生物醫學工程學系', passed: true },
      { code: 'BM3108', name: '高分子材料導論', term: '116-2', credits: 2, departmentName: '生物醫學工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(bme115Res.unresolved, []);
  assert.equal(bme115Res.specialization.gate.status, 'met');

  // 2. 生醫(17) 115：全英生資專業學程四選一自動達標與 manualRules 連動
  const bio115 = { departmentId: 17, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const bioSp = bundled.studyPrograms.find((s) => s.departmentId === 17 && s.entryYear === 115 && s.programName === '全英生資專業學程');
  const bioRows = bioSp.courses.map((c, i) => ({
    code: `LS31${10 + i}`, name: c.name, term: '116-1', credits: c.credits, departmentName: '生物醫學系', passed: true,
  }));
  const bioRes = analyzeTranscript(bundled, bio115, { rows: bioRows, complete: true });
  assert.deepEqual(bioRes.unresolved, []);
  assert.equal(bioRes.studyProgramProgress.gate.status, 'met');
  const bioEval = evaluate(bundled, { ...bio115, ...bioRes, analysis: bioRes }, [], '116-1');
  assert.equal(bioEval.manual.find((m) => m.id === 'study-生醫系專業學程').status, 'met');

  // 3. 物治(16) 同名實習不同學期 + 醫學(23) 同名不同學分 + 大六必選 16 學分 + 非醫/中醫 AI 重修警訊
  const pt115 = { departmentId: 16, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const ptRes = analyzeTranscript(bundled, pt115, {
    rows: [
      { code: '', name: '臨床實習(3)', term: '118-1', credits: 4, departmentName: '物理治療學系', passed: true },
      { code: '', name: '臨床實習(3)', term: '118-2', credits: 4, departmentName: '物理治療學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(ptRes.unresolved, []);
  assert.equal(ptRes.completed.required, 8);

  const med115 = { departmentId: 23, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const medRes = analyzeTranscript(bundled, med115, {
    rows: [
      { code: '', name: '內科實習', term: '119-1', credits: 6, departmentName: '醫學系', passed: true },
      { code: '', name: '內科實習', term: '120-1', credits: 8, departmentName: '醫學系', passed: true },
      { code: 'MD6001', name: '校外專題實習(1)', term: '120-1', credits: 4, departmentName: '醫學系', passed: true },
      { code: 'MD6002', name: '校外專題實習(2)', term: '120-2', credits: 4, departmentName: '醫學系', passed: true },
      { code: 'MD6003', name: '家庭醫學科實習', term: '120-1', credits: 2, departmentName: '醫學系', passed: true },
      { code: 'MD6004', name: '復健科實習', term: '120-1', credits: 2, departmentName: '醫學系', passed: true },
      { code: 'MD6005', name: '眼科實習', term: '120-2', credits: 2, departmentName: '醫學系', passed: true },
      { code: 'MD6006', name: '耳鼻喉科實習', term: '120-2', credits: 2, departmentName: '醫學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(medRes.unresolved, []);
  assert.equal(medRes.requiredGroups.find((g) => g.id === 'med-y6-elective').status, 'met');

  // 4. AI(7) 115 資工大三以上選修 12 學分獨立認列 + 基礎科學三選一
  const ai115 = { departmentId: 7, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const aiRes = analyzeTranscript(bundled, ai115, {
    rows: [
      { code: 'IT3001', name: '編譯器設計', term: '116-1', credits: 3, departmentName: '資訊工程學系', passed: true },
      { code: 'IT3002', name: '作業系統實務', term: '116-1', credits: 3, departmentName: '資訊工程學系', passed: true },
      { code: 'IT3003', name: '物件導向軟體設計', term: '116-2', credits: 3, departmentName: '資訊工程學系', passed: true },
      { code: 'IT3004', name: '平行程式設計', term: '116-2', credits: 3, departmentName: '資訊工程學系', passed: true },
      { code: 'AI1050', name: '普通物理學', term: '115-1', credits: 2, departmentName: '人工智慧學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(aiRes.unresolved, []);
  assert.equal(aiRes.completed.elective, 14);
  assert.equal(aiRes.completed.department_elective, 14);
  assert.equal(aiRes.completed.external_elective, 0);
  assert.equal(aiRes.requiredGroups.find((g) => g.id === 'ai-115-science').status, 'met');

  // 5. 工設(9) 114 主軸二選一 + 數金(10) 平台策略&同名外系 + 醫管(12) 四選二&專題抵修 + 電機(6) 115 四門+實驗 + 資管(11)/醫技(21) 互斥提醒
  const id114 = { departmentId: 9, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const idRes = analyzeTranscript(bundled, id114, {
    rows: [
      { code: 'ID3001', name: '工業設計(1)', term: '116-1', credits: 5, departmentName: '工業設計學系', passed: true },
      { code: 'ID3002', name: '醫療設計', term: '116-2', credits: 5, departmentName: '工業設計學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(idRes.unresolved, []);
  assert.equal(idRes.requiredGroups.every((g) => g.status === 'met'), true);
  assert.equal(idRes.missingRequired.includes('跨領域創新設計'), false);

  const ft115 = { departmentId: 10, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const ftRes = analyzeTranscript(bundled, ft115, {
    rows: [
      { code: 'MC3001', name: '平台策略', term: '116-1', credits: 3, departmentName: '管理學院', passed: true },
      { code: 'IM3001', name: '演算法', term: '116-1', credits: 3, departmentName: '資訊管理學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(ftRes.unresolved, []);
  assert.equal(ftRes.completed.department_elective, 6);
  assert.equal(ftRes.completed.external_elective, 0);

  const hm112 = { departmentId: 12, entryYear: 112, programName: '大學部', completed: {}, confirmations: {} };
  const hmRes = analyzeTranscript(bundled, hm112, {
    rows: [
      { code: 'HM3001', name: '人力資源管理', term: '114-1', credits: 3, departmentName: '醫務管理學系', passed: true },
      { code: 'HM3002', name: '行銷管理', term: '114-2', credits: 3, departmentName: '醫務管理學系', passed: true },
      { code: 'HM4001', name: '畢業專題研究', term: '115-1', credits: 5, departmentName: '醫務管理學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(hmRes.unresolved, []);
  assert.equal(hmRes.requiredGroups.find((g) => g.id === 'hm-4c2').status, 'met');
  assert.equal(hmRes.missingRequired.includes('畢業專題'), false);

  const ee115 = { departmentId: 6, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const eeRes = analyzeTranscript(bundled, ee115, {
    rows: [
      { code: 'EE3001', name: 'FPGA系統設計實驗+', term: '116-1', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3002', name: 'IC設計實驗+', term: '116-2', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3003', name: '控制工程實驗+', term: '116-1', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3004', name: '專題研究(1)', term: '117-1', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3005', name: 'APP程式設計', term: '116-1', credits: 2, departmentName: '電機工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(eeRes.unresolved, []);
  const eeEval = evaluate(bundled, { ...ee115, ...eeRes, analysis: eeRes }, [], '117-1');
  assert.equal(eeEval.manual.find((m) => m.key === 'lab_elective_minimum').status, 'met');

  const mt115 = { departmentId: 21, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const mtRes = analyzeTranscript(bundled, mt115, {
    rows: [
      { code: 'MT2001', name: '生技學研究實驗(I)', term: '116-1', credits: 1, departmentName: '醫學生物技術暨檢驗學系', passed: true },
      { code: 'MT2002', name: '生技學獨立研究實驗(I)', term: '116-1', credits: 1, departmentName: '醫學生物技術暨檢驗學系', passed: true },
    ],
    complete: true,
  });
  const mtEval = evaluate(bundled, { ...mt115, ...mtRes, analysis: mtRes }, [], '116-1');
  assert.ok(mtEval.warnings.some((w) => w.includes('生技學獨立研究實驗')));

  const im114 = { departmentId: 11, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const imRes = analyzeTranscript(bundled, im114, {
    rows: [
      { code: 'IM4001', name: '企業實習', term: '116-2', credits: 9, departmentName: '資訊管理學系', passed: true },
      { code: 'IM4002', name: '台塑企業實習', term: '116-2', credits: 9, departmentName: '資訊管理學系', passed: true },
    ],
    complete: true,
  });
  const imEval = evaluate(bundled, { ...im114, ...imRes, analysis: imRes }, [], '116-2');
  assert.ok(imEval.warnings.some((w) => w.includes('台塑企業實習')));
});

test('Wave 6: EL 115 domain+EE electives, EE 112-114 lab, ME 115 & ID 115 choices, TCM Y6 & MedSci humanities', () => {
  const bundled = require('../data/rules.json');

  // 1. 電子(5) 115: 必修69/選修35/總129 + 四領域選二各9學分 + 電機系「計算機組織」「資料結構」認列系內領域選修
  const el115 = { departmentId: 5, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const elRes = analyzeTranscript(bundled, el115, {
    rows: [
      { code: 'EN2001', name: '訊號與系統', term: '116-2', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3001', name: '通訊原理', term: '117-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3002', name: '數位通訊', term: '117-2', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3003', name: '數位系統設計', term: '116-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3004', name: '數位系統設計實驗', term: '116-2', credits: 1, departmentName: '電子工程學系', passed: true },
      { code: 'EE2001', name: '計算機組織', term: '116-2', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'EE2002', name: '資料結構', term: '116-1', credits: 3, departmentName: '電機工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(elRes.unresolved, []);
  assert.equal(elRes.program.requirements.total, 129);
  assert.equal(elRes.program.requirements.required, 69);
  assert.equal(elRes.program.requirements.elective, 35);
  assert.equal(elRes.completed.department_elective, 19);
  assert.equal(elRes.completed.external_elective, 0);
  assert.equal(elRes.specialization.gate.status, 'met');

  // 2. 電機(6) 113: lab_elective_minimum 全年度皆自動判定
  const ee113 = { departmentId: 6, entryYear: 113, programName: '大學部', completed: {}, confirmations: {} };
  const eeRes = analyzeTranscript(bundled, ee113, {
    rows: [
      { code: 'EE3001', name: 'FPGA系統設計實驗+', term: '114-1', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3002', name: 'IC設計實驗+', term: '114-2', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3003', name: '控制工程實驗+', term: '114-2', credits: 1, departmentName: '電機工程學系', passed: true },
      { code: 'EE3004', name: '專題研究(1)', term: '115-1', credits: 1, departmentName: '電機工程學系', passed: true },
    ],
    complete: true,
  });
  const eeEval = evaluate(bundled, { ...ee113, ...eeRes, analysis: eeRes }, [], '115-2');
  assert.equal(eeEval.manual.find((m) => m.key === 'lab_elective_minimum').status, 'met');

  // 3. 工設(9) 115: id-junior-1/2 全年度適用
  const id115 = { departmentId: 9, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const idRes = analyzeTranscript(bundled, id115, {
    rows: [
      { code: 'ID3001', name: '跨領域創新設計', term: '117-1', credits: 5, departmentName: '工業設計學系', passed: true },
      { code: 'ID3002', name: '醫療設計', term: '117-2', credits: 5, departmentName: '工業設計學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(idRes.unresolved, []);
  assert.equal(idRes.requiredGroups.find((g) => g.id === 'id-junior-1').status, 'met');
  assert.equal(idRes.requiredGroups.find((g) => g.id === 'id-junior-2').status, 'met');

  // 4. 中醫(13) 115 單主修: 大六必選 4 學分 + 醫學人文選修 2 學分
  const tcm115 = { departmentId: 13, entryYear: 115, programName: '單主修', completed: {}, confirmations: {} };
  const tcmRes = analyzeTranscript(bundled, tcm115, {
    rows: [
      { code: 'TM6001', name: '家庭醫學科實習', term: '120-1', credits: 2, departmentName: '中醫學系', passed: true },
      { code: 'TM6002', name: '復健科實習', term: '120-2', credits: 2, departmentName: '中醫學系', passed: true },
      { code: 'MD2001', name: '生命倫理學', term: '116-1', credits: 2, departmentName: '醫學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(tcmRes.unresolved, []);
  assert.equal(tcmRes.requiredGroups.find((g) => g.id === 'med-y6-elective').target, 4);
  assert.equal(tcmRes.requiredGroups.find((g) => g.id === 'med-y6-elective').status, 'met');
  assert.equal(tcmRes.requiredGroups.find((g) => g.id === 'tcm-med-humanities').status, 'met');

  // 5. 醫科學程(22) 115: 醫學人文三群組皆啟用
  const ms115 = { departmentId: 22, entryYear: 115, programName: '大學部', completed: {}, confirmations: {} };
  const msRes = analyzeTranscript(bundled, ms115, {
    rows: [
      { code: 'MS2001', name: '醫學與哲學', term: '116-1', credits: 2, departmentName: '醫學科學學士學位學程', passed: true },
      { code: 'MS2002', name: '生命倫理學', term: '116-2', credits: 2, departmentName: '醫學系', passed: true },
      { code: 'MS2003', name: '性別與醫療', term: '117-1', credits: 2, departmentName: '醫學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(msRes.unresolved, []);
  assert.equal(msRes.requiredGroups.find((g) => g.id === 'med-humanities-g1').status, 'met');
  assert.equal(msRes.requiredGroups.find((g) => g.id === 'med-humanities-g2').status, 'met');

  // 6. 電子(5) 114: 必修69/選修35/總129 + 四領域2x9 + 選修實驗課 met / missing
  const el114 = { departmentId: 5, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const el114Met = analyzeTranscript(bundled, el114, {
    rows: [
      { code: 'EN2001', name: '訊號與系統', term: '115-2', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3001', name: '通訊原理', term: '116-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN4001', name: '微波積體電路設計', term: '117-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN2002', name: '數位系統設計', term: '115-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3004', name: '數位系統設計實驗', term: '115-2', credits: 1, departmentName: '電子工程學系', passed: true },
      { code: 'EE2001', name: '計算機組織', term: '115-2', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'EE2002', name: '資料結構', term: '115-1', credits: 3, departmentName: '電機工程學系', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(el114Met.unresolved, []);
  assert.equal(el114Met.program.requirements.total, 129);
  assert.equal(el114Met.program.requirements.required, 69);
  assert.equal(el114Met.program.requirements.elective, 35);
  assert.equal(el114Met.specialization.gate.status, 'met');
  const el114MetEval = evaluate(bundled, { ...el114, ...el114Met, analysis: el114Met }, [], '117-2');
  assert.equal(el114MetEval.manual.find((m) => m.key === 'lab_elective_minimum').status, 'met');

  const el114NoLab = analyzeTranscript(bundled, el114, {
    rows: [
      { code: 'EN2001', name: '訊號與系統', term: '115-2', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN3001', name: '通訊原理', term: '116-1', credits: 3, departmentName: '電子工程學系', passed: true },
      { code: 'EN4001', name: '微波積體電路設計', term: '117-1', credits: 3, departmentName: '電子工程學系', passed: true },
    ],
    complete: true,
  });
  const el114NoLabEval = evaluate(bundled, { ...el114, ...el114NoLab, analysis: el114NoLab }, [], '117-2');
  assert.equal(el114NoLabEval.manual.find((m) => m.key === 'lab_elective_minimum').status, 'missing');
});

test('Wave 8: fixes A1-A9 audit findings and preserves official department links', () => {
  const bundled = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'rules.json'), 'utf8'));
  assert.equal(bundled.departments.length, 23);
  assert.equal(bundled.departments.filter((d) => /^https?:\/\//.test(d.officialUrl || '')).length, 23);

  // A1 + C1: exited honors student retains GE substitution for 英文專修/批判性思考/青年領袖論壇, and >6cr 英文專修 does not spill into free
  const exitedPt = { departmentId: 16, entryYear: 114, programName: '大學部', honors: false, completed: {}, confirmations: {} };
  const exitedRes = analyzeTranscript(bundled, exitedPt, {
    rows: [
      { code: 'HN0003', name: '英文專修學習', term: '113-1', credits: 6, departmentName: '榮譽學程', passed: true },
      { code: 'HN0004', name: '英文專修學習', term: '113-2', credits: 4, departmentName: '榮譽學程', passed: true },
      { code: 'HN0001', name: '批判性思考：品德與幸福', term: '113-1', credits: 3, departmentName: '榮譽學程', passed: true },
      { code: 'HN0002', name: '青年領袖論壇', term: '113-2', credits: 2, departmentName: '榮譽學程', passed: true },
    ],
    complete: true,
  });
  assert.equal(exitedRes.completed.english, 6);
  assert.equal(exitedRes.completed.free, 0);
  assert.equal(exitedRes.completed.multi_substitution, 2);
  assert.equal(exitedRes.completed.core_arts_humanities + exitedRes.completed.core_civic_social, 3);
  assert.equal(exitedRes.overflowCredits[0].credits, 4);

  // A2: planned / inProgress honors courses count in evaluate() and assessCandidate()
  const activeCsie = { departmentId: 4, entryYear: 114, programName: '大學部', honors: true, completed: {}, confirmations: {} };
  const honorsBase = analyzeTranscript(bundled, activeCsie, { rows: [], complete: true });
  const honorsCandidates = [
    { code: 'HN0001', name: '批判性思考：品德與幸福', term: '115-1', credits: 3, departmentName: '榮譽學程', inProgress: true },
    { code: 'HN0002', name: '青年領袖論壇', term: '115-1', credits: 2, departmentName: '榮譽學程', planned: true },
    { code: 'HN0003', name: '英文專修學習', term: '115-1', credits: 1, departmentName: '榮譽學程', planned: true },
    { code: 'HN2003', name: '自然語言處理', term: '115-1', credits: 3, departmentName: '榮譽學程', planned: true },
  ];
  const honorsEval = evaluate(bundled, { ...activeCsie, completed: honorsBase.completed, completedCourses: honorsBase.completedCourses, analysis: honorsBase }, honorsCandidates, '115-1');
  assert.equal(honorsEval.projected.english, 1);
  assert.equal(honorsEval.projected.multi_substitution, 2);
  assert.equal(honorsEval.projected.core_arts_humanities + honorsEval.projected.core_civic_social, 3);
  assert.equal(honorsEval.projected.honors_advanced, 3);
  assert.equal(honorsEval.projected.total, 9);
  assert.equal(assessCandidate(bundled, { ...activeCsie, completed: honorsBase.completed, completedCourses: honorsBase.completedCourses }, honorsCandidates[0], '115-1').status, 'recommended');
  assert.equal(assessCandidate(bundled, { ...activeCsie, completed: honorsBase.completed, completedCourses: honorsBase.completedCourses }, honorsCandidates[3], '115-1').status, 'recommended');

  // A4: cross-code same-name same-provider passed courses deduplicate (IM1001 + IM1099 = 3cr)
  const im114 = { departmentId: 11, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const dupRes = analyzeTranscript(bundled, im114, {
    rows: [
      { code: 'IM1001', name: '計算機概論', term: '114-1', credits: 3, departmentName: '資訊管理學系', passed: true },
      { code: 'IM1099', name: '計算機概論', term: '114-2', credits: 3, departmentName: '資訊管理學系', passed: true },
    ],
    complete: true,
  });
  assert.equal(dupRes.completed.required, 3);
  assert.equal(dupRes.excluded.some((e) => e.code === 'repeat_counted_once'), true);

  // A5: GE-center PE / military elective excluded cleanly instead of course_not_found
  const cs114 = { departmentId: 4, entryYear: 114, programName: '大學部', completed: {}, confirmations: {} };
  const peMilRes = analyzeTranscript(bundled, cs114, {
    rows: [
      { code: 'GE9001', name: '體育選修-網球', term: '114-1', credits: 1, departmentName: '通識中心', passed: true },
      { code: 'GE9002', name: '全民國防教育軍事訓練', term: '114-2', credits: 2, departmentName: '通識教育中心', passed: true },
    ],
    complete: true,
  });
  assert.deepEqual(peMilRes.unresolved, []);
  assert.equal(peMilRes.excluded.filter((e) => e.code === 'non_graduation_elective').length, 2);

  // A6 + A8 + A9 + B1 + B3 + C5:
  // - Partial transfer (2/3 required) flags shortfall warning
  // - equivalentTo inherits outer row.term + 免修 auto-fills GE english credits
  // - approvalTextOnly (4->3) clamps to 3cr cleanly
  // - 管理學院 provider on MC1016 resolves as IM required + triggers AI 1cr waiver
  // - complete=false without #tab1 preserves missingRequired
  const imCombo = analyzeTranscript(bundled, im114, {
    rows: [
      { code: 'MC1016', name: '人工智慧語言與產業應用', term: '114-1', credits: 3, departmentName: '管理學院', passed: true },
      { code: 'TR1001', name: '他校初級會計', term: '114-1', credits: 2, recognizedCredits: 2, kind: 'transfer', passed: true, recognized: true, equivalentTo: { name: '會計學(1)', departmentName: '資訊管理學系' } },
      { code: 'TR1002', name: '他校微積分(4cr)', term: '114-1', credits: 4, approvalTextOnly: true, kind: 'transfer', passed: true, recognized: true, equivalentTo: { name: '微積分', departmentName: '資訊管理學系' } },
      { code: 'GE1001', name: '基礎英文(A)', term: '114-1', credits: 0, kind: 'exemption', passed: true, recognized: true },
    ],
    complete: false,
  });
  assert.deepEqual(imCombo.unresolved, []);
  assert.equal(imCombo.completedLowerBounds.required, 8);
  assert.equal(imCombo.completedLowerBounds.multi_computing, 1);
  assert.equal(imCombo.completedLowerBounds.english, 2);
  assert.equal(imCombo.partialTransfers.length, 1);
  assert.equal(imCombo.partialTransfers[0].shortfall, 1);
  assert.equal(imCombo.missingRequiredIncomplete, true);
  assert.ok(imCombo.missingRequired.length > 0);
  const imEval = evaluate(bundled, { ...im114, completed: imCombo.completed, completedCourses: imCombo.completedCourses, analysis: imCombo }, [], '114-2');
  assert.ok(imEval.warnings.some((w) => w.includes('補足差額 1 學分')));

  // C2 + C6 + C7: cross-college honors advanced overflow warning, external same-name required course reminder, 116+ cross-year GE clarity
  const c67 = analyzeTranscript(bundled, cs114, {
    rows: [
      { code: 'EE1001', name: '微積分(1)', term: '114-1', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'GE9999', name: '臺灣史', term: '116-1', credits: 3, departmentName: '通識中心', passed: true },
    ],
    complete: true,
  });
  assert.equal(c67.completedLowerBounds.external_elective, 3);
  assert.match(c67.unresolved[0].message, /跨年度更換所屬領域/);
  const c67Eval = evaluate(bundled, { ...cs114, completed: c67.completed, completedCourses: c67.completedCourses, analysis: c67 }, [], '114-2');
  assert.ok(c67Eval.warnings.some((w) => w.includes('微積分(1)') && w.includes('選課實施辦法')));

  const c2Csie = { departmentId: 4, entryYear: 114, programName: '大學部', honors: true, completed: {}, confirmations: {} };
  const c2Res = analyzeTranscript(bundled, c2Csie, {
    rows: [
      { code: 'EE2001', name: '電路學(一)', term: '114-1', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'EE2002', name: '電子學(一)', term: '114-1', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'EE2003', name: '電磁學(一)', term: '114-2', credits: 3, departmentName: '電機工程學系', passed: true },
      { code: 'HN2003', name: '自然語言處理', term: '114-2', credits: 3, departmentName: '榮譽學程', passed: true },
    ],
    complete: true,
  });
  assert.equal(c2Res.completed.honors_advanced, 3);
  assert.equal(c2Res.overflowCredits.some((o) => o.course.name === '自然語言處理'), true);
  const c2Eval = evaluate(bundled, { ...c2Csie, completed: c2Res.completed, completedCourses: c2Res.completedCourses, analysis: c2Res }, [], '115-1');
  assert.ok(c2Eval.warnings.some((w) => w.includes('跨院榮譽進階課程已達榮譽修課門檻')));
});
