export const normalize = (value = "") =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const includesName = (text, name) =>
  Boolean(normalize(name)) &&
  (" " + normalize(text) + " ").includes(" " + normalize(name) + " ");

// Both a product permalink and a meaningful title are needed. A snippet can
// mention many products even when the result is a search or a storefront.
export function isProductListing(item, brandName) {
  if (typeof item.title !== "string" || /^\s*https?:\/\//i.test(item.title))
    return false;
  const label = normalize(item.title)
    .replace(
      /\b(?:www )?(?:amazon|mercado ?libre)(?: com)?(?: (?:mx|mexico))?\b/g,
      "",
    )
    .trim();
  if (!/[a-z]{2}/.test(label) || label === normalize(brandName)) return false;
  if (
    /^(?:inicio|pagina principal|sin titulo|producto|publicacion|home|n a|ver producto|compras en linea|ventas en linea)$/.test(
      label,
    ) ||
    /^(?:resultados de busqueda|iniciar sesion|robot check|pagina no encontrada|tienda oficial)(?: |$)/.test(
      label,
    )
  )
    return false;

  let url;
  try {
    url = new URL(item.url);
  } catch {
    return false;
  }
  if (item.example && url.hostname === "example.invalid") return true;
  if (/(?:^|\.)amazon\.com\.mx$/.test(url.hostname)) {
    return /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/[A-Z0-9]{10}(?:\/|$)/i.test(
      url.pathname,
    );
  }
  if (/(?:^|\.)mercadolibre\.com\.mx$/.test(url.hostname)) {
    return /^\/MLM-?\d+(?:[-_/]|$)|\/(?:p|up)\/MLMU?\d+(?:\/|$)/i.test(
      url.pathname,
    );
  }
  return false;
}

export function classify(brand, listing) {
  const { title, description, seller } = listing;
  const source = title + " " + description;
  const normalized = normalize(source);
  const inTitle = includesName(title, brand.name);
  const discard = (classification, reason) => ({
    classification,
    signals: [reason],
    priority: null,
    score: 0,
  });
  if (!includesName(source, brand.name))
    return discard(
      "No infracción",
      "La marca vigilada no aparece en el título ni en el extracto.",
    );
  if (seller && brand.sellers.some((s) => normalize(s) === normalize(seller)))
    return discard(
      "No infracción",
      "El vendedor identificado figura en la lista de autorizados.",
    );
  if (!/\b(?:16|41)\b/.test(brand.classes)) {
    // A format or bibliographic credit identifies the work. Generic phrases
    // such as "edición limitada" or "perfume de autor" also describe goods.
    const editorialText = normalized.replace(
      /\b(?:para|incluye|inspirad[oa] en) (?:un |una |el |la |los |las )?(?:libros?|peliculas?|audiolibros?)\b/g,
      "",
    );
    const format = editorialText.match(
      /\b(?:audiolibros?|audible|libros?|peliculas?|documental(?:es)?|biografias?|(?:contenido|articulo) editorial|de la editorial|edicion (?:audio|impresa|ilustrada|de bolsillo|kindle)|tapa (?:dura|blanda))\b/,
    );
    const credit = source.match(/\b(autor(?:a|es|as)?|editorial)\s*:/i);
    const signal = format?.[0] || credit?.[1];
    if (signal)
      return discard(
        "No infracción",
        `Contenido editorial («${signal}»). La cartera de ${brand.name} no incluye las clases 16 ni 41.`,
      );
  }
  const copy = normalized.match(
    /\b(replicas?|clon(?:e|es)?|copias?(?! de seguridad\b)|imitacion(?:es)?|falsificacion(?:es)?|falsificad[oa]s?|knock ?offs?|counterfeits?)\b/,
  );
  const similarityTerm = normalized.match(/\b(inspirad[oa]s?|dupes?)\b/)?.[0];
  const lookalike =
    similarityTerm ||
    (includesName(source, "tipo " + brand.name) ? "tipo" : "");
  if (
    !copy &&
    !lookalike &&
    /\b(segunda mano|pre loved|preloved|usad[oa]s?)\b/.test(normalize(title))
  ) {
    return discard(
      "Uso descriptivo legítimo",
      "El título identifica un producto de segunda mano sin indicios de imitación.",
    );
  }
  const signals = [
    inTitle
      ? "La marca aparece en el título."
      : "La marca aparece en el extracto de la publicación.",
  ];
  let score = inTitle ? 2 : 1;
  if (copy) {
    signals.push("Término de posible falsificación: «" + copy[0] + "».");
  }
  if (lookalike) {
    signals.push("Expresión de semejanza: «" + lookalike + "».");
  }
  if (copy || lookalike) score += 4;
  if (seller) {
    signals.push(
      "El vendedor «" + seller + "» no figura en la cartera de autorizados.",
    );
    score += 1;
  }
  const prices = source.match(
    /\bantes\s*:?\s*\$\s*([\d,]+(?:\.\d+)?)\s*(?:MXN)?[\s,;.·-]*ahora\s*:?\s*\$\s*([\d,]+(?:\.\d+)?)/i,
  );
  if (prices) {
    const [before, current] = prices
      .slice(1)
      .map((p) => Number(p.replaceAll(",", "")));
    if (current > 0 && current <= before * 0.3) {
      signals.push(
        "Precio anunciado al menos 70 % inferior al anterior del mismo extracto.",
      );
      score += 2;
    }
  }
  // Secondary signals may raise an exact match to medium, never to high.
  if (!copy && !lookalike) score = Math.min(score, 4);
  return {
    classification: copy
      ? "Posible falsificación"
      : lookalike
        ? "Uso confuso"
        : "Uso idéntico",
    priority: score >= 5 ? "Alta" : score >= 3 ? "Media" : "Baja",
    score,
    signals,
  };
}

export function parseSeller(text) {
  return (
    text
      .match(
        /(?:^|[\s|;])(?:vendido por\s*:?|vendedor\s*:)\s*([^|;.\n]{1,80})(?=[|;.\n]|$)/i,
      )?.[1]
      ?.trim() || ""
  );
}

export function validateBrands(input) {
  if (!Array.isArray(input) || input.length > 10)
    throw new Error("La cartera admite hasta diez marcas.");
  const ids = new Set(),
    names = new Set();
  const field = (s, max) =>
    typeof s === "string" && s.trim().length > 0 && s.trim().length <= max;
  return input.map((b) => {
    if (
      !b ||
      !field(b.id, 80) ||
      !/^[\w-]+$/.test(b.id) ||
      !field(b.name, 100) ||
      !normalize(b.name) ||
      !field(b.owner, 160) ||
      !field(b.classes, 100) ||
      !Array.isArray(b.sellers) ||
      b.sellers.length > 30 ||
      b.sellers.some((s) => !field(s, 100))
    )
      throw new Error(
        "Revisa el nombre, titular, clases y vendedores de la cartera.",
      );
    if (ids.has(b.id) || names.has(normalize(b.name)))
      throw new Error("Cada marca debe aparecer una sola vez.");
    ids.add(b.id);
    names.add(normalize(b.name));
    return {
      id: b.id,
      name: b.name.trim(),
      owner: b.owner.trim(),
      classes: b.classes.trim(),
      sellers: b.sellers.map((s) => s.trim()),
      example: b.example === true,
    };
  });
}

export function ordered(findings) {
  return [...findings].sort(
    (a, b) =>
      b.score - a.score ||
      b.detectedAt.localeCompare(a.detectedAt) ||
      a.title.localeCompare(b.title, "es"),
  );
}
