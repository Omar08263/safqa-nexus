// OODA Autonomous Control Loop (Observe -> Orient -> Decide -> Act)
// Continuously governs safqaeg.pages.dev + safqa-admin.pages.dev/#/hub, persists Git-Native Time-Travel state,
// triggers specialist agents when anomalies arise, and posts executive briefings to Safqa Hub's Agents Room.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SovereignController } from '../control/sovereign-controller.mjs';
import { diagnoseLiveEcosystem } from './adapter-healer.mjs';

export async function runAutonomyLoop({ stateDir = 'state', autoAct = true, reportToHub = true } = {}) {
  mkdirSync(stateDir, { recursive: true });
  const ctrl = new SovereignController();

  // 1. OBSERVE
  const observed = await ctrl.observeEcosystem();

  // 2. ORIENT
  const diagnosis = diagnoseLiveEcosystem(observed);

  // 3. DECIDE & 4. ACT
  const executed = [];
  if (autoAct && observed.hub.connected && diagnosis.recommendedWakes.length > 0) {
    for (const agentId of diagnosis.recommendedWakes.slice(0, 2)) {
      const r = await ctrl.wakeAgent(agentId);
      executed.push({ action: 'wakeAgent', agent: agentId, ok: r.ok, note: r.result?.note ?? r.error ?? '' });
    }
  }

  const snapshot = {
    version: '2.0.0',
    at: observed.at,
    score: diagnosis.score,
    status: diagnosis.status,
    site: {
      url: observed.site.url,
      apiOk: observed.site.apiOk,
      db: observed.site.db,
      aiAvailable: observed.site.aiAvailable,
      d1: observed.site.d1,
      products: observed.site.products,
      offers: observed.site.offers,
      storesCount: observed.site.storesCount,
      homeBestCount: observed.site.homeBestCount,
      homeNewestCount: observed.site.homeNewestCount,
      homeMaxDiscount: observed.site.homeMaxDiscount,
    },
    hub: {
      url: observed.hub.url,
      connected: observed.hub.connected,
    },
    findings: diagnosis.findings,
    executed,
  };

  // Persist Git-Native Time-Travel state (latest.json + bounded 60-entry timeline.json)
  writeFileSync(join(stateDir, 'latest.json'), JSON.stringify(snapshot, null, 2));
  const timelinePath = join(stateDir, 'timeline.json');
  let timeline = [];
  if (existsSync(timelinePath)) {
    try { timeline = JSON.parse(readFileSync(timelinePath, 'utf8')); } catch { timeline = []; }
  }
  timeline.unshift({
    at: snapshot.at,
    score: snapshot.score,
    status: snapshot.status,
    products: snapshot.site.products,
    offers: snapshot.site.offers,
    findings: snapshot.findings.length,
    acted: snapshot.executed.length,
  });
  writeFileSync(timelinePath, JSON.stringify(timeline.slice(0, 60), null, 2));

  // Executive briefing to Safqa Hub Agents Room
  if (reportToHub && observed.hub.connected) {
    const fLines = diagnosis.findings.length
      ? diagnosis.findings.map((f) => `- [${f.severity}] ${f.detail}`).join('\n')
      : '- كل الأنظمة تعمل بكفاءة ممتازة بدون أعطال.';
    const aLines = executed.length ? `\nإجراءات تلقائية: ${executed.map((x) => `${x.agent}(${x.ok ? '✅' : '⚠️'})`).join('، ')}` : '';
    await ctrl.bridge.reportToHub({
      title: `دورة القيادة السيادية — الصحة ${diagnosis.score}/100 (${diagnosis.status})`,
      summary: `الكتالوج: ${observed.site.products.toLocaleString('en-US')} منتج / ${observed.site.offers.toLocaleString('en-US')} عرض عبر ${observed.site.storesCount} متجر.\n${fLines}${aLines}`,
      severity: diagnosis.score < 85 ? 'warn' : 'info',
    });
  }

  return snapshot;
}
