// Installed only in the subprocesses launched by the browser regression test.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (url !== "https://api.tavily.com/search") return nativeFetch(input, init);
  const { query } = JSON.parse(init.body);
  const brand = query.split('"')[1];
  const source =
    "https://www.amazon.com.mx/prueba-e2e/" + encodeURIComponent(brand);
  return Response.json({
    results: [
      {
        title: brand + " réplica",
        content: "Extracto simulado para la prueba.",
        url: source + "/replica",
      },
      {
        title: brand + " de segunda mano",
        content: "Producto usado.",
        url: source + "/usado",
      },
      {
        title: brand + " réplica",
        content: "Duplicado con seguimiento.",
        url: source + "/replica?utm_source=test",
      },
    ],
  });
};
