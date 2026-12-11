"use client";
import {
  mergeFindings,
  portfolioFindings,
  rememberPanel,
  restorePanel,
} from "../lib/panel-state.mjs";
import { validateBrands } from "../lib/rules.mjs";
import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowRight,
  BriefcaseBusiness,
  ChevronDown,
  ChevronRight,
  Clock3,
  Copy,
  Crosshair,
  ExternalLink,
  FileSearch,
  Fingerprint,
  FlaskConical,
  Globe2,
  Handshake,
  History,
  Layers3,
  LayoutDashboard,
  ListFilter,
  LoaderCircle,
  Menu,
  Pencil,
  Plus,
  Radar,
  Radio,
  ScanLine,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  TriangleAlert,
  X,
  Check,
} from "lucide-react";

const formatDate = (v) =>
  new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(v));
const sections = [
  { id: "panel", name: "Panel de vigilancia", icon: LayoutDashboard },
  { id: "cartera", name: "Cartera de marcas", icon: BriefcaseBusiness },
  { id: "descartados", name: "Descartados", icon: Archive },
];
function BrandMark() {
  return (
    <span className="brandmark">
      <Shield size={36} strokeWidth={1.55} />
      <Radar className="inner-mark" size={16} />
    </span>
  );
}
function Risk({ value }) {
  return (
    <span className={"risk " + (value || "neutral").toLowerCase()}>
      <i />
      {value || "Descartado"}
    </span>
  );
}
function Market({ name }) {
  return (
    <span className="market">
      {name === "Amazon" ? (
        <b className="amazon-icon">a</b>
      ) : (
        <span className="ml-icon">
          <Handshake size={17} strokeWidth={1.7} />
        </span>
      )}
      {name}
    </span>
  );
}
function Scanner() {
  return (
    <div className="scanner-art" aria-hidden="true">
      <div className="radar-disc">
        <div className="ticks" />
        <div className="sweep" />
        <div className="radar-axis a1" />
        <div className="radar-axis a2" />
        <div className="radar-axis a3" />
        <div className="radar-axis a4" />
        <span className="blip b1" />
        <span className="blip b2" />
        <span className="blip b3" />
        <span className="blip b4" />
        <i className="origin" />
      </div>
    </div>
  );
}
function Metric({ name, value, icon: Icon, color }) {
  return (
    <div className="metric">
      <span className={"metric-icon " + color}>
        <Icon size={18} />
      </span>
      <span>{name}</span>
      <strong>{value}</strong>
    </div>
  );
}
function Dialog({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current,
      active = document.activeElement;
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = old;
      active?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-labelledby="dialog-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Detail({ item: f, onClose }) {
  const [copied, setCopied] = useState("");
  const draft =
    (f.example ? "EJEMPLO FICTICIO · " : "") +
    "Borrador para revisión humana\n\n" +
    (f.priority
      ? "Solicito que se revise la publicación «" +
        f.title +
        "» en " +
        f.marketplace +
        " por un posible uso de la marca " +
        f.brandName +
        ", cuyo titular en la cartera es " +
        f.owner +
        ".\n\nIndicios preliminares: " +
        f.signals.join(" ") +
        "\n\nAntes del envío, verificar titularidad, registro, autorización del vendedor y contenido vigente."
      : "Hallazgo descartado para " +
        f.brandName +
        ". " +
        f.signals.join(" ") +
        " Con la evidencia actual no se propone presentar una denuncia.") +
    "\n\nFuente: " +
    f.url +
    "\nDetección: " +
    formatDate(f.detectedAt) +
    " (Ciudad de México).";
  return (
    <Dialog title="Detalle del hallazgo" onClose={onClose} wide>
      <div className="detail-body">
        <div className="detail-meta">
          <Risk value={f.priority} />
          {f.example && <span className="sample-tag">Ejemplo ficticio</span>}
        </div>
        <h3>{f.title}</h3>
        <div className="detail-meta">
          <Market name={f.marketplace} />
          <span>·</span>
          {f.brandName}
        </div>
        <dl>
          <dt>Clasificación</dt>
          <dd>{f.classification}</dd>
          <dt>Detección · CDMX</dt>
          <dd>{formatDate(f.detectedAt)}</dd>
          <dt>Vendedor</dt>
          <dd>{f.seller || "Sin identificar en el extracto"}</dd>
        </dl>
        <h4>Señales de clasificación</h4>
        <ul className="signals">
          {f.signals.map((s) => (
            <li key={s}>
              <Crosshair size={15} />
              {s}
            </li>
          ))}
        </ul>
        <h4>Evidencia y descripción</h4>
        <blockquote>
          {f.description || "La fuente no devolvió una descripción."}
        </blockquote>
        {f.example ? (
          <small>Enlace ficticio de ejemplo · {f.url}</small>
        ) : (
          <a
            href={f.url}
            target="_blank"
            rel="noreferrer"
            className="source-link"
          >
            Ver publicación original <ExternalLink size={14} />
          </a>
        )}
        <div className="draft-head">
          <h4>Borrador de denuncia</h4>
          <button
            className="secondary small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft);
                setCopied("Copiado");
              } catch {
                setCopied("Selecciona el texto para copiarlo");
              }
            }}
          >
            {copied === "Copiado" ? <Check size={14} /> : <Copy size={14} />}{" "}
            {copied || "Copiar"}
          </button>
        </div>
        <textarea
          className="draft"
          readOnly
          aria-label="Borrador de denuncia copiable"
          value={draft}
        />
      </div>
    </Dialog>
  );
}
function Editor({ brand, onClose, onSave, onDelete, existing }) {
  const [form, set] = useState({ ...brand, sellers: brand.sellers.join(", ") }),
    [error, setError] = useState(""),
    [busy, wait] = useState(false),
    [confirm, setConfirm] = useState(false);
  async function submit(remove) {
    wait(true);
    setError("");
    try {
      if (remove) await onDelete();
      else
        await onSave({
          ...form,
          sellers: form.sellers
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={existing ? "Editar marca" : "Agregar marca"}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(false);
        }}
        className="editor"
      >
        {brand.example && <span className="sample-tag">Marca de ejemplo</span>}
        {[
          ["name", "Nombre de la marca", 100],
          ["owner", "Titular", 160],
          ["classes", "Clases", 100],
          ["sellers", "Vendedores autorizados", 1000],
        ].map(([key, label, limit]) => (
          <label key={key}>
            {label}
            <input
              required={key !== "sellers"}
              maxLength={limit}
              value={form[key]}
              onChange={(e) => set({ ...form, [key]: e.target.value })}
            />
            {key === "sellers" && <small>Separa los nombres con comas.</small>}
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        {confirm && (
          <p>
            ¿Quitar esta marca de la cartera y dejar de mostrar sus hallazgos?
          </p>
        )}
        <div className="form-actions">
          {existing && (
            <button
              type="button"
              className="delete-btn"
              disabled={busy}
              onClick={() => (confirm ? submit(true) : setConfirm(true))}
            >
              <Trash2 size={15} />
              {confirm ? "Confirmar" : "Quitar"}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Panel({ initial }) {
  const [data, setData] = useState(initial),
    [section, setSection] = useState("panel"),
    [mobile, setMobile] = useState(false),
    [brandFilter, setBrandFilter] = useState(""),
    [selected, select] = useState(null),
    [editing, edit] = useState(null),
    [running, run] = useState(false),
    [notice, notify] = useState("");
  useEffect(() => {
    const update = () => {
      const id = location.hash.slice(1);
      setSection(sections.some((s) => s.id === id) ? id : "panel");
      setMobile(false);
    };
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    if (initial.storage === "supabase") return;
    try {
      setData(restorePanel(initial, window.localStorage));
    } catch {
      notify("No se pudo recuperar la copia de este navegador.");
    }
  }, [initial]);

  const active = data.findings.filter((f) => f.priority),
    discarded = data.findings.filter((f) => !f.priority);
  const isDiscard = section === "descartados",
    isPortfolio = section === "cartera";
  const rows = (isDiscard ? discarded : active).filter(
    (f) => !brandFilter || f.brandId === brandFilter,
  );
  const current = sections.find((s) => s.id === section);
  function updatePanel(next, message, portfolioChanged = false) {
    if (next.storage !== "supabase") {
      try {
        next = rememberPanel(next, window.localStorage, portfolioChanged);
      } catch {
        message +=
          " El navegador no pudo guardar los cambios para la próxima visita.";
      }
    }
    setData(next);
    notify(message);
  }

  async function monitor() {
    run(true);
    notify("");
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brands: data.brands,
          knownUrls: data.lastRun ? data.findings.map((item) => item.url) : [],
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      const previous =
        data.lastRun && data.demo === result.ejemplo ? data.findings : [];
      const items = mergeFindings(previous, result.findings);
      const next = {
        brands: result.brands,
        findings: portfolioFindings(result.brands, items),
        lastRun: result.fecha,
        demo: result.ejemplo,
        storage: result.almacenamiento,
      };
      updatePanel(
        next,
        (result.ejemplo ? "Simulación completada" : "Vigilancia completada") +
          " · " +
          result.nuevos +
          " nuevos de " +
          result.total +
          " hallazgos." +
          (result.marcasFallidas
            ? " Búsqueda incompleta. " + result.erroresBusqueda.join("; ")
            : ""),
      );
    } catch (e) {
      notify(e.message || "No se pudo ejecutar la vigilancia.");
    } finally {
      run(false);
    }
  }
  async function save(brands) {
    const res = await fetch("/api/cartera", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brands }),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    const { storage } = await res.json();
    brands = validateBrands(brands);
    updatePanel(
      {
        ...data,
        brands,
        storage,
        findings: portfolioFindings(brands, data.findings),
      },
      "Cartera actualizada.",
      true,
    );
    setBrandFilter("");
  }
  return (
    <div className="shell">
      {mobile && (
        <button
          className="overlay"
          aria-label="Cerrar navegación"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <a className="identity" href="#panel">
          <BrandMark />
          <span>
            Centinela <em>PI</em>
            <small>Vigilancia de marcas</small>
          </span>
        </a>
        <div className="nav-label">Espacio de trabajo</div>
        <nav>
          {sections.map(({ id, name, icon: Icon }) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={section === id ? "page" : undefined}
              onClick={() => setMobile(false)}
            >
              <Icon size={18} />
              {name}
              {id === "cartera" && (
                <span className="nav-count">{data.brands.length}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="side-foot">
          <div className="locale">
            <Globe2 size={17} />
            <div>
              México<small>Ciudad de México · UTC−6</small>
            </div>
          </div>
          <div className="sidebar-brand">
            <span className="brand-monogram" aria-hidden="true">
              ∕∕
            </span>{" "}
            Centinela PI <span>Propuesta</span>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <button
            className="mobile-toggle icon-btn"
            onClick={() => setMobile(true)}
            aria-label="Abrir navegación"
          >
            <Menu size={20} />
          </button>
          <span className="crumb-icon">
            <Layers3 size={16} />
          </span>
          <span className="crumb-parent">Espacio de trabajo</span>
          <ChevronRight size={13} />
          <b>
            {isPortfolio
              ? "Cartera"
              : isDiscard
                ? "Descartados"
                : "Vista general"}
          </b>
          <span className={"mode " + (!data.demo ? "live" : "")}>
            <i />
            {data.demo ? "Modo ejemplo" : "Búsqueda web"}
          </span>
        </header>
        <div className="content">
          <div className="page-title">
            <div>
              <h1>{current.name}</h1>
              <p>
                {isPortfolio
                  ? "Administra las marcas, sus titulares y los vendedores autorizados."
                  : isDiscard
                    ? "Consulta los hallazgos excluidos y las señales que explican cada descarte."
                    : "Revisa hasta 20 resultados por marca, con un máximo de 60 por corrida."}
              </p>
            </div>
            {isPortfolio ? (
              <button
                className="primary"
                disabled={running || data.brands.length >= 10}
                onClick={() =>
                  edit({
                    id: crypto.randomUUID(),
                    name: "",
                    owner: "",
                    classes: "",
                    sellers: [],
                    example: false,
                  })
                }
              >
                <Plus size={17} />
                Agregar marca
              </button>
            ) : (
              <button
                className="primary"
                disabled={running || !data.brands.length}
                onClick={monitor}
              >
                {running ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <ScanLine size={17} />
                )}{" "}
                {running ? "Vigilando…" : "Vigilar ahora"}
              </button>
            )}
          </div>
          {notice && (
            <div className="notice" role="status">
              {notice}
              <button
                className="icon-btn"
                onClick={() => notify("")}
                aria-label="Cerrar aviso"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {["fallback", "memory"].includes(data.storage) && (
            <div className="notice">
              Almacenamiento local temporal. Supabase no está disponible.
            </div>
          )}
          {!isDiscard && !isPortfolio && (
            <>
              <section className="hero">
                <Scanner />
                <div className="hero-content">
                  <div className="hero-kicker">
                    <Radio size={15} />
                    Vigilancia programada
                  </div>
                  <h2>Lunes, miércoles y viernes</h2>
                  <div className="hero-time">
                    <Clock3 size={15} />
                    8:00 a. m.
                    <i />
                    Hora de Ciudad de México
                  </div>
                  <div className="last-run">
                    <History size={13} />
                    <span>Última corrida</span>
                    <b>
                      {data.lastRun
                        ? formatDate(data.lastRun) +
                          (data.demo ? " · ejemplo" : "")
                        : "Sin ejecutar"}
                    </b>
                  </div>
                </div>
              </section>
              <section className="metrics" aria-label="Resumen de vigilancia">
                <Metric
                  name="Accionables"
                  value={active.length}
                  icon={FileSearch}
                  color="sage"
                />
                <Metric
                  name="Prioridad alta"
                  value={active.filter((f) => f.priority === "Alta").length}
                  icon={TriangleAlert}
                  color="rose"
                />
                <Metric
                  name="Marcas vigiladas"
                  value={data.brands.length}
                  icon={BriefcaseBusiness}
                  color="blue"
                />
                <Metric
                  name="Descartados"
                  value={discarded.length}
                  icon={Archive}
                  color="gray"
                />
              </section>
            </>
          )}
          {isPortfolio ? (
            <section className="portfolio">
              {data.brands.map((b, i) => (
                <article className="brand-card" key={b.id}>
                  <div className="brand-top">
                    <span className={"brand-avatar tone" + (i % 3)}>
                      <Fingerprint size={23} />
                    </span>
                    {b.example && <span className="sample-tag">Ejemplo</span>}
                  </div>
                  <h2>{b.name}</h2>
                  <dl>
                    <dt>Titular</dt>
                    <dd>{b.owner}</dd>
                    <dt>Clases</dt>
                    <dd>{b.classes}</dd>
                    <dt>Vendedores autorizados</dt>
                    <dd>{b.sellers.join(", ") || "Ninguno registrado"}</dd>
                  </dl>
                  <button
                    className="secondary"
                    disabled={running}
                    onClick={() => edit(b)}
                  >
                    <Pencil size={14} />
                    Editar marca
                  </button>
                </article>
              ))}
              {!data.brands.length && (
                <p>Agrega una marca para iniciar la vigilancia.</p>
              )}
            </section>
          ) : (
            <section className="results">
              <div className="results-head">
                <div className="results-title">
                  <span className="section-icon">
                    {isDiscard ? <Archive size={19} /> : <Layers3 size={19} />}
                  </span>
                  <h2>
                    {isDiscard
                      ? "Hallazgos descartados"
                      : "Hallazgos accionables"}
                  </h2>
                  <span className="count">{rows.length}</span>
                </div>
                <label className="filter">
                  <ListFilter size={15} />
                  <select
                    aria-label="Filtrar por marca"
                    value={brandFilter}
                    onChange={(e) => setBrandFilter(e.target.value)}
                  >
                    <option value="">Todas las marcas</option>
                    {data.brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
              </div>
              {data.demo && (
                <div className="example-note">
                  <FlaskConical size={15} />
                  <span>
                    <b>Datos de ejemplo.</b> Configura TAVILY_API_KEY para
                    buscar publicaciones reales.
                  </span>
                </div>
              )}
              <div className="table">
                <div className="table-head row-grid">
                  <span>Publicación</span>
                  <span>Marketplace</span>
                  <span>{isDiscard ? "Estado" : "Prioridad ↓"}</span>
                  <span />
                </div>
                {rows.map((f) => (
                  <button
                    key={f.url}
                    className="finding row-grid"
                    onClick={() => select(f)}
                  >
                    <span className="listing">
                      <strong>{f.title}</strong>
                      <span>
                        <Tag size={12} />
                        {f.brandName}
                        <i /> {f.classification}
                      </span>
                    </span>
                    <Market name={f.marketplace} />
                    <Risk value={f.priority} />
                    <ChevronRight className="row-arrow" size={16} />
                  </button>
                ))}
                {!rows.length && (
                  <div className="empty">
                    <FileSearch size={26} />
                    <h3>
                      Sin hallazgos {isDiscard ? "descartados" : "accionables"}
                    </h3>
                    <p>
                      {brandFilter
                        ? "Prueba con otra marca de la cartera."
                        : "Los resultados de las corridas aparecerán aquí."}
                    </p>
                  </div>
                )}
              </div>
              {!isDiscard && (
                <a href="#descartados" className="discard-link">
                  <Archive size={15} />
                  Ver descartados <span>{discarded.length}</span>
                  <ArrowRight size={14} />
                </a>
              )}
            </section>
          )}
          <footer>
            <ShieldCheck size={15} />
            <span>La decisión final siempre es humana.</span>
            <span>Centinela PI</span>
          </footer>
        </div>
      </main>
      {selected && <Detail item={selected} onClose={() => select(null)} />}
      {editing && (
        <Editor
          brand={editing}
          existing={data.brands.some((b) => b.id === editing.id)}
          onClose={() => edit(null)}
          onDelete={() => save(data.brands.filter((b) => b.id !== editing.id))}
          onSave={(b) =>
            save(
              data.brands.some((x) => x.id === b.id)
                ? data.brands.map((x) => (x.id === b.id ? b : x))
                : [...data.brands, b],
            )
          }
        />
      )}
    </div>
  );
}
