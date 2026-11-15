const hour = 60 * 60 * 1000;

function interval(value, endOfDay) {
  if (!value || value.length < 10) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  if (value.length > 10) return [parsed, parsed];
  // Sans fuseau précisé, ne conclure que si tous les décalages plausibles concordent.
  return [parsed - 14 * hour, parsed + (endOfDay ? 38 : 14) * hour];
}

export function getCallStatus(facts, now) {
  const opens = interval(facts.openDate, false);
  const closes = interval(facts.deadline, true);
  if (opens && closes && opens[0] > closes[1]) return 'UNKNOWN';
  if (closes && now > closes[1]) return 'CLOSED';
  if (opens && closes && now < opens[0] && opens[1] <= closes[0]) return 'UPCOMING';
  if (opens && closes && now >= opens[1] && now <= closes[0]) return 'OPEN';
  return 'UNKNOWN';
}
