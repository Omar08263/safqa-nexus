// Bidirectional MCP + A2A Federation Bridge to Safqa Hub (safqa-admin.pages.dev/#/hub).
// Speaks standard Streamable HTTP MCP (POST /mcp) and Linux Foundation A2A (GET /.well-known/agent.json, POST /a2a).
import { readFileSync } from 'node:fs';

export function loadConfig(path = new URL('../../nexus.config.json', import.meta.url)) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export class SafqaHubBridge {
  constructor({ mcpEndpoint, a2aEndpoint, a2aCardUrl, token = process.env.SAFQA_MCP_TOKEN || '' } = {}) {
    const cfg = loadConfig();
    this.mcpEndpoint = mcpEndpoint || cfg.mcpEndpoint;
    this.a2aEndpoint = a2aEndpoint || cfg.a2aEndpoint;
    this.a2aCardUrl = a2aCardUrl || cfg.a2aCardUrl;
    this.token = token.trim();
  }

  get hasToken() {
    return /^sfq_mcp_[A-Za-z0-9_-]{20,80}$/.test(this.token);
  }

  /** Discover Safqa Nexus OS A2A Agent Card (/.well-known/agent.json). */
  async discoverA2aCard() {
    const res = await fetch(this.a2aCardUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: res.status, card: null };
    return { ok: true, status: res.status, card: await res.json() };
  }

  /** Call any permitted MCP tool on Safqa Hub (e.g. deals_hot, board_task, team_chat). */
  async callMcpTool(name, args = {}) {
    if (!this.hasToken) return { ok: false, skipped: true, reason: 'SAFQA_MCP_TOKEN not configured' };
    const payload = {
      jsonrpc: '2.0',
      id: `nx_${Date.now()}`,
      method: 'tools/call',
      params: { name: name.replace('.', '_'), arguments: args },
    };
    const res = await fetch(this.mcpEndpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.error) return { ok: false, status: res.status, error: data?.error ?? 'mcp_error' };
    const text = data?.result?.content?.[0]?.text ?? '{}';
    try {
      return { ok: !data?.result?.isError, result: JSON.parse(text) };
    } catch {
      return { ok: !data?.result?.isError, result: text };
    }
  }

  /** Send a standard A2A JSON-RPC 2.0 task to Safqa Hub (POST /a2a). */
  async sendA2aTask(skill, args = {}) {
    if (!this.hasToken) return { ok: false, skipped: true, reason: 'SAFQA_MCP_TOKEN not configured' };
    const payload = {
      jsonrpc: '2.0',
      id: `a2a_${Date.now()}`,
      method: 'tasks/send',
      params: { id: `task_${Date.now()}`, skill, args },
    };
    const res = await fetch(this.a2aEndpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok && !data?.error, status: res.status, data };
  }

  /** Post a concise report to Safqa Hub's Agents Room or Content Drafts if a token is configured. */
  async reportToHub({ title, summary, severity = 'info' }) {
    if (!this.hasToken) return { ok: false, skipped: true, reason: 'dry-run (no SAFQA_MCP_TOKEN)' };
    const message = `${severity === 'warn' ? '⚠️' : '🤖'} [Safqa Nexus] ${title}\n${summary}`.slice(0, 1200);
    const chat = await this.callMcpTool('team_chat', { action: 'send', message });
    if (chat.ok) return chat;
    return this.callMcpTool('content_draft', { kind: 'report', title: title.slice(0, 100), body: summary.slice(0, 800) });
  }
}
