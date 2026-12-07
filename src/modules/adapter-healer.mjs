// Self-Healing Store & Site Surgeon — diagnoses live safqaeg.pages.dev + API anomalies
// and generates concrete remediation actions (agent dispatches + healing directives).
const RAW_ENTITY_RE = /&#\d+;|&#x[0-9a-f]+;|&(?:amp|quot|nbsp|ndash|mdash);/i;

export function diagnoseLiveEcosystem(obs) {
  const findings = [];
  let score = 100;

  // 1. API & Database health
  if (!obs.site.apiOk) {
    score -= 40;
    findings.push({ id: 'api_down', severity: 'critical', area: 'api', detail: 'Safqa Edge API /api/health unreachable or unhealthy', wake: ['perf', 'qa'] });
  }
  if (obs.site.d1?.writePct >= 80) {
    score -= 15;
    findings.push({ id: 'quota_high', severity: 'high', area: 'db', detail: `DB write quota high (${obs.site.d1.writePct}%)`, wake: ['perf'] });
  }

  // 2. Catalog & Store freshness
  if (obs.site.products < 1000) {
    score -= 20;
    findings.push({ id: 'catalog_low', severity: 'high', area: 'catalog', detail: `Catalog products unexpectedly low (${obs.site.products})`, wake: ['hunter', 'availability'] });
  }
  const zeroStores = obs.site.stores.filter((s) => Number(s.products ?? 0) === 0).map((s) => s.slug || s.nameEn);
  if (zeroStores.length > 0) {
    score -= Math.min(15, zeroStores.length * 3);
    findings.push({ id: 'zero_product_stores', severity: 'medium', area: 'stores', detail: `${zeroStores.length} store(s) have 0 products: ${zeroStores.slice(0, 5).join(', ')}`, wake: ['availability'] });
  }

  // 3. Homepage deals & title hygiene
  if (obs.site.homeBestCount < 3) {
    score -= 15;
    findings.push({ id: 'home_best_empty', severity: 'high', area: 'homepage', detail: `Homepage best deals count is low (${obs.site.homeBestCount})`, wake: ['hunter', 'auditor'] });
  }
  const dirtyTitles = obs.site.homeSampleTitles.filter((t) => RAW_ENTITY_RE.test(t));
  if (dirtyTitles.length > 0) {
    score -= 8;
    findings.push({ id: 'dirty_html_titles', severity: 'low', area: 'homepage', detail: `${dirtyTitles.length} homepage title(s) contain raw HTML entities (redeploy safqa-api Worker to apply decodeEntities fix)`, wake: ['qa'] });
  }

  // 4. Hub MCP connectivity
  if (!obs.hub.connected) {
    score -= 10;
    findings.push({ id: 'hub_disconnected', severity: 'medium', area: 'hub', detail: 'Safqa Hub MCP bridge did not authenticate (check SAFQA_MCP_TOKEN)', wake: [] });
  }

  score = Math.max(0, Math.min(100, score));
  const status = score >= 90 ? 'optimal' : score >= 70 ? 'healthy' : score >= 50 ? 'degraded' : 'critical';
  const recommendedWakes = [...new Set(findings.flatMap((f) => f.wake))];
  return { score, status, findings, recommendedWakes };
}
