// Installed only in the subprocesses launched by the browser regression test.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (url !== "https://api.tavily.com/search") return nativeFetch(input, init);
  const {
    query,
    include_domains: domains,
    max_results: limit,
  } = JSON.parse(init.body);
  const brand = query.split('"')[1];
  const products = {
    "Carolina Herrera": ["01", "Perfume Carolina Herrera de 100 ml"],
    "Nike Demo": ["02", "Jersey Nike Demo"],
    Lululemon: ["03", "Leggings Lululemon"],
    Chanel: ["04", "Bolsas Chanel Clon"],
    "Pineda Covalin": ["05", "Bolsa Pineda Covalin de seda"],
  };
  const [id, title] = products[brand];
  const entry = (title, url) => ({
    title,
    url,
    content: "Extracto de prueba.",
  });
  let results;
  if (domains[0] === "articulo.mercadolibre.com.mx") {
    const path = "https://articulo.mercadolibre.com.mx/MLM-10" + id;
    const slug = brand.toLowerCase().replaceAll(" ", "-");
    const first = path + "01-" + slug;
    const urlAsTitle = path + "02-" + slug + "-bolsa-de-viaje-_JM";
    results = [
      entry(
        "Tienda oficial " + brand,
        "https://www.mercadolibre.com.mx/tienda/" + slug,
      ),
      entry(title, first),
      entry(title, first + "?tracking_id=fixture"),
      entry(urlAsTitle, urlAsTitle),
      entry("Mochila " + brand + " edición limitada", path + "03-mochila"),
      entry("Funda usada " + brand, path + "04-funda"),
    ];
  } else {
    const path = "https://www.amazon.com.mx/dp/B0TEST" + id;
    const used = brand + " de segunda mano";
    const last =
      brand === "Chanel"
        ? "Sleeping with the Enemy: Coco Chanel's Secret War (Edición audio Audible): Hal Vaughan, Susan Denaker, Mark Deakins, Random House Audio: Amazon.com.mx: Libros"
        : "Colección " + brand + " para viaje";
    results = [
      entry(
        "Amazon.com.mx",
        "https://www.amazon.com.mx/s?k=" + encodeURIComponent(brand),
      ),
      entry(used, path + "01"),
      entry(used, path + "01?ref=busqueda"),
      entry("Accesorio " + brand, path + "02"),
      entry("Estuche de viaje sin marca", path + "03"),
      entry(last, path + "04"),
    ];
  }
  return Response.json({ results: results.slice(0, limit) });
};
