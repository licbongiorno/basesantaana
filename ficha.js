// ==========================================
// FICHA: datos extra de cada perfil (horarios, "abierto ahora", dirección y
// mapa, contactos, medios de pago, estado y fotos) y cómo se muestran.
//
// Sin DOM salvo pintarAbiertos(): lo usan la guía (app.js), el formulario
// (formulario-ficha.js) y el generador de páginas (scripts/generar-sitio.mjs),
// así el perfil se ve igual en todos lados.
// ==========================================

// Interruptor de las fotos. Queda en false hasta activar Firebase Storage y
// publicar storage.rules (ver PENDIENTES.md). Las fotos que ya estén cargadas
// se muestran igual; esto solo oculta la parte de subirlas en el formulario.
export const FOTOS_ACTIVAS = false;
export const MAX_FOTOS = 4;
const BUCKET = 'directorio-santa-ana.firebasestorage.app';

// Días: número ISO (1 = lunes … 7 = domingo), nombre y abreviatura
export const DIAS = [
    ['1', 'Lunes', 'Lun'], ['2', 'Martes', 'Mar'], ['3', 'Miércoles', 'Mié'], ['4', 'Jueves', 'Jue'],
    ['5', 'Viernes', 'Vie'], ['6', 'Sábado', 'Sáb'], ['7', 'Domingo', 'Dom'],
];

export const PAGOS = [
    ['efectivo', '💵', 'Efectivo'],
    ['transferencia', '🏦', 'Transferencia'],
    ['mercadopago', '📱', 'Mercado Pago'],
    ['debito', '💳', 'Débito'],
    ['credito', '💳', 'Crédito'],
    ['cuentadni', '🟢', 'Cuenta DNI'],
];

// "activo" no muestra nada; "oculto" saca la ficha de la guía sin borrarla
export const ESTADOS = [
    ['activo', 'Disponible', ''],
    ['vacaciones', 'De vacaciones', '🏖️ De vacaciones: puede tardar en responder'],
    ['sinturnos', 'Sin turnos / sin pedidos por ahora', '⏳ Sin turnos por ahora'],
    ['oculto', 'Ficha oculta (no aparece en la guía)', ''],
];
export const estaOculto = (p) => p && p.estado === 'oculto';

export const MAX_DESCRIPCION = 1200;

// ---------- Horarios ----------
// Se guardan como texto corto, fácil de validar en las reglas de Firestore:
// "1=09:00-13:00,17:00-21:00|2=09:00-13:00|6=10:00-14:00"
// (día=franjas separadas por coma; los días sin franjas están cerrados).
const FRANJA = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
const aMinutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** "1=09:00-13:00|…" → { '1': ['09:00-13:00'], … } (ignora lo que no tenga forma válida) */
export function leerHorarios(texto) {
    const dias = {};
    String(texto || '').split('|').forEach(parte => {
        const [d, franjas] = parte.split('=');
        if (!/^[1-7]$/.test(d || '') || !franjas) return;
        const validas = franjas.split(',').filter(f => FRANJA.test(f)).slice(0, 3);
        if (validas.length) dias[d] = validas;
    });
    return dias;
}

/** { '1': ['09:00-13:00'] } → "1=09:00-13:00" */
export function escribirHorarios(dias) {
    return DIAS.map(([d]) => d)
        .filter(d => (dias[d] || []).some(f => FRANJA.test(f)))
        .map(d => `${d}=${dias[d].filter(f => FRANJA.test(f)).slice(0, 3).join(',')}`)
        .join('|');
}

const hora = (hhmm) => hhmm.replace(/^0(\d)/, '$1');
const franjaLinda = (f) => f.split('-').map(hora).join(' a ');

/** Renglones para mostrar: "Lun a Vie" · "9:00 a 13:00 y 17:00 a 21:00" (agrupa días iguales) */
export function resumenHorarios(texto) {
    const dias = leerHorarios(texto);
    if (!Object.keys(dias).length) return [];
    const renglones = [];
    let i = 0;
    while (i < 7) {
        const clave = (dias[DIAS[i][0]] || []).join(',');
        let j = i;
        while (j + 1 < 7 && (dias[DIAS[j + 1][0]] || []).join(',') === clave) j++;
        const nombre = i === j ? DIAS[i][1] : `${DIAS[i][2]} a ${DIAS[j][2]}`;
        renglones.push([nombre, clave ? clave.split(',').map(franjaLinda).join(' y ') : 'Cerrado']);
        i = j + 1;
    }
    return renglones;
}

// Día (1–7) y minuto del día en Córdoba, esté donde esté el celular
function ahoraEnCordoba(fecha = new Date()) {
    const partes = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Cordoba', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(fecha).map(p => [p.type, p.value]));
    const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(partes.weekday) + 1;
    return { dia, minuto: Number(partes.hour) * 60 + Number(partes.minute) };
}

/**
 * ¿Está abierto ahora? → { abierto, texto } o null si no cargó horarios.
 * Una franja que termina antes de empezar (20:00-02:00) sigue después de medianoche.
 */
export function estadoApertura(texto, fecha = new Date()) {
    const dias = leerHorarios(texto);
    if (!Object.keys(dias).length) return null;
    const { dia, minuto } = ahoraEnCordoba(fecha);
    const franjasDe = (d) => (dias[String(((d - 1 + 7) % 7) + 1)] || []).map(f => f.split('-'));

    // Abierto por una franja de hoy, o por una de ayer que pasa la medianoche
    for (const [a, b] of franjasDe(dia)) {
        const ini = aMinutos(a), fin = aMinutos(b);
        if (fin > ini ? minuto >= ini && minuto < fin : minuto >= ini) return { abierto: true, texto: `Abierto · cierra ${hora(b)}` };
    }
    for (const [a, b] of franjasDe(dia - 1)) {
        if (aMinutos(b) < aMinutos(a) && minuto < aMinutos(b)) return { abierto: true, texto: `Abierto · cierra ${hora(b)}` };
    }
    // Cerrado: cuándo abre
    const hoy = franjasDe(dia).map(([a]) => aMinutos(a)).filter(m => m > minuto).sort((x, y) => x - y);
    if (hoy.length) {
        const m = hoy[0];
        return { abierto: false, texto: `Cerrado · abre hoy ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` };
    }
    for (let k = 1; k <= 7; k++) {
        const f = franjasDe(dia + k);
        if (f.length) {
            const primero = f.map(([a]) => a).sort()[0];
            const cuando = k === 1 ? 'mañana' : `el ${DIAS[(dia + k - 1) % 7][1].toLowerCase()}`;
            return { abierto: false, texto: `Cerrado · abre ${cuando} ${hora(primero)}` };
        }
    }
    return { abierto: false, texto: 'Cerrado' };
}

// En el navegador: completa los <… data-horarios> con "Abierto · cierra 21:00".
// (Las páginas generadas se arman una vez por día; esto lo calcula al abrirlas.)
export function pintarAbiertos(raiz = document) {
    raiz.querySelectorAll('[data-horarios]').forEach(el => {
        const e = estadoApertura(el.dataset.horarios);
        if (!e) { el.hidden = true; return; }
        el.hidden = false;
        el.textContent = (e.abierto ? '🟢 ' : '🔴 ') + e.texto;
        el.classList.toggle('ficha-abierto--si', e.abierto);
        el.classList.toggle('ficha-abierto--no', !e.abierto);
    });
}

// ---------- Fotos ----------
// En Firestore se guarda solo el nombre del archivo ("k3j9x2ab.webp"); la
// dirección se arma acá, siempre hacia nuestro propio almacenamiento.
const ARCHIVO_FOTO = /^[a-z0-9-]{8,40}\.(webp|jpg)$/;
export const nombreFotoValido = (n) => ARCHIVO_FOTO.test(String(n || ''));
export function urlFoto(usuarioId, archivo) {
    if (!nombreFotoValido(archivo) || !/^[A-Za-z0-9]{10,128}$/.test(String(usuarioId || ''))) return '';
    return `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(`fichas/${usuarioId}/${archivo}`)}?alt=media`;
}
export const fotosDe = (p) => (Array.isArray(p.fotos) ? p.fotos : []).slice(0, MAX_FOTOS).map(f => urlFoto(p.usuarioId, f)).filter(Boolean);
export const logoDe = (p) => urlFoto(p.usuarioId, p.logo);

// ---------- Enlaces ----------
const soloHttp = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
export function enlaceWeb(texto) {
    const t = String(texto || '').trim();
    if (!t) return '';
    return soloHttp(/^https?:\/\//i.test(t) ? t : 'https://' + t.replace(/^\/+/, ''));
}
export function enlaceGoogleMaps(texto) {
    const url = enlaceWeb(texto);
    return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.com(\.ar)?\/maps|maps\.google\.com)/.test(url) ? url : '';
}
export const tieneUbicacion = (p) => typeof p.lat === 'number' && typeof p.lng === 'number' && isFinite(p.lat) && isFinite(p.lng);
export const enlaceComoLlegar = (p) => tieneUbicacion(p)
    ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
    : p.direccion ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.direccion}, Villa Parque Santa Ana, Córdoba`)}` : '';
export function mapaEmbebido(p) {
    if (!tieneUbicacion(p)) return '';
    const d = 0.004;
    const bbox = [p.lng - d, p.lat - d * 0.7, p.lng + d, p.lat + d * 0.7].map(n => n.toFixed(5)).join(',');
    return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
}

// Distancia en km (para "más cerca mío")
export function distanciaKm(a, b) {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
}

// ---------- Texto con formato simple ----------
// **negrita**, renglones que empiezan con "-" son una lista y una línea en
// blanco separa párrafos. Todo lo demás se escapa.
export function textoConFormato(texto, esc) {
    const negrita = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    return String(texto || '').trim().split(/\n\s*\n/).map(bloque => {
        const lineas = bloque.split('\n').map(l => l.trim()).filter(Boolean);
        if (lineas.length && lineas.every(l => /^[-•]\s*/.test(l))) {
            return `<ul class="ficha-lista">${lineas.map(l => `<li>${negrita(l.replace(/^[-•]\s*/, ''))}</li>`).join('')}</ul>`;
        }
        return `<p>${lineas.map(negrita).join('<br>')}</p>`;
    }).join('');
}

// ---------- HTML de la ficha ----------
// Bloques extra del perfil (modal de la guía y página generada). "esc" escapa
// texto para HTML; cada llamador pasa el suyo.
// ---------- Economía circular: a quién le compra cada uno, y beneficios ----------
export const MAX_COMPRAS = 30;
export const MAX_BENEFICIO = 120;
const ID_FICHA = /^[A-Za-z0-9_-]{1,40}$/;

/** Ids de las fichas a las que esta le compra (sin repetir y sin sí misma). */
export function compraADe(p) {
    if (!p || !Array.isArray(p.compraA)) return [];
    return [...new Set(p.compraA.filter(id => typeof id === 'string' && ID_FICHA.test(id) && id !== p.id))].slice(0, MAX_COMPRAS);
}

export const beneficioDe = (p) => (p && typeof p.beneficio === 'string' ? p.beneficio.trim().slice(0, MAX_BENEFICIO) : '');

/** Conexiones entre las fichas visibles: [{ de, a }] (de le compra a "a"). */
export function conexiones(todas) {
    const ids = new Set(todas.map(p => p.id));
    return todas.flatMap(p => compraADe(p).filter(id => ids.has(id)).map(a => ({ de: p.id, a })));
}

/**
 * Bloque "Su red en el barrio": a quién le compra y quiénes le compran.
 * enlace(p) devuelve la dirección de la ficha de p.
 */
export function htmlRedFicha(p, todas, esc, enlace) {
    const porId = new Map(todas.map(x => [x.id, x]));
    const compra = compraADe(p).map(id => porId.get(id)).filter(Boolean);
    const leCompran = todas.filter(x => x.id !== p.id && compraADe(x).includes(p.id));
    if (!compra.length && !leCompran.length) return '';
    const chips = (lista) => lista.map(x =>
        `<a class="red-chip" href="${esc(enlace(x))}" data-red-id="${esc(x.id)}">${esc(x.nombre)}<small>${esc(x.categoria || '')}</small></a>`).join('');
    return `<div class="ficha-bloque ficha-red">
            <h3 class="ficha-bloque__titulo">🔄 Su red en el barrio</h3>
            ${leCompran.length ? `<p class="ficha-red__titulo">💚 ${leCompran.length === 1 ? 'Lo recomienda y le compra' : `Lo recomiendan y le compran ${leCompran.length} vecinos`}:</p><div class="ficha-red__chips">${chips(leCompran)}</div>` : ''}
            ${compra.length ? `<p class="ficha-red__titulo">🛒 Le compra al barrio:</p><div class="ficha-red__chips">${chips(compra)}</div>` : ''}
            <a class="ficha-red__ver" href="/red">Ver la red del barrio →</a>
        </div>`;
}

export function htmlFichaExtra(p, esc) {
    const partes = [];
    const estado = ESTADOS.find(([v]) => v === p.estado);
    if (estado && estado[2]) partes.push(`<p class="ficha-estado">${esc(estado[2])}</p>`);

    const beneficio = beneficioDe(p);
    if (beneficio) partes.push(`<p class="ficha-beneficio"><strong>🎁 Beneficio para vecinos de la guía:</strong> ${esc(beneficio)}</p>`);

    const fotos = fotosDe(p);
    if (fotos.length) {
        partes.push(`<div class="ficha-galeria" role="list" aria-label="Fotos">${fotos.map((u, i) =>
            `<a class="ficha-galeria__foto" role="listitem" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto ${i + 1} de ${esc(p.nombre)}" loading="lazy" decoding="async"></a>`).join('')}</div>`);
    }

    const horarios = resumenHorarios(p.horarios);
    if (horarios.length) {
        partes.push(`<div class="ficha-bloque">
                <h3 class="ficha-bloque__titulo">🕒 Horarios</h3>
                <dl class="ficha-horarios">${horarios.map(([d, h]) => `<div><dt>${esc(d)}</dt><dd>${esc(h)}</dd></div>`).join('')}</dl>
            </div>`);
    }

    const comoLlegar = enlaceComoLlegar(p);
    const mapa = mapaEmbebido(p);
    if (p.direccion || mapa) {
        partes.push(`<div class="ficha-bloque">
                <h3 class="ficha-bloque__titulo">📍 Dónde está</h3>
                ${p.direccion ? `<p class="ficha-direccion">${esc(p.direccion)}</p>` : ''}
                ${mapa ? `<iframe class="ficha-mapa" src="${esc(mapa)}" title="Mapa: ${esc(p.nombre)}" loading="lazy" referrerpolicy="no-referrer"></iframe>` : ''}
                ${comoLlegar ? `<a class="ficha-boton" href="${esc(comoLlegar)}" target="_blank" rel="noopener noreferrer">🧭 Cómo llegar</a>` : ''}
            </div>`);
    }

    const chips = [];
    if (p.delivery === true) chips.push('<span class="ficha-chip ficha-chip--delivery">🛵 Hace envíos / delivery</span>');
    (Array.isArray(p.pagos) ? p.pagos : []).forEach(v => {
        const pago = PAGOS.find(([k]) => k === v);
        if (pago) chips.push(`<span class="ficha-chip">${pago[1]} ${esc(pago[2])}</span>`);
    });
    if (chips.length) {
        partes.push(`<div class="ficha-bloque">
                <h3 class="ficha-bloque__titulo">💰 Envíos y pagos</h3>
                <div class="ficha-chips">${chips.join('')}</div>
            </div>`);
    }

    const contactos = [];
    const tel = String(p.telefono || '').replace(/\D/g, '');
    if (tel.length >= 6) contactos.push(`<a class="ficha-boton" href="tel:+54${esc(tel.replace(/^54/, '').replace(/^0/, ''))}">📞 Llamar</a>`);
    const web = enlaceWeb(p.web);
    if (web) contactos.push(`<a class="ficha-boton" href="${esc(web)}" target="_blank" rel="noopener noreferrer">🌐 Sitio web</a>`);
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.email || ''))) contactos.push(`<a class="ficha-boton" href="mailto:${esc(p.email)}">✉️ Email</a>`);
    const gm = enlaceGoogleMaps(p.googleMaps);
    if (gm) contactos.push(`<a class="ficha-boton" href="${esc(gm)}" target="_blank" rel="noopener noreferrer">⭐ Ver reseñas en Google</a>`);
    if (contactos.length) partes.push(`<div class="ficha-contactos">${contactos.join('')}</div>`);

    return partes.join('\n');
}

// ---------- Zonas y modalidades (páginas "Explorar por zona") ----------
const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const textoLugar = (p) => normal(`${p.zona || ''} ${p.ubicacion || ''} ${p.direccion || ''}`);

/** minimo: cuántas fichas hacen falta para que la página valga la pena. */
export const ZONAS = [
    { slug: 'a-domicilio', nombre: 'A domicilio', icono: '🏠', minimo: 2,
      intro: 'Oficios y profesionales que van a tu casa en Villa Parque Santa Ana y alrededores.',
      coincide: (p) => /domicilio/.test(textoLugar(p)) },
    { slug: 'online', nombre: 'Atención online', icono: '💻', minimo: 2,
      intro: 'Profesionales del barrio que también atienden por videollamada, teléfono o mensajes.',
      coincide: (p) => /online|virtual|videollamada/.test(textoLugar(p)) },
    { slug: 'con-local', nombre: 'Con local o consultorio', icono: '🏪', minimo: 2,
      intro: 'Comercios, locales y consultorios a los que podés ir en el barrio.',
      coincide: (p) => !!p.direccion || tieneUbicacion(p) || /\blocal\b|consultorio|studio|estudio|av\.? ?brochero|calle ?\d/.test(textoLugar(p)) },
    { slug: 'alta-gracia', nombre: 'Alta Gracia', icono: '📍', minimo: 2,
      intro: 'Vecinos de la guía que también trabajan en Alta Gracia.',
      coincide: (p) => /alta ?gracia/.test(textoLugar(p)) },
    { slug: 'anisacate', nombre: 'Valle de Anisacate', icono: '📍', minimo: 2,
      intro: 'Vecinos de la guía que también trabajan en Anisacate y el valle.',
      coincide: (p) => /anisacate/.test(textoLugar(p)) },
    { slug: 'malagueno', nombre: 'Malagueño', icono: '📍', minimo: 2,
      intro: 'Vecinos de la guía que también trabajan en Malagueño.',
      coincide: (p) => /malague/.test(textoLugar(p)) },
    { slug: 'villa-del-prado', nombre: 'Villa del Prado', icono: '📍', minimo: 2,
      intro: 'Vecinos de la guía que también trabajan en Villa del Prado.',
      coincide: (p) => /(villa|v\.?) ?del prado/.test(textoLugar(p)) },
];
export const urlZona = (slug) => `/zona/${slug}`;

// ---------- Qué tan completa está una ficha (panel del dueño) ----------
/**
 * Devuelve { porcentaje, faltan: [{ clave, texto }] } con lo que le suma a la
 * ficha. Las fotos cuentan solo cuando están activadas.
 */
export function completitudFicha(p) {
    const items = [
        ['descripcion', '📝 Una descripción de al menos 3 renglones', String(p.descripcion || '').length >= 120],
        ['horarios', '🕒 Tus días y horarios', !!p.horarios],
        ['ubicacion', '📍 Dirección o lugar en el mapa', !!p.direccion || tieneUbicacion(p) || /domicilio|online|virtual/i.test(p.ubicacion || '')],
        ['pagos', '💰 Medios de pago', Array.isArray(p.pagos) && p.pagos.length > 0],
        ['contacto', '📞 Otro contacto (teléfono, web, Instagram o Google Maps)', !!(p.telefono || p.web || p.googleMaps || p.instagram || p.facebook || p.email)],
        ['beneficio', '🎁 Un beneficio para vecinos', !!beneficioDe(p)],
        ['compras', '🔄 A quién le comprás en el barrio', compraADe(p).length > 0],
    ];
    if (FOTOS_ACTIVAS) items.push(['fotos', '📷 Tu logo o fotos', !!p.logo || fotosDe(p).length > 0]);
    const hechos = items.filter(([, , ok]) => ok).length;
    return {
        porcentaje: Math.round((hechos / items.length) * 100),
        faltan: items.filter(([, , ok]) => !ok).map(([clave, texto]) => ({ clave, texto })),
    };
}

/** Meses desde la última actualización (0 si es reciente o no se sabe). */
export function mesesSinActualizar(p, ahora = Date.now()) {
    const u = p && p.ultimaActualizacion;
    const t = u instanceof Date ? +u : u && typeof u.toDate === 'function' ? +u.toDate() : 0;
    return t ? Math.floor((ahora - t) / (30 * 864e5)) : 0;
}
