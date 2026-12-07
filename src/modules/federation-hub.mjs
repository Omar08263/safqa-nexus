// Agent Pack Federation Registry — loads and validates pluggable open-source Agent Packs (packs/*.pack.json)
// allowing external A2A, MCP, GitHub Actions, or Webhook agents to extend Safqa Nexus OS cleanly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function loadAgentPacks(packsDir = new URL('../../packs', import.meta.url).pathname) {
  const files = readdirSync(packsDir).filter((f) => f.endsWith('.pack.json')).sort();
  return files.map((file) => {
    const raw = JSON.parse(readFileSync(join(packsDir, file), 'utf8'));
    if (!raw.id || !raw.name || !raw.protocol) throw new Error(`Invalid Agent Pack: ${file}`);
    return { file, ...raw };
  });
}
