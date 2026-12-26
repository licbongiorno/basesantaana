// ==========================================
// Service worker: permite instalar la guía como app y abrirla sin señal.
//
// - Páginas y archivos propios: primero la red (siempre lo último publicado)
//   y, si no hay conexión, la última copia guardada.
// - Firebase y tipografías (direcciones con versión fija): primero la copia.
// - Los datos de Firestore NO pasan por acá: la lista sin conexión la guarda
//   app.js aparte.
// Al publicar cambios grandes de este archivo, subir VERSION.
// ==========================================
const VERSION = 'v3';
const CACHE = `santa-ana-guia-${VERSION}`;

const ESENCIALES = [
    '/', '/buscar.js',
    '/app.js', '/rubros.js', '/ficha.js', '/reportar.js', '/recomendar.js', '/appcheck.js', '/pagina.js',
    '/style.css', '/manifest.webmanifest', '/info-util', '/info-util.js',
    '/img/logo-texto.png', '/img/icon-192.png', '/favicon.ico',
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ESENCIALES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((claves) => Promise.all(claves.filter((k) => k.startsWith('santa-ana-guia-') && k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

const CON_VERSION = /^https:\/\/(www\.gstatic\.com\/firebasejs\/\d|fonts\.gstatic\.com\/|fonts\.googleapis\.com\/css2|cdn\.jsdelivr\.net\/npm\/[^/]+@\d)/;

async function primeroLaRed(pedido) {
    const cache = await caches.open(CACHE);
    try {
        const respuesta = await fetch(pedido);
        if (respuesta.ok) cache.put(pedido, respuesta.clone());
        return respuesta;
    } catch (error) {
        const guardada = await cache.match(pedido, { ignoreSearch: pedido.mode === 'navigate' });
        if (guardada) return guardada;
        // Sin señal y sin copia de esa página: se abre la portada guardada
        if (pedido.mode === 'navigate') {
            const portada = await cache.match('/');
            if (portada) return portada;
        }
        throw error;
    }
}

async function primeroLaCopia(pedido) {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(pedido);
    if (guardada) return guardada;
    const respuesta = await fetch(pedido);
    if (respuesta.ok || respuesta.type === 'opaque') cache.put(pedido, respuesta.clone());
    return respuesta;
}

self.addEventListener('fetch', (e) => {
    const pedido = e.request;
    if (pedido.method !== 'GET') return;
    const url = new URL(pedido.url);

    if (url.origin === self.location.origin) {
        // Las estadísticas de Vercel van siempre directo
        if (url.pathname.startsWith('/_vercel/')) return;
        // Las fotos no cambian nunca (cada una tiene nombre propio)
        if (url.pathname.startsWith('/foto/')) { e.respondWith(primeroLaCopia(pedido)); return; }
        e.respondWith(primeroLaRed(pedido));
        return;
    }
    if (CON_VERSION.test(pedido.url)) e.respondWith(primeroLaCopia(pedido));
});
