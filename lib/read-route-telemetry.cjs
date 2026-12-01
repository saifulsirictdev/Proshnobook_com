// Server log counters only: no identifiers, scopes, query strings, URLs, errors,
// question text, balances, payloads, timers, network calls or database writes.
const MODELS = new Set(['approved_questions','visible_questions','public_posts','public_page']);
const ROUTES = new Set(['target','cache','empty','canonical_off','canonical_shadow','canonical_fallback','canonical_private','canonical_conflict']);
function recordReadRoute(model, route, env=process.env, emit=console.info) {
  if (env.VERCEL_ENV !== 'production' || env.NEON_READ_TELEMETRY === 'off' || !MODELS.has(model) || !ROUTES.has(route)) return;
  // One bounded, unambiguous event per observed reader outcome, not HTTP traffic.
  // Logging must NEVER change successful reads, permissions or fallback behaviour.
  try { emit(JSON.stringify({event:'neon_read_route',version:1,model,route,count:1})); } catch {}
}
async function observedCanonical(read, model, route, env=process.env) {
  const rows = await read();
  recordReadRoute(model, route, env);
  return rows;
}
module.exports = {recordReadRoute, observedCanonical};
