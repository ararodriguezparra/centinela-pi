// Installed only in the subprocesses launched by the browser regression test.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || input.href;
  if (url !== "https://api.tavily.com/search") return nativeFetch(input, init);
  const { query } = JSON.parse(init.body);
  const brand = query.split('"')[1];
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
  const results = [
    product,
    {
      title: brand + " de segunda mano",
      content: "Producto usado.",
      url: productUrl + "02",
    },
    { ...product, url: product.url + "?utm_source=test" },
    {
      title: "Amazon.com.mx",
      content: brand + " réplica",
      url: productUrl + "03",
    },
  ];
  if (brand === "Lululemon") {
    results.push({
      title: "Tapete de yoga de corcho",
      content: "Accesorio genérico.",
      url: productUrl + "04",
    });
  }
  return Response.json({ results });
};
