import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import {
  identify,
  mutate,
  Problem,
  snapshot,
} from "../../../lib/tracker/service.mjs";
export const dynamic = "force-dynamic";
async function handle(req: Request, write: boolean) {
  const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
  try {
    if (
      write &&
      (req.headers.get("origin") !== new URL(req.url).origin ||
        !req.headers.get("content-type")?.includes("application/json"))
    )
      throw new Problem("Request origin could not be verified.", 403);
    const db = env.DB!;
    const who = await identify(db, await getChatGPTUser(), env.FOUNDER_EMAIL);
    if (write) {
      const payload = await req.text();
      if (payload.length > 24000)
        throw new Problem("Request is too large.", 413);
      let data;
      try {
        data = JSON.parse(payload);
      } catch {
        throw new Problem("Invalid JSON.");
      }
      await mutate(db, who, data);
      return Response.json({ saved: true }, { headers });
    }
    return Response.json(await snapshot(db, who), { headers });
  } catch (error) {
    if (!(error instanceof Problem))
      console.error(
        "Tracker operation failed",
        error instanceof Error ? error.message : "Unexpected error",
      );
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
