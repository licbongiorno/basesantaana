// ==========================================
// MAPAS (OpenStreetMap + Leaflet, gratis y sin clave)
// - selectorUbicacion(): en el formulario, para marcar dónde está el local.
// - mapaDirectorio(): la vista "Mapa" de la guía.
// - buscarDireccion(): convierte "Av. San Martín 123" en coordenadas.
// Leaflet se baja recién cuando se abre un mapa, fijado a una versión exacta
// y verificado con su huella (si el archivo del CDN cambiara, no se ejecuta).
// ==========================================

const LEAFLET_JS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_JS_SRI = 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH';
const LEAFLET_CSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_CSS_SRI = 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H';

// Centro de Villa Parque Santa Ana (OpenStreetMap)
export const CENTRO = { lat: -31.5925, lng: -64.3471 };

let leaflet = null;
export function cargarLeaflet() {
    leaflet ??= new Promise((resolver, rechazar) => {
        if (window.L) return resolver(window.L);
        const css = document.createElement('link');
        Object.assign(css, { rel: 'stylesheet', href: LEAFLET_CSS, integrity: LEAFLET_CSS_SRI, crossOrigin: 'anonymous' });
        document.head.appendChild(css);
        const s = document.createElement('script');
        Object.assign(s, { src: LEAFLET_JS, integrity: LEAFLET_JS_SRI, crossOrigin: 'anonymous' });
        s.onload = () => resolver(window.L);
        s.onerror = () => { leaflet = null; rechazar(new Error('No se pudo cargar el mapa')); };
        document.head.appendChild(s);
    });
    return leaflet;
}

function mapaBase(L, contenedor, centro, zoom) {
    const mapa = L.map(contenedor, { scrollWheelZoom: false, tap: true }).setView([centro.lat, centro.lng], zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa);
    return mapa;
}

// Marcador sin imágenes externas (un emoji en un círculo)
const icono = (L, texto = '📍', clase = '') => L.divIcon({
    className: `mapa-pin ${clase}`, html: `<span>${texto}</span>`, iconSize: [36, 36], iconAnchor: [18, 34], popupAnchor: [0, -30],
});

/**
 * Mapa con un marcador que se puede arrastrar o mover tocando el mapa.
 * Devuelve { poner(lat, lng), quitar(), centrar() } para los botones del formulario.
 */
export async function selectorUbicacion(contenedor, inicial, alCambiar) {
    const L = await cargarLeaflet();
    const hay = inicial && typeof inicial.lat === 'number';
    const mapa = mapaBase(L, contenedor, hay ? inicial : CENTRO, hay ? 17 : 14);
    let marcador = null;
    const avisar = () => { const p = marcador && marcador.getLatLng(); alCambiar(p ? { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) } : null); };
    const poner = (lat, lng, mover = true) => {
        if (!marcador) {
            marcador = L.marker([lat, lng], { draggable: true, icon: icono(L) }).addTo(mapa);
            marcador.on('dragend', avisar);
        } else marcador.setLatLng([lat, lng]);
        if (mover) mapa.setView([lat, lng], Math.max(mapa.getZoom(), 17));
        avisar();
    };
    if (hay) poner(inicial.lat, inicial.lng, false);
    mapa.on('click', (e) => poner(e.latlng.lat, e.latlng.lng, false));
    // Si el contenedor estaba oculto al crearse, el mapa necesita recalcular su tamaño
    setTimeout(() => mapa.invalidateSize(), 200);
    return {
        poner,
        quitar: () => { if (marcador) { mapa.removeLayer(marcador); marcador = null; } avisar(); },
        refrescar: () => mapa.invalidateSize(),
    };
}

/**
 * Busca una dirección en OpenStreetMap, priorizando la zona de Santa Ana.
 * Devuelve [{ lat, lng, nombre }] (puede venir vacío).
 */
export async function buscarDireccion(texto) {
    const q = `${texto}, Córdoba, Argentina`;
    const caja = [CENTRO.lng - 0.25, CENTRO.lat + 0.2, CENTRO.lng + 0.25, CENTRO.lat - 0.2].join(',');
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=ar&viewbox=${caja}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
    if (!res.ok) throw new Error('Búsqueda no disponible');
    return (await res.json()).map(r => ({ lat: +r.lat, lng: +r.lon, nombre: r.display_name }));
}

/**
 * Vista "Mapa" de la guía: un marcador por ficha con ubicación.
 * perfiles: [{ id, nombre, categoria, lat, lng, icono }]; alAbrir(id) abre la ficha.
 */
export async function mapaDirectorio(contenedor, perfiles, alAbrir) {
    const L = await cargarLeaflet();
    const mapa = mapaBase(L, contenedor, CENTRO, 14);
    const grupo = L.featureGroup().addTo(mapa);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    perfiles.forEach(p => {
        const m = L.marker([p.lat, p.lng], { icon: icono(L, p.icono || '📍', 'mapa-pin--ficha'), title: p.nombre });
        m.bindPopup(`<strong>${esc(p.nombre)}</strong><br><span>${esc(p.categoria)}</span><br><button type="button" class="mapa-ver" data-id="${esc(p.id)}">Ver ficha</button>`);
        m.addTo(grupo);
    });
    if (perfiles.length) mapa.fitBounds(grupo.getBounds().pad(0.25), { maxZoom: 16 });
    contenedor.addEventListener('click', (e) => {
        const b = e.target.closest('.mapa-ver');
        if (b) alAbrir(b.dataset.id);
    });
    setTimeout(() => mapa.invalidateSize(), 200);
    return {
        refrescar: () => mapa.invalidateSize(),
        actualizar: (lista) => {
            grupo.clearLayers();
            lista.forEach(p => {
                const m = L.marker([p.lat, p.lng], { icon: icono(L, p.icono || '📍', 'mapa-pin--ficha'), title: p.nombre });
                m.bindPopup(`<strong>${esc(p.nombre)}</strong><br><span>${esc(p.categoria)}</span><br><button type="button" class="mapa-ver" data-id="${esc(p.id)}">Ver ficha</button>`);
                m.addTo(grupo);
            });
        },
    };
}
