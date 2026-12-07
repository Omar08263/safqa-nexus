// Sovereign Command Plane — full bidirectional orchestration over Safqa Admin Hub (safqa-admin.pages.dev/#/hub)
// and the main Safqa website (safqaeg.pages.dev) via MCP + A2A + Live API telemetry.
import { loadConfig, SafqaHubBridge } from '../bridge/safqa-hub.mjs';

export class SovereignController {
  constructor(opts = {}) {
    this.cfg = loadConfig();
    this.bridge = new SafqaHubBridge(opts);
  }

  /** Inspect live Safqa website + API + Hub state in one parallel sweep. */
  async observeEcosystem() {
    const [health, meta, homeDeals, hubStats, hubAgents, hubBoard] = await Promise.all([
      fetch(`${this.cfg.apiBaseUrl}/api/health`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.json()).catch(() => null),
      fetch(`${this.cfg.apiBaseUrl}/api/v5/meta`, { signal: AbortSignal.timeout(12_000) }).then((r) => r.json()).catch(() => null),
      fetch(`${this.cfg.apiBaseUrl}/api/v5/home-deals`, { signal: AbortSignal.timeout(12_000) }).then((r) => r.json()).catch(() => null),
      this.bridge.callMcpTool('stats_overview', {}),
      this.bridge.callMcpTool('agents_status', {}),
      this.bridge.callMcpTool('board_read', {}),
    ]);
    return {
      at: new Date().toISOString(),
      site: {
        url: this.cfg.siteUrl,
        apiOk: Boolean(health?.ok),
        db: health?.db ?? 'unknown',
        aiAvailable: Boolean(health?.ai),
        d1: health?.d1 ?? null,
        products: Number(meta?.products ?? 0),
        offers: Number(meta?.offers ?? 0),
        storesCount: Array.isArray(meta?.stores) ? meta.stores.length : 0,
        stores: Array.isArray(meta?.stores) ? meta.stores : [],
        homeBestCount: Array.isArray(homeDeals?.best) ? homeDeals.best.length : 0,
        homeNewestCount: Array.isArray(homeDeals?.newest) ? homeDeals.newest.length : 0,
        homeMaxDiscount: homeDeals?.stats?.maxDiscountPct ?? null,
        homeSampleTitles: [
          ...(Array.isArray(homeDeals?.best) ? homeDeals.best.slice(0, 5) : []),
          ...(Array.isArray(homeDeals?.newest) ? homeDeals.newest.slice(0, 5) : []),
        ].map((x) => String(x?.titleAr || x?.titleEn || '')),
      },
      hub: {
        url: this.cfg.hubUrl,
        connected: Boolean(hubStats?.ok || hubAgents?.ok),
        stats: hubStats?.ok ? hubStats.result?.data ?? hubStats.result : null,
        agents: hubAgents?.ok ? hubAgents.result?.data ?? hubAgents.result : null,
        board: hubBoard?.ok ? hubBoard.result?.data ?? hubBoard.result : null,
      },
    };
  }

  /** Wake one or more Safqa Hub agents via MCP (agents_run). */
  async wakeAgent(agentId) {
    return this.bridge.callMcpTool('agents_run', { agent: agentId });
  }

  /** Configure an agent in Safqa Hub (enable/disable) via MCP (agents_configure). */
  async configureAgent(agentId, enabled) {
    return this.bridge.callMcpTool('agents_configure', { agent: agentId, enabled: Boolean(enabled) });
  }

  /** Send a direct message to a specific agent in Safqa Hub (team_dm). */
  async messageAgent(to, message) {
    return this.bridge.callMcpTool('team_dm', { action: 'send', to, message: String(message).slice(0, 800) });
  }

  /** Parse and execute a high-level Arabic/English executive command across Hub + Site. */
  async executeCommand(command) {
    const cmd = String(command || '').trim();
    const low = cmd.toLowerCase();
    const actions = [];

    if (/شغ[ّ]?ل|wake|run/i.test(low)) {
      const targets = [];
      if (/صياد|hunter/i.test(low)) targets.push('hunter');
      if (/مراجع|auditor/i.test(low)) targets.push('auditor');
      if (/جود|qa/i.test(low)) targets.push('qa');
      if (/أداء|اداء|perf/i.test(low)) targets.push('perf');
      if (/أمان|امان|security/i.test(low)) targets.push('security');
      if (/مدير|mudir/i.test(low)) targets.push('mudir');
      if (/شيف|chief/i.test(low)) targets.push('chief');
      if (!targets.length) targets.push('mudir');
      for (const id of targets) {
        const r = await this.wakeAgent(id);
        actions.push({ action: 'wakeAgent', target: id, ok: r.ok, note: r.result?.note ?? r.error ?? r.reason ?? '' });
      }
    }

    if (/فحص|تقرير|حالة|status|audit|observe/i.test(low) || !actions.length) {
      const obs = await this.observeEcosystem();
      actions.push({
        action: 'observeEcosystem',
        ok: obs.site.apiOk,
        summary: {
          products: obs.site.products,
          offers: obs.site.offers,
          stores: obs.site.storesCount,
          hubConnected: obs.hub.connected,
        },
      });
    }

    if (/بل[ّ]?غ|أرسل|ارسل|notify|report/i.test(low)) {
      const r = await this.bridge.reportToHub({
        title: `تنفيذ أمر سيادي: ${cmd.slice(0, 60)}`,
        summary: actions.map((a) => `- ${a.action} (${a.target ?? 'ecosystem'}): ${a.ok ? '✅' : '⚠️'} ${a.note ?? JSON.stringify(a.summary ?? '')}`).join('\n'),
      });
      actions.push({ action: 'reportToHub', ok: r.ok });
    }

    return { ok: actions.some((a) => a.ok), command: cmd, at: new Date().toISOString(), actions };
  }
}
