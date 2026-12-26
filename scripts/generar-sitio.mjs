// ==========================================
// Genera el sitio publicado en dist/:
//   - copia la guía (index.html, app.js, estilos, imágenes…)
//   - crea una página por rubro      → /rubro/<rubro>
//   - crea una página por profesional → /profesional/<nombre>-<id>
//   - arma sitemap.xml, 404.html y los enlaces por rubro de la portada
// Lo ejecuta Vercel en cada publicación (ver vercel.json). Si no puede leer
// los datos, falla a propósito: Vercel mantiene la versión anterior.
//
// Uso local:  node scripts/generar-sitio.mjs
// ==========================================
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUBROS, rubroCanonico, rubroSugerido, slugify, urlRubro, urlProfesional, enlaceInvitacion } from '../rubros.js';
import { paginaSobre, paginaSumate, paginaPreguntas, paginaPrivacidad, navInstitucional } from './paginas-institucionales.mjs';
import { ZONAS, urlZona, conexiones } from '../ficha.js';
import { paginaInforme } from './informe.mjs';
import { htmlInfoUtil } from '../info-util.js';
import { htmlFichaExtra, htmlRedFicha, beneficioDe, textoConFormato, estaOculto, logoDe, fotosDe, leerHorarios, tieneUbicacion, enlaceWeb, DIAS } from '../ficha.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const SITIO = 'https://basesantaana.vercel.app';
const PROYECTO = 'directorio-santa-ana';
const API_KEY = 'AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ'; // clave web pública (la misma de app.js)
const LUGAR = 'Villa Parque Santa Ana';

const ARCHIVOS = ['index.html', 'app.js', 'buscar.js', 'rubros.js', 'ficha.js', 'formulario-ficha.js', 'mapa.js', 'mensaje.js', 'agenda.js', 'red.html', 'red.js', 'reportar.js', 'recomendar.js', 'qr.js', 'appcheck.js', 'sw.js', 'admin.html', 'admin.js', 'pagina.js', 'style.css', 'estadisticas.html', 'estadisticas.js', 'info-util.js',
    'favicon.ico', 'og-image.jpg', 'manifest.webmanifest', 'robots.txt', 'logo-villa-parque-santa-ana-mobile.png'];
const CARPETAS = ['img'];

// ---------- Datos ----------
function valor(v) {
    if (!v) return undefined;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('timestampValue' in v) return new Date(v.timestampValue);
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor);
    if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, valor(x)]));
    return undefined;
}

async function leerServicios() {
    const docs = [];
    let token = '';
    do {
        const url = `https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents/servicios`
            + `?pageSize=300&key=${API_KEY}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Firestore respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
        const json = await res.json();
        for (const d of json.documents || []) {
            const campos = Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, valor(v)]));
            docs.push({ ...campos, id: d.name.split('/').pop(), creado: new Date(d.createTime), actualizado: campos.ultimaActualizacion || new Date(d.updateTime) });
        }
        token = json.nextPageToken || '';
    } while (token);
    return docs
        .filter(d => d.nombre && d.whatsapp && !estaOculto(d))
        .map(d => ({ ...d, rubro: rubroCanonico(d.categoria) }));
}

// Colecciones públicas secundarias (agenda, info útil). Si no se pueden leer
// (por ejemplo, reglas todavía sin publicar), se sigue sin ellas.
async function leerColeccion(nombre) {
    try {
        const res = await fetch(`https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents/${nombre}?pageSize=300&key=${API_KEY}`);
        if (!res.ok) { console.warn(`Aviso: no se pudo leer "${nombre}" (${res.status}); se publica sin esos datos.`); return []; }
        const json = await res.json();
        return (json.documents || []).map(d => ({ ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, valor(v)])), id: d.name.split('/').pop() }));
    } catch (e) {
        console.warn(`Aviso: no se pudo leer "${nombre}": ${e.message}`);
        return [];
    }
}

function paginaInfoUtil(entradas) {
    return {
        ruta: '/info-util',
        titulo: `Info útil de ${LUGAR}: teléfonos y servicios | Santa Ana Guía`,
        descripcion: `Teléfonos de emergencia, salud, farmacias, Municipalidad y servicios públicos de ${LUGAR}, Córdoba, en un solo lugar.`,
        cuerpo: `
        <article class="texto-largo info-util">
            <h1 class="pagina-titulo">Info útil del barrio</h1>
            <p class="pagina-intro">Teléfonos y datos de ${LUGAR} en un solo lugar. Tocá un número para llamar.</p>
            <div id="info-util-lista">${htmlInfoUtil(entradas, esc)}
            </div>
            <p class="info-util__nota">Los números de emergencia son nacionales y de la provincia de Córdoba, gratuitos y atienden las 24 horas. ¿Falta un dato o alguno cambió? <a href="https://wa.me/5493516575261?text=${encodeURIComponent('Hola, quiero sumar o corregir un dato en Info útil del barrio de Santa Ana Guía')}" target="_blank" rel="noopener noreferrer">Avisanos por WhatsApp</a>.</p>
        </article>
        <script type="module" src="/info-util.js"></script>`,
        datos: [],
    };
}

// ---------- Utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
const recortar = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const mesAnio = (f) => f instanceof Date && !isNaN(f) ? f.toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'America/Argentina/Cordoba' }) : '';

function numeroWhatsapp(numero) {
    let d = String(numero || '').replace(/\D/g, '');
    if (!d.startsWith('549') && !d.startsWith('54')) d = '549' + d;
    return d;
}
const enlaceWhatsapp = (p) => `https://wa.me/${numeroWhatsapp(p.whatsapp)}?text=${encodeURIComponent(`Hola ${p.nombre}, vi tu anuncio de ${p.rubro} en Santa Ana Guía. Quería hacerte una consulta...`)}`;

// Mismo criterio que formatearEnlace() de app.js, pero solo devuelve https
function enlaceRed(texto, red) {
    let t = String(texto || '').trim();
    if (!t) return '';
    const dominio = red === 'instagram' ? 'instagram.com' : 'facebook.com';
    let url;
    if (/^https?:\/\//i.test(t)) url = t;
    else if (t.toLowerCase().includes(dominio)) url = 'https://' + t.replace(/^\/+/, '');
    else url = `https://www.${dominio}/${encodeURIComponent(t.replace(/^@/, '').replace(/\s+/g, ''))}`;
    try { const u = new URL(url); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch { return ''; }
}

// ---------- Plantillas ----------
function pagina({ titulo, descripcion, ruta, cuerpo, datos = [], tipoOg = 'website', idProfesional = '', indexar = true, imagen = '' }) {
    const url = SITIO + ruta;
    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(titulo)}</title>
    <meta name="description" content="${esc(descripcion)}">
    ${indexar ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex">'}
    <meta property="og:type" content="${tipoOg}">
    <meta property="og:site_name" content="Santa Ana Guía">
    <meta property="og:locale" content="es_AR">
    <meta property="og:title" content="${esc(titulo)}">
    <meta property="og:description" content="${esc(descripcion)}">
    <meta property="og:url" content="${esc(url)}">
    ${imagen ? `<meta property="og:image" content="${esc(imagen)}">` : `<meta property="og:image" content="${SITIO}/og-image.jpg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">`}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="theme-color" content="#0277bd">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" href="/img/favicon-32.png" type="image/png" sizes="32x32">
    <link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="stylesheet" href="/style.css">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
    ${datos.map(jsonLd).join('\n    ')}
</head>
<body class="pagina-estatica"${idProfesional ? ` data-id="${esc(idProfesional)}"` : ''}>
    <header class="pagina-header">
        <a class="pagina-marca" href="/">Santa Ana Guía</a>
        <a class="pagina-buscar" href="/">🔍 Buscar en la guía</a>
    </header>
    <main class="pagina-contenido">
${cuerpo}
    </main>
    <footer class="footer">
        ${navInstitucional(ruta)}
        <p><a href="/">Santa Ana Guía</a> · Directorio de servicios de ${LUGAR}, Córdoba</p>
    </footer>
    <script defer src="/_vercel/insights/script.js"></script>
    <script type="module" src="/pagina.js"></script>
</body>
</html>
`;
}

function migas(items) {
    const html = `        <nav class="migas" aria-label="Ruta de navegación"><ol>${items.map((it, i) =>
        i === items.length - 1 ? `<li aria-current="page">${esc(it.nombre)}</li>` : `<li><a href="${esc(it.ruta)}">${esc(it.nombre)}</a></li>`).join('')}</ol></nav>`;
    const datos = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.nombre, item: SITIO + it.ruta })),
    };
    return { html, datos };
}

const selloVerificado = (p) => p.verificado === true ? '<span class="sello-verificado" role="img" aria-label="Perfil verificado" title="Perfil verificado">✔</span>' : '';

const recomendaciones = (p) => Math.max(0, Number(p.recomendaciones) || 0);
const selloRecomendaciones = (p) => {
    const n = recomendaciones(p);
    return n > 0 ? `<span class="sello-recomendaciones" title="${n === 1 ? '1 vecino lo recomienda' : `${n} vecinos lo recomiendan`}">👍 ${n}</span>` : '';
};

function tarjeta(p) {
    return `            <article class="tarjeta-servicio ${p.destacado === true ? 'tarjeta-destacada' : ''}">
                <div class="tarjeta-cabecera">${logoDe(p) ? `<img class="tarjeta-logo" src="${esc(logoDe(p))}" alt="" width="48" height="48" loading="lazy" decoding="async">` : ''}<div class="categoria-tag">${esc(p.rubro)}</div></div>
                <h2 class="titulo-con-margen"><a class="tarjeta-enlace" href="${esc(urlProfesional(p.id, p.nombre))}">${esc(p.nombre)}</a>${selloVerificado(p)}</h2>
                ${p.horarios ? `<p class="ficha-abierto ficha-abierto--tarjeta" data-horarios="${esc(p.horarios)}" hidden></p>` : ''}
                <p class="descripcion">${esc(recortar(String(p.descripcion || '').replace(/\*\*/g, ''), 220))}</p>
                <div class="info-extra"><span>📍 ${esc(p.direccion || p.ubicacion || 'Consultar')}</span>${p.horario ? `<span>🕒 ${esc(p.horario)}</span>` : ''}${p.delivery === true ? '<span>🛵 Delivery</span>' : ''}${beneficioDe(p) ? '<span class="tarjeta-beneficio">🎁 Beneficio</span>' : ''}${selloRecomendaciones(p)}</div>
                <div class="tarjeta-acciones">
                    <a class="btn-whatsapp rounded-button btn-contacto" href="${esc(enlaceWhatsapp(p))}" target="_blank" rel="noopener noreferrer" data-wa-id="${esc(p.id)}">💬 WhatsApp</a>
                    <a class="rounded-button" href="${esc(urlProfesional(p.id, p.nombre))}">Ver perfil</a>
                </div>
            </article>`;
}

// Horarios en el formato de Google: [{ dayOfWeek: 'Monday', opens: '09:00', closes: '13:00' }]
const DIAS_EN = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' };
function horariosGoogle(texto) {
    return Object.entries(leerHorarios(texto)).flatMap(([d, franjas]) => franjas.map(f => {
        const [opens, closes] = f.split('-');
        return { '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${DIAS_EN[d]}`, opens, closes };
    }));
}

function negocio(p) {
    const redes = [enlaceRed(p.instagram, 'instagram'), enlaceRed(p.facebook, 'facebook'), enlaceWeb(p.web)].filter(Boolean);
    const imagenes = [logoDe(p), ...fotosDe(p)].filter(Boolean).map(u => SITIO + u);
    const horarios = horariosGoogle(p.horarios);
    return {
        '@context': 'https://schema.org', '@type': 'LocalBusiness',
        name: p.nombre, description: recortar(String(p.descripcion || '').replace(/\*\*/g, ''), 300),
        url: SITIO + urlProfesional(p.id, p.nombre),
        telephone: '+' + numeroWhatsapp(p.whatsapp),
        image: imagenes.length ? imagenes : `${SITIO}/og-image.jpg`,
        address: { '@type': 'PostalAddress', ...(p.direccion ? { streetAddress: p.direccion } : {}), addressLocality: LUGAR, addressRegion: 'Córdoba', addressCountry: 'AR' },
        ...(tieneUbicacion(p) ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } } : {}),
        ...(horarios.length ? { openingHoursSpecification: horarios } : {}),
        areaServed: p.zona || LUGAR,
        ...(redes.length ? { sameAs: redes } : {}),
    };
}

function paginaRubro(rubro, perfiles, conteo) {
    const ruta = urlRubro(rubro);
    const ordenados = [...perfiles].sort((a, b) =>
        (b.destacado === true) - (a.destacado === true) || (b.verificado === true) - (a.verificado === true)
        || recomendaciones(b) - recomendaciones(a) || a.nombre.localeCompare(b.nombre, 'es'));
    const m = migas([{ nombre: 'Inicio', ruta: '/' }, { nombre: rubro, ruta }]);
    const otros = RUBROS.filter(r => r !== rubro && conteo[r]);
    const n = perfiles.length;
    const cuerpo = `${m.html}
        <h1 class="pagina-titulo">${esc(rubro)} en ${LUGAR}</h1>
        <p class="pagina-intro">${n === 1 ? '1 profesional' : `${n} profesionales`} de ${esc(rubro.toLowerCase())} en ${LUGAR}, Córdoba. Contacto directo por WhatsApp, sin intermediarios.</p>
        <div class="grid-servicios">
${ordenados.map(tarjeta).join('\n')}
        </div>
        <section class="pagina-cta">
            <h2>¿Trabajás en ${esc(rubro.toLowerCase())}?</h2>
            <p>Publicá tu servicio gratis en 2 minutos y que los vecinos te encuentren.</p>
            <a class="rounded-button btn-cta-publicar" href="/?publicar=1">Publicar mi servicio gratis</a>
            <p class="pagina-cta__invitar">¿Conocés a alguien de ${esc(rubro.toLowerCase())}? <a href="${esc(enlaceInvitacion(rubro, { yaHay: true }))}" target="_blank" rel="noopener noreferrer">💬 Invitalo por WhatsApp</a></p>
        </section>
        ${otros.length ? `<nav class="pagina-rubros" aria-label="Otros rubros"><h2>Otros rubros</h2><ul>${otros.map(r => `<li><a href="${esc(urlRubro(r))}">${esc(r)} <span>(${conteo[r]})</span></a></li>`).join('')}</ul></nav>` : ''}`;
    return pagina({
        titulo: `${rubro} en ${LUGAR} | Santa Ana Guía`,
        descripcion: `${n === 1 ? 'Un profesional' : `${n} profesionales`} de ${rubro} en ${LUGAR}, Córdoba: ${recortar(ordenados.map(p => p.nombre).join(', '), 110)}. Contacto directo por WhatsApp.`,
        ruta, cuerpo,
        datos: [m.datos, {
            '@context': 'https://schema.org', '@type': 'ItemList', name: `${rubro} en ${LUGAR}`,
            itemListElement: ordenados.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITIO + urlProfesional(p.id, p.nombre), name: p.nombre })),
        }],
    });
}

function paginaProfesional(p, delMismoRubro, todos) {
    const ruta = urlProfesional(p.id, p.nombre);
    const m = migas([{ nombre: 'Inicio', ruta: '/' }, { nombre: p.rubro, ruta: urlRubro(p.rubro) }, { nombre: p.nombre, ruta }]);
    const badges = [
        p.verificado === true && '<span class="badge badge-verificado">✔ VERIFICADO</span>',
        p.destacado === true && '<span class="badge badge-destacado">DESTACADO</span>',
        p.urgencias === true && '<span class="badge badge-red">URGENCIAS 24H</span>',
        p.presupuesto === true && '<span class="badge badge-blue">PRESUPUESTO SIN CARGO</span>',
    ].filter(Boolean).join('');
    const ig = enlaceRed(p.instagram, 'instagram'), fb = enlaceRed(p.facebook, 'facebook');
    const actualizado = mesAnio(p.ultimaActualizacion);
    const otros = delMismoRubro.filter(o => o.id !== p.id).slice(0, 6);
    const cuerpo = `${m.html}
        <article class="perfil">
            <div class="perfil-cabecera${logoDe(p) ? ' perfil-cabecera--logo' : ''}">
                ${logoDe(p) ? `<img class="ficha-logo" src="${esc(logoDe(p))}" alt="Logo de ${esc(p.nombre)}" width="88" height="88">` : ''}
                <div>
                    <a class="categoria-tag" href="${esc(urlRubro(p.rubro))}">${esc(p.rubro)}</a>
                    <h1 class="pagina-titulo">${esc(p.nombre)}${selloVerificado(p)}</h1>
                    ${p.horarios ? `<p class="ficha-abierto" data-horarios="${esc(p.horarios)}" hidden></p>` : ''}
                </div>
            </div>
            ${badges ? `<div class="badges-container">${badges}</div>` : ''}
            <div class="modal-sobre">
                <h2 class="modal-sobre__titulo">Qué ofrece</h2>
                <div class="modal-sobre__texto">${textoConFormato(p.descripcion, esc)}</div>
            </div>
            ${htmlFichaExtra(p, esc)}
            ${htmlRedFicha(p, todos, esc, (x) => urlProfesional(x.id, x.nombre))}
            <p class="modal-dato"><strong>Modalidad:</strong> ${esc(p.ubicacion || 'Consultar')}</p>
            ${p.horario ? `<p class="modal-dato"><strong>Horario:</strong> ${esc(p.horario)}</p>` : ''}
            <p class="modal-dato"><strong>Zona de trabajo:</strong> ${esc(p.zona || `${LUGAR}, Córdoba`)}</p>
            ${actualizado ? `<p class="modal-actualizado">Datos actualizados en ${esc(actualizado)}</p>` : ''}
            <div class="perfil-acciones">
                <a class="btn-whatsapp rounded-button btn-contacto btn-contacto--grande" href="${esc(enlaceWhatsapp(p))}" target="_blank" rel="noopener noreferrer" data-wa-id="${esc(p.id)}">💬 Escribir por WhatsApp</a>
                ${ig ? `<a class="btn-social btn-ig" href="${esc(ig)}" target="_blank" rel="noopener noreferrer">Instagram</a>` : ''}
                ${fb ? `<a class="btn-social btn-fb" href="${esc(fb)}" target="_blank" rel="noopener noreferrer">Facebook</a>` : ''}
                <button type="button" class="btn-modal-action btn-compartir-pagina" data-titulo="${esc(p.nombre)}">📤 Compartir</button>
                <button type="button" class="btn-modal-action" data-qr-nombre="${esc(p.nombre)}" data-qr-rubro="${esc(p.rubro)}">📱 Código QR</button>
            </div>
            <button type="button" class="btn-recomendar" data-recomendar-id="${esc(p.id)}" data-cantidad="${recomendaciones(p)}" aria-pressed="false">👍 Lo recomiendo${recomendaciones(p) ? ` <span class="btn-recomendar__n">${recomendaciones(p)}</span>` : ''}</button>
            <button type="button" class="btn-reportar" data-reportar-id="${esc(p.id)}" data-nombre="${esc(p.nombre)}">⚠️ Avisar un dato incorrecto</button>
        </article>
        ${otros.length ? `<section class="pagina-relacionados">
            <h2>Más profesionales de ${esc(p.rubro.toLowerCase())}</h2>
            <div class="grid-servicios">
${otros.map(tarjeta).join('\n')}
            </div>
            <p><a href="${esc(urlRubro(p.rubro))}">Ver todos los de ${esc(p.rubro)} →</a></p>
        </section>` : `<p class="pagina-volver"><a href="/">← Ver todos los profesionales de la guía</a></p>`}`;
    return pagina({
        titulo: `${p.nombre} - ${p.rubro} en ${LUGAR} | Santa Ana Guía`,
        descripcion: `${p.nombre}, ${p.rubro.toLowerCase()} en ${LUGAR}. ${recortar(p.descripcion, 120)} Contacto por WhatsApp.`,
        ruta, cuerpo, tipoOg: 'profile', idProfesional: p.id, imagen: (fotosDe(p)[0] || logoDe(p)) ? SITIO + (fotosDe(p)[0] || logoDe(p)) : '',
        datos: [m.datos, negocio(p)],
    });
}

function pagina404() {
    return pagina({
        titulo: 'Página no encontrada | Santa Ana Guía',
        descripcion: 'La página que buscás no existe o cambió de dirección.',
        ruta: '/404', indexar: false,
        cuerpo: `        <section class="pagina-404">
            <h1 class="pagina-titulo">No encontramos esta página</h1>
            <p class="pagina-intro" id="mensaje-404">Puede que el profesional haya cambiado su nombre o ya no esté en la guía.</p>
            <a class="rounded-button btn-cta-publicar" href="/">Ir a la guía</a>
        </section>
        <script type="module">
            // Si es un perfil que cambió de nombre, el id sigue al final de la dirección:
            // la guía lo abre (o avisa que ya no está disponible).
            import { idDesdeUrlProfesional } from '/rubros.js';
            const id = idDesdeUrlProfesional(location.pathname);
            if (id) { document.getElementById('mensaje-404').textContent = 'Buscando el perfil…'; location.replace('/?id=' + encodeURIComponent(id)); }
        </script>`,
    });
}

// Zonas y modalidades con suficientes fichas
function zonasConDatos(perfiles) {
    return ZONAS.map(z => ({ ...z, perfiles: perfiles.filter(z.coincide) })).filter(z => z.perfiles.length >= z.minimo);
}

function paginaZona(z, zonas) {
    const ruta = urlZona(z.slug);
    const ordenados = [...z.perfiles].sort((a, b) =>
        (b.destacado === true) - (a.destacado === true) || (b.verificado === true) - (a.verificado === true)
        || recomendaciones(b) - recomendaciones(a) || a.nombre.localeCompare(b.nombre, 'es'));
    const m = migas([{ nombre: 'Inicio', ruta: '/' }, { nombre: z.nombre, ruta }]);
    const n = ordenados.length;
    const rubros = [...new Set(ordenados.map(p => p.rubro))];
    const titulo = z.slug === 'a-domicilio' || z.slug === 'online' || z.slug === 'con-local'
        ? `${z.nombre} en ${LUGAR}` : `${LUGAR} y ${z.nombre}`;
    const cuerpo = `${m.html}
        <h1 class="pagina-titulo">${esc(z.icono)} ${esc(titulo)}</h1>
        <p class="pagina-intro">${esc(z.intro)} ${n === 1 ? '1 ficha' : `${n} fichas`} de ${rubros.length === 1 ? '1 rubro' : `${rubros.length} rubros`}.</p>
        <div class="grid-servicios">
${ordenados.map(tarjeta).join('\n')}
        </div>
        ${navZonas(zonas, z.slug)}`;
    return pagina({
        titulo: `${titulo} | Santa Ana Guía`,
        descripcion: `${z.intro} ${recortar(rubros.join(', '), 100)}. Contacto directo por WhatsApp.`,
        ruta, cuerpo,
        datos: [m.datos, {
            '@context': 'https://schema.org', '@type': 'ItemList', name: titulo,
            itemListElement: ordenados.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITIO + urlProfesional(p.id, p.nombre), name: p.nombre })),
        }],
    });
}

function navZonas(zonas, actual = '') {
    const otras = zonas.filter(z => z.slug !== actual);
    if (!otras.length) return '';
    return `<nav class="pagina-rubros zonas-portada" aria-label="Explorar por zona"><h2>Explorar por zona y modalidad</h2><ul>${otras.map(z =>
        `<li><a href="${esc(urlZona(z.slug))}">${esc(z.icono)} ${esc(z.nombre)} <span>(${z.perfiles.length})</span></a></li>`).join('')}</ul></nav>`;
}

function sitemap(perfiles, rubrosConDatos, extras = []) {
    const fecha = (d) => (d instanceof Date && !isNaN(d) ? d : new Date()).toISOString().slice(0, 10);
    const masNueva = (lista) => new Date(Math.max(...lista.map(p => +p.actualizado || 0)));
    const urls = [
        { loc: SITIO + '/', lastmod: fecha(masNueva(perfiles)), prioridad: '1.0' },
        { loc: SITIO + '/red', lastmod: fecha(masNueva(perfiles)), prioridad: '0.7' },
        ...extras.map(e => ({ loc: SITIO + e.ruta, lastmod: fecha(e.fecha || masNueva(perfiles)), prioridad: e.prioridad })),
        ...rubrosConDatos.map(r => ({ loc: SITIO + urlRubro(r), lastmod: fecha(masNueva(perfiles.filter(p => p.rubro === r))), prioridad: '0.8' })),
        ...perfiles.map(p => ({ loc: SITIO + urlProfesional(p.id, p.nombre), lastmod: fecha(p.actualizado), prioridad: '0.6' })),
    ];
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.prioridad}</priority>\n  </url>`).join('\n')}
</urlset>
`;
}

// Enlaces por rubro en la portada (sirven a Google para descubrir las páginas)
function enlacesPortada(rubrosConDatos, conteo, perfiles) {
    // No "falta" un rubro si ya hay alguien que lo hace y quedó anotado en "Otros"
    const enOtros = new Set(perfiles.map(rubroSugerido));
    const faltan = RUBROS.filter(r => r !== 'Otros' && !conteo[r] && !enOtros.has(r));
    return `<nav class="rubros-portada" aria-label="Profesionales por rubro">
            <h2>Buscá por rubro</h2>
            <ul>${rubrosConDatos.map(r => `<li><a href="${esc(urlRubro(r))}">${esc(r)} <span>(${conteo[r]})</span></a></li>`).join('')}</ul>
        </nav>
        ${faltan.length ? `<section class="rubros-faltan" aria-labelledby="rubros-faltan-titulo">
            <h2 id="rubros-faltan-titulo">Todavía faltan en la guía</h2>
            <p>¿Conocés a alguien que trabaje en alguno de estos rubros? Tocá el rubro y mandale la invitación por WhatsApp.</p>
            <ul>${faltan.map(r => `<li><a href="${esc(enlaceInvitacion(r))}" target="_blank" rel="noopener noreferrer">💬 ${esc(r)}</a></li>`).join('')}</ul>
        </section>` : ''}`;
}

// ---------- Generación ----------
async function escribir(rel, contenido) {
    const destino = path.join(DIST, rel);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, contenido);
}

async function main() {
    const perfiles = await leerServicios();
    if (perfiles.length === 0) throw new Error('No se leyó ningún profesional: no se publica un sitio vacío.');
    const [eventos, infoUtil] = await Promise.all([leerColeccion('eventos'), leerColeccion('info_util')]);
    const ahora = new Date();
    const eventosProximos = eventos.filter(e => e.fecha instanceof Date && e.fecha.getTime() > ahora.getTime() - 864e5).length;

    await fs.rm(DIST, { recursive: true, force: true });
    await fs.mkdir(DIST, { recursive: true });
    for (const f of ARCHIVOS) await fs.copyFile(path.join(RAIZ, f), path.join(DIST, f));
    for (const c of CARPETAS) await fs.cp(path.join(RAIZ, c), path.join(DIST, c), { recursive: true });

    const conteo = {};
    perfiles.forEach(p => { conteo[p.rubro] = (conteo[p.rubro] || 0) + 1; });
    const rubrosConDatos = RUBROS.filter(r => conteo[r]);

    for (const r of rubrosConDatos) {
        await escribir(`${urlRubro(r).slice(1)}.html`, paginaRubro(r, perfiles.filter(p => p.rubro === r), conteo));
    }
    const rutas = new Set();
    for (const p of perfiles) {
        const ruta = urlProfesional(p.id, p.nombre);
        if (rutas.has(ruta)) throw new Error(`Dirección repetida: ${ruta}`);
        rutas.add(ruta);
        const mismos = perfiles.filter(o => o.rubro === p.rubro).sort((a, b) => (b.verificado === true) - (a.verificado === true)
        || recomendaciones(b) - recomendaciones(a) || a.nombre.localeCompare(b.nombre, 'es'));
        await escribir(`${ruta.slice(1)}.html`, paginaProfesional(p, mismos, perfiles));
    }

    // Explorar por zona y modalidad
    const zonas = zonasConDatos(perfiles);
    for (const z of zonas) await escribir(`${urlZona(z.slug).slice(1)}.html`, paginaZona(z, zonas));

    // Páginas institucionales
    const institucionales = [
        paginaSobre({ lugar: LUGAR, cantidad: perfiles.length, rubros: rubrosConDatos.length, conexiones: conexiones(perfiles).length }),
        paginaSumate({ lugar: LUGAR }),
        paginaPreguntas(),
        paginaPrivacidad(),
        paginaInfoUtil(infoUtil),
        paginaInforme({ perfiles, lugar: LUGAR, eventos: eventosProximos, ahora }),
    ];
    for (const i of institucionales) {
        await escribir(`${i.ruta.slice(1)}.html`, pagina({ titulo: i.titulo, descripcion: i.descripcion, ruta: i.ruta, cuerpo: i.cuerpo, datos: i.datos }));
    }

    await escribir('404.html', pagina404());
    const extras = [
        ...zonas.map(z => ({ ruta: urlZona(z.slug), prioridad: '0.7' })),
        ...institucionales.map(i => ({ ruta: i.ruta, prioridad: i.ruta === '/info-util' ? '0.6' : '0.4', fecha: ['/informe', '/info-util'].includes(i.ruta) ? ahora : new Date('2026-12-15') })),
    ];
    await escribir('sitemap.xml', sitemap(perfiles, rubrosConDatos, extras));

    const portada = await fs.readFile(path.join(RAIZ, 'index.html'), 'utf8');
    if (!portada.includes('<!-- RUBROS_ENLACES -->')) throw new Error('Falta <!-- RUBROS_ENLACES --> en index.html');
    if (!portada.includes('<!-- PIE_INSTITUCIONAL -->')) throw new Error('Falta <!-- PIE_INSTITUCIONAL --> en index.html');
    await escribir('index.html', portada
        .replace('<!-- RUBROS_ENLACES -->', enlacesPortada(rubrosConDatos, conteo, perfiles) + navZonas(zonas))
        .replace('<!-- PIE_INSTITUCIONAL -->', navInstitucional('/')));

    console.log(`Sitio generado en dist/: ${perfiles.length} profesionales, ${rubrosConDatos.length} rubros, ${rutas.size + rubrosConDatos.length + 2 + extras.length} URLs en el sitemap (${zonas.length} zonas).`);
}

main().catch(err => { console.error('ERROR al generar el sitio:', err.message); process.exit(1); });
