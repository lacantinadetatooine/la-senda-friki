// Solo para la navegación pública. Sin caché de páginas, API, sesiones ni fotos.
const inicio = new URL(self.registration.scope);
const publicas = new Set(["", "index.html", "evento.html"].map(ruta => new URL(ruta, inicio).href));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (!publicas.has(url.origin + url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="es"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Sin conexión · La Senda Friki</title>
    <style>body{background:#071426;color:white;font:18px/1.5 system-ui;margin:18vh auto;padding:24px;max-width:28rem}a{color:#70bdff}</style>
    <h1>La Senda Friki</h1><p>Necesitas conexión para consultar la agenda. Comprueba tu red y vuelve a intentarlo.</p>
    <a href="">Reintentar</a></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  )));
});
