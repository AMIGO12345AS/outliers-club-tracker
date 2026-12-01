import { authProvider } from "../../../lib/auth/provider";
import { getPostgresDb } from "../../../lib/db/postgres";
import {
  identify,
  mutate,
  Problem,
  snapshot,
} from "../../../lib/tracker/service.mjs";

export const dynamic = "force-dynamic";

const MAX_PAYLOAD_BYTES = 512_000;

function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;

  const url = new URL(req.url);
  if (origin === url.origin) return true;

  // Support reverse-proxy / Vercel forwarded host & protocol headers.
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost && origin === `${forwardedProto}://${forwardedHost}`) {
    return true;
  }

  return false;
}

async function handle(req: Request, write: boolean) {
  const headers = {
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
  };
  try {
    if (write) {
      if (
        !isAllowedOrigin(req) ||
        !req.headers.get("content-type")?.includes("application/json")
      ) {
        throw new Problem("Request origin could not be verified.", 403);
      }
    }

    const db = getPostgresDb();
    const identity = await authProvider.resolveIdentity();
    const who = await identify(db, identity, process.env.FOUNDER_EMAIL);

    if (write) {
      const payload = await req.text();
      if (payload.length > MAX_PAYLOAD_BYTES) {
        throw new Problem("Request is too large.", 413);
      }
      let data: unknown;
      try {
        data = JSON.parse(payload);
      } catch {
        throw new Problem("Invalid JSON.", 400);
      }
      await mutate(db, who, data);
      return Response.json(
        { saved: true, snapshot: await snapshot(db, who) },
        { headers },
      );
    }

    const url = new URL(req.url);
    const options = {
      memberLimit: url.searchParams.get("memberLimit") ?? undefined,
      paymentLimit: url.searchParams.get("paymentLimit") ?? undefined,
      auditLimit: url.searchParams.get("auditLimit") ?? undefined,
    };

    return Response.json(await snapshot(db, who, undefined, options), {
      headers,
    });
  } catch (error) {
    if (!(error instanceof Problem)) {
      console.error(
        "Tracker operation failed",
        error instanceof Error ? error.message : "Unexpected error",
      );
    }
    return Response.json(
      {
        error:
          error instanceof Problem
            ? error.message
            : "Could not load or save this record. Please retry.",
      },
      { status: error instanceof Problem ? error.status : 500, headers },
    );
  }
}

export const GET = (req: Request) => handle(req, false);
export const POST = (req: Request) => handle(req, true);
