// ==========================================
// LA RED DEL BARRIO (/red): cada vecino de la guía es un punto sobre un
// anillo con los colores del arcoíris; cada hilo une a quien compra con a
// quien le compra (el campo "compraA" de la ficha, ver ficha.js).
// ==========================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";
import { GRUPOS_RUBROS, rubroCanonico, urlProfesional, iconoRubro } from "./rubros.js";
import { conexiones, estaOculto } from "./ficha.js";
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
activarAppCheck(app).catch(() => {});
const db = getFirestore(app);

const SVG = 'http://www.w3.org/2000/svg';
const C = 500, R = 390;                       // centro y radio del anillo
const ARCOIRIS = ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#4267ac', '#6a4c93'];
const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function el(nombre, attrs = {}, padre) {
    const n = document.createElementNS(SVG, nombre);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (padre) padre.appendChild(n);
    return n;
}

// Color del arcoíris para una posición entre 0 y 1
function colorEn(t) {
    const x = Math.min(Math.max(t, 0), 0.9999) * (ARCOIRIS.length - 1);
    const i = Math.floor(x), f = x - i;
    const a = ARCOIRIS[i].match(/\w\w/g).map(h => parseInt(h, 16));
    const b = ARCOIRIS[i + 1].match(/\w\w/g).map(h => parseInt(h, 16));
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
}

// Orden de los rubros en el anillo: primero servicios, después locales
const ORDEN_RUBRO = new Map(GRUPOS_RUBROS.flatMap(g => g.rubros.map(([r]) => r)).map((r, i) => [r, i]));

async function leer() {
    const snap = await getDocs(collection(db, 'servicios'));
    return snap.docs.map(d => ({ ...d.data(), id: d.id }))
        .filter(p => !estaOculto(p) && p.nombre)
        .map(p => ({ ...p, categoria: rubroCanonico(p.categoria) }))
        .sort((a, b) => ((ORDEN_RUBRO.get(a.categoria) ?? 999) - (ORDEN_RUBRO.get(b.categoria) ?? 999))
            || String(a.nombre).localeCompare(String(b.nombre), 'es'));
}

function dibujar(fichas) {
    const svg = $('red-svg');
    const enlaces = conexiones(fichas);
    const n = fichas.length;
    const pos = new Map();
    fichas.forEach((p, i) => {
        const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
        pos.set(p.id, { x: C + R * Math.cos(ang), y: C + R * Math.sin(ang), ang, color: colorEn(i / n), i });
    });
    const grado = new Map(fichas.map(p => [p.id, { compra: 0, leCompran: 0 }]));
    enlaces.forEach(({ de, a }) => { grado.get(de).compra++; grado.get(a).leCompran++; });

    // Anillo arcoíris de fondo
    const defs = el('defs', {}, svg);
    const brillo = el('radialGradient', { id: 'red-brillo' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#fff', 'stop-opacity': '1' }, brillo);
    el('stop', { offset: '100%', 'stop-color': '#fff', 'stop-opacity': '0' }, brillo);
    const anillo = el('g', { class: 'rb-anillo' }, svg);
    const segmentos = 72;
    for (let k = 0; k < segmentos; k++) {
        const a1 = (k / segmentos) * Math.PI * 2 - Math.PI / 2, a2 = ((k + 1.04) / segmentos) * Math.PI * 2 - Math.PI / 2;
        el('path', {
            d: `M ${C + R * Math.cos(a1)} ${C + R * Math.sin(a1)} A ${R} ${R} 0 0 1 ${C + R * Math.cos(a2)} ${C + R * Math.sin(a2)}`,
            stroke: colorEn(k / segmentos), 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round', opacity: .35,
        }, anillo);
    }

    // Centro: el lema
    const centro = el('g', { class: 'rb-centro' }, svg);
    el('text', { x: C, y: C - 18, 'text-anchor': 'middle', class: 'rb-centro__numero' }, centro).textContent = enlaces.length ? String(enlaces.length) : '🌱';
    el('text', { x: C, y: C + 26, 'text-anchor': 'middle', class: 'rb-centro__texto' }, centro).textContent = enlaces.length ? (enlaces.length === 1 ? 'conexión' : 'conexiones') : 'la red recién empieza';
    el('text', { x: C, y: C + 60, 'text-anchor': 'middle', class: 'rb-centro__lema' }, centro).textContent = 'Lo que se compra en el barrio, vuelve al barrio';

    // Hilos: curvas que pasan cerca del centro
    const hilos = el('g', { class: 'rb-hilos' }, svg);
    const caminos = [];
    enlaces.forEach(({ de, a }, k) => {
        const p1 = pos.get(de), p2 = pos.get(a);
        const cx = C + ((p1.x + p2.x) / 2 - C) * 0.25, cy = C + ((p1.y + p2.y) / 2 - C) * 0.25;
        const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
        const camino = el('path', { d, class: 'rb-hilo', stroke: p1.color, 'data-de': de, 'data-a': a }, hilos);
        caminos.push(camino);
        if (!reducir && k < 60) {
            // Una lucecita viaja de quien compra a quien vende: la plata que circula
            const luz = el('circle', { r: 6, fill: 'url(#red-brillo)', class: 'rb-luz', 'data-de': de, 'data-a': a }, hilos);
            // "begin" negativo: arranca ya en camino (si no, espera quieta en una esquina)
            el('animateMotion', { dur: `${2.6 + (k % 5) * 0.5}s`, repeatCount: 'indefinite', begin: `-${((k * 0.37) % 3).toFixed(2)}s`, path: d }, luz);
        }
    });

    // Lucecitas que giran por el anillo (también sin conexiones): la economía circular
    if (!reducir) {
        [0, 1, 2].forEach(k => {
            const luz = el('circle', { r: 9, fill: 'url(#red-brillo)', class: 'rb-orbita' }, svg);
            el('animateMotion', {
                dur: '14s', repeatCount: 'indefinite', begin: `${-k * 4.6}s`,
                path: `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} Z`,
            }, luz);
        });
    }

    // Puntos
    const nodos = el('g', { class: 'rb-nodos' }, svg);
    fichas.forEach(p => {
        const { x, y, color } = pos.get(p.id);
        const g = grado.get(p.id);
        const radio = Math.min(15 + (g.compra + g.leCompran) * 2.5, 28);
        const nodo = el('g', { class: 'rb-nodo', tabindex: 0, role: 'button', 'data-id': p.id, 'aria-label': `${p.nombre}, ${p.categoria}` }, nodos);
        el('circle', { cx: x, cy: y, r: radio + 10, class: 'rb-nodo__toque' }, nodo);
        el('circle', { cx: x, cy: y, r: radio, fill: color, class: 'rb-nodo__punto' }, nodo);
        if (radio >= 17) el('text', { x, y: y + 6, 'text-anchor': 'middle', class: 'rb-nodo__icono' }, nodo).textContent = iconoRubro(p.categoria);
        el('title', {}, nodo).textContent = `${p.nombre} · ${p.categoria}`;
    });

    return { enlaces, pos, grado };
}

function enfocar(id, fichas, datos) {
    const svg = $('red-svg');
    const porId = new Map(fichas.map(p => [p.id, p]));
    svg.classList.toggle('rb--enfocada', !!id);
    svg.querySelectorAll('.rb-nodo').forEach(n => {
        const vecino = id && datos.enlaces.some(e => (e.de === id && e.a === n.dataset.id) || (e.a === id && e.de === n.dataset.id));
        n.classList.toggle('activo', n.dataset.id === id);
        n.classList.toggle('vecino', !!vecino);
    });
    svg.querySelectorAll('.rb-hilo, .rb-luz').forEach(h => h.classList.toggle('activo', !!id && (h.dataset.de === id || h.dataset.a === id)));

    const detalle = $('red-detalle');
    if (!id) { detalle.hidden = true; return; }
    const p = porId.get(id);
    const compra = datos.enlaces.filter(e => e.de === id).map(e => porId.get(e.a));
    const leCompran = datos.enlaces.filter(e => e.a === id).map(e => porId.get(e.de));
    const chips = (lista) => lista.map(x => `<button type="button" class="red-chip" data-ir="${esc(x.id)}">${esc(x.nombre)}<small>${esc(x.categoria)}</small></button>`).join('');
    detalle.innerHTML = `
        <h2>${esc(iconoRubro(p.categoria))} ${esc(p.nombre)}</h2>
        <p class="red-detalle__rubro">${esc(p.categoria)}</p>
        ${leCompran.length ? `<p class="ficha-red__titulo">💚 Le compran o lo recomiendan:</p><div class="ficha-red__chips">${chips(leCompran)}</div>` : ''}
        ${compra.length ? `<p class="ficha-red__titulo">🛒 Le compra al barrio:</p><div class="ficha-red__chips">${chips(compra)}</div>` : ''}
        ${!compra.length && !leCompran.length ? '<p class="red-detalle__nada">Todavía no tiene conexiones en la red.</p>' : ''}
        <a class="red-boton" href="${esc(urlProfesional(p.id, p.nombre))}">Ver su ficha</a>`;
    detalle.hidden = false;
}

function pintarExtras(fichas, datos) {
    const rubros = new Set(fichas.map(p => p.categoria));
    const conRed = fichas.filter(p => { const g = datos.grado.get(p.id); return g.compra + g.leCompran > 0; }).length;
    $('red-numeros').innerHTML = [
        [fichas.length, 'vecinos en la guía'],
        [datos.enlaces.length, datos.enlaces.length === 1 ? 'conexión' : 'conexiones'],
        [conRed, 'ya están en la red'],
        [rubros.size, 'rubros'],
    ].map(([v, t]) => `<div class="red-numero"><strong>${v}</strong><span>${t}</span></div>`).join('');

    $('red-vacia').hidden = datos.enlaces.length > 0;

    const ranking = fichas.map(p => ({ p, n: datos.grado.get(p.id).leCompran })).filter(x => x.n > 0)
        .sort((a, b) => b.n - a.n).slice(0, 8);
    $('red-destacados').hidden = !ranking.length;
    $('red-ranking').innerHTML = ranking.map(({ p, n }) =>
        `<li><a href="${esc(urlProfesional(p.id, p.nombre))}">${esc(iconoRubro(p.categoria))} ${esc(p.nombre)}</a> <span>${n} ${n === 1 ? 'vecino' : 'vecinos'}</span></li>`).join('');

    // Leyenda: los rubros con su color en el anillo
    const vistos = new Map();
    fichas.forEach(p => { if (!vistos.has(p.categoria)) vistos.set(p.categoria, datos.pos.get(p.id).color); });
    $('red-leyenda').innerHTML = [...vistos].map(([r, c]) =>
        `<span class="red-leyenda__item"><i style="background:${c}"></i>${esc(iconoRubro(r))} ${esc(r)}</span>`).join('');
}

try {
    const fichas = await leer();
    const datos = dibujar(fichas);
    pintarExtras(fichas, datos);
    let elegido = null;
    const elegir = (id) => { elegido = id === elegido ? null : id; enfocar(elegido, fichas, datos); };
    $('red-svg').addEventListener('click', (e) => {
        const nodo = e.target.closest('.rb-nodo');
        elegir(nodo ? nodo.dataset.id : null);
    });
    $('red-svg').addEventListener('keydown', (e) => {
        const nodo = e.target.closest('.rb-nodo');
        if (nodo && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); elegir(nodo.dataset.id); }
    });
    $('red-detalle').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ir]');
        if (b) { elegido = null; elegir(b.dataset.ir); $('red-svg').scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'center' }); }
    });
} catch (e) {
    $('red-numeros').innerHTML = '<p class="red-error">No pudimos cargar la red. Revisá tu conexión y volvé a intentar.</p>';
}
