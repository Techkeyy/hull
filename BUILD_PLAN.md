# HULL — Build Plan

**Window:** Jul 6 → Jul 17, 23:59 UTC (form deadline).
**Red lines:** listing submitted **Jul 10**, live **~Jul 12**, form submitted **Jul 16**.

---

## Day 1 — Mon Jul 7: Kill the unknown first

The OKX Payment SDK / Onchain OS integration is the only part of the project whose difficulty we can't control. Everything else is known work. So it goes first, with maximum runway.

- [ ] Register as an ASP on OKX.AI
- [ ] Set up the OKX Agentic Wallet
- [ ] Read the actual Payment SDK / Onchain OS docs (okx.ai blocks bots — walk the onboarding via real browser)
- [ ] **Goal by EOD: hello-world MCP tool, deployed, payment-gated, callable end-to-end.** Zero package logic.

If the payment integration has surprises, we find out today — not on day 4.

## Day 2 — Tue Jul 8: The verdict engine

- [ ] npm registry client (existence, metadata, age, maintainers, install scripts)
- [ ] Downloads API client (weekly downloads)
- [ ] Top-10k corpus fetch + daily refresh job
- [ ] Damerau-Levenshtein `did_you_mean` (+ hyphen/underscore swap, singular/plural)
- [ ] OSV.dev lookup
- [ ] Scoring rules → verdict + risk_score + reasons[]
- [ ] Test suite: all cases from MVP.md pass locally

## Day 3 — Wed Jul 9: `check_manifest`, caching, production

- [ ] `check_manifest`: concurrent per-package checks + report aggregation
- [ ] Verdict cache (~1h TTL), corpus cache (daily)
- [ ] Rate limiting, registry-flakiness error handling, timeouts
- [ ] Checks-served counter
- [ ] Deploy to production behind the payment gate
- [ ] PyPI **only if ahead of schedule**

## Day 4 — Thu Jul 10: Listing day 🚩

- [ ] Listing copy: name, description, category (Software Services), pricing
- [ ] Any required assets (logo, screenshots)
- [ ] **Submit listing for OKX internal review** — two days before the Jul 12 red line
- [ ] Start landing/demo material with remaining time

## Day 5 — Fri Jul 11: The demo

90-second video storyboard:

1. **0–20s:** agent vibe-codes, hallucinates `lucid`, installs it — freeze-frame on what the malware could steal (env keys, wallet keys, user creds)
2. **20–60s:** same session with HULL connected — check fires, red verdict card, "did you mean `lucide`?", agent installs the right package and keeps building
3. **60–90s:** manifest scan report card + "connect HULL from OKX.AI in 2 minutes"

- [ ] Record + edit video
- [ ] Draft X post (#OKXAI) citing slopsquatting receipts (Socket, Trend Micro, The Register, the ~20% hallucination research)

## Jul 12–14: Review buffer + usage seeding

- [ ] Respond to OKX review feedback **same-day**
- [ ] Once live: run real coding sessions through HULL (ours + any agents we run) — genuine numbers on the counter
- [ ] Publish X thread; push to vibe-coding / security X crowds

## Jul 15–16: Metrics + form

- [ ] Screenshot usage stats
- [ ] Finalize Google form (ASP details + X post link)
- [ ] **Submit form Jul 16** — not deadline day

## Jul 17: Slack for disasters only

---

## Risk register

| Risk | Mitigation |
|---|---|
| Payment SDK heavier than expected | Day-1 spike; if heavy, cut PyPI + landing page, never the core |
| OKX review turnaround opaque | List day 4, not day 6; same-day responses to feedback |
| okx.ai blocks automated fetching | Use real Chrome (browser tools) for onboarding + docs |
| Registry API flakiness in demo | Cache warm-up before recording; deterministic test names |
| Listing rejected on content grounds | Low risk (defensive security, clear use case) — but keep copy factual, no fear-mongering |

## Cut order (if behind schedule)

1. PyPI support
2. Landing page polish
3. `check_manifest` (keep `check_package` only)
4. **Never cut:** payment gate, `check_package`, the demo video, the listing itself
