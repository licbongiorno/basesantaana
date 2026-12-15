// ==========================================
// AGENDA DEL BARRIO: ferias, aperturas y eventos.
// La publica quien tiene una ficha en la guía (ver firestore.rules, /eventos).
// app.js la carga sin apuro: no frena el directorio.
// ==========================================

import { getFirestore, collection, query, where, orderBy, limit, getDocs, addDoc, deleteDoc, doc, serverTimestamp, Timestamp }
    from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";

const ZONA = 'America/Argentina/Cordoba';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fechaDe = (e) => (e && e.fecha && typeof e.fecha.toDate === 'function' ? e.fecha.toDate() : null);
const formato = (f, opciones) => new Intl.DateTimeFormat('es-AR', { timeZone: ZONA, ...opciones }).format(f);

/** "Sáb 20 dic · 18:00" */
export function textoFecha(f) {
    const dia = formato(f, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
    return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${formato(f, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

/** Enlace para sumar el evento al calendario de Google (dura 2 horas). */
export function enlaceCalendario(e) {
    const f = fechaDe(e);
    if (!f) return '';
    const iso = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const p = new URLSearchParams({
        action: 'TEMPLATE', text: e.titulo || 'Evento del barrio',
        dates: `${iso(f)}/${iso(new Date(+f + 2 * 3600e3))}`,
        location: e.lugar || 'Villa Parque Santa Ana, Córdoba',
        details: `${e.descripcion || ''}\n\nVisto en Santa Ana Guía: https://basesantaana.vercel.app/`.trim(),
    });
    return `https://calendar.google.com/calendar/render?${p}`;
}

function tarjetaEvento(e, organizador, { conBorrar = false } = {}) {
    const f = fechaDe(e);
    if (!f) return '';
    const dia = formato(f, { day: 'numeric' });
    const mes = formato(f, { month: 'short' }).replace('.', '');
    return `<article class="evento" data-evento="${esc(e.id)}">
        <div class="evento__fecha" aria-hidden="true"><span>${esc(dia)}</span><small>${esc(mes)}</small></div>
        <div class="evento__cuerpo">
            <h3 class="evento__titulo">${esc(e.titulo)}</h3>
            <p class="evento__cuando">🕒 ${esc(textoFecha(f))}${e.lugar ? ` · 📍 ${esc(e.lugar)}` : ''}</p>
            ${e.descripcion ? `<p class="evento__texto">${esc(e.descripcion)}</p>` : ''}
            <div class="evento__acciones">
                ${organizador ? `<button type="button" class="evento__organiza" data-ficha="${esc(organizador.id)}">Organiza: <strong>${esc(organizador.nombre)}</strong></button>` : ''}
                <a class="evento__agendar" href="${esc(enlaceCalendario(e))}" target="_blank" rel="noopener">📅 Agendar</a>
                ${conBorrar ? `<button type="button" class="evento__borrar" data-borrar="${esc(e.id)}">🗑 Borrar</button>` : ''}
            </div>
        </div>
    </article>`;
}

async function proximos(db, cantidad = 12) {
    const desde = Timestamp.fromDate(new Date(Date.now() - 3 * 3600e3)); // sigue visible un rato después de empezar
    const snap = await getDocs(query(collection(db, 'eventos'), where('fecha', '>=', desde), orderBy('fecha'), limit(cantidad)));
    return snap.docs.map(d => ({ ...d.data(), id: d.id }));
}

/**
 * Franja "Agenda del barrio" arriba de la lista. Si no hay eventos (o las
 * reglas todavía no están publicadas) queda oculta.
 */
export async function pintarAgenda({ app, contenedor, servicios, alAbrirFicha, alPublicar }) {
    if (!contenedor) return;
    const lista = contenedor.querySelector('.agenda__lista');
    let eventos = [];
    try { eventos = await proximos(getFirestore(app)); } catch (e) { eventos = []; }
    const porId = new Map((servicios() || []).map(p => [p.id, p]));
    // Solo eventos de fichas que siguen en la guía
    eventos = eventos.filter(e => porId.has(e.servicioId));
    if (!eventos.length) { contenedor.hidden = true; return; }
    lista.innerHTML = eventos.map(e => tarjetaEvento(e, porId.get(e.servicioId))).join('')
        + `<button type="button" class="evento evento--sumar"><span aria-hidden="true">➕</span> ¿Organizás algo en el barrio?<small>Publicalo desde Mi perfil → Agenda</small></button>`;
    contenedor.hidden = false;
    if (!contenedor.dataset.listo) {
        contenedor.dataset.listo = '1';
        lista.addEventListener('click', (ev) => {
            const org = ev.target.closest('[data-ficha]');
            if (org) return alAbrirFicha(org.dataset.ficha);
            if (ev.target.closest('.evento--sumar')) alPublicar();
        });
    }
}

/**
 * Pestaña "Agenda" de Mi perfil: publicar un evento a nombre de una de mis
 * fichas y ver/borrar los que ya publiqué.
 */
export async function pintarMisEventos({ app, contenedor, uid, misFichas, aviso, alCambiar }) {
    if (!contenedor) return;
    const db = getFirestore(app);
    const fichas = [...misFichas.entries()];
    if (!fichas.length) {
        contenedor.innerHTML = `<p class="texto-muted">Para publicar en la agenda del barrio primero creá tu ficha en "Mis Anuncios".</p>`;
        return;
    }
    const manana = new Date(Date.now() + 864e5);
    manana.setHours(18, 0, 0, 0);
    const valorFecha = (d) => new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    contenedor.innerHTML = `
        <form class="form-evento" id="form-evento">
            <p class="ficha-form__ayuda">Ferias, aperturas, promociones de un día, clases abiertas… Aparece en la portada hasta que pasa.</p>
            <div class="grupo-input"><label for="evento-titulo">Qué es *</label><input id="evento-titulo" maxlength="80" minlength="3" required placeholder="Ej: Feria de emprendedores en la plaza"></div>
            <div class="responsive-row">
                <div class="grupo-input flex-1"><label for="evento-fecha">Día y hora *</label><input type="datetime-local" id="evento-fecha" required value="${valorFecha(manana)}" min="${valorFecha(new Date())}"></div>
                <div class="grupo-input flex-1"><label for="evento-lugar">Dónde</label><input id="evento-lugar" maxlength="120" placeholder="Ej: Plaza central"></div>
            </div>
            <div class="grupo-input"><label for="evento-descripcion">Detalle</label><textarea id="evento-descripcion" rows="3" maxlength="500"></textarea></div>
            <div class="grupo-input"${fichas.length === 1 ? ' hidden' : ''}><label for="evento-ficha">Lo organiza</label>
                <select id="evento-ficha">${fichas.map(([id, d]) => `<option value="${esc(id)}">${esc(d.nombre)}</option>`).join('')}</select></div>
            <button type="submit" class="btn-whatsapp rounded-button">📅 Publicar en la agenda</button>
        </form>
        <h4 class="mis-eventos__titulo">Mis eventos</h4>
        <div id="mis-eventos-lista" class="mis-eventos"><p class="texto-muted">Cargando…</p></div>`;

    const listaEl = contenedor.querySelector('#mis-eventos-lista');
    const recargar = async () => {
        try {
            const snap = await getDocs(query(collection(db, 'eventos'), where('usuarioId', '==', uid)));
            const ahora = Date.now() - 3 * 3600e3;
            const mios = snap.docs.map(d => ({ ...d.data(), id: d.id }))
                .filter(e => fechaDe(e) && +fechaDe(e) >= ahora)
                .sort((a, b) => fechaDe(a) - fechaDe(b));
            listaEl.innerHTML = mios.length
                ? mios.map(e => tarjetaEvento(e, misFichas.has(e.servicioId) ? { id: e.servicioId, nombre: misFichas.get(e.servicioId).nombre } : null, { conBorrar: true })).join('')
                : '<p class="texto-muted">No tenés eventos próximos.</p>';
        } catch (e) {
            listaEl.innerHTML = '<p class="texto-muted">La agenda se activa cuando se publiquen las reglas nuevas de la guía.</p>';
        }
    };
    recargar();

    contenedor.querySelector('#form-evento').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const boton = ev.target.querySelector('button[type=submit]');
        const fecha = new Date(contenedor.querySelector('#evento-fecha').value);
        if (isNaN(fecha)) return aviso('⚠️ Elegí el día y la hora.');
        if (+fecha < Date.now() - 3600e3) return aviso('⚠️ La fecha ya pasó.');
        if (+fecha > Date.now() + 365 * 864e5) return aviso('⚠️ Se puede publicar hasta un año para adelante.');
        const lugar = contenedor.querySelector('#evento-lugar').value.trim();
        const descripcion = contenedor.querySelector('#evento-descripcion').value.trim();
        const datos = {
            titulo: contenedor.querySelector('#evento-titulo').value.trim().slice(0, 80),
            fecha: Timestamp.fromDate(fecha),
            servicioId: contenedor.querySelector('#evento-ficha').value,
            usuarioId: uid,
            creado: serverTimestamp(),
            ...(lugar ? { lugar: lugar.slice(0, 120) } : {}),
            ...(descripcion ? { descripcion: descripcion.slice(0, 500) } : {}),
        };
        if (datos.titulo.length < 3) return aviso('⚠️ Contá en pocas palabras qué es.');
        boton.disabled = true;
        try {
            await addDoc(collection(db, 'eventos'), datos);
            aviso('✅ ¡Listo! Ya está en la agenda del barrio.');
            ev.target.reset();
            contenedor.querySelector('#evento-fecha').value = valorFecha(manana);
            recargar();
            alCambiar();
        } catch (e) {
            aviso(e && e.code === 'permission-denied'
                ? '⚠️ La agenda todavía no está activada en la guía. Avisale al administrador.'
                : '⚠️ No se pudo publicar. Revisá tu conexión.');
        } finally { boton.disabled = false; }
    });

    listaEl.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-borrar]');
        if (!b || !confirm('¿Borrar este evento de la agenda?')) return;
        try { await deleteDoc(doc(db, 'eventos', b.dataset.borrar)); aviso('🗑 Evento borrado.'); recargar(); alCambiar(); }
        catch (e) { aviso('⚠️ No se pudo borrar.'); }
    });
}
