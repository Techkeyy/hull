/**
 * OKX Agent Payments Protocol (x402 v2) seller gate.
 *
 * Every unpaid POST to /mcp gets HTTP 402 + a base64 `payment-required`
 * challenge; the buyer's agent signs an EIP-3009 authorization and replays
 * with `PAYMENT-SIGNATURE`; the OKX facilitator verifies and settles on
 * X Layer, and the middleware attaches a `PAYMENT-RESPONSE` receipt header.
 *
 * Verified against a live A2MCP service (see MEMORY): scheme "exact",
 * network eip155:196, USDT (USD₮0) 6 decimals.
 */
import { OKXFacilitatorClient } from "@okxweb3/x402-core";
import { x402ResourceServer } from "@okxweb3/x402-core/server";
import { ExactEvmScheme } from "@okxweb3/x402-evm/exact/server";
import { paymentMiddleware } from "@okxweb3/x402-express";
import type express from "express";

export const XLAYER: `${string}:${string}` = "eip155:196";
export const USDT_XLAYER = "0x779ded0c9e1022225f8e0630b35a9b54be713736"; // USD₮0, 6 decimals

const PAY_TO = process.env.HULL_PAY_TO ?? "0x9055a8b5a712e77424e7762ad00eb61c07c71b41";
// atomic USDT (6 decimals)
const PRICE_CHECK = process.env.HULL_PRICE_CHECK ?? "20000"; // 0.02 USDT per package check
const PRICE_AUDIT = process.env.HULL_PRICE_AUDIT ?? "200000"; // 0.20 USDT per manifest audit

export function paymentsEnabled(): boolean {
  return (process.env.HULL_PAYMENT_MODE ?? "off") !== "off";
}

function route(priceAtomic: string, description: string) {
  return {
    accepts: {
      scheme: "exact",
      network: XLAYER,
      payTo: PAY_TO,
      price: {
        asset: USDT_XLAYER,
        amount: priceAtomic,
        extra: { decimals: 6 },
      },
      maxTimeoutSeconds: 300,
    },
    description,
    mimeType: "application/json",
  };
}

/**
 * Build the Express middleware guarding the paid MCP endpoints. Returns null
 * when payments are disabled (local dev / tests).
 */
export async function buildPaymentGate(): Promise<express.RequestHandler | null> {
  if (!paymentsEnabled()) return null;

  const { OKX_API_KEY, OKX_SECRET_KEY, OKX_PASSPHRASE } = process.env;
  if (!OKX_API_KEY || !OKX_SECRET_KEY || !OKX_PASSPHRASE) {
    throw new Error(
      "HULL_PAYMENT_MODE is on but OKX_API_KEY / OKX_SECRET_KEY / OKX_PASSPHRASE are missing " +
        "(create them at the OKX Developer Portal and put them in .env)",
    );
  }

  const facilitator = new OKXFacilitatorClient({
    apiKey: OKX_API_KEY,
    secretKey: OKX_SECRET_KEY,
    passphrase: OKX_PASSPHRASE,
    syncSettle: true, // wait for on-chain confirmation → buyer gets a final receipt
  });
  const server = new x402ResourceServer(facilitator);
  server.register(XLAYER, new ExactEvmScheme());

  // Front-load the facilitator handshake so paid requests are fast and don't
  // trigger the middleware's lazy per-request sync (whose failure surfaces as an
  // uncatchable floating rejection). Wrapped so an unreachable facilitator at
  // boot logs a warning instead of killing the process — the process-level
  // unhandledRejection guard in server.ts backstops the lazy path too.
  try {
    await server.initialize();
    console.log("[hull] facilitator handshake OK — paid routes live");
  } catch (err) {
    console.warn(
      "[hull] facilitator unreachable at boot; paid routes retry on demand:",
      (err as Error).message,
    );
  }

  const routes = {
    "/mcp": route(
      PRICE_CHECK,
      "HULL Package Safety Check — pre-install verdict for one npm package: catches hallucinated, typosquatted, and malicious names (slopsquatting) before install.",
    ),
    "/audit/mcp": route(
      PRICE_AUDIT,
      "HULL Manifest Audit — scan every dependency in a package.json in one call; per-package verdicts plus a pass/warn/fail report card.",
    ),
  };

  return paymentMiddleware(routes, server);
}
