import { validateBrands } from "../../../lib/rules.mjs";
import { dashboard } from "../../../lib/watch.mjs";
import { changeState } from "../../../lib/storage.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(await dashboard(), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function PUT(request) {
  let brands;
  try {
    brands = validateBrands((await request.json()).brands);
  } catch (e) {
    return Response.json(
      { error: e instanceof SyntaxError ? "Cartera inválida." : e.message },
      { status: 400 },
    );
  }
  const { storage } = await changeState({ type: "portfolio", brands });
  return Response.json({ storage });
}
