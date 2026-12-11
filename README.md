# Centinela PI

Aplicación de vigilancia de marcas construida en Next.js para un hackathon legal en México. Un titular puede tardar días en descubrir una publicación que usa su marca. Centinela PI consulta marketplaces, prioriza indicios y reúne el extracto, el enlace y un borrador para que una persona revise el caso antes de actuar.

## Ejecutar en local

Usa Node.js 24 y pnpm 11.25.0. Con una instalación estándar de Node que incluya npm, puedes instalar el gestor con `npm install --global pnpm@11.25.0`. Desde la raíz del repositorio ejecuta:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Abre [el panel local](http://localhost:3000). Con las variables vacías verás cinco marcas en la cartera de demostración (Carolina Herrera, Nike, Lululemon, Chanel y Pineda Covalin), con titular de ejemplo y publicaciones ficticias. El botón **Vigilar ahora** simula una corrida en este modo. La primera ejecución registra los ejemplos y repetirla devuelve cero enlaces nuevos. Reinicia el servidor después de cambiar las variables.

```sh
pnpm test
pnpm build
pnpm start
```

Para reproducir el caso de producción, ejecuta `pnpm build`, `pnpm exec playwright install chromium` y `pnpm test:e2e`. También puedes usar una instalación existente de Chrome con `CHROME_CHANNEL=chrome pnpm test:e2e`. La prueba utiliza respuestas simuladas de Tavily y dos instancias locales de Next.js con almacenamiento independiente.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `TAVILY_API_KEY` | Habilita la búsqueda web desde el servidor. Si falta, la interfaz identifica los datos como ejemplos. |
| `CRON_SECRET` | Secreto aleatorio de al menos 16 caracteres para la ejecución programada. Si falta o el encabezado no coincide, la ruta responde 401. |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase para activar almacenamiento compartido con la siguiente variable. |
| `SUPABASE_SERVICE_ROLE_KEY` | Credencial de servicio de Supabase, utilizada únicamente en el servidor. |

Configura los secretos en `.env.local` para desarrollo y en **Settings → Environment Variables** en Vercel. Git ignora los archivos de entorno locales. El repositorio solo incluye una plantilla vacía.

## GitHub y Vercel

Importa el repositorio de GitHub en Vercel, selecciona el preset **Next.js**, deja la raíz en `.` y usa las opciones de instalación y build del proyecto. Configura las variables del entorno Production antes del despliegue. La cartera es compartida y editable por cualquier visitante del prototipo. Usa datos de demostración en la instancia pública. Con Tavily activo, las corridas manuales consumen créditos de la cuenta configurada.

**Lunes, miércoles y viernes a las 8:00 a. m., hora de Ciudad de México.** En producción, Vercel invoca `GET /api/cron/vigilar` con el horario UTC `0 14 * * 1,3,5` de `vercel.json` y el encabezado `Authorization: Bearer <CRON_SECRET>`. En el plan Hobby, la invocación puede ocurrir dentro de la hora programada. En local, el horario se muestra como referencia y puedes invocar la ruta manualmente. [Cron en Vercel](https://vercel.com/docs/cron-jobs/manage-cron-jobs) · [Precisión por plan](https://vercel.com/docs/cron-jobs/usage-and-pricing)

El botón envía la cartera del panel a `POST /api/search` y recibe los hallazgos y la fecha en la misma respuesta. Con Supabase disponible, el servidor consulta la cartera compartida. Ambas rutas ejecutan el mismo servicio y devuelven nuevos, total, accionables, descartados, marcas con error, fecha, modo de ejemplo y almacenamiento. Los enlaces repetidos conservan su primera fecha de detección. El histórico puede superar 60 enlaces al acumular varias corridas.

## Cartera, evidencia y reglas

Desde **Cartera de marcas** puedes agregar, editar y quitar marcas, clases, titulares y vendedores autorizados. Al abrir un hallazgo puedes consultar las señales, la fuente, el texto recuperado y el borrador copiable. La fecha de detección corresponde a la primera observación. La evidencia textual se actualiza si vuelve a aparecer el enlace.

- Solo se cuentan fichas de producto con un título identificable. Las páginas de búsqueda, de tienda y los títulos genéricos como “Amazon.com.mx” se excluyen también al leer el historial.
- Se compara la marca como palabras completas en el título y el extracto, ignorando acentos y mayúsculas. La ausencia de la marca o un vendedor identificado que coincide con la lista autorizada llevan el caso a **Descartados**.
- Los hallazgos con señales de obra editorial sobre la marca pasan a **No infracción** cuando su cartera carece de las clases 16 y 41. El detalle muestra la señal editorial que motivó el descarte.
- Un título con “segunda mano”, “pre-loved” o “usado” pasa a **Uso descriptivo legítimo** cuando el texto solo describe la marca y carece de términos de imitación.
- “Réplica”, “copia”, “imitación” y “clon” activan **Posible falsificación**. “Inspirado”, “dupe” o “tipo” seguido de la marca indican **Uso confuso**. Las demás coincidencias exactas activan **Uso idéntico**.
- El puntaje parte de 2 si la marca aparece en el título y de 1 si solo aparece en el extracto. Suma 4 por una señal de copia o semejanza en el título o el extracto, 1 por vendedor identificado fuera de la lista y 2 si el texto compara “antes $…” y “ahora $…” con una rebaja de al menos 70 %. Un precio aislado carece de referencia para esta regla.
- La prioridad alta requiere una señal de copia o semejanza. En su ausencia el puntaje se limita a 4: prioridad media con 3 o 4 y baja con 1 o 2. Los indicios orientan la revisión humana. El borrador se copia para revisión y el envío queda en manos del titular.

## Persistencia

Sin Supabase, el panel conserva la cartera, la última corrida y los hallazgos en el almacenamiento local del navegador. Al repetir la búsqueda, une los resultados por enlace y conserva la primera detección. Las corridas simuladas y reales tienen historiales separados. Borrar los datos del sitio elimina la copia del navegador.

El servidor también guarda la cartera, los hallazgos y las últimas corridas en `.centinela/estado.json` (ignorado por Git). En Vercel emplea el directorio temporal de la instancia. Este espacio puede perderse o diferir entre invocaciones, por lo que el cron necesita Supabase para compartir de forma duradera la cartera editada y el historial entre instancias.

Para compartir el estado de forma duradera, ejecuta [el esquema SQL](supabase/schema.sql) en el editor SQL de Supabase y configura ambas variables. La función de escritura bloquea la fila durante la actualización para que dos corridas simultáneas no cuenten dos veces un enlace. Solo el servicio del servidor tiene acceso a los datos. Ante una falla, la app usa almacenamiento local y puede mostrar la cartera de ejemplo. Los cambios locales hechos durante la falla permanecen en esa instancia y no se sincronizan automáticamente al recuperar la conexión.

## Alcance de la búsqueda

Por cada marca, el servidor envía cinco consultas a Tavily con `search_depth: basic`. Busca primero la marca, la marca con «clon» y la marca con «réplica» en Mercado Libre México. Después busca la marca y la marca con «clon» en Amazon México. Solicita hasta **20 resultados por marca**, con un **máximo de 60 por corrida**. Reparte el cupo entre las marcas y después entre las cinco consultas de cada marca. Restringe las fuentes a `mercadolibre.com.mx` y `amazon.com.mx`. Reserva cupo para cada consulta y da preferencia a «clon» y «réplica» al repartir lugares sobrantes y seleccionar resultados. Valida el dominio, quita parámetros de seguimiento y deduplica por enlace antes de clasificar. Una falla parcial se muestra en el resumen. Si fallan todas las consultas, se conserva la última corrida completada. [Referencia de Tavily Search](https://docs.tavily.com/documentation/api-reference/endpoint/search)

La cobertura depende del índice web. Pueden faltar publicaciones recientes o recuperarse extractos desactualizados. El vendedor y el precio pueden estar ausentes. El extracto tampoco acredita autenticidad, titularidad ni una infracción jurídica. Antes de usar el borrador hay que abrir la publicación y verificar la evidencia y el alcance del registro.

## Siguiente integración oficial

- **Mercado Libre Brand Protection Program.** Tras la adhesión del titular o de su representante, vincular la publicación al identificador oficial, consultar los motivos disponibles y preparar el expediente para su validación humana. [Documentación para miembros del programa](https://developers.mercadolibre.com.mx/es_mx/miembros-del-programa)
- **Amazon Brand Registry.** Para una marca inscrita, asociar el ASIN y el expediente revisado al flujo oficial de reporte de infracciones del titular o agente autorizado. [Amazon Brand Registry México](https://vender.amazon.com.mx/brand-registry)
Centinela PI clasifica cada hallazgo antes de proponer una denuncia, porque falsificación, uso no autorizado de marca, infracción de derecho de autor, un dupe sin uso del signo y un problema de distribución no se denuncian por la misma vía. Una mala clasificación es una causa frecuente de rechazo en Amazon y Mercado Libre, y las denuncias inexactas pueden costar el acceso a las herramientas de denuncia. Por eso la herramienta separa accionables de descartados, muestra las señales de cada clasificación y deja la decisión final en manos humanas. El siguiente paso de integración es conectar la cartera con Mercado Libre Brand Protection Program y Amazon Brand Registry, con registro vigente ante el IMPI, evidencia por publicación y seguimiento de los plazos de contranotificación.
