// The caller supplies an analysis loaded from trusted local persistence.
module.exports = async (project, snapshot, now) => {
  const [{ createFundingEvaluator }, { getCallStatus }] = await Promise.all([
    import('./eligibility/funding-eligibility.mjs'),
    import('./call-status.mjs'),
  ]);
  const analysis = {
    ...snapshot,
    results: snapshot.results.map((program) => ({
      ...program,
      // Retest a previously verified window at the new clock time. An uncertain
      // window cannot become verified by replaying the same observations.
      callStatus: program.callStatus === 'UNKNOWN' ? 'UNKNOWN' : getCallStatus(program.facts, now.getTime()),
    })),
  };
  return { analysis, result: createFundingEvaluator({ clock: () => now })(project, analysis) };
};
