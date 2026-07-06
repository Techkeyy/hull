import express from "express";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { checkManifest, checkPackage } from "./engine/check.js";
import { loadCorpus } from "./engine/corpus.js";
import { getStats, recordCheck } from "./stats.js";
import type { CheckResult } from "./types.js";

const PORT = Number(process.env.PORT ?? 8402);

const corpusSize = loadCorpus();
console.log(`[hull] corpus loaded: ${corpusSize} popular packages`);

const FLAGGED = new Set(["suspicious", "hallucinated", "malicious"]);
function record(results: CheckResult[]): void {
  recordCheck(results.length, results.filter((r) => FLAGGED.has(r.verdict)).length);
}

/**
 * Payment gate seam.
 *
 * OKX Agent-to-MCP pay-per-call integration (OKX Payment SDK) wraps here once
 * the ASP onboarding gives us credentials. Until then HULL_PAYMENT_MODE=off
 * keeps the service open for local testing.
 */
function paymentGate(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const mode = process.env.HULL_PAYMENT_MODE ?? "off";
  if (mode === "off") return next();
  // TODO(okx): verify payment proof per OKX Payment SDK docs; 402 on failure
  res.status(402).json({ error: "payment required" });
}

function buildMcpServer(): McpServer {
  const server = new McpServer({ name: "hull", version: "0.1.0" });

  server.registerTool(
    "check_package",
    {
      title: "Check a package before installing it",
      description:
        "Call this BEFORE running npm/pnpm/yarn install for any package. Returns a safety verdict " +
        "(safe | caution | suspicious | hallucinated | malicious), a risk score, human-readable reasons, " +
        "and — when the name looks like a typo or AI hallucination of a popular package — the package " +
        "you probably meant (did_you_mean). Protects against slopsquatting/typosquatting supply-chain attacks.",
      inputSchema: {
        registry: z.enum(["npm"]).default("npm").describe("Package registry"),
        name: z.string().min(1).max(214).describe("Exact package name to check, e.g. 'lucide' or '@scope/pkg'"),
      },
    },
    async ({ registry, name }) => {
      const result = await checkPackage(registry, name);
      record([result]);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.registerTool(
    "check_manifest",
    {
      title: "Scan a whole dependency manifest",
      description:
        "Scan every dependency in a package.json (or a plain newline/comma-separated package list) in one call. " +
        "Returns per-package verdicts sorted worst-first plus an overall pass/warn/fail report card. " +
        "Use before deploying, after generating a project, or when auditing an existing app.",
      inputSchema: {
        registry: z.enum(["npm"]).default("npm").describe("Package registry"),
        manifest: z.string().min(1).max(200_000).describe("Full package.json content, or a plain list of package names"),
      },
    },
    async ({ registry, manifest }) => {
      const report = await checkManifest(registry, manifest);
      record(report.results);
      return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] };
    },
  );

  return server;
}

const app = express();
app.use(express.json({ limit: "1mb" }));

// MCP endpoint — stateless: fresh server+transport per request
app.post("/mcp", paymentGate, async (req, res) => {
  const server = buildMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("[hull] mcp error:", err);
    if (!res.headersSent) res.status(500).json({ error: "internal error" });
  }
});
app.get("/mcp", (_req, res) => {
  res.status(405).json({ error: "POST only (stateless streamable HTTP)" });
});

// Plain REST for demos, curl, and the landing page
app.get("/v1/check/:registry/:name{/*splat}", paymentGate, async (req, res) => {
  try {
    const { registry } = req.params as { registry: string };
    if (registry !== "npm") return res.status(400).json({ error: "only npm supported in MVP" });
    // reassemble scoped names (@scope/pkg arrives split across params)
    const splat = (req.params as any).splat;
    const name = [req.params.name, ...(Array.isArray(splat) ? splat : splat ? [splat] : [])].join("/");
    const result = await checkPackage("npm", name);
    record([result]);
    res.json(result);
  } catch (err) {
    console.error("[hull] check error:", err);
    res.status(502).json({ error: "registry upstream error — try again" });
  }
});

app.post("/v1/manifest", paymentGate, async (req, res) => {
  try {
    const manifest = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    const report = await checkManifest("npm", manifest);
    record(report.results);
    res.json(report);
  } catch (err) {
    console.error("[hull] manifest error:", err);
    res.status(502).json({ error: "registry upstream error — try again" });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true, corpus: corpusSize }));
app.get("/stats", (_req, res) => res.json(getStats()));

app.listen(PORT, () => {
  console.log(`[hull] listening on :${PORT}  (payment mode: ${process.env.HULL_PAYMENT_MODE ?? "off"})`);
});
