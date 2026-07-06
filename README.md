# HULL

**The safety checkpoint AI coding agents call before installing any package.**

AI coding agents hallucinate package names (`lucid` instead of `lucide`). Attackers harvest those hallucinated names and publish malware under them — *slopsquatting*. The install succeeds silently; the malware ships inside your app.

HULL is an MCP service the agent calls **before** every install. One question in, one verdict out, in under a second:

```
HALLUCINATED  95  lucide-reacts  → did you mean 'lucide-react'?
    - no package named 'lucide-reacts' exists on npm
    - you probably meant 'lucide-react' (80.8M weekly downloads)
    - hallucinated names like this get registered by attackers (slopsquatting)
```

Not just *blocked* — *redirected*: `did_you_mean` points the agent at the package it actually intended, so the coding session continues without a hiccup.

## Tools (MCP, streamable HTTP at `/mcp`)

| Tool | What it does |
|---|---|
| `check_package` | Verdict for one package: `safe · caution · suspicious · hallucinated · malicious` + risk score + reasons + `did_you_mean` |
| `check_manifest` | Scan a whole `package.json` (or plain list) in one call → per-package verdicts, worst first, + pass/warn/fail report card |

REST mirrors for demos: `GET /v1/check/npm/<name>`, `POST /v1/manifest`, `GET /health`, `GET /stats`.

## Verdict signals

1. **Existence** — 404 on the registry = hallucinated name
2. **Did-you-mean** — Damerau-Levenshtein + AI-slip variants (separator swaps, singular/plural, js-suffix) against a 17k-package popularity corpus; prefix-aware tie-breaking
3. **Freshness/adoption** — age, weekly downloads, maintainer count (typosquats are *young*)
4. **Known-bad** — OSV.dev advisories, `MAL-` = instant malicious verdict
5. **Install scripts** — `preinstall`/`install`/`postinstall` flagged

Deterministic rules — no LLM in the hot path. Cold check ~0.5–1.5s, cached ~instant.

## Run

```bash
npm install
npm run corpus   # refresh the popularity corpus (snapshot committed)
npm start        # :8402
npm test
npx tsx src/scripts/smoke.ts   # live acceptance cases
```

Built for the OKX.AI Genesis Hackathon — listed as a pay-per-call Agent-to-MCP service (payment gate seam in `src/server.ts`).
