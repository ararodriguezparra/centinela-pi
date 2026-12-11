import { runWatch } from "../../../lib/watch.mjs";
export const maxDuration = 60;
export async function POST() {
  try {
    return Response.json(await runWatch());
  } catch {
    return Response.json(
      {
        error:
          "No se pudo completar la búsqueda. Revisa la conexión y la configuración de Tavily.",
      },
      { status: 502 },
    );
  }
}
