// L’appelant fournit une analyse chargée depuis le stockage local de confiance.
module.exports = async (project, snapshot, now) => {
  const [{ createFundingEvaluator }, { getCallStatus }] = await Promise.all([
    import('./eligibility/funding-eligibility.mjs'),
    import('./call-status.mjs'),
  ]);
  const analysis = {
    ...snapshot,
    results: snapshot.results.map((program) => ({
      ...program,
      // Retester une fenêtre déjà vérifiée à la nouvelle heure. Une fenêtre
      // incertaine ne peut pas devenir vérifiée en rejouant les mêmes observations.
      callStatus: program.callStatus === 'UNKNOWN' ? 'UNKNOWN' : getCallStatus(program.facts, now.getTime()),
    })),
  };
  return { analysis, result: createFundingEvaluator({ clock: () => now })(project, analysis) };
};
