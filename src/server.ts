import express from "express";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { checkManifest, checkPackage } from "./engine/check.js";
import { loadCorpus } from "./engine/corpus.js";
import { getStats, recordCheck } from "./stats.js";
import type { CheckResult } from "./types.js";

try {
  process.loadEnvFile(); // .env in cwd, if present
} catch {
  // no .env — env comes from the host
}

// A transient facilitator/network failure inside the payment middleware can
// surface as a floating promise rejection. Log and stay alive rather than
// letting one bad request take down health checks and the free tier.
process.on("unhandledRejection", (reason) => {
  console.error("[hull] unhandledRejection (kept alive):", reason);
});

const PORT = Number(process.env.PORT ?? 8402);

const corpusSize = loadCorpus();
console.log(`[hull] corpus loaded: ${corpusSize} popular packages`);

const FLAGGED = new Set(["suspicious", "hallucinated", "malicious"]);
function record(results: CheckResult[]): void {
  recordCheck(results.length, results.filter((r) => FLAGGED.has(r.verdict)).length);
}

import { buildPaymentGate, paymentsEnabled } from "./payment.js";

type McpMode = "check" | "audit";

function buildMcpServer(mode: McpMode): McpServer {
  const server = new McpServer({ name: mode === "check" ? "hull" : "hull-audit", version: "0.1.0" });

  if (mode === "check") server.registerTool(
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

  if (mode === "audit") server.registerTool(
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
// Behind Render/most PaaS TLS-terminating proxies: honor X-Forwarded-Proto so
// the x402 challenge advertises the real https:// resource URL, not http://.
app.set("trust proxy", true);
app.use(express.json({ limit: "1mb" }));

async function main(): Promise<void> {
  // OKX x402 gate in front of /mcp — 402-challenges unpaid calls, verifies
  // PAYMENT-SIGNATURE replays via the OKX facilitator, settles on X Layer
  const gate = await buildPaymentGate();
  if (gate) app.use(gate);

  // MCP endpoints — stateless: fresh server+transport per request.
  // /mcp = check_package (0.02 USDT), /audit/mcp = check_manifest (0.20 USDT)
  const mcpHandler = (mode: McpMode): express.RequestHandler => async (req, res) => {
    const server = buildMcpServer(mode);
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
  };
  app.post("/mcp", mcpHandler("check"));
  app.post("/audit/mcp", mcpHandler("audit"));
  for (const path of ["/mcp", "/audit/mcp"]) {
    app.get(path, (_req, res) => {
      res.status(405).json({ error: "POST only (stateless streamable HTTP)" });
    });
  }

  registerFreeRoutes();

  app.listen(PORT, () => {
    console.log(
      `[hull] listening on :${PORT}  (payments: ${paymentsEnabled() ? "ON — x402/X Layer" : "off"})`,
    );
  });
}

// Plain REST for demos, curl, and the landing page — free tier
function registerFreeRoutes(): void {
  app.get("/v1/check/:registry/:name{/*splat}", async (req, res) => {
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

  app.post("/v1/manifest", async (req, res) => {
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
}

main().catch((err) => {
  console.error("[hull] fatal startup error:", err);
  process.exit(1);
});
