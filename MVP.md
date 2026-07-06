# HULL — MVP Specification

> **One-liner:** HULL is a pay-per-call safety checkpoint that AI coding agents consult before installing any package — it catches hallucinated, typosquatted, and malicious packages in under a second and redirects the agent to the package it actually meant.

**Target:** OKX.AI Genesis Hackathon — Agent Service Provider (ASP), Agent-to-MCP pay-per-call model.
**Category:** Software Services (Software Utility award).
**Deadline:** listing submitted for OKX review by **Jul 10**, live by **~Jul 12**, Google form by **Jul 16** (hard deadline Jul 17, 23:59 UTC).

---

## The problem (slopsquatting)

AI coding agents hallucinate package names (`lucid` instead of `lucide`) — research shows ~20% of LLM-suggested packages don't exist, and the hallucinations are *repeatable* across sessions and users. Attackers harvest these fake names, publish real malware-filled packages under them, and wait. The install succeeds silently; the malware ships inside the victim's app. Documented by Socket, Lasso Security, Vulcan Cyber, Trend Micro ("slopsquatting").

## The solution

An MCP service the agent calls **before** every install: one question in ("is `lucid` on npm safe?"), one verdict out in ~1 second. Not just *blocked* — *redirected*: "did you mean `lucide`?" so the coding session continues without a hiccup.

The buyer is the agent itself, not the human. Human connects HULL once (~2 min); every check afterward is automatic, paid per call in fractions of a cent through OKX's payment rails.

---

## What's IN the MVP

### Tool 1: `check_package` — the bread-and-butter call

- **Input:** `{ registry: "npm", name: string, version?: string }`
- **Output:**

```json
{
  "verdict": "safe | caution | suspicious | hallucinated | malicious",
  "risk_score": 0,
  "reasons": [
    "created 4 days ago",
    "1 edit from 'lucide' (48M weekly downloads)",
    "has postinstall script"
  ],
  "did_you_mean": "lucide",
  "facts": {
    "exists": true,
    "age_days": 4,
    "weekly_downloads": 12,
    "maintainers": 1,
    "install_scripts": true,
    "osv_advisories": 0
  }
}
```

### Tool 2: `check_manifest` — the premium call

- **Input:** full `package.json` content (or a plain dependency list)
- **Output:** per-package verdicts + overall report card (counts by verdict, worst offenders first)
- Use case: "scan my project before deploy" / CI-style gate. One call, higher price.

### The verdict engine — five signals, deterministic rules (no LLM in the hot path)

1. **Existence** — npm registry lookup (`registry.npmjs.org/<name>`); 404 = `hallucinated`. The headline feature.
2. **Did-you-mean** — Damerau-Levenshtein distance against a locally cached corpus of the top ~10k npm packages by downloads. Distance ≤ 2 from a popular package + queried package new/unpopular = typosquat pattern. Also catches hyphen/underscore swaps and singular/plural slips (the classic AI hallucination shapes).
3. **Freshness/adoption** — package age, weekly downloads (`api.npmjs.org/downloads/point/last-week/<name>`), maintainer count.
4. **Known-bad** — OSV.dev query (`api.osv.dev/v1/query`) for malware/vulnerability advisories. Free API.
5. **Install-script flag** — `preinstall` / `install` / `postinstall` in latest version metadata → caution note.

**Verdict logic:** deterministic scoring rules → `risk_score` 0–100 + verdict enum + human-readable `reasons[]` + `did_you_mean`.

### Infrastructure

- TypeScript + Node (Hono or Fastify), single small service
- Remote MCP (streamable HTTP), payment-gated via **OKX Payment SDK** (Agent-to-MCP flow)
- Deploy: Fly.io / Render / VPS — whatever gets a stable HTTPS endpoint fastest
- **Caching:** verdicts ~1h TTL; top-10k corpus refreshed daily. Same names get asked constantly.
- **Latency target:** < 1.5s cold, < 200ms cached
- **Checks-served counter** — running total for demo + judging metrics

### Pricing (placeholder until OKX pricing units are confirmed)

- `check_package`: ~$0.002 per call
- `check_manifest`: ~$0.05 per call
- Settled in stablecoin (USDG) via OKX rails. Cheap enough that no agent owner thinks about it.

---

## What's OUT (resist the temptation)

- **PyPI** — stretch goal ONLY if npm is done early. crates/Go/RubyGems: no.
- Downloading/statically analyzing package tarballs — can't do it credibly in the window
- Dashboards, accounts, our own API keys — OKX rails handle identity + payment; that's the point
- CI integrations, browser extensions, VS Code plugins
- LLM-based code scanning

---

## Test cases the engine must pass

| Query | Expected verdict |
|---|---|
| `lucide` | safe |
| `lucid` (typosquat-shaped near-miss) | suspicious/hallucinated + `did_you_mean: lucide` |
| nonexistent name (e.g. random string) | hallucinated |
| known historical malware package | malicious |
| boring safe package (`date-fns`) | safe |
| brand-new low-download package near a popular name | suspicious |
| popular package WITH postinstall script | caution note in reasons, not a false alarm |

---

## Judging strategy

- **Primary target:** Software Utility award (2,500 USDT × 3 winners) — best category fit
- **Upside:** Best Product (agent-native story validates OKX.AI's own thesis), Social Buzz (slopsquatting is viral material on security/vibe-coding X)
- **Not chasing:** Revenue Rocket (needs distribution time we don't have), Creative Genius
- Every real check served counts — seed genuine usage from our own coding sessions once live
