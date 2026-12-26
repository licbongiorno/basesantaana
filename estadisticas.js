import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";
import { RUBROS, rubroCanonico, urlProfesional } from "./rubros.js";
import { activarAppCheck } from "./appcheck.js";

// Misma configuración pública que app.js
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
const contenido = document.getElementById('est-contenido');

try {
    const tema = localStorage.getItem('theme');
    if (tema === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
} catch (e) {}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n) || 0;
const fmt = (n) => n.toLocaleString('es-AR');
const pct = (a, b) => b > 0 ? `${(a / b * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %` : '—';

function tabla(columnas, filas) {
    const th = columnas.map(c => `<th class="${c.num ? 'num' : ''}">${c.titulo}</th>`).join('');
    const tr = filas.map(f => `<tr>${columnas.map(c => `<td class="${c.num ? 'num' : ''} ${c.clase || ''}">${c.valor(f)}</td>`).join('')}</tr>`).join('');
    return `<div class="est-tabla-scroll" tabindex="0"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

async function cargar() {
    const snap = await getDocs(collection(db, 'servicios'));
    const oficiales = RUBROS.filter(r => r !== 'Otros');
    // Los nombres de rubro viejos se agrupan con su equivalente actual (ver rubros.js)
    const perfiles = snap.docs.map(d => ({ id: d.id, ...d.data() })).map(p => ({ ...p, categoria: rubroCanonico(p.categoria) }));

    const totalVistas = perfiles.reduce((s, p) => s + num(p.vistas), 0);
    const totalClics = perfiles.reduce((s, p) => s + num(p.clicsWhatsapp), 0);
    const totalRecomendaciones = perfiles.reduce((s, p) => s + num(p.recomendaciones), 0);

    // Por rubro
    const porRubro = {};
    perfiles.forEach(p => {
        const r = p.categoria;
        porRubro[r] ??= { rubro: r, perfiles: 0, vistas: 0, clics: 0 };
        porRubro[r].perfiles++; porRubro[r].vistas += num(p.vistas); porRubro[r].clics += num(p.clicsWhatsapp);
    });
    const rubros = Object.values(porRubro).sort((a, b) => b.clics - a.clics || b.vistas - a.vistas);
    const faltantes = oficiales.filter(r => !porRubro[r]);

    const top = [...perfiles].sort((a, b) => num(b.clicsWhatsapp) - num(a.clicsWhatsapp) || num(b.vistas) - num(a.vistas)).slice(0, 10);

    const unAnio = Date.now() - 365 * 24 * 3600 * 1000;
    const desactualizados = perfiles.filter(p => {
        const f = p.ultimaActualizacion?.toDate?.();
        return !f || f.getTime() < unAnio;
    });
    const verificados = perfiles.filter(p => p.verificado === true).length;
    const conAvisos = perfiles.filter(p => num(p.reportes) > 0).sort((a, b) => num(b.reportes) - num(a.reportes));

    contenido.innerHTML = `
        <div class="est-kpis">
            <div class="est-kpi"><div class="est-kpi__valor">${fmt(perfiles.length)}</div><div class="est-kpi__etiqueta">Profesionales</div></div>
            <div class="est-kpi"><div class="est-kpi__valor">${fmt(totalVistas)}</div><div class="est-kpi__etiqueta">Perfiles vistos</div></div>
            <div class="est-kpi"><div class="est-kpi__valor">${fmt(totalClics)}</div><div class="est-kpi__etiqueta">Contactos por WhatsApp</div></div>
            <div class="est-kpi"><div class="est-kpi__valor">${pct(totalClics, totalVistas)}</div><div class="est-kpi__etiqueta">Contactos por cada perfil visto</div></div>
            <div class="est-kpi"><div class="est-kpi__valor">${fmt(totalRecomendaciones)}</div><div class="est-kpi__etiqueta">Recomendaciones de vecinos</div></div>
            <div class="est-kpi"><div class="est-kpi__valor">${fmt(verificados)}</div><div class="est-kpi__etiqueta">Verificados</div></div>
        </div>

        <section class="est-seccion">
            <h2>Por rubro</h2>
            <p class="est-ayuda">Ordenado por contactos de WhatsApp. Las vistas y los clics se cuentan desde la actualización de diciembre de 2026.</p>
            ${tabla([
                { titulo: 'Rubro', valor: r => esc(r.rubro), clase: 'nombre' },
                { titulo: 'Profesionales', valor: r => fmt(r.perfiles), num: true },
                { titulo: 'Vistas', valor: r => fmt(r.vistas), num: true },
                { titulo: 'WhatsApp', valor: r => fmt(r.clics), num: true },
                { titulo: 'Contacto / vista', valor: r => pct(r.clics, r.vistas), num: true },
            ], rubros)}
        </section>

        <section class="est-seccion">
            <h2>Avisos de datos incorrectos: ${fmt(conAvisos.length)} ${conAvisos.length === 1 ? 'perfil' : 'perfiles'}</h2>
            <p class="est-ayuda">Vecinos que avisaron que un WhatsApp no anda, que alguien ya no trabaja o que hay datos equivocados. El motivo y el detalle de cada aviso están en la colección <strong>reportes</strong> de la consola de Firebase. Cuando lo resuelvas, podés poner <strong>reportes</strong> en 0 en el perfil.</p>
            ${conAvisos.length ? tabla([
                { titulo: 'Profesional', valor: p => `<a href="${urlProfesional(p.id, p.nombre)}">${esc(p.nombre)}</a>`, clase: 'nombre' },
                { titulo: 'Rubro', valor: p => esc(p.categoria) },
                { titulo: 'Avisos', valor: p => fmt(num(p.reportes)), num: true },
            ], conAvisos) : '<p>No hay avisos. 🎉</p>'}
        </section>

        <section class="est-seccion">
            <h2>Rubros sin profesionales</h2>
            <p class="est-ayuda">Rubros del formulario que todavía no tienen a nadie. Para ver qué busca la gente y no encuentra, abrí la colección <strong>busquedas_sin_resultado</strong> en la consola de Firebase.</p>
            ${faltantes.length ? `<div class="est-chips">${faltantes.map(r => `<span class="est-chip">${esc(r)}</span>`).join('')}</div>` : '<p>Todos los rubros tienen al menos un profesional. 🎉</p>'}
        </section>

        <section class="est-seccion">
            <h2>Los 10 más contactados</h2>
            ${tabla([
                { titulo: 'Profesional', valor: p => `<a href="${urlProfesional(p.id, p.nombre)}">${esc(p.nombre)}</a>${p.verificado === true ? ' ✔' : ''}`, clase: 'nombre' },
                { titulo: 'Rubro', valor: p => esc(p.categoria) },
                { titulo: 'Vistas', valor: p => fmt(num(p.vistas)), num: true },
                { titulo: 'WhatsApp', valor: p => fmt(num(p.clicsWhatsapp)), num: true },
            ], top)}
        </section>

        <section class="est-seccion">
            <h2>Para revisar: ${fmt(desactualizados.length)} perfiles sin actualizar hace más de un año</h2>
            <p class="est-ayuda">Puede que hayan cambiado de número o dejado de trabajar. Vale la pena escribirles.</p>
            ${desactualizados.length ? tabla([
                { titulo: 'Profesional', valor: p => `<a href="${urlProfesional(p.id, p.nombre)}">${esc(p.nombre)}</a>`, clase: 'nombre' },
                { titulo: 'Rubro', valor: p => esc(p.categoria) },
                { titulo: 'Última actualización', valor: p => { const f = p.ultimaActualizacion?.toDate?.(); return f ? f.toLocaleDateString('es-AR') : 'Sin fecha'; } },
            ], desactualizados) : '<p>Todos los perfiles se actualizaron en el último año.</p>'}
        </section>
    `;
}

cargar().catch(() => {
    contenido.innerHTML = '<p class="est-estado">No se pudieron cargar los datos. Probá recargar la página.</p>';
});
