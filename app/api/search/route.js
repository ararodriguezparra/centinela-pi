import { runWatch, TavilyError } from "../../../lib/watch.mjs";
import { validateBrands } from "../../../lib/rules.mjs";
export const maxDuration = 60;
export async function POST(request) {
  let browserBrands, knownUrls;
  try {
    const body = await request.text();
    if (body) {
      const input = JSON.parse(body);
      browserBrands = validateBrands(input.brands);
      if (input.knownUrls !== undefined) {
        if (
          !Array.isArray(input.knownUrls) ||
          input.knownUrls.some((url) => typeof url !== "string")
        ) {
          return Response.json(
            { error: "Historial de enlaces inválido." },
            { status: 400 },
          );
        }
        knownUrls = new Set(input.knownUrls);
      }
    }
  } catch {
    return Response.json({ error: "Cartera inválida." }, { status: 400 });
  }
  try {
    return Response.json(
      await runWatch({ browserBrands, knownUrls, includeFindings: true }),
    );
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof TavilyError
            ? e.message
            : "No se pudo completar la búsqueda. Revisa la conexión y la configuración de Tavily.",
      },
      { status: 502 },
    );
  }
}
