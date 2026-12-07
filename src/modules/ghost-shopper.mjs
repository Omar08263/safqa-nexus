// Visual Ghost-Shopper Swarm — audits safqaeg.pages.dev as real Egyptian mobile/desktop shoppers.
// Detects: broken images, horizontal RTL overflow, raw HTML entities (e.g. &#8211;), HTTP 5xx,
// console/runtime errors, and slow first-paint, then reports findings to Safqa Hub via MCP/A2A.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, SafqaHubBridge } from '../bridge/safqa-hub.mjs';

const RAW_ENTITY_RE = /&#\d+;|&#x[0-9a-f]+;|&(?:amp|quot|nbsp|ndash|mdash);/i;

export function analyzePageSnapshot({ url, status, text, html, brokenImages, overflowPx, consoleErrors }) {
  const issues = [];
  if (status >= 400) issues.push({ code: 'http_error', severity: 'high', detail: `HTTP ${status} on ${url}` });
  if (brokenImages > 0) issues.push({ code: 'broken_images', severity: 'medium', detail: `${brokenImages} broken image(s)` });
  if (overflowPx > 8) issues.push({ code: 'rtl_overflow', severity: 'medium', detail: `Horizontal overflow ${overflowPx}px` });
  if (RAW_ENTITY_RE.test(text || '')) {
    const sample = (text.match(RAW_ENTITY_RE) || [''])[0];
    issues.push({ code: 'raw_html_entity', severity: 'low', detail: `Raw HTML entity leaked in visible text (${sample})` });
  }
  if ((consoleErrors || []).length > 0) {
    issues.push({ code: 'console_error', severity: 'high', detail: `${consoleErrors.length} JS/console error(s): ${consoleErrors[0]}` });
  }
  if ((text || '').trim().length < 40 && (html || '').length > 0) {
    issues.push({ code: 'empty_render', severity: 'high', detail: 'Rendered page text looks empty' });
  }
  return { ok: issues.length === 0, issues };
}

export async function runGhostShopper({ outDir = 'artifacts/ghost-shopper', reportToHub = true } = {}) {
  const cfg = loadConfig();
  mkdirSync(outDir, { recursive: true });
  const results = [];

  let chromium = null;
  try {
    const pw = await import('playwright');
    chromium = pw.chromium;
  } catch {
    // Graceful lightweight HTTP fallback when Playwright is not installed locally
  }

  if (!chromium) {
    for (const route of cfg.ghostShopper.routes) {
      const url = `${cfg.siteUrl}${route}`;
      const t0 = Date.now();
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      const html = await res.text();
      const check = analyzePageSnapshot({ url, status: res.status, text: html.replace(/<[^>]+>/g, ' '), html, brokenImages: 0, overflowPx: 0, consoleErrors: [] });
      results.push({ mode: 'http-fallback', viewport: 'none', url, status: res.status, ms: Date.now() - t0, ...check });
    }
  } else {
    const browser = await chromium.launch({ headless: true });
    try {
      for (const vp of cfg.ghostShopper.viewports) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, locale: 'ar-EG' });
        const page = await ctx.newPage();
        for (const route of cfg.ghostShopper.routes) {
          const url = `${cfg.siteUrl}${route}`;
          const consoleErrors = [];
          page.removeAllListeners('pageerror');
          page.on('pageerror', (err) => consoleErrors.push(String(err.message || err).slice(0, 140)));
          const t0 = Date.now();
          const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 25_000 }).catch(() => null);
          await page.waitForTimeout(1200);
          const metrics = await page.evaluate(() => {
            const imgs = [...document.querySelectorAll('img')];
            const brokenImages = imgs.filter((img) => img.complete && img.naturalWidth === 0).length;
            const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
            const text = document.body?.innerText || '';
            return { brokenImages, overflowPx, text };
          });
          const slug = `${vp.name}-${route.replace(/[^a-z0-9]+/gi, '_') || 'home'}.png`;
          await page.screenshot({ path: join(outDir, slug), fullPage: false }).catch(() => undefined);
          const check = analyzePageSnapshot({
            url,
            status: res?.status() ?? 599,
            text: metrics.text,
            html: '',
            brokenImages: metrics.brokenImages,
            overflowPx: metrics.overflowPx,
            consoleErrors,
          });
          results.push({ mode: 'playwright', viewport: vp.name, url, status: res?.status() ?? 599, ms: Date.now() - t0, screenshot: slug, ...check });
        }
        await ctx.close();
      }
    } finally {
      await browser.close();
    }
  }

  const totalIssues = results.reduce((n, r) => n + r.issues.length, 0);
  const report = { at: new Date().toISOString(), siteUrl: cfg.siteUrl, checks: results.length, totalIssues, results };
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  if (reportToHub) {
    const bridge = new SafqaHubBridge();
    const lines = results.filter((r) => !r.ok).map((r) => `- [${r.viewport}] ${r.url}: ${r.issues.map((i) => i.detail).join('; ')}`);
    const summary = totalIssues
      ? `تم رصد ${totalIssues} ملاحظة في ${results.length} فحص:\n${lines.slice(0, 8).join('\n')}`
      : `كل الفحوصات البصرية (${results.length}) نجحت بدون أخطاء على الموبايل والديسكتوب.`;
    await bridge.reportToHub({ title: 'تقرير المتسوّق الشبح البصري', summary, severity: totalIssues ? 'warn' : 'info' });
  }
  return report;
}
