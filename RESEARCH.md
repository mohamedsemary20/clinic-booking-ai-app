# Research — Arabic Clinic Booking + AI Assistant (Egypt, Dec 2026)

Checked 2026-12-28 from current web sources below. No signups/keys made.
**Rule for build:** all providers/models/limits rotate fast — read model ID + limits from env, never hardcode; verify in each console before launch. Free tiers = prototype/low-volume clinic, not guaranteed production SLA.

## TL;DR recommendation
- **Primary AI:** Google Gemini (best Arabic, Egypt-listed, no card, OpenAI-compat). **Fallback 1:** Groq `openai/gpt-oss-120b` (fast). **Fallback 2:** OpenRouter `openrouter/free` or a pinned `:free` Gemma model. One OpenAI SDK client, swap `baseURL+apiKey+model` per provider; on 429/timeout fall through.
- **WhatsApp:** direct Meta Cloud API (no BSP markup). Inside 24h window = free-form AI replies (1,000 free service msgs/number/month since 1 Oct 2026, then ~$0.0036/msg to Egypt). Outside window = approved **utility** template only (~$0.0036; marketing $0.0644 — avoid for reminders).
- **Design:** Arabic-first RTL, IBM Plex Sans Arabic body + Cairo/Alexandria headings, one clinic-derived accent (not indigo/purple gradient), real doctor/clinic photos, price/hours/landmark above fold, sticky mobile booking/WhatsApp bar. Specifics beat decoration.

---

## 1. Free / low-cost AI APIs (OpenAI-compatible)

### Comparison
| Provider | Base URL | Env var (convention) | Key signup | Free limits (Dec 2026 reports) | Arabic pick |
|---|---|---|---|---|---|
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` | `GEMINI_API_KEY` | AI Studio, Google acct, no card | Free input/output on Flash/Flash-Lite/Gemma family; per-project RPM/TPM/RPD shown in AI Studio (Google no longer publishes full table), reset midnight Pacific | Gemini Flash family (verify current ID in AI Studio) |
| Groq | `https://api.groq.com/openai/v1` | `GROQ_API_KEY` | console.groq.com/keys, no card reported | **Conflict — verify:** Oct–Nov reports 30 RPM/1,000 RPD/8K TPM/200K TPD; 24–28 Dec reports **10 RPM/100 RPD**/8K TPM/200K TPD per chat model, org-level | `openai/gpt-oss-120b`, `qwen/qwen3.8-27b` (preview) |
| OpenRouter | `https://openrouter.ai/api/v1` | `OPENROUTER_API_KEY` | openrouter.ai, no card for :free | 20 RPM, **50 RPD**; 1,000 RPD after ≥$10 credits ever bought; failed calls count; negative balance blocks free | `google/gemma-4-31b-it:free`, `openrouter/free` router |
| Cloudflare Workers AI | `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1` | `CLOUDFLARE_API_TOKEN` + account id | Cloudflare acct | 10,000 Neurons/day, reset 00:00 UTC (~150–500 calls/day depending model) | Gemma/Qwen catalog models |
| Mistral / Cerebras | `https://api.mistral.ai/v1` / `https://api.cerebras.ai/v1` | `MISTRAL_API_KEY` / `CEREBRAS_API_KEY` | — | **Do not rely:** Dec 2026 checks say Mistral free mode has no API usage (402 until paid) and Cerebras is $5 trial requiring card, despite older guides listing free tiers | — |

Sources: Groq https://startupcredits.fyi/blog/groq-api/ , https://localaimaster.com/blog/groq-api-free-guide , https://freellm.today/provider/groq/ · Gemini https://free-llm.com/guides/free-gemini-api-key-setup , https://quotadex.com/free/ , https://dev.to/hassann/top-8-free-ai-apis-in-october-2026-5bb5 · OpenRouter https://socketjournal.com/openrouter-free-tier/ , https://startupcredits.fyi/blog/is-openrouter-free/ · Others https://vaaya.ai/blog/free-llm-api , https://decodethefuture.org/en/best-free-llm-apis-2026/

### Details / gotchas
- **Gemini / Egypt:** Egypt is on Google's available-regions list for AI Studio + Gemini API. Free-tier content may be used by Google to improve products / human review outside EEA/UK/CH — **do not send sensitive patient health data on free tier**; minimise (name/phone/service/time only), disclose, move to paid tier for real patient data. Paid Flash-Lite reported from ~$0.10/1M input. Model names churn/deprecate (2.5 Pro/Flash reported deprecated 1 Dec 2026, auto-routed) — list models from AI Studio at build time, put ID in `AI_MODEL`. OpenAI-compat layer is beta; supports streaming/function calling/structured output per Google docs as reported. Sources: https://daleelai.com/en/google-ai-studio-en/ , https://plivko.ta9in.com/compare/ai-api-by-country/ , https://fruitpunch.ai/review/google-gemini-api
- **Groq:** Llama 3.1-8B / 3.3-70B retired for Free/Developer 16 Aug 2026 — old tutorials break. Production free chat = `openai/gpt-oss-120b` (500 tok/s claimed), `openai/gpt-oss-20b` (1,000 tok/s), Qwen preview (can vanish, not for production). 131K context but 8K TPM is the real ceiling — keep system prompt + clinic KB short, summarise history. Unsupported: `logprobs, logit_bias, top_logprobs, messages[].name`; `n` must be 1. Whisper free (voice notes → text) reported 10 RPM/100 RPD Dec. Paid gpt-oss-20b ~$0.17/$0.36 per 1M in/out.
- **OpenRouter:** `:free` suffix is what makes it free; lineup rotates weekly, pinned IDs disappear — prefer `openrouter/free` for resilience or re-check `/api/v1/models` + `/api/v1/key` (daily counter) in code/healthcheck. OpenRouter itself says free = low limits, usually not production. $10 top-up (card fee ~5.5%) → 1,000 RPD is the cheapest scale-up if payment method works from Egypt; test, don't assume.
- **Arabic quality:** Gemini Flash family tops Arabic boards (SILMA Sep 2026: Gemini 3.5/3.7 Flash ~9.2/10; Google 6 of top 10). Best open-weight for Arabic generation/dialects: **Gemma 4 31B** (HELM Arabic, AraGen, Egyptian/Saudi/Gulf dialect test #1), then Qwen family; gpt-oss-120b mid-pack. Implication: Gemini primary, Gemma-4-31B via OpenRouter as Arabic-strong fallback, Groq for speed. Always test Egyptian dialect prompts («عايز أحجز بكره», Franco-Arab, Western numerals) — benchmarks are mostly MSA/MCQ, not booking dialogue. Sources: https://kodifytech.com/en/blog/arabic-model-shortlist/ , https://oraby8.github.io/llm/nlp/2026/11/13/which-open-llm-speaks-egyptian-saudi-gulf-arabic.html , https://notes.ma7.dev/arabic-llm-evaluation/
- **Env pattern (provider-agnostic):**
  ```
  AI_PROVIDER=gemini|groq|openrouter
  AI_BASE_URL=...        # per table above
  AI_API_KEY=...         # server-only, never NEXT_PUBLIC_
  AI_MODEL=...           # verified in console at deploy
  AI_FALLBACKS=groq:openai/gpt-oss-120b,openrouter:openrouter/free
  ```
  Keep per-provider keys separate in secrets manager; log provider/model/latency/429s; cap max_tokens, temperature ~0.2–0.4 for booking facts; ground answers in clinic KB (services/prices/hours) + tool/function call for real slot availability — LLM must never invent slots/prices/medical advice. Deterministic fallback reply (Arabic) + human handoff when all providers 429.

## 2. WhatsApp Cloud API (Meta, direct)

### Setup checklist
1. Facebook account → developers.facebook.com → Create app → use case **Connect with customers through WhatsApp**; link/create Meta Business portfolio.
2. WhatsApp → API Setup: Meta gives **free test number** (+1 555…) + `Phone Number ID` + `WhatsApp Business Account (WABA) ID`. Test number can message **only up to 5 verified recipient numbers** — enough for dev/demo.
3. Temporary token on API Setup expires **24h**. Production: Business Settings → Users → **System users** → generate token, expiry Never, permissions `whatsapp_business_messaging` + `whatsapp_business_management`. Store server-only.
4. Real clinic number: Add phone number (display name, category), verify by SMS/call, register with 6-digit PIN. A number active in WhatsApp/WhatsApp Business app must be removed from the app first — warn clinic: API number ≠ app number, no app inbox on same number.
5. App settings → Basic: copy **App Secret** (webhook signature), add Privacy Policy + Data Deletion URLs, switch app Development → **Live**.
6. Webhook: public HTTPS, valid TLS (self-signed refused). Callback URL + self-invented **verify token** (20+ random chars) in WhatsApp → Configuration; subscribe `messages` field; production: `POST /<WABA_ID>/subscribed_apps`.
7. Billing: add payment method in Billing Hub before production sending; business verification raises limits/template allowance.

Sources: https://www.leadcedar.com/help/connecting-whatsapp , https://flochatbot.com/meta-whatsapp-cloud-api-setup , https://cartwhizz.com/docs/guide/modules/whatsapp-shop/setup , https://wabaindex.com/guides/whatsapp-cloud-api-explained

### Webhook contract
- **Verify (GET):** Meta sends `hub.mode=subscribe&hub.verify_token=…&hub.challenge=…` → if token matches env `WHATSAPP_VERIFY_TOKEN`, echo `hub.challenge` as plain text 200.
- **Events (POST):** header **`X-Hub-Signature-256: sha256=<HMAC-SHA256(raw_body, app_secret)>`** — verify against raw body (not re-serialised JSON) with timing-safe compare before parsing; then 200 fast, process async (Meta retries). Dedupe by message `id` (`wamid.…`); handle `messages` (inbound text/interactive) + `statuses` (sent/delivered/read/failed).
- **Send:** `POST https://graph.facebook.com/<version>/<PHONE_NUMBER_ID>/messages` Bearer token. Pin a current Graph version in env (reports: v26.0 current Jul 2026; quickstart may show older) — don't hardcode in multiple places.
- Env: `WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_WABA_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN, WHATSAPP_GRAPH_VERSION`.

### 24h window, templates, limits
- Patient message opens **24h customer-service window** (each patient msg resets it): inside → free-form text/interactive buttons/lists (service messages). Outside → **only pre-approved template** + opt-in required.
- Templates: created in WhatsApp Manager/API, categories **utility** (booking confirm/reminder — use this), **authentication** (OTP), **marketing** (offers — expensive, avoid). Review usually <24h. Arabic template: language `ar` (check `ar_EG` availability), variables `{{1}}` name, `{{2}}` date/time; no promotional wording in utility or it gets re-categorised/rejected. Template allowance ~250 unverified → up to 6,000 verified per WABA (reported).
- Messaging limit (unique users/24h outside window): starts **250**, scales 2,000 → 10,000 → 100,000 → unlimited with verification/volume/quality. Quality rating drops on blocks/reports — opt-in + easy stop essential.
- Free entry point: 72h free window from Click-to-WhatsApp ads / Page CTA (all template types free inside it).

### Costs — Egypt (+20), Meta list, per delivered message
Since 1 Jul 2025 per-message (not per-conversation); since **1 Oct 2026 service replies no longer unlimited-free**:

| Category | USD/msg | ≈ EGP/msg* | Notes |
|---|---|---|---|
| Marketing template | $0.0644 | ~3.48 | Avoid for clinic ops |
| Utility template | $0.0036 | ~0.19 | Confirm/reminder; charged even inside 24h window since Oct 2026 |
| Authentication | $0.0036 | ~0.19 | Auth-international $0.065 |
| Service (free-form reply in window) | $0.0036 | ~0.19 | **First 1,000/number/month free**, then charged |

*EGP conversions reported at ~51.8–54 EGP/USD late 2026; Meta bills in USD/billing currency, no EGP rate card, excl. tax/provider fees. Inbound patient msgs free; undelivered free. Direct Cloud API = no platform fee; BSPs add markup (e.g. Twilio +$0.005/msg, 360dialog €49–59/number/mo reported) — go direct for one clinic.
Budget example: 500 bookings/mo × (1 utility confirm + 1 reminder) ≈ 1,000 × $0.0036 = **$3.60/mo** + AI replies mostly inside free 1,000. Marketing blast 1,000 = $64.40 — 18× utility.
Sources: https://www.manycontacts.com/en/whatsapp-api-pricing-egypt/ , https://www.calypso.so/whatsapp-api-pricing/egypt , https://chatmitra.com/blog/best-whatsapp-api-provider-egypt/ , https://gocharle.com/blog/whatsapp-business-api-pricing , https://wappfly.com/blog/whatsapp-api-explained

## 3. Premium Arabic clinic design (anti-slop)

### Typography / RTL
- Body/UI: **IBM Plex Sans Arabic** (7 weights, tabular Latin digits, pairs with IBM Plex Sans) or Noto Sans Arabic. Headings: **Cairo** / Alexandria / Almarai (friendly, Egyptian-market familiar) — max 2 families, 2–3 weights, self-hosted/subset WOFF2, `font-display:swap`. All OFL/free.
- Arabic needs: body ≥16–18px, **line-height 1.7–1.9**, `letter-spacing:0` (spacing breaks joins), line length ~45–65 chars, labels above inputs, Western numerals (123) for Egypt incl. prices/phones/times consistently, Arabic punctuation ، ؛ ؟.
- `dir=rtl lang=ar` at root, logical CSS properties (`margin-inline-start`, `text-align:start`), mirror nav/arrows/progress but **not** phone numbers, logos, media controls, charts. Test bidi with mixed «WhatsApp»/prices/dates.
Sources: https://www.aniq-ui.com/en/blog/arabic-fonts-for-web , https://middleeastecom.com/localization/arabic-fonts/ , https://github.com/Maryeus/rtl-skill/blob/main/SKILL.md

### Color / spacing / layout / motion
- One decisive accent derived from clinic (e.g. deep teal, warm sand + ink, clinic's real brand) on warm off-white (not pure #FFF/#000); flat color, hairline borders, varied radius/elevation by hierarchy. Generous whitespace, 8pt spacing scale, max-width ~1100–1200px, asymmetric/editorial sections (doctor story, services as table/list with prices) instead of uniform card grid.
- Motion: one orchestrated moment (hero reveal or booking-step transition), 150–250ms ease-out, respect `prefers-reduced-motion`; no fade-up on every section, no count-up stats, no parallax blobs.
- Mobile-first (Egypt patients on phones/mobile data): LCP ≤2.5s, sticky bottom bar «احجز موعد» + WhatsApp + tap-to-call, booking ≤3 steps (service → slot → name/phone → confirm), large tap targets, Arabic-first with English toggle as separate well-written pages.

### Trust elements (what actually converts)
Real doctor photo/name/qualifications/university/hospital post, real clinic photos (reception/room/equipment), specific services (what, sessions, duration, from-price), consultation fee or range, hours per doctor, full address + landmark («فوق صيدلية…») + Google Maps link, Google Business Profile same NAP + linked real reviews (no fake testimonials/stock faces), before/after only with written consent, visible phone/WhatsApp every screen, privacy note (Egypt PDPL 151/2020: health data sensitive, collect minimum).
Sources: https://glabsdigital.com/blog/clinic-website-checklist/ , https://flowlixstudio.com/en/blog/clinic-website-design-egypt-online-booking , https://grwpth.com/blog/clinic-website-egypt/

### AI-slop tells to ban in review
Purple/indigo gradient (esp. `#6366F1→#8B5CF6`) hero/buttons/gradient text, glassmorphism + glow orbs, Inter/system font as brand, centred hero + pill badge + dual CTA + logo row + 3 identical icon cards, emoji as icons, eyebrow ALL-CAPS label over every heading, `01/02/03` on non-steps, same `rounded-2xl`+soft shadow everywhere/cards-in-cards, fake stats/testimonials, vague copy any clinic could claim («رعاية عالمية بأحدث التقنيات» with no doctor/price/place/date). Test: swap in a competitor's name — if headline still fits, rewrite with facts only this clinic can say. Also avoid second-wave defaults: cream+terracotta+italic-serif, near-black+acid-green, unless clinic brand truly is that.
Sources: https://promptplay.io/guides/ai-slop-website , https://agentceres.com/blog/make-website-look-less-ai-generated , https://capitalandcompute.net/blog/fix-ai-slop-design/

## Open verifications before build/launch
1. Gemini current free model IDs + per-project limits in AI Studio (Egypt account); Groq console Limits page (10/100 vs 30/1,000 conflict); OpenRouter live `:free` list.
2. Meta: current Graph version, Arabic template language code, Egypt rate card at billing setup, clinic number eligibility (not on WhatsApp app), business verification docs.
3. Clinic facts: doctor credentials, real photos consent, prices, hours, landmark, Google profile — design cannot be premium without these.
