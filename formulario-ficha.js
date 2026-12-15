// ==========================================
// FORMULARIO: partes nuevas de la ficha (horarios por día, dirección y mapa,
// envíos y pagos, más contactos, estado y fotos). app.js maneja el resto del
// formulario y llama a estas funciones al abrir, completar y guardar.
// ==========================================

import { DIAS, PAGOS, ESTADOS, FOTOS_ACTIVAS, MAX_FOTOS, MAX_COMPRAS, MAX_BENEFICIO, leerHorarios, escribirHorarios, urlFoto, nombreFotoValido, tieneUbicacion, compraADe } from './ficha.js';
import { selectorUbicacion, buscarDireccion } from './mapa.js';

const $ = (id) => document.getElementById(id);

// Campos que acepta cualquier versión de las reglas de Firestore. Si las
// reglas nuevas todavía no están publicadas, se guarda solo esto (ver app.js).
export const CAMPOS_BASE = ['nombre', 'categoria', 'ubicacion', 'horario', 'zona', 'whatsapp', 'instagram', 'facebook',
    'descripcion', 'urgencias', 'presupuesto', 'usuarioId', 'ultimaActualizacion'];

let contexto = null;           // { app, aviso, uid() }
let horarios = {};             // { '1': ['09:00-13:00'], … }
let ubicacion = null;          // { lat, lng } o null
let selector = null;           // mapa del formulario (se crea la primera vez que se ve)
let logo = null;               // { nombre } ya subido, o { blob, url } nuevo, o null
let fotos = [];                // igual que logo, hasta MAX_FOTOS
let aBorrar = [];              // nombres de archivos que se quitaron (se borran al guardar)
let compras = new Set();       // ids de las fichas a las que le compra
let fichaActual = null;        // id de la ficha que se edita (no se puede elegir a sí misma)

// ---------- Le compro al barrio ----------
const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function pintarCompras() {
    const cont = $('lista-compras');
    if (!cont) return;
    const todas = (contexto?.servicios?.() || []).filter(p => p.id && p.id !== fichaActual);
    const q = sinAcentos($('buscar-compras')?.value).trim();
    const coincide = (p) => !q || sinAcentos(`${p.nombre} ${p.categoria}`).includes(q);
    // Primero las elegidas, después el resto por nombre
    const lista = todas.filter(p => compras.has(p.id) || coincide(p))
        .sort((a, b) => (compras.has(b.id) - compras.has(a.id)) || String(a.nombre).localeCompare(String(b.nombre), 'es'));
    const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    cont.innerHTML = lista.length ? lista.slice(0, 60).map(p => `
        <label class="lista-compras__item${compras.has(p.id) ? ' activo' : ''}">
            <input type="checkbox" value="${esc(p.id)}" ${compras.has(p.id) ? 'checked' : ''}>
            <span><strong>${esc(p.nombre)}</strong><small>${esc(p.categoria)}</small></span>
        </label>`).join('') : '<p class="ficha-form__ayuda">No hay vecinos con esa búsqueda.</p>';
    const cuenta = $('compras-cuenta');
    if (cuenta) cuenta.textContent = compras.size ? `Elegiste ${compras.size} de ${MAX_COMPRAS}.` : '';
}

function iniciarCompras() {
    const cont = $('lista-compras');
    if (!cont) return;
    cont.addEventListener('change', (e) => {
        const c = e.target.closest('input[type=checkbox]');
        if (!c) return;
        if (c.checked && compras.size >= MAX_COMPRAS) {
            c.checked = false;
            contexto?.aviso?.(`Podés elegir hasta ${MAX_COMPRAS} vecinos.`);
            return;
        }
        c.checked ? compras.add(c.value) : compras.delete(c.value);
        c.closest('label')?.classList.toggle('activo', c.checked);
        const cuenta = $('compras-cuenta');
        if (cuenta) cuenta.textContent = compras.size ? `Elegiste ${compras.size} de ${MAX_COMPRAS}.` : '';
    });
    $('buscar-compras')?.addEventListener('input', pintarCompras);
}

// ---------- Horarios ----------
function pintarHorarios() {
    const cont = $('editor-horarios');
    if (!cont) return;
    cont.innerHTML = DIAS.map(([d, nombre]) => {
        const franjas = horarios[d] || [];
        const abierto = franjas.length > 0;
        return `<div class="editor-horarios__dia${abierto ? ' abierto' : ''}" data-dia="${d}">
            <label class="editor-horarios__nombre"><input type="checkbox" data-accion="dia" ${abierto ? 'checked' : ''}> ${nombre}</label>
            <div class="editor-horarios__franjas">
                ${abierto ? franjas.map((f, i) => {
                    const [a, b] = f.split('-');
                    return `<span class="editor-horarios__franja">
                        <input type="time" value="${a}" data-i="${i}" data-lado="0" aria-label="${nombre}: abre"> a
                        <input type="time" value="${b}" data-i="${i}" data-lado="1" aria-label="${nombre}: cierra">
                        ${franjas.length > 1 ? `<button type="button" data-accion="quitar" data-i="${i}" aria-label="Quitar franja">✕</button>` : ''}
                    </span>`;
                }).join('') + (franjas.length < 3 ? '<button type="button" class="editor-horarios__mas" data-accion="mas">+ franja</button>' : '') : '<span class="editor-horarios__cerrado">Cerrado</span>'}
            </div>
        </div>`;
    }).join('');
}

function iniciarHorarios() {
    const cont = $('editor-horarios');
    if (!cont) return;
    cont.addEventListener('change', (e) => {
        const fila = e.target.closest('[data-dia]');
        if (!fila) return;
        const d = fila.dataset.dia;
        if (e.target.dataset.accion === 'dia') {
            horarios[d] = e.target.checked ? ['09:00-18:00'] : [];
            if (!e.target.checked) delete horarios[d];
            pintarHorarios();
        } else if (e.target.type === 'time') {
            const i = +e.target.dataset.i, lado = +e.target.dataset.lado;
            const partes = horarios[d][i].split('-');
            partes[lado] = e.target.value || partes[lado];
            horarios[d][i] = partes.join('-');
        }
    });
    cont.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-accion]');
        if (!b) return;
        const d = b.closest('[data-dia]').dataset.dia;
        if (b.dataset.accion === 'mas') horarios[d].push('17:00-21:00');
        if (b.dataset.accion === 'quitar') horarios[d].splice(+b.dataset.i, 1);
        pintarHorarios();
    });
    $('btn-copiar-horario')?.addEventListener('click', () => {
        const primero = DIAS.map(([d]) => d).find(d => horarios[d]?.length);
        if (!primero) { contexto.aviso('Primero marcá un día con su horario.'); return; }
        ['1', '2', '3', '4', '5'].forEach(d => { horarios[d] = [...horarios[primero]]; });
        pintarHorarios();
    });
}

// ---------- Mapa ----------
function ayudaMapa(texto) { const a = $('mapa-ayuda'); if (a) a.textContent = texto; }

async function asegurarMapa() {
    if (selector) return selector;
    const cont = $('selector-mapa');
    if (!cont) return null;
    try {
        selector = await selectorUbicacion(cont, ubicacion, (p) => {
            ubicacion = p;
            ayudaMapa(p ? '✅ Ubicación marcada. Podés arrastrar el marcador para ajustarla.' : 'Sin ubicación en el mapa.');
        });
    } catch (e) {
        ayudaMapa('⚠️ No se pudo cargar el mapa. Revisá tu conexión.');
    }
    return selector;
}

function iniciarMapa() {
    // El mapa se arma recién cuando el formulario está a la vista
    const cont = $('selector-mapa');
    if (cont && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver((entradas) => {
            if (entradas.some(e => e.isIntersecting)) asegurarMapa().then(s => s?.refrescar());
        });
        io.observe(cont);
    }
    $('btn-buscar-mapa')?.addEventListener('click', async () => {
        const texto = $('direccion').value.trim();
        if (!texto) { ayudaMapa('Escribí primero la dirección.'); $('direccion').focus(); return; }
        ayudaMapa('Buscando…');
        try {
            const [r] = await buscarDireccion(texto);
            const s = await asegurarMapa();
            if (!r) { ayudaMapa('No la encontramos. Tocá el mapa para marcar el lugar a mano.'); return; }
            s?.poner(r.lat, r.lng);
            ayudaMapa('✅ La encontramos. Revisá que el marcador esté bien y arrastralo si hace falta.');
        } catch (e) { ayudaMapa('⚠️ La búsqueda no respondió. Tocá el mapa para marcar el lugar.'); }
    });
    $('btn-mi-ubicacion')?.addEventListener('click', () => {
        if (!navigator.geolocation) { ayudaMapa('Tu navegador no permite usar la ubicación.'); return; }
        ayudaMapa('Buscando tu ubicación…');
        navigator.geolocation.getCurrentPosition(async (pos) => {
            const s = await asegurarMapa();
            s?.poner(pos.coords.latitude, pos.coords.longitude);
        }, () => ayudaMapa('⚠️ No pudimos usar tu ubicación. Revisá el permiso o tocá el mapa.'), { enableHighAccuracy: true, timeout: 15000 });
    });
    $('btn-quitar-mapa')?.addEventListener('click', async () => { (await asegurarMapa())?.quitar(); });
}

// ---------- Fotos ----------
// Achica y recorta en el celular y la guarda como texto (data URL) dentro de
// Firestore: gratis, sin Storage. Cada foto tiene que entrar en MAX_DATA
// caracteres (las reglas aceptan hasta 200.000), así que baja la calidad y
// el tamaño hasta que entre. El logo se recorta cuadrado al centro.
const MAX_DATA = 190000;
export async function comprimir(archivo, { lado, cuadrado }) {
    const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null);
    const img = bmp || await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); });
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (cuadrado) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    const c = document.createElement('canvas');
    const webp = c.toDataURL('image/webp').startsWith('data:image/webp');
    const tipo = webp ? 'image/webp' : 'image/jpeg';
    let data = '';
    for (let max = lado; max >= 200; max = Math.round(max * 0.8)) {
        const escala = Math.min(1, max / Math.max(sw, sh));
        c.width = Math.round(sw * escala); c.height = Math.round(sh * escala);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
        for (const q of [0.8, 0.68, 0.56]) {
            data = c.toDataURL(tipo, q);
            if (data.length <= MAX_DATA) return { data, ext: webp ? 'webp' : 'jpg', url: data };
        }
    }
    throw new Error('No pudimos achicar esa foto. Probá con otra.');
}

const nombreNuevo = (ext) => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

function pintarFotos() {
    const uid = contexto?.uid();
    const vista = (f) => f.url || urlFoto(uid, f.nombre);
    const vl = $('vista-logo');
    if (vl) vl.innerHTML = logo ? `<img src="${vista(logo)}" alt="Logo"><button type="button" data-quitar="logo" aria-label="Quitar logo">✕</button>` : '<span>Sin logo</span>';
    const vf = $('vista-fotos');
    if (vf) vf.innerHTML = fotos.map((f, i) => `<div class="ficha-fotos__item"><img src="${vista(f)}" alt="Foto ${i + 1}"><button type="button" data-quitar="${i}" aria-label="Quitar foto ${i + 1}">✕</button></div>`).join('');
    const lf = $('label-fotos');
    if (lf) lf.hidden = fotos.length >= MAX_FOTOS;
}

function iniciarFotos() {
    const seccion = $('ficha-fotos');
    if (!seccion) return;
    seccion.hidden = !FOTOS_ACTIVAS;
    if (!FOTOS_ACTIVAS) return;
    $('input-logo').addEventListener('change', async (e) => {
        const a = e.target.files[0]; e.target.value = '';
        if (!a) return;
        try {
            const nuevo = await comprimir(a, { lado: 400, cuadrado: true });
            if (logo?.nombre) aBorrar.push(logo.nombre);
            logo = nuevo;
        } catch { contexto.aviso('No pudimos abrir esa imagen. Probá con una foto JPG o PNG.'); }
        pintarFotos();
    });
    $('input-fotos').addEventListener('change', async (e) => {
        const lista = [...e.target.files].slice(0, MAX_FOTOS - fotos.length); e.target.value = '';
        for (const a of lista) {
            try { fotos.push(await comprimir(a, { lado: 1200 })); }
            catch { contexto.aviso('No pudimos abrir una de las imágenes. Probá con una foto JPG o PNG.'); }
        }
        pintarFotos();
    });
    seccion.addEventListener('click', (e) => {
        const b = e.target.closest('[data-quitar]');
        if (!b) return;
        const q = b.dataset.quitar;
        const sacado = q === 'logo' ? logo : fotos[+q];
        if (sacado?.nombre) aBorrar.push(sacado.nombre);
        if (q === 'logo') logo = null; else fotos.splice(+q, 1);
        pintarFotos();
    });
}

// Guarda las fotos nuevas en Firestore (fotos/<nombre>) y borra las que se
// quitaron. Devuelve los nombres para la ficha.
async function subirFotos(uid) {
    const pendientes = [logo, ...fotos].filter(f => f && f.data);
    if (pendientes.length || aBorrar.length) {
        const { getFirestore, doc, setDoc, deleteDoc, serverTimestamp } = await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js');
        const db = getFirestore(contexto.app);
        for (const f of pendientes) {
            const nombre = nombreNuevo(f.ext);
            await setDoc(doc(db, 'fotos', nombre), { uid, data: f.data, creado: serverTimestamp() });
            delete f.data; f.nombre = nombre;
        }
        // Las que se quitaron: se borran sin frenar el guardado
        aBorrar.splice(0).forEach(n => deleteDoc(doc(db, 'fotos', n)).catch(() => {}));
    }
    return { logo: logo?.nombre || '', fotos: fotos.map(f => f.nombre).filter(Boolean) };
}

// ---------- API para app.js ----------
export function iniciarFormularioFicha({ app, aviso, uid, servicios }) {
    contexto = { app, aviso, uid, servicios };
    const pagos = $('opciones-pagos');
    if (pagos) pagos.innerHTML = PAGOS.map(([v, ico, txt]) =>
        `<label class="ficha-form__pago"><input type="checkbox" name="pagos" value="${v}"> ${ico} ${txt}</label>`).join('');
    const estado = $('estado');
    if (estado) estado.innerHTML = ESTADOS.map(([v, txt]) => `<option value="${v}">${txt}</option>`).join('');
    const desc = $('descripcion'), cuenta = $('descripcion-cuenta');
    if (desc && cuenta) desc.addEventListener('input', () => { cuenta.textContent = desc.value.length; });
    iniciarHorarios();
    iniciarMapa();
    iniciarFotos();
    iniciarCompras();
    cargarEnFormulario({});
}

/** Completa las partes nuevas con los datos de una ficha (o las vacía con {}). */
export function cargarEnFormulario(data) {
    horarios = leerHorarios(data.horarios);
    pintarHorarios();
    $('direccion').value = data.direccion || '';
    ubicacion = tieneUbicacion(data) ? { lat: data.lat, lng: data.lng } : null;
    if (selector) { ubicacion ? selector.poner(ubicacion.lat, ubicacion.lng) : selector.quitar(); }
    ayudaMapa(ubicacion ? '✅ Ubicación marcada. Podés arrastrar el marcador para ajustarla.'
        : 'Tocá el mapa o arrastrá el marcador para ajustar el lugar. Si atendés solo a domicilio u online, dejalo vacío.');
    $('delivery').checked = data.delivery === true;
    document.querySelectorAll('#opciones-pagos input').forEach(i => { i.checked = (data.pagos || []).includes(i.value); });
    $('telefono').value = data.telefono || '';
    $('email').value = data.email || '';
    $('web').value = data.web || '';
    $('googleMaps').value = data.googleMaps || '';
    $('estado').value = ESTADOS.some(([v]) => v === data.estado) ? data.estado : 'activo';
    logo = nombreFotoValido(data.logo) ? { nombre: data.logo } : null;
    fotos = (Array.isArray(data.fotos) ? data.fotos : []).filter(nombreFotoValido).slice(0, MAX_FOTOS).map(nombre => ({ nombre }));
    aBorrar = [];
    pintarFotos();
    fichaActual = data.id || null;
    compras = new Set(compraADe(data));
    if ($('buscar-compras')) $('buscar-compras').value = '';
    pintarCompras();
    $('beneficio').value = typeof data.beneficio === 'string' ? data.beneficio : '';
    const cuenta = $('descripcion-cuenta');
    if (cuenta) cuenta.textContent = ($('descripcion').value || '').length;
}

/** Lee las partes nuevas (y sube las fotos). Lanza error si una foto no se pudo subir. */
export async function leerDelFormulario(uid) {
    const web = $('web').value.trim();
    const datos = {
        horarios: escribirHorarios(horarios),
        direccion: $('direccion').value.trim().slice(0, 120),
        lat: ubicacion ? ubicacion.lat : null,
        lng: ubicacion ? ubicacion.lng : null,
        telefono: $('telefono').value.replace(/\D/g, '').slice(0, 15),
        email: $('email').value.trim().slice(0, 120),
        web: web && !/^https?:\/\//i.test(web) ? `https://${web}` : web,
        googleMaps: $('googleMaps').value.trim().slice(0, 300),
        delivery: $('delivery').checked,
        pagos: [...document.querySelectorAll('#opciones-pagos input:checked')].map(i => i.value),
        estado: $('estado').value || 'activo',
        compraA: [...compras].filter(id => id !== fichaActual).slice(0, MAX_COMPRAS),
        beneficio: $('beneficio').value.trim().slice(0, MAX_BENEFICIO),
    };
    if (datos.telefono.length < 6) datos.telefono = '';
    if (FOTOS_ACTIVAS) Object.assign(datos, await subirFotos(uid));
    return datos;
}

/** Revisa lo que las reglas van a rechazar, con un mensaje claro. */
export function problemaEnFicha(d) {
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return { campo: 'email', texto: 'El email no parece válido.' };
    if (d.web && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(d.web)) return { campo: 'web', texto: 'El sitio web no parece válido.' };
    if (d.googleMaps && !/^(https:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.com(\.ar)?\/maps|maps\.google\.com)\S*$/.test(d.googleMaps)) {
        return { campo: 'googleMaps', texto: 'El enlace de Google Maps tiene que ser el que copiás desde "Compartir" en Google Maps.' };
    }
    return null;
}
