const test = require('node:test');
const assert = require('node:assert/strict');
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
