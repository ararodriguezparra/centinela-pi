// Installed only in the subprocesses launched by the browser regression test.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (url !== "https://api.tavily.com/search") return nativeFetch(input, init);
  const { query, include_domains: domains } = JSON.parse(init.body);
  const brand = query.replace(
    / (?:clon |réplica )?(?:mercadolibre|amazon)\.com\.mx$/,
    "",
  );
  const products = {
    "Carolina Herrera": ["01", "Perfume Carolina Herrera de 100 ml"],
    "Nike Demo": ["02", "Jersey Nike Demo"],
    Lululemon: ["03", "Leggings Lululemon"],
    Chanel: ["04", "Bolsas Chanel Clon"],
    "Pineda Covalin": ["05", "Bolsa Pineda Covalin de seda"],
  };
  const [id, title] = products[brand];
  const productUrl = "https://www.amazon.com.mx/dp/B0TEST" + id;
  const product = {
    title,
    content: "Extracto de prueba.",
    url: productUrl + "01",
  };
  const used = {
    title: brand + " de segunda mano",
    content: "Producto usado.",
    url: productUrl + "02",
  };
  const generic = {
    title: "Amazon.com.mx",
    content: brand + " réplica",
    url: productUrl + "03",
  };
  if (query === brand + " amazon.com.mx") {
    return Response.json({
      results: brand === "Chanel" ? [used, generic] : [product, used, generic],
    });
  }
  if (domains[0] === "mercadolibre.com.mx") {
    const results =
      brand === "Chanel" && query !== brand + " mercadolibre.com.mx"
        ? [
            {
              ...product,
              url:
                "https://articulo.mercadolibre.com.mx/MLM-123456-bolsas?utm_source=" +
                encodeURIComponent(query),
            },
          ]
        : [];
    return Response.json({ results });
  }
  if (brand === "Chanel") {
    return Response.json({
      results: [
        {
          title:
            "Sleeping with the Enemy: Coco Chanel's Secret War (Edición audio Audible): Hal Vaughan, Susan Denaker, Mark Deakins, Random House Audio: Amazon.com.mx: Libros",
          content: "Un libro sobre Coco Chanel.",
          url: productUrl + "05",
        },
      ],
    });
  }
  const results = [{ ...product, url: product.url + "?utm_source=test" }];
  if (brand === "Lululemon") {
    results.push({
      title: "Tapete de yoga de corcho",
      content: "Accesorio genérico.",
      url: productUrl + "04",
    });
  }
  return Response.json({ results });
};
