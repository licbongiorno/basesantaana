// ==========================================
// Panel de administración (/admin).
// Solo funciona para cuentas que tengan un documento en la colección
// "admins" de Firestore (el id del documento es el identificador de la
// cuenta). Las reglas de Firestore son las que de verdad protegen todo:
// esta página solo muestra botones.
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import {
    getFirestore, collection, getDocs, getDoc, doc, updateDoc, deleteDoc, query, orderBy, limit, writeBatch,
    addDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";
import {
    initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver,
    GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { rubroCanonico, urlProfesional } from "./rubros.js";
import { MOTIVOS } from "./reportar.js";
import { activarAppCheck } from "./appcheck.js";
import { CATEGORIAS_INFO } from "./info-util.js";

const app = initializeApp({
    apiKey: "AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ",
    authDomain: "directorio-santa-ana.firebaseapp.com",
    projectId: "directorio-santa-ana",
    storageBucket: "directorio-santa-ana.firebasestorage.app",
    messagingSenderId: "789802339881",
    appId: "1:789802339881:web:b9e74a336814fec3d55638"
});
await activarAppCheck(app);
const db = getFirestore(app);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const contenido = document.getElementById('adm-contenido');

try { if (localStorage.getItem('theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); } catch (e) {}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n) || 0;
const NOMBRE_MOTIVO = Object.fromEntries(MOTIVOS);
// Enlace de WhatsApp a un número guardado (10 dígitos argentinos → +54 9 ...)
function enlaceWhatsapp(numero, texto) {
    let n = String(numero || '').replace(/\D/g, '');
    if (n.length === 10) n = '549' + n;
    return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}

const fecha = (ts) => { const f = ts?.toDate?.(); return f ? f.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };

let temporizador = null;
function aviso(texto) {
    const t = document.getElementById('toast');
    t.textContent = texto;
    t.classList.add('show');
    clearTimeout(temporizador);
    temporizador = setTimeout(() => t.classList.remove('show'), 3000);
}

// ---------- Ingreso ----------
function pantallaIngreso() {
    contenido.innerHTML = `
        <section class="adm-seccion">
            <h2>Ingresá con tu cuenta de Google</h2>
            <p class="adm-ayuda">Esta sección es solo para quien administra la guía.</p>
            <button id="adm-ingresar" class="adm-boton">Continuar con Google</button>
        </section>`;
    document.getElementById('adm-ingresar').addEventListener('click', async () => {
        try { await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver); }
        catch (e) { aviso('⚠️ No se pudo iniciar sesión.'); }
    });
}

function pantallaSinPermiso(usuario) {
    contenido.innerHTML = `
        <section class="adm-seccion">
            <h2>Esta cuenta todavía no es administradora</h2>
            <p class="adm-ayuda">Entraste como <strong>${esc(usuario.email || usuario.displayName || '')}</strong>.</p>
            <p>Para darle permiso, una sola vez:</p>
            <ol>
                <li>Abrí la consola de Firebase → <strong>Firestore Database</strong> → <strong>Datos</strong>.</li>
                <li>Tocá <strong>+ Iniciar colección</strong> y llamala <code>admins</code>.</li>
                <li>Como <strong>ID del documento</strong> pegá este identificador:<br><span class="adm-uid">${esc(usuario.uid)}</span></li>
                <li>Agregá un campo cualquiera (por ejemplo <code>nombre</code> con tu nombre) y guardá.</li>
                <li>Volvé a esta página y recargala.</li>
            </ol>
            <p><button id="adm-salir" class="adm-boton adm-boton--suave">Cerrar sesión</button></p>
        </section>`;
    document.getElementById('adm-salir').addEventListener('click', () => signOut(auth));
}

onAuthStateChanged(auth, async (usuario) => {
    if (!usuario) return pantallaIngreso();
    contenido.innerHTML = '<p class="adm-estado">Verificando permisos…</p>';
    let esAdmin = false;
    try { esAdmin = (await getDoc(doc(db, 'admins', usuario.uid))).exists(); } catch (e) {}
    if (!esAdmin) return pantallaSinPermiso(usuario);
    try { await panel(usuario); }
    catch (e) { contenido.innerHTML = '<p class="adm-estado">No se pudieron cargar los datos. ¿Ya publicaste las reglas nuevas de Firestore? Probá recargar.</p>'; }
});

// ---------- Panel ----------
let perfiles = new Map();

async function panel(usuario) {
    const [snapServicios, snapAvisos, snapBusquedas, snapInfo] = await Promise.all([
        getDocs(collection(db, 'servicios')),
        getDocs(query(collection(db, 'reportes'), orderBy('fecha', 'desc'), limit(300))),
        getDocs(query(collection(db, 'busquedas_sin_resultado'), orderBy('fecha', 'desc'), limit(500))),
        getDocs(collection(db, 'info_util')).catch(() => null),
    ]);
    perfiles = new Map(snapServicios.docs.map(d => [d.id, { id: d.id, ...d.data() }]));

    contenido.innerHTML = `
        <p class="adm-ayuda">Entraste como <strong>${esc(usuario.email || '')}</strong> · <button id="adm-salir" class="adm-boton adm-boton--suave">Cerrar sesión</button></p>
        <section class="adm-seccion" id="adm-avisos"></section>
        <section class="adm-seccion" id="adm-viejos"></section>
        <section class="adm-seccion" id="adm-busquedas"></section>
        <section class="adm-seccion" id="adm-info"></section>
        <section class="adm-seccion" id="adm-perfiles"></section>`;
    document.getElementById('adm-salir').addEventListener('click', () => signOut(auth));

    pintarAvisos(snapAvisos.docs);
    pintarViejos();
    pintarBusquedas(snapBusquedas.docs);
    pintarInfo(snapInfo);
    pintarPerfiles();
}

// Info útil del barrio (/info-util): teléfonos y datos que carga la administración.
// Los números de emergencia nacionales (911, 107…) ya vienen fijos en la página.
function pintarInfo(snap) {
    const caja = document.getElementById('adm-info');
    if (!snap) {
        caja.innerHTML = `<h2>🏛️ Info útil del barrio</h2><p class="adm-ayuda">No se pudo leer. Hace falta publicar las reglas nuevas de Firestore (se publican solas al pasar los cambios a main).</p>`;
        return;
    }
    const entradas = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
    const nombreCategoria = Object.fromEntries(CATEGORIAS_INFO);
    const opciones = CATEGORIAS_INFO.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');

    caja.innerHTML = `
        <h2>🏛️ Info útil del barrio (${entradas.size})</h2>
        <p class="adm-ayuda">Lo que cargues acá aparece en <a href="/info-util" target="_blank" rel="noopener">/info-util</a> al instante. Los números de emergencia (911, 100, 107, 103, 144, 102, 141) ya están siempre. Cargá solo datos confirmados (por ejemplo, con la Municipalidad).</p>
        <div class="adm-lista-info"></div>
        <form class="adm-form-info" style="display:grid;gap:.6rem;margin-top:1rem;border-top:1px solid var(--border-color);padding-top:1rem">
            <h3 style="font-size:1rem" class="adm-form-info__titulo">➕ Agregar un dato</h3>
            <input type="hidden" name="id">
            <label>Nombre *<input class="adm-buscar" name="nombre" required minlength="2" maxlength="80" placeholder="Ej: Dispensario municipal"></label>
            <label>Categoría *<select class="adm-buscar" name="categoria" required>${opciones}</select></label>
            <label>Teléfono<input class="adm-buscar" name="telefono" maxlength="30" pattern="[0-9 ()+\-]*" placeholder="Ej: 03547 49-1234"></label>
            <label>WhatsApp (solo números, con característica)<input class="adm-buscar" name="whatsapp" inputmode="numeric" pattern="([0-9]{8,15})?" maxlength="15" placeholder="Ej: 3511234567"></label>
            <label>Dirección<input class="adm-buscar" name="direccion" maxlength="120"></label>
            <label>Detalle (horario, qué atiende…)<input class="adm-buscar" name="detalle" maxlength="300"></label>
            <label>Enlace (por ejemplo, farmacias de turno)<input class="adm-buscar" name="enlace" maxlength="300" placeholder="https://…"></label>
            <label>Orden dentro de la categoría (0 = primero)<input class="adm-buscar" name="orden" type="number" min="0" max="999" value="0"></label>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap">
                <button class="adm-boton" type="submit">Guardar</button>
                <button class="adm-boton adm-boton--suave adm-info-cancelar" type="button" hidden>Cancelar edición</button>
            </div>
        </form>`;

    const lista = caja.querySelector('.adm-lista-info');
    const form = caja.querySelector('.adm-form-info');
    const titulo = caja.querySelector('.adm-form-info__titulo');
    const cancelar = caja.querySelector('.adm-info-cancelar');

    const pintar = () => {
        const filas = [...entradas.values()].sort((a, b) =>
            CATEGORIAS_INFO.findIndex(c => c[0] === a.categoria) - CATEGORIAS_INFO.findIndex(c => c[0] === b.categoria)
            || num(a.orden) - num(b.orden) || String(a.nombre).localeCompare(String(b.nombre), 'es'));
        lista.innerHTML = filas.map(e => `
            <div class="adm-item" data-id="${esc(e.id)}">
                <div class="adm-item__datos">
                    <div class="adm-item__nombre">${esc(e.nombre)}</div>
                    <div class="adm-item__sub">${esc(nombreCategoria[e.categoria] || e.categoria)}${e.telefono ? ` · 📞 ${esc(e.telefono)}` : ''}${e.whatsapp ? ` · 💬 ${esc(e.whatsapp)}` : ''}${e.actualizado ? ` · actualizado el ${fecha(e.actualizado)}` : ''}</div>
                </div>
                <div class="adm-item__acciones">
                    <button class="adm-boton adm-boton--suave adm-info-editar">✏️ Editar</button>
                    <button class="adm-boton adm-boton--peligro adm-info-borrar">Borrar</button>
                </div>
            </div>`).join('') || '<p>Todavía no cargaste datos. Empezá por la Municipalidad, el dispensario o la farmacia más cercana.</p>';
    };
    pintar();

    const limpiar = () => {
        form.reset();
        form.elements.id.value = '';
        titulo.textContent = '➕ Agregar un dato';
        cancelar.hidden = true;
    };
    cancelar.addEventListener('click', limpiar);

    lista.addEventListener('click', async (e) => {
        const item = e.target.closest('.adm-item');
        if (!item) return;
        const entrada = entradas.get(item.dataset.id);
        if (e.target.closest('.adm-info-editar')) {
            ['id', 'nombre', 'categoria', 'telefono', 'whatsapp', 'direccion', 'detalle', 'enlace'].forEach(k => { form.elements[k].value = entrada[k] ?? ''; });
            form.elements.orden.value = num(entrada.orden);
            titulo.textContent = `✏️ Editando "${entrada.nombre}"`;
            cancelar.hidden = false;
            form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const borrar = e.target.closest('.adm-info-borrar');
        if (borrar) {
            if (!confirm(`¿Borrar "${entrada.nombre}" de Info útil?`)) return;
            borrar.disabled = true;
            try {
                await deleteDoc(doc(db, 'info_util', entrada.id));
                entradas.delete(entrada.id);
                pintar();
                aviso('🗑️ Dato borrado');
            } catch (err) {
                borrar.disabled = false;
                aviso('⚠️ No se pudo borrar.');
            }
        }
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = form.elements;
        const datos = { nombre: f.nombre.value.trim(), categoria: f.categoria.value, actualizado: serverTimestamp() };
        ['telefono', 'whatsapp', 'direccion', 'detalle', 'enlace'].forEach(k => { const v = f[k].value.trim(); if (v) datos[k] = v; });
        const orden = Math.min(999, Math.max(0, Math.round(Number(f.orden.value) || 0)));
        if (orden) datos.orden = orden;
        const boton = form.querySelector('button[type="submit"]');
        boton.disabled = true;
        try {
            let id = f.id.value;
            if (id) await setDoc(doc(db, 'info_util', id), datos);
            else id = (await addDoc(collection(db, 'info_util'), datos)).id;
            entradas.set(id, { ...datos, id, actualizado: null });
            pintar();
            limpiar();
            aviso('✔ Guardado');
        } catch (err) {
            aviso('⚠️ No se pudo guardar. Revisá los datos (teléfono solo con números).');
        } finally {
            boton.disabled = false;
        }
    });
}

// Avisos de datos incorrectos, agrupados por perfil
function pintarAvisos(docs) {
    const caja = document.getElementById('adm-avisos');
    const grupos = new Map();
    docs.forEach(d => {
        const a = d.data();
        if (!grupos.has(a.servicioId)) grupos.set(a.servicioId, []);
        grupos.get(a.servicioId).push({ id: d.id, ...a });
    });
    const items = [...grupos.entries()].map(([servicioId, avisos]) => {
        const p = perfiles.get(servicioId);
        return `
            <div class="adm-item" data-servicio="${esc(servicioId)}">
                <div class="adm-item__datos">
                    <div class="adm-item__nombre">${p ? `<a href="${urlProfesional(p.id, p.nombre)}" target="_blank" rel="noopener">${esc(p.nombre)}</a>` : '<em>Perfil borrado</em>'}</div>
                    <div class="adm-item__sub">${p ? esc(rubroCanonico(p.categoria)) + ' · ' : ''}${avisos.length} ${avisos.length === 1 ? 'aviso' : 'avisos'}</div>
                    ${avisos.map(a => `<div class="adm-aviso">${esc(NOMBRE_MOTIVO[a.motivo] || a.motivo)}${a.detalle ? `: “${esc(a.detalle)}”` : ''} <small>· ${fecha(a.fecha)}</small></div>`).join('')}
                </div>
                <div class="adm-item__acciones">
                    ${p?.whatsapp ? `<a class="adm-boton adm-boton--suave" href="${esc(enlaceWhatsapp(p.whatsapp, `Hola ${p.nombre}! Te escribo de Santa Ana Guía 👋 Un vecino nos avisó que algún dato de tu anuncio podría estar desactualizado. ¿Nos confirmás que tu WhatsApp y tus datos siguen vigentes? Tu perfil: ${location.origin}${urlProfesional(p.id, p.nombre)}`))}" target="_blank" rel="noopener">💬 Escribirle</a>` : ''}
                    <button class="adm-boton adm-resolver">✔ Resuelto</button>
                </div>
            </div>`;
    }).join('');
    caja.innerHTML = `
        <h2>⚠️ Avisos de datos incorrectos (${grupos.size})</h2>
        <p class="adm-ayuda">"Resuelto" borra los avisos de ese perfil y pone su contador en 0.</p>
        ${items || '<p>No hay avisos pendientes. 🎉</p>'}`;

    caja.addEventListener('click', async (e) => {
        const boton = e.target.closest('.adm-resolver');
        if (!boton) return;
        const item = boton.closest('.adm-item');
        const servicioId = item.dataset.servicio;
        boton.disabled = true;
        try {
            const lote = writeBatch(db);
            grupos.get(servicioId).forEach(a => lote.delete(doc(db, 'reportes', a.id)));
            if (perfiles.has(servicioId)) lote.update(doc(db, 'servicios', servicioId), { reportes: 0 });
            await lote.commit();
            item.remove();
            aviso('✔ Avisos resueltos');
        } catch (err) {
            boton.disabled = false;
            aviso('⚠️ No se pudo guardar.');
        }
    });
}

// Perfiles sin actualizar hace más de un año: escribirles para reactivarlos.
// "Ya le escribí" se recuerda en este navegador durante 60 días.
const CLAVE_CONTACTADOS = 'adminContactados';
const leerContactados = () => { try { return JSON.parse(localStorage.getItem(CLAVE_CONTACTADOS) || '{}'); } catch (e) { return {}; } };
function pintarViejos() {
    const caja = document.getElementById('adm-viejos');
    const unAnio = Date.now() - 365 * 864e5, sesentaDias = 60 * 864e5;
    const contactados = leerContactados();
    const viejos = [...perfiles.values()]
        .filter(p => { const f = p.ultimaActualizacion?.toDate?.(); return !f || f.getTime() < unAnio; })
        .sort((a, b) => (a.ultimaActualizacion?.toMillis?.() || 0) - (b.ultimaActualizacion?.toMillis?.() || 0));
    const pendientes = viejos.filter(p => !(contactados[p.id] && Date.now() - contactados[p.id] < sesentaDias));

    const mensaje = (p) => `Hola ${p.nombre}! Te escribo de Santa Ana Guía 👋 Tu anuncio${rubroCanonico(p.categoria) === 'Otros' ? '' : ` de ${rubroCanonico(p.categoria).toLowerCase()}`} sigue publicado y la gente lo ve: ${location.origin}${urlProfesional(p.id, p.nombre)}\n\n¿Tus datos siguen vigentes? Si querés, ahora podés sumar tus días y horarios y tu zona de trabajo, y descargar un código QR para tus volantes: entrá a la guía, tocá 👤 Mi perfil y después Editar. ¡Gracias!`;

    caja.innerHTML = `
        <h2>🕰️ Perfiles para reactivar (${pendientes.length})</h2>
        <p class="adm-ayuda">No se actualizan hace más de un año. "💬 Escribirle" abre WhatsApp con el mensaje listo; después tocá "Ya le escribí" y desaparece de la lista por 60 días.${viejos.length - pendientes.length ? ` (${viejos.length - pendientes.length} ya contactados)` : ''}</p>
        ${pendientes.map(p => `
            <div class="adm-item" data-id="${esc(p.id)}">
                <div class="adm-item__datos">
                    <div class="adm-item__nombre"><a href="${urlProfesional(p.id, p.nombre)}" target="_blank" rel="noopener">${esc(p.nombre)}</a></div>
                    <div class="adm-item__sub">${esc(rubroCanonico(p.categoria))} · ${p.ultimaActualizacion ? `actualizado el ${fecha(p.ultimaActualizacion)}` : 'sin fecha de actualización'}</div>
                </div>
                <div class="adm-item__acciones">
                    ${p.whatsapp ? `<a class="adm-boton" href="${esc(enlaceWhatsapp(p.whatsapp, mensaje(p)))}" target="_blank" rel="noopener">💬 Escribirle</a>` : ''}
                    <button class="adm-boton adm-boton--suave adm-contactado">✔ Ya le escribí</button>
                </div>
            </div>`).join('') || '<p>Todos los perfiles están al día. 🎉</p>'}`;

    caja.onclick = (e) => {
        const boton = e.target.closest('.adm-contactado');
        if (!boton) return;
        const item = boton.closest('.adm-item');
        const lista = leerContactados();
        lista[item.dataset.id] = Date.now();
        try { localStorage.setItem(CLAVE_CONTACTADOS, JSON.stringify(lista)); } catch (err) {}
        item.remove();
        aviso('✔ Anotado');
    };
}

// Qué busca la gente y no encuentra
function pintarBusquedas(docs) {
    const caja = document.getElementById('adm-busquedas');
    const conteo = new Map();
    docs.forEach(d => {
        const t = String(d.data().termino || '').trim().toLowerCase();
        if (t) conteo.set(t, (conteo.get(t) || 0) + 1);
    });
    const top = [...conteo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
    caja.innerHTML = `
        <h2>🔍 Lo que buscan y no encuentran</h2>
        <p class="adm-ayuda">Las últimas ${docs.length} búsquedas sin resultado, agrupadas. Sirve para saber qué rubros salir a buscar.</p>
        ${top.length ? `<div class="adm-chips">${top.map(([t, n]) => `<span class="adm-chip">${esc(t)} <b>${n}</b></span>`).join('')}</div>` : '<p>Todavía no hay búsquedas sin resultado.</p>'}`;
}

// Profesionales: verificar, destacar o borrar
function pintarPerfiles() {
    const caja = document.getElementById('adm-perfiles');
    caja.innerHTML = `
        <h2>👥 Profesionales (${perfiles.size})</h2>
        <p class="adm-ayuda"><strong>Verificado</strong> muestra el sello ✔ (por ejemplo, si confirmaste que el número es real). <strong>Destacado</strong> lo pone primero en la guía.</p>
        <input type="search" class="adm-buscar" placeholder="Buscar por nombre o rubro…" aria-label="Buscar profesional">
        <div class="adm-lista"></div>`;
    const lista = caja.querySelector('.adm-lista');
    const buscar = caja.querySelector('.adm-buscar');
    const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    const pintar = () => {
        const q = normalizar(buscar.value);
        const filas = [...perfiles.values()]
            .filter(p => !q || normalizar(`${p.nombre} ${p.categoria} ${rubroCanonico(p.categoria)}`).includes(q))
            .sort((a, b) => num(b.reportes) - num(a.reportes) || String(a.nombre).localeCompare(String(b.nombre), 'es'));
        lista.innerHTML = filas.map(p => `
            <div class="adm-item" data-id="${esc(p.id)}">
                <div class="adm-item__datos">
                    <div class="adm-item__nombre"><a href="${urlProfesional(p.id, p.nombre)}" target="_blank" rel="noopener">${esc(p.nombre)}</a></div>
                    <div class="adm-item__sub">${esc(rubroCanonico(p.categoria))} · 👁 ${num(p.vistas)} · 💬 ${num(p.clicsWhatsapp)} · 👍 ${num(p.recomendaciones)}${num(p.reportes) ? ` · ⚠️ ${num(p.reportes)}` : ''}</div>
                </div>
                <div class="adm-item__acciones">
                    <label class="adm-interruptor"><input type="checkbox" data-campo="verificado" ${p.verificado === true ? 'checked' : ''}> Verificado</label>
                    <label class="adm-interruptor"><input type="checkbox" data-campo="destacado" ${p.destacado === true ? 'checked' : ''}> Destacado</label>
                    <button class="adm-boton adm-boton--peligro adm-borrar">Borrar</button>
                </div>
            </div>`).join('') || '<p>No hay coincidencias.</p>';
    };
    buscar.addEventListener('input', pintar);
    pintar();

    lista.addEventListener('change', async (e) => {
        const casilla = e.target.closest('input[data-campo]');
        if (!casilla) return;
        const id = casilla.closest('.adm-item').dataset.id;
        const campo = casilla.dataset.campo;
        casilla.disabled = true;
        try {
            await updateDoc(doc(db, 'servicios', id), { [campo]: casilla.checked });
            perfiles.get(id)[campo] = casilla.checked;
            aviso(`✔ ${campo === 'verificado' ? 'Verificado' : 'Destacado'}: ${casilla.checked ? 'sí' : 'no'}`);
        } catch (err) {
            casilla.checked = !casilla.checked;
            aviso('⚠️ No se pudo guardar.');
        } finally {
            casilla.disabled = false;
        }
    });

    lista.addEventListener('click', async (e) => {
        const boton = e.target.closest('.adm-borrar');
        if (!boton) return;
        const item = boton.closest('.adm-item');
        const p = perfiles.get(item.dataset.id);
        if (!confirm(`¿Borrar definitivamente el anuncio de "${p.nombre}"? No se puede deshacer.`)) return;
        boton.disabled = true;
        try {
            await deleteDoc(doc(db, 'servicios', p.id));
            perfiles.delete(p.id);
            item.remove();
            aviso('🗑️ Anuncio borrado');
        } catch (err) {
            boton.disabled = false;
            aviso('⚠️ No se pudo borrar.');
        }
    });
}
