# Safqa Nexus OS (`safqa-nexus`)

> **منظومة التنفيذ والاختبار الفيدرالية المستقلة — مجانية 100% (\$0/شهر) ومفتوحة المصدر على GitHub**
>
> **100% Free Open-Source Multi-Agent Execution Foundry (A2A + MCP + Visual Ghost-Shopper + Multi-Model Arena)** built to plug directly into **[Safqa Admin Hub](https://safqa-admin.pages.dev/#/hub)** and monitor **[Safqa](https://safqaeg.pages.dev/)**.

---

## المميزات الأساسية (Core Modules)

1. **جسر فيدرالي ثنائي البروتوكول (`src/bridge/safqa-hub.mjs`)**
   - يدعم **MCP** (`POST /mcp`) و**Google / Linux Foundation A2A** (`GET /.well-known/agent.json`, `POST /a2a`).
   - يتيح لوكلاء خارجيين (LangGraph، CrewAI، OpenHands، Antigravity، Claude Code، Ollama) التواصل الآمن مع **صفقة هاب** عبر توكنات مقيدة بالصلاحيات.
2. **سرب المتسوّقين الأشباح البصري (`src/modules/ghost-shopper.mjs`)**
   - يعمل كل 6 ساعات مجاناً على **GitHub Actions** بمتصفح Chromium حقيقي (موبايل عربي RTL + ديسكتوب).
   - يكتشف: الصور المكسورة، تداخل الـ RTL الأفقي، رموز HTML الخام (`&#8211;`)، أخطاء JS، وأخطاء HTTP، ويرسل التقارير لـ **رِواق الوكلاء** في صفقة هاب.
3. **حلبة التنافس العمياء للنماذج المجانية (`src/modules/arena.mjs`)**
   - تشغّل 3 نماذج مفتوحة الوزن بالتوازي مجاناً (**GitHub Models `DeepSeek-R1`** + **Groq `Qwen3-32B`** + **OpenRouter `Gemma-3-27B :free`**) وتختار الفائز موضوعياً.

## التشغيل السريع (Quick Start)

```bash
# تشغيل الاختبارات (Node 22+ بدون أي تبعيات خارجية)
npm test

# فحص المتسوّق الشبح (HTTP محلياً أو Playwright على GitHub Actions)
npm run ghost

# تشغيل حلبة النماذج المجانية
GITHUB_TOKEN=... npm run arena
```

## الربط مع صفقة هاب (`safqa-admin.pages.dev/#/hub`)

1. في **صفقة هاب** ← `إعدادات الوكلاء` ← `عملاء MCP` ← أنشئ توكن جديد (`sfq_mcp_...`).
2. أضفه في أسرار هذا المستودع: `Settings → Secrets → Actions → SAFQA_MCP_TOKEN`.
3. (اختياري لـ Arena): أضف `GROQ_API_KEY` و/أو `OPENROUTER_API_KEY` (أما `GITHUB_TOKEN` فيعمل تلقائياً ومجاناً في GitHub Actions مع `models: read`).

## الترخيص (License)
MIT © Safqa
