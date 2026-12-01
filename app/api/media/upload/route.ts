import { authProvider } from "../../../../lib/auth/provider";
import { getPostgresDb } from "../../../../lib/db/postgres";
import { createSupabaseServerClient } from "../../../../lib/supabase/server";
import { identify, Problem } from "../../../../lib/tracker/service.mjs";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };

  try {
    const db = getPostgresDb();
    const identity = await authProvider.resolveIdentity();
    const who = await identify(db, identity, process.env.FOUNDER_EMAIL);
    if (who.role === "member") {
      throw new Problem("Staff access required to upload media.", 403);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new Problem("Select an image file to upload.", 400);
    }

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      throw new Problem(
        "Only JPEG, PNG, WebP, and GIF images are supported.",
        400,
      );
    }
    if (file.size > MAX_BYTES) {
      throw new Problem("Image must be 5 MB or smaller.", 413);
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return Response.json(
        { error: "Storage unavailable", fallback: true },
        { status: 503, headers },
      );
    }

    const objectPath = `activities/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error } = await supabase.storage
      .from("activity-media")
      .upload(objectPath, bytes, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });

    if (error) {
      console.error("Supabase storage upload failed:", error.message);
      return Response.json(
        { error: error.message, fallback: true },
        { status: 503, headers },
      );
    }

    const { data } = supabase.storage
      .from("activity-media")
      .getPublicUrl(objectPath);

    return Response.json({ url: data.publicUrl }, { headers });
  } catch (error: unknown) {
    const isProblem = error instanceof Problem;
    return Response.json(
      {
        error: isProblem
          ? (error as { message: string }).message
          : "Could not upload image. Please retry.",
      },
      { status: isProblem ? (error as { status: number }).status : 500, headers },
    );
  }
}
