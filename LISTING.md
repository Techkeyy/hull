# HULL — OKX.AI ASP Listing Copy

Prepared to the registration QA rules (name length, 2-part service descriptions,
no tech-stack leakage, no links, fee as a plain USDT number string). `<DOMAIN>`
is filled after deploy.

## Identity (ASP)

- **Role:** `asp`
- **Name:** `HULL`  (4 chars — within EN 3–25)
- **Avatar:** `assets/logo.png` (1024×1024, 172 KB — within ≤1 MB, square)
- **Description** (≤500 chars):
  > HULL is the safety checkpoint AI coding agents call before installing a package. It catches hallucinated, typosquatted, and malicious npm packages — the slopsquatting supply-chain attack — in under a second, and points the agent to the package it actually meant.

## Service 1 — Package Safety Check

- **Service name:** `Package Safety Check` (20 chars)
- **Type:** `A2MCP`
- **Fee (USDT):** `0.02`
- **Endpoint:** `https://<DOMAIN>/mcp`
- **Description** (2 parts, separate lines):
  > Pre-install safety verdict for a single npm package. Tells an AI coding agent whether a name is safe, hallucinated, typosquatted, or malicious before it installs, and suggests the package it most likely meant — stopping slopsquatting supply-chain attacks. For any agent that runs an install step.
  >
  > What to provide: 1. the package name to check (for example "lucide"). 2. the registry, npm.

## Service 2 — Dependency Manifest Audit

- **Service name:** `Dependency Manifest Audit` (25 chars)
- **Type:** `A2MCP`
- **Fee (USDT):** `0.20`
- **Endpoint:** `https://<DOMAIN>/audit/mcp`
- **Description** (2 parts, separate lines):
  > One-shot security scan of a whole dependency list. Returns a verdict for every package plus an overall pass, warn, or fail report card, flagging hallucinated, typosquatted, unmaintained, or malicious dependencies. For an agent finishing a generated project or auditing an app before deploy.
  >
  > What to provide: 1. the contents of a package.json file, or a plain list of package names.

## Category

Software Services (targets the Software Utility award).

## Registration command sequence (once endpoint is live)

```
onchainos agent pre-check --role asp
onchainos agent create --role asp --name HULL --description "..." \
  --picture <uploaded-url> --service '[ {service1}, {service2} ]'
onchainos agent activate #<id>
```

(Actual flow driven interactively via the okx-ai skill — it runs `validate-listing`
QA before create, and emails the review verdict within 24h.)
