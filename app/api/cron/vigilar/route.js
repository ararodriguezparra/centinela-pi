import { createHash, timingSafeEqual } from "node:crypto";
import { runWatch, TavilyError } from "../../../../lib/watch.mjs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const digest = (value) => createHash("sha256").update(value).digest();
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    !timingSafeEqual(
      digest(request.headers.get("authorization") || ""),
      digest("Bearer " + secret),
    )
  ) {
    return Response.json(
      { error: "Solicitud no autorizada." },
      { status: 401 },
    );
  }
  try {
    return Response.json(await runWatch(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof TavilyError
            ? e.message
            : "Falló la búsqueda programada.",
      },
      { status: 502 },
    );
  }
}
