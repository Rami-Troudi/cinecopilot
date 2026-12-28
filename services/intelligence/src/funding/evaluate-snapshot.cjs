// The caller supplies an analysis loaded from trusted local storage.
module.exports = async (project, snapshot, now) => {
  const [{ createFundingEvaluator }, { getCallStatus }] = await Promise.all([
    import('./eligibility/funding-eligibility.mjs'),
    import('./call-status.mjs'),
  ]);
  const analysis = {
    ...snapshot,
    results: snapshot.results.map((program) => ({
      ...program,
      // Test an already verified window again at the new time. An uncertain
      // window cannot become verified by replaying the same observations.
      callStatus: program.callStatus === 'UNKNOWN' ? 'UNKNOWN' : getCallStatus(program.facts, now.getTime()),
    })),
  };
  return { analysis, result: createFundingEvaluator({ clock: () => now })(project, analysis) };
};
