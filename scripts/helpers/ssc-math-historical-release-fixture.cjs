// TEST ONLY: replay the historical count/section blueprint for publication
// transaction tests. Current policy additionally requires <=5 MCQ figures and
// figure-free geometry construction/theorem CQ; this old stock must still FAIL
// release.prepare() with the REAL API. Never import this fixture into production.
function historicalReleaseFixture(release, api = release.load()) {
  const kind = q => {
    const current = api.autoModelRowKind(q);
    if (current) return current;
    // Historical geometry CQ had figures and no construction/theorem classifier.
    const o = q.options && typeof q.options === 'object' ? q.options : {};
    const parts = o.subQuestions || o;
    return api.mathDivision(q.topic)?.id === 'geometry' &&
      ['k','kh','g'].every(k => typeof parts[k] === 'string' && parts[k].trim()) ? 'CQ' : null;
  };
  const historicalGateApi = {
    ...api,
    autoModelRowKind: kind,
    assembleAutoModel(rows, variant) {
      const ids = variant === 'MCQ'
        ? rows.filter(q => kind(q) === 'MCQ').slice(0,30).map(q => q.id)
        : [
            ...rows.filter(q => kind(q) === 'SHORT').slice(0,15),
            ...api.MATH_DIVISIONS.flatMap(d => rows.filter(q => kind(q) === 'CQ' && api.mathDivision(q.topic)?.id === d.id).slice(0,2)),
          ].map(q => q.id);
      const unique = [...new Set(ids)];
      return unique.length === (variant === 'MCQ' ? 30 : 23)
        ? {ok:true,ids:unique,divisions:{}} : {ok:false,gaps:[]};
    },
  };
  return release.prepare(historicalGateApi);
}
module.exports = { historicalReleaseFixture };
