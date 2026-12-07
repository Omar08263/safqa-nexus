import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, SafqaHubBridge } from '../src/bridge/safqa-hub.mjs';
import { analyzePageSnapshot } from '../src/modules/ghost-shopper.mjs';
import { scoreEntry } from '../src/modules/arena.mjs';

test('nexus.config.json has valid Safqa URLs and 3 free arena contestants', () => {
  const cfg = loadConfig();
  assert.equal(cfg.siteUrl, 'https://safqaeg.pages.dev');
  assert.equal(cfg.hubUrl, 'https://safqa-admin.pages.dev/#/hub');
  assert.equal(cfg.arena.contestants.length, 3);
});

test('SafqaHubBridge validates MCP token format safely', () => {
  const noTok = new SafqaHubBridge({ token: '' });
  assert.equal(noTok.hasToken, false);
  const goodTok = new SafqaHubBridge({ token: 'sfq_mcp_1234567890abcdefghij1234' });
  assert.equal(goodTok.hasToken, true);
});

test('Ghost-Shopper detects raw HTML entities, RTL overflow, broken images, and JS errors', () => {
  const clean = analyzePageSnapshot({
    url: 'https://safqaeg.pages.dev/',
    status: 200,
    text: 'صفقة — تتبع أسعار المتاجر في مصر واكشف الخصم المضخّم قبل ما تشتري.',
    html: '<html></html>',
    brokenImages: 0,
    overflowPx: 0,
    consoleErrors: [],
  });
  assert.equal(clean.ok, true);

  const dirty = analyzePageSnapshot({
    url: 'https://safqaeg.pages.dev/',
    status: 200,
    text: 'Leo Lion &#8211; Board Book and more visible product text here',
    html: '<html></html>',
    brokenImages: 2,
    overflowPx: 24,
    consoleErrors: ['TypeError: x'],
  });
  assert.equal(dirty.ok, false);
  const codes = dirty.issues.map((i) => i.code);
  assert.ok(codes.includes('raw_html_entity'));
  assert.ok(codes.includes('rtl_overflow'));
  assert.ok(codes.includes('broken_images'));
  assert.ok(codes.includes('console_error'));
});

test('Multi-Model Arena scores fast valid JSON entries highest', () => {
  const fastValid = scoreEntry({ ok: true, ms: 1200, text: '{"status":"ok","summary":"valid json response with enough detail"}' }, { expectJson: true });
  const slowBad = scoreEntry({ ok: true, ms: 12000, text: 'not json at all but long enough text for scoring' }, { expectJson: true });
  assert.ok(fastValid > slowBad);
});
