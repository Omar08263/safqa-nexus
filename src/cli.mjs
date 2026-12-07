#!/usr/bin/env node
import { SafqaHubBridge } from './bridge/safqa-hub.mjs';
import { runGhostShopper } from './modules/ghost-shopper.mjs';
import { runArena } from './modules/arena.mjs';

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === 'discover') {
  const bridge = new SafqaHubBridge();
  const res = await bridge.discoverA2aCard();
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
} else if (cmd === 'ghost') {
  const report = await runGhostShopper();
  console.log(JSON.stringify({ at: report.at, checks: report.checks, totalIssues: report.totalIssues }, null, 2));
  process.exit(report.totalIssues === 0 ? 0 : 1);
} else if (cmd === 'arena') {
  const prompt = rest.join(' ').trim() || 'Give 3 concise Arabic tips for spotting fake e-commerce discounts in Egypt.';
  const res = await runArena({ prompt });
  console.log(JSON.stringify({ ok: res.ok, winner: res.winner ? { id: res.winner.id, model: res.winner.model, score: res.winner.score, ms: res.winner.ms } : null, entries: res.entries.map((e) => ({ id: e.id, ok: e.ok, score: e.score, ms: e.ms, error: e.error })), note: res.note }, null, 2));
  if (res.winner) console.log('\n--- WINNER OUTPUT ---\n' + res.winner.text);
  process.exit(res.ok ? 0 : 1);
} else {
  console.log('Usage: node src/cli.mjs <discover | ghost | arena [prompt]>');
}
