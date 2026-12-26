import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { RUBROS, GRUPOS_RUBROS, iconoRubro, rubroCanonico, rubroSugerido, urlRubro, urlProfesional, enlaceInvitacion } from "./rubros.js";
// Firestore "lite": un tercio del tamaño de la versión completa. No trae caché
// offline propia; la reemplaza la copia de la lista que se guarda en este navegador.
import { getFirestore, collection, addDoc, getDocs, getDoc, doc, updateDoc, deleteDoc, query, where, serverTimestamp, setDoc, increment } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";
import * as fsLite from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js";
import { abrirReporte } from "./reportar.js";
import { indexar, buscar } from "./buscar.js";
import { completitudFicha, mesesSinActualizar, compraADe, htmlFichaExtra, htmlRedFicha, beneficioDe, textoConFormato, pintarAbiertos, estadoApertura, estaOculto, logoDe, tieneUbicacion, distanciaKm } from "./ficha.js";
import { yaRecomendo, alternarRecomendacion, pintarBoton } from "./recomendar.js";
import { activarAppCheck } from "./appcheck.js";

// ==========================================
// INTRO — el arcoíris arma la red del barrio (ver style.css).
// Qué versión se muestra lo decide el script que está junto a la intro en
// index.html; acá solo se cierra: cuando cargó el directorio y la red terminó
// de armarse, al tocar "Saltar intro", o como máximo poco después.
// ==========================================
(function initSplash() {
    const splash = document.getElementById('splash-screen');
    if (!splash) return;

    const quitar = () => splash.remove();
    const MIN_MS = Number(splash.dataset.minimo) || 1200;
    const MAX_MS = MIN_MS + 1500; // si el directorio tarda, no esperar de más
    let ocultado = false;

    const ocultar = () => {
        if (ocultado) return;
        ocultado = true;
        splash.classList.add('fade-out');
        splash.addEventListener('transitionend', quitar, { once: true });
        setTimeout(quitar, 1000); // por si transitionend no se dispara
    };

    splash.querySelector('.splash-saltar')?.addEventListener('click', ocultar);
    window.addEventListener('directorio:listo', () => {
        setTimeout(ocultar, Math.max(0, MIN_MS - performance.now()));
    }, { once: true });
    setTimeout(ocultar, Math.max(0, MAX_MS - performance.now()));
})();

const firebaseConfig = {
  apiKey: "AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ",
  authDomain: "directorio-santa-ana.firebaseapp.com",
  projectId: "directorio-santa-ana",
  storageBucket: "directorio-santa-ana.firebasestorage.app",
  messagingSenderId: "789802339881",
  appId: "1:789802339881:web:b9e74a336814fec3d55638"
};

const app = initializeApp(firebaseConfig);
await activarAppCheck(app); // apagado hasta cargar la clave (ver appcheck.js)
const db = getFirestore(app);

// ==========================================
// INICIO DE SESIÓN BAJO DEMANDA
// La mayoría de la gente solo mira profesionales, así que el módulo de
// inicio de sesión (~40 KB) se baja recién cuando hace falta: al abrir
// "Publicar" o si este navegador ya tenía una sesión iniciada.
// ==========================================
const CLAVE_SESION = 'sesionIniciada';
let authPromesa = null;
let authMod = null;
let auth = null;

function cargarAuth() {
    authPromesa ??= import("https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js").then((m) => {
        authMod = m;
        // Igual que getAuth(), pero sin cargar al inicio el iframe de Google (~130 KB):
        // el "resolver" del popup se pasa recién al tocar "Continuar con Google".
        auth = m.initializeAuth(app, {
            persistence: [m.indexedDBLocalPersistence, m.browserLocalPersistence, m.browserSessionPersistence]
        });
        m.onAuthStateChanged(auth, alCambiarSesion);
        return m;
    }).catch((e) => { authPromesa = null; throw e; });
    return authPromesa;
}

function leerLocal(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }
function guardarLocal(clave, valor) { try { localStorage.setItem(clave, valor); } catch (e) {} }

// ==========================================
// APP INSTALABLE (service worker en sw.js)
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
let pedidoInstalar = null;
const btnInstalar = document.getElementById('btn-instalar');
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoInstalar = e;
    if (btnInstalar) btnInstalar.hidden = false;
});
if (btnInstalar) {
    btnInstalar.addEventListener('click', async () => {
        if (!pedidoInstalar) return;
        pedidoInstalar.prompt();
        await pedidoInstalar.userChoice.catch(() => {});
        pedidoInstalar = null;
        btnInstalar.hidden = true;
    });
}
window.addEventListener('appinstalled', () => { if (btnInstalar) btnInstalar.hidden = true; mostrarToast('📲 ¡Listo! Ya tenés Santa Ana Guía en tu celular.'); });

// ¿Este navegador tenía una sesión iniciada? Entonces se carga ya, para mostrar sus favoritos.
(async () => {
    const marca = leerLocal(CLAVE_SESION);
    let habiaSesion = marca === '1';
    // Sesiones de antes de este cambio: no tienen la marca, se reconocen por la base de Firebase
    if (marca === null && indexedDB.databases) {
        try { habiaSesion = (await indexedDB.databases()).some(d => d.name === 'firebaseLocalStorageDb'); } catch (e) {}
    }
    if (habiaSesion) cargarAuth().catch(() => {});
})();

// ==========================================
// ARQUITECTURA DE ESTADO
// ==========================================
let serviciosCargados = false; 

// Los favoritos ("guardados") viven en este dispositivo y no necesitan cuenta.
// Si la persona inicia sesión, además se copian a su cuenta (y se juntan).
const CLAVE_FAVORITOS = 'favoritosLocal';
const EstadoDirectorio = (() => {
    const servicios = new Map();
    let favoritos = new Set();
    try { favoritos = new Set(JSON.parse(localStorage.getItem(CLAVE_FAVORITOS) || '[]')); } catch (e) {}
    const guardar = () => { try { localStorage.setItem(CLAVE_FAVORITOS, JSON.stringify([...favoritos].slice(0, 500))); } catch (e) {} };

    return {
        setServicios: (dataArray) => {
            servicios.clear();
            dataArray.forEach(item => servicios.set(item.id, item));
        },
        getServicio: (id) => servicios.get(id),
        getServicios: () => Array.from(servicios.values()),
        setFavoritos: (favArray) => {
            favoritos = new Set(favArray || []);
            guardar();
        },
        getFavoritos: () => Array.from(favoritos),
        toggleFavorito: (id) => {
            if (favoritos.has(id)) {
                favoritos.delete(id);
            } else {
                favoritos.add(id);
            }
            guardar();
            return Array.from(favoritos);
        }
    };
})();

// Repinta los corazones de las tarjetas (por ejemplo, después de iniciar sesión)
function pintarCorazones() {
    const favs = new Set(EstadoDirectorio.getFavoritos());
    document.querySelectorAll('.tarjeta-servicio[data-id] .btn-fav-card').forEach(b => {
        const es = favs.has(b.dataset.id);
        b.classList.toggle('active', es);
        b.innerHTML = es ? SVG_HEART_FILLED : SVG_HEART_EMPTY;
    });
}

// ==========================================
// UTILIDADES, TOAST Y CUSTOM CONFIRM
// ==========================================
// Texto de los usuarios → HTML seguro. Escapa también las comillas: si no, un
// enlace con comillas podría salirse del atributo y meter código en la página.
function sanitize(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function quitarAcentos(str) {
    if (!str) return '';
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function esUrlSegura(url) {
    if (!url) return false;
    try {
        const parsed = new URL(url);
        return ['https:', 'http:', 'mailto:', 'tel:'].includes(parsed.protocol);
    } catch (e) {
        return false;
    }
}

function obtenerEnlaceSeguro(url, fallback = '#') {
    return esUrlSegura(url) ? url : fallback;
}

function formatearEnlace(url, plataforma) {
    if (!url) return '';
    let enlace = url.trim();
    let urlFinal = '';
    
    if (enlace.startsWith('http://') || enlace.startsWith('https://')) {
        urlFinal = sanitize(enlace);
    } else if (plataforma === 'facebook') {
        if (enlace.includes('facebook.com')) urlFinal = sanitize('https://' + enlace);
        else urlFinal = sanitize('https://www.facebook.com/' + enlace);
    } else if (plataforma === 'instagram') {
        if (enlace.includes('instagram.com')) urlFinal = sanitize('https://' + enlace);
        else {
            enlace = enlace.replace('@', '');
            urlFinal = sanitize('https://www.instagram.com/' + enlace);
        }
    } else {
        urlFinal = sanitize(enlace);
    }
    
    return obtenerEnlaceSeguro(urlFinal);
}

// Normaliza un WhatsApp argentino a 10 dígitos (característica + número, sin 0 ni 15).
// Acepta "351 612-3456", "0351 15 612 3456", "+54 9 351 6123456", "5493516123456", etc.
function normalizarWhatsapp(raw) {
    const texto = String(raw || '').trim();
    let d = texto.replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);

    const internacional = texto.startsWith('+') || texto.startsWith('00');
    if (d.startsWith('549')) d = d.slice(3);
    else if (d.startsWith('54') && (internacional || d.length > 11)) d = d.slice(2);
    else if (internacional) {
        return { valido: false, numero: '', mensaje: 'Por ahora solo se aceptan números de Argentina (+54).' };
    }

    if (d.startsWith('0')) d = d.slice(1);

    // Quitar el "15" después de la característica (de 3, 4 o 2 dígitos)
    if (d.length === 12) {
        for (const largoArea of [3, 4, 2]) {
            if (d.substr(largoArea, 2) === '15') { d = d.slice(0, largoArea) + d.slice(largoArea + 2); break; }
        }
    }

    if (d.length !== 10) {
        return { valido: false, numero: d, mensaje: 'Revisá el número: tiene que tener la característica y el número, sin el 0 ni el 15 (ej: 351 612 3456).' };
    }
    return { valido: true, numero: d, mensaje: `Te van a escribir al +54 9 ${d}` };
}

function formatearWhatsapp(numero) {
    if (!numero) return '';
    let limpio = String(numero).replace(/\D/g, ''); 
    if (!limpio.startsWith('549') && !limpio.startsWith('54')) {
        limpio = '549' + limpio;
    }
    return limpio;
}

// Opciones del selector de rubro del formulario, desde la lista oficial
(function poblarRubrosFormulario() {
    const select = document.getElementById('categoria');
    if (!select) return;
    // Agrupados: servicios por un lado, locales y comercios por otro
    GRUPOS_RUBROS.forEach(g => {
        const grupo = document.createElement('optgroup');
        grupo.label = g.titulo;
        g.rubros.forEach(([r]) => grupo.appendChild(new Option(r, r)));
        select.appendChild(grupo);
    });
    select.appendChild(new Option('Otros', 'Otros'));
})();

// Muestra debajo del campo a qué número van a escribir (o qué corregir)
function actualizarAyudaWhatsapp() {
    const input = document.getElementById('whatsapp');
    const ayuda = document.getElementById('whatsapp-ayuda');
    if (!input || !ayuda) return;
    if (!input.value.trim()) { ayuda.textContent = ''; ayuda.classList.remove('ayuda-campo--error'); return; }
    const wa = normalizarWhatsapp(input.value);
    ayuda.textContent = wa.mensaje;
    ayuda.classList.toggle('ayuda-campo--error', !wa.valido);
    input.setAttribute('aria-invalid', wa.valido ? 'false' : 'true');
}
document.getElementById('whatsapp')?.addEventListener('input', actualizarAyudaWhatsapp);

window.mostrarToast = function(mensaje) {
    let toast = document.getElementById('toast-msg');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-msg';
        toast.className = 'toast-container';
        document.body.appendChild(toast);
    }
    toast.innerText = mensaje;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 2000);
};

// Mantiene el foco del teclado (Tab / Shift+Tab) dentro de un contenedor
function atraparFoco(e, contenedor) {
    const focusables = [...contenedor.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(el => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const primero = focusables[0];
    const ultimo = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
        ultimo.focus();
        e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
        primero.focus();
        e.preventDefault();
    } else if (!contenedor.contains(document.activeElement)) {
        primero.focus();
        e.preventDefault();
    }
}

// Enfoca un elemento apenas sea visible (las ventanas entran con una animación
// y el navegador ignora focus() mientras el elemento sigue invisible)
function enfocarCuandoVisible(el, intentosRestantes = 20) {
    if (!el) return;
    el.focus();
    if (document.activeElement !== el && intentosRestantes > 0) {
        setTimeout(() => enfocarCuandoVisible(el, intentosRestantes - 1), 30);
    }
}

// Devuelve el foco al elemento que abrió una ventana, si sigue en la página
function devolverFoco(el) {
    if (el && document.contains(el) && typeof el.focus === 'function') el.focus();
}

window.mostrarConfirm = function(mensaje, onAceptar) {
    const overlay = document.getElementById('confirm-overlay');
    if (!overlay) return;

    const focoPrevio = document.activeElement;
    document.getElementById('confirm-msg').textContent = mensaje;
    overlay.classList.add('active');
    overlay.setAttribute('aria-hidden', 'false');

    const ok = document.getElementById('confirm-ok');
    const cancel = document.getElementById('confirm-cancel');

    const alTeclear = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cleanup(); }
        else if (e.key === 'Tab') { atraparFoco(e, overlay); }
    };

    const cleanup = () => {
        overlay.classList.remove('active');
        overlay.setAttribute('aria-hidden', 'true');
        document.removeEventListener('keydown', alTeclear, true);
        devolverFoco(focoPrevio);
    };

    document.addEventListener('keydown', alTeclear, true);
    ok.onclick = () => { cleanup(); onAceptar(); };
    cancel.onclick = cleanup;
    // Foco en "Cancelar": es la opción segura si se presiona Enter sin querer
    setTimeout(() => enfocarCuandoVisible(cancel), 50);
};

// ==========================================
// METADATOS SEO (título, descripción, canonical, Open Graph)
// ==========================================
const SITIO_URL = 'https://basesantaana.vercel.app/';
const SITIO_ORIGEN = 'https://basesantaana.vercel.app';

function metaSEO(selector) { return document.querySelector(selector); }

const SEO_ORIGINAL = {
    titulo: document.title,
    descripcion: metaSEO('meta[name="description"]')?.getAttribute('content') || '',
    url: metaSEO('link[rel="canonical"]')?.getAttribute('href') || SITIO_URL
};

function aplicarSEO({ titulo, descripcion, url }) {
    document.title = titulo;
    metaSEO('meta[name="description"]')?.setAttribute('content', descripcion);
    metaSEO('meta[property="og:title"]')?.setAttribute('content', titulo);
    metaSEO('meta[property="og:description"]')?.setAttribute('content', descripcion);
    metaSEO('link[rel="canonical"]')?.setAttribute('href', url);
    metaSEO('meta[property="og:url"]')?.setAttribute('content', url);
}

// SEO del listado: si hay un rubro elegido, la página "es" ese rubro
function seoListado() {
    const rubro = new URLSearchParams(window.location.search).get('rubro');
    if (!rubro) return SEO_ORIGINAL;
    return {
        titulo: `${rubro} en Villa Parque Santa Ana | Santa Ana Guía`,
        descripcion: `Profesionales de ${rubro} en Villa Parque Santa Ana, Córdoba. Contacto directo por WhatsApp.`,
        url: SITIO_ORIGEN + urlRubro(rubroCanonico(rubro))
    };
}

// Devuelve la URL actual cambiando solo los parámetros indicados (null = quitar)
function urlConParametros(cambios) {
    const params = new URLSearchParams(window.location.search);
    for (const [clave, valor] of Object.entries(cambios)) {
        if (valor === null || valor === undefined || valor === '') params.delete(clave);
        else params.set(clave, valor);
    }
    const qs = params.toString();
    return window.location.pathname + (qs ? `?${qs}` : '');
}

// ==========================================
// FUNCIÓN SEO PARA GOOGLE (JSON-LD)
// ==========================================
function inyectarSchemaGoogle(data) {
    const schemaTag = document.getElementById('schema-json');
    if (!schemaTag) return;

    const waNumero = formatearWhatsapp(data.whatsapp);

    const schemaData = {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "name": data.nombre,
        "description": data.descripcion,
        "telephone": `+${waNumero}`,
        "address": {
            "@type": "PostalAddress",
            "addressLocality": "Villa Parque Santa Ana",
            "addressRegion": "Córdoba",
            "addressCountry": "AR"
        },
        "url": SITIO_ORIGEN + urlProfesional(data.id, data.nombre),
        "sameAs": [
            data.instagram ? formatearEnlace(data.instagram, 'instagram') : null,
            data.facebook  ? formatearEnlace(data.facebook, 'facebook')   : null
        ].filter(Boolean)
    };

    schemaTag.textContent = JSON.stringify(schemaData, null, 2);
}

// ==========================================
// SVG ICONS
// ==========================================
const SVG_HEART_EMPTY = `<svg class="fav-svg" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const SVG_HEART_FILLED = `<svg class="fav-svg fav-svg--filled" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
const SVG_SHARE = `<svg class="share-svg" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;
const SVG_IG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>`;
const SVG_FB = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>`;
const SVG_WA = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>`;
const SVG_WA_LOGO = `<svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>`;

// ==========================================
// TEMA CLARO / OSCURO
// ==========================================
const btnTheme = document.getElementById('btn-theme-toggle');
if (btnTheme) {
    if (localStorage.getItem('theme') === 'dark') {
        document.body.setAttribute('data-theme', 'dark');
        btnTheme.innerText = '☀️';
    }
    btnTheme.addEventListener('click', () => {
        if (document.body.getAttribute('data-theme') === 'dark') {
            document.body.removeAttribute('data-theme');
            localStorage.setItem('theme', 'light');
            btnTheme.innerText = '🌙';
        } else {
            document.body.setAttribute('data-theme', 'dark');
            localStorage.setItem('theme', 'dark');
            btnTheme.innerText = '☀️';
        }
    });
}

// ==========================================
// SPA Y PANEL DE USUARIO
// ==========================================
const vistaDirectorio = document.getElementById('vista-directorio');
const vistaPanel = document.getElementById('vista-panel');
const btnNavPanel = document.getElementById('btn-publicar');
const btnVolverDirectorio = document.getElementById('btn-volver-directorio');

window.abrirPanelGestion = function() {
    if(vistaDirectorio) vistaDirectorio.classList.add('hidden');
    if(vistaPanel) vistaPanel.classList.remove('hidden');
    document.body.classList.add('modo-formulario');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (usuarioActual) { mostrarDashboard(); return; }
    // Mientras baja el módulo de inicio de sesión, el botón espera (así el popup
    // de Google se abre en el mismo toque y el navegador no lo bloquea).
    if (!auth && btnLogin) { btnLogin.disabled = true; btnLogin.setAttribute('aria-busy', 'true'); }
    cargarAuth().catch(() => {
        if (btnLogin) { btnLogin.disabled = false; btnLogin.removeAttribute('aria-busy'); }
        mostrarToast("⚠️ Sin conexión. Probá de nuevo en un momento.");
    });
}

if(btnNavPanel) btnNavPanel.addEventListener('click', abrirPanelGestion);

if(btnVolverDirectorio) {
    btnVolverDirectorio.addEventListener('click', () => {
        if(vistaPanel) vistaPanel.classList.add('hidden');
        if(vistaDirectorio) vistaDirectorio.classList.remove('hidden');
        document.body.classList.remove('modo-formulario');
        
        if (!serviciosCargados) {
            cargarServicios(); 
        }
    });
}

// ==========================================
// AUTENTICACIÓN Y GESTIÓN
// ==========================================
let documentoIdActual = null; 

// Datos nuevos que no se pudieron guardar porque las reglas de Firestore
// todavía no los aceptaban: quedan en el celular y se suben solos después.
const CLAVE_PENDIENTE = 'fichaPendiente:';
function guardarFichaPendiente(id, extra) {
    if (!id) return;
    try { localStorage.setItem(CLAVE_PENDIENTE + id, JSON.stringify(extra)); } catch (e) {}
}
function quitarFichaPendiente(id) {
    try { if (id) localStorage.removeItem(CLAVE_PENDIENTE + id); } catch (e) {}
}
function leerFichaPendiente(id) {
    try { return JSON.parse(localStorage.getItem(CLAVE_PENDIENTE + id) || 'null'); } catch (e) { return null; }
}
async function subirFichasPendientes() {
    let claves = [];
    try { claves = Object.keys(localStorage).filter(k => k.startsWith(CLAVE_PENDIENTE)); } catch (e) { return; }
    for (const clave of claves) {
        const id = clave.slice(CLAVE_PENDIENTE.length);
        const extra = leerFichaPendiente(id);
        if (!extra) { quitarFichaPendiente(id); continue; }
        try {
            await updateDoc(doc(db, "servicios", id), { ...extra, ultimaActualizacion: serverTimestamp() });
            quitarFichaPendiente(id);
            serviciosCargados = false;
            mostrarToast("✅ Se subieron los horarios, el mapa y los pagos de tu ficha.");
        } catch (e) {
            if (e && e.code === 'not-found') quitarFichaPendiente(id); // la ficha ya no existe
        }
    }
}

// Partes nuevas del formulario (horarios, mapa, pagos, fotos…): se bajan
// recién cuando alguien abre el formulario, así la portada sigue liviana.
let formFichaPromesa = null;
function cargarFormFicha() {
    formFichaPromesa ??= import('./formulario-ficha.js').then(m => {
        m.iniciarFormularioFicha({ app, aviso: mostrarToast, uid: () => usuarioActual && usuarioActual.uid, servicios: () => EstadoDirectorio.getServicios() });
        return m;
    });
    return formFichaPromesa;
}
let usuarioActual = null;

const btnLogout = document.getElementById('btn-logout');
const btnLogin = document.getElementById('btn-login');
const enlaceAdmin = document.getElementById('enlace-admin');
const seccionLogin = document.getElementById('seccion-login');
const seccionDashboard = document.getElementById('seccion-dashboard');
const seccionFormulario = document.getElementById('seccion-formulario');

async function alCambiarSesion(user) {
    guardarLocal(CLAVE_SESION, user ? '1' : '0');
    if (btnLogin) { btnLogin.disabled = false; btnLogin.removeAttribute('aria-busy'); }
    if (user) {
        usuarioActual = user;
        try {
            const userDocRef = doc(db, "usuarios", user.uid);
            const userDoc = await getDoc(userDocRef);
            const enCuenta = (userDoc.exists() && userDoc.data().favoritos) || [];
            const locales = EstadoDirectorio.getFavoritos();
            const juntos = [...new Set([...enCuenta, ...locales])].slice(0, 500);
            EstadoDirectorio.setFavoritos(juntos);
            // Los que se guardaron sin cuenta pasan a la cuenta
            if (juntos.length !== enCuenta.length) setDoc(userDocRef, { favoritos: juntos }, { merge: true }).catch(() => {});
            pintarCorazones();
        } catch (error) { /* quedan los guardados en el dispositivo */ }

        // ¿Es administrador? (tiene un documento en la colección "admins")
        getDoc(doc(db, "admins", user.uid))
            .then((d) => { if (enlaceAdmin) enlaceAdmin.hidden = !d.exists(); })
            .catch(() => {});
        actualizarBotonRecomendar();
        subirFichasPendientes();

        if(seccionLogin) seccionLogin.classList.add('hidden');
        if(btnLogout) btnLogout.classList.remove('hidden');
        if(seccionDashboard) seccionDashboard.classList.remove('hidden');
        
    } else {
        usuarioActual = null;
        if (enlaceAdmin) enlaceAdmin.hidden = true;
        actualizarBotonRecomendar();
        if(seccionLogin) seccionLogin.classList.remove('hidden');
        if(seccionDashboard) seccionDashboard.classList.add('hidden');
        if(seccionFormulario) seccionFormulario.classList.add('hidden');
        if(btnLogout) btnLogout.classList.add('hidden');
        
        const contenedorLista = document.getElementById('lista-mis-servicios');
        if(contenedorLista) contenedorLista.innerHTML = "";
    }
}

if(btnLogin) {
    btnLogin.addEventListener('click', async () => {
        try {
            const m = await cargarAuth();
            await m.signInWithPopup(auth, new m.GoogleAuthProvider(), m.browserPopupRedirectResolver);
        } catch (e) { mostrarToast("⚠️ Error al iniciar sesión."); }
    });
}

if(btnLogout) {
    btnLogout.addEventListener('click', async () => {
        mostrarConfirm("¿Seguro que deseas cerrar sesión?", async () => {
            try {
                await authMod.signOut(auth);
                if(btnVolverDirectorio) btnVolverDirectorio.click(); 
            } catch (error) { mostrarToast("⚠️ Error al cerrar sesión."); }
        });
    });
}

const tabAnuncios = document.getElementById('tab-mis-anuncios');
const tabFavoritos = document.getElementById('tab-mis-favoritos');
const contAnuncios = document.getElementById('contenido-mis-anuncios');
const contFavoritos = document.getElementById('contenido-mis-favoritos');

const tabEventos = document.getElementById('tab-mis-eventos');
const contEventos = document.getElementById('contenido-mis-eventos');

// Pestañas de Mi perfil: Mis Anuncios, Favoritos y Agenda
function elegirPestana(tab) {
    [[tabAnuncios, contAnuncios], [tabFavoritos, contFavoritos], [tabEventos, contEventos]].forEach(([t, c]) => {
        if (!t || !c) return;
        t.classList.toggle('active', t === tab);
        c.classList.toggle('hidden', t !== tab);
    });
}

if(tabAnuncios && tabFavoritos) {
    tabAnuncios.addEventListener('click', () => elegirPestana(tabAnuncios));
    tabFavoritos.addEventListener('click', () => {
        elegirPestana(tabFavoritos);
        renderizarMisFavoritosDash();
    });
}
if (tabEventos) {
    tabEventos.addEventListener('click', () => {
        elegirPestana(tabEventos);
        if (!usuarioActual) return;
        Promise.all([import('./agenda.js'), promesaMisServicios]).then(([m]) => m.pintarMisEventos({
            app, contenedor: contEventos, uid: usuarioActual.uid, misFichas: misServicios,
            aviso: mostrarToast, alCambiar: cargarAgenda,
        })).catch(() => mostrarToast('⚠️ No se pudo abrir la agenda.'));
    });
}

// Franja "Agenda del barrio" de la portada (se carga sin frenar la lista)
function cargarAgenda() {
    const contenedor = document.getElementById('agenda-barrio');
    if (!contenedor) return;
    import('./agenda.js').then(m => m.pintarAgenda({
        app, contenedor,
        servicios: () => EstadoDirectorio.getServicios(),
        alAbrirFicha: (id) => abrirModal(id),
        alPublicar: () => { abrirPanelGestion(); if (usuarioActual && tabEventos) tabEventos.click(); },
    })).catch(() => {});
}

// Anuncios del usuario (para armar su código QR)
const misServicios = new Map();

// Qué tan completa está la ficha, quién la recomienda en la red y si hace
// mucho que no se actualiza (en "Mis Anuncios")
function htmlEstadoFicha(data) {
    const { porcentaje, faltan } = completitudFicha(data);
    const meses = mesesSinActualizar(data);
    const leCompran = EstadoDirectorio.getServicios().filter(x => x.id !== data.id && compraADe(x).includes(data.id)).length;
    const recomiendan = Number(data.recomendaciones) || 0;
    const logros = [
        recomiendan > 0 && `👍 ${recomiendan === 1 ? '1 vecino te recomienda' : `${recomiendan} vecinos te recomiendan`}`,
        leCompran > 0 && `💚 ${leCompran === 1 ? '1 vecino dice' : `${leCompran} vecinos dicen`} que te compra`,
    ].filter(Boolean);
    return `
        <div class="estado-ficha">
            <div class="estado-ficha__barra" role="progressbar" aria-valuenow="${porcentaje}" aria-valuemin="0" aria-valuemax="100" aria-label="Ficha completa">
                <span style="width:${porcentaje}%"></span>
            </div>
            <p class="estado-ficha__titulo">${porcentaje === 100 ? '🌟 ¡Tu ficha está completa!' : `Tu ficha está al <strong>${porcentaje}%</strong>`}</p>
            ${faltan.length ? `<p class="estado-ficha__ayuda">Para que te encuentren más, sumá:</p>
            <div class="estado-ficha__faltan">${faltan.map(f => `<button type="button" class="btn-editar-servicio estado-ficha__falta" data-id="${sanitize(data.id)}">${sanitize(f.texto)}</button>`).join('')}</div>` : ''}
            ${rubroSugerido(data) ? `<p class="estado-ficha__recordatorio">📌 Tu ficha está en "Otros". Te van a encontrar mejor en <strong>${sanitize(rubroSugerido(data))}</strong>: <button type="button" class="btn-editar-servicio estado-ficha__link" data-id="${sanitize(data.id)}">cambiar el rubro</button>.</p>` : ''}
            ${logros.length ? `<p class="estado-ficha__logros">${logros.join(' · ')}</p>` : ''}
            ${meses >= 3 ? `<p class="estado-ficha__recordatorio">⏰ Hace ${meses} meses que no actualizás tu ficha. Revisá que tus datos, horarios y precios sigan al día: <button type="button" class="btn-editar-servicio estado-ficha__link" data-id="${sanitize(data.id)}">actualizar ahora</button>.</p>` : ''}
        </div>`;
}

// Se resuelve cuando terminan de cargar "Mis Anuncios" (la Agenda los necesita)
let promesaMisServicios = Promise.resolve();

function mostrarDashboard() {
    promesaMisServicios = cargarDashboard();
    return promesaMisServicios;
}

async function cargarDashboard() {
    if(seccionFormulario) seccionFormulario.classList.add('hidden');
    if(seccionDashboard) seccionDashboard.classList.remove('hidden');
    if(tabAnuncios) tabAnuncios.click();
    
    const contenedorLista = document.getElementById('lista-mis-servicios');
    if(!contenedorLista) return;
    contenedorLista.innerHTML = "Cargando tus servicios...";

    try {
        const q = query(collection(db, "servicios"), where("usuarioId", "==", usuarioActual.uid));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            contenedorLista.innerHTML = "<p class='texto-muted'>Aún no tenés servicios publicados.</p>";
            return;
        }

        const frag = document.createDocumentFragment();
        
        misServicios.clear();
        querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            misServicios.set(docSnap.id, data);
            const div = document.createElement('div');
            div.className = 'item-dashboard fade-in-up';
            div.innerHTML = `
                <div>
                    <h3 class="item-dashboard__titulo">${sanitize(data.nombre)}</h3>
                    <span class="item-dashboard__categoria">${sanitize(rubroCanonico(data.categoria))}</span>
                    <span class="item-dashboard__stats">👁 ${Number(data.vistas) || 0} vistas | 💬 ${Number(data.clicsWhatsapp) || 0} clics en WA</span>
                    ${htmlEstadoFicha({ ...data, id: docSnap.id })}
                    ${Number(data.reportes) > 0 ? `<span class="item-dashboard__aviso">⚠️ ${Number(data.reportes) === 1 ? 'Un vecino avisó' : `${Number(data.reportes)} vecinos avisaron`} que algún dato podría estar mal. Revisá que tu anuncio esté al día.</span>` : ''}
                </div>
                <div class="item-dashboard__acciones">
                    <button class="btn-qr-servicio btn-mini btn-mini--qr" data-id="${docSnap.id}" title="Código QR para imprimir o compartir">📱 QR</button>
                    <button class="btn-editar-servicio btn-mini btn-mini--primario" data-id="${docSnap.id}">Editar</button>
                    <button class="btn-borrar-servicio btn-mini btn-mini--peligro" data-id="${docSnap.id}">Borrar</button>
                </div>
            `;
            frag.appendChild(div);
        });
        
        contenedorLista.innerHTML = "";
        contenedorLista.appendChild(frag);
    } catch(e) {
        contenedorLista.innerHTML = "<p class='texto-error'>Error al cargar tus servicios.</p>";
    }
}

window.renderizarMisFavoritosDash = function() {
    const contenedorFavs = document.getElementById('lista-mis-favoritos');
    if(!contenedorFavs) return;
    
    const favs = EstadoDirectorio.getFavoritos();
    if(favs.length === 0) {
        contenedorFavs.innerHTML = "<p class='texto-muted'>Aún no guardaste ningún profesional.</p>";
        return;
    }

    const frag = document.createDocumentFragment();
    favs.forEach(id => {
        const data = EstadoDirectorio.getServicio(id);
        if(!data) return;
        
        const div = document.createElement('div');
        div.className = 'item-dashboard item-dashboard--wrap fade-in-up';
        div.innerHTML = `
            <div>
                <h3 class="item-dashboard__titulo">${sanitize(data.nombre)}</h3>
                <span class="item-dashboard__categoria item-dashboard__categoria--destacada">${sanitize(data.categoria)}</span>
            </div>
            <div class="item-dashboard__acciones">
                <button class="btn-ver-anuncio btn-mini btn-mini--ancho btn-mini--primario" data-id="${id}">Ver Anuncio</button>
                <button class="btn-quitar-fav btn-mini btn-mini--ancho btn-mini--suave-peligro" data-id="${id}">Quitar</button>
            </div>
        `;
        frag.appendChild(div);
    });
    
    contenedorFavs.innerHTML = "";
    contenedorFavs.appendChild(frag);
}

window.editarServicio = async function(id) {
    documentoIdActual = id;
    if(seccionDashboard) seccionDashboard.classList.add('hidden');
    if(seccionFormulario) seccionFormulario.classList.remove('hidden');
    document.getElementById('titulo-formulario').innerText = "Cargando datos...";
    
    try {
        const docRef = doc(db, "servicios", id);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
            const data = docSnap.data();
            document.getElementById('titulo-formulario').innerText = "Editar ficha";
            document.getElementById('nombre').value = data.nombre || '';
            document.getElementById('categoria').value = data.categoria ? rubroCanonico(data.categoria) : '';
            document.getElementById('ubicacion').value = data.ubicacion || 'A domicilio';
            document.getElementById('horario').value = data.horario || '';
            document.getElementById('zona').value = data.zona || '';
            document.getElementById('whatsapp').value = data.whatsapp || '';
            actualizarAyudaWhatsapp();
            document.getElementById('instagram').value = data.instagram || '';
            document.getElementById('facebook').value = data.facebook || '';
            document.getElementById('descripcion').value = data.descripcion || '';
            document.getElementById('urgencias').checked = data.urgencias || false;
            document.getElementById('presupuesto').checked = data.presupuesto || false;
            // Si quedaron datos sin subir en este celular, se muestran para no perderlos
            (await cargarFormFicha()).cargarEnFormulario({ ...data, ...(leerFichaPendiente(id) || {}), id });
        } else {
            mostrarToast("⚠️ El servicio no existe o fue borrado.");
            mostrarDashboard();
        }
    } catch (error) {
        mostrarToast("⚠️ Error al obtener los datos del servicio.");
        mostrarDashboard();
    }
};

window.borrarServicio = async function(id) {
    mostrarConfirm("¿Seguro que querés eliminar este servicio definitivamente?", async () => {
        try {
            await deleteDoc(doc(db, "servicios", id));
            serviciosCargados = false; 
            mostrarDashboard();
            mostrarToast("🗑️ Servicio eliminado");
        } catch (error) {
            mostrarToast("⚠️ No se pudo eliminar. Revisá tu conexión.");
        }
    });
};

const btnCrearNuevo = document.getElementById('btn-crear-nuevo');
if(btnCrearNuevo) {
    btnCrearNuevo.addEventListener('click', () => {
        documentoIdActual = null; 
        document.getElementById('form-servicio').reset();
        actualizarAyudaWhatsapp();
        if(seccionDashboard) seccionDashboard.classList.add('hidden');
        if(seccionFormulario) seccionFormulario.classList.remove('hidden');
        document.getElementById('titulo-formulario').innerText = "Nueva ficha";
        cargarFormFicha().then(m => m.cargarEnFormulario({})).catch(() => {});
    });
}

const btnCancelar = document.getElementById('btn-cancelar');
if(btnCancelar) btnCancelar.addEventListener('click', () => { mostrarDashboard(); });

const formServicio = document.getElementById('form-servicio');
if(formServicio) {
    formServicio.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const nombreCrudo = document.getElementById('nombre').value.trim();
        const descripcionCruda = document.getElementById('descripcion').value.trim();

        if (!nombreCrudo || !descripcionCruda) {
            mostrarToast("⚠️ El nombre y la descripción no pueden estar vacíos.");
            return;
        }

        const wa = normalizarWhatsapp(document.getElementById('whatsapp').value);
        if (!wa.valido) {
            mostrarToast("⚠️ El número de WhatsApp no parece válido.");
            actualizarAyudaWhatsapp();
            document.getElementById('whatsapp').focus();
            return;
        }
        const waLimpio = wa.numero;

        const btnSubmit = document.getElementById('btn-guardar');
        btnSubmit.innerHTML = "Guardando..."; 
        btnSubmit.disabled = true;

        const datos = {
            nombre: nombreCrudo, 
            categoria: document.getElementById('categoria').value,
            ubicacion: document.getElementById('ubicacion').value.trim(),
            horario: document.getElementById('horario').value.trim().slice(0, 80),
            zona: document.getElementById('zona').value.trim().slice(0, 120),
            whatsapp: waLimpio,
            instagram: document.getElementById('instagram').value.trim(),
            facebook: document.getElementById('facebook').value.trim(),
            descripcion: descripcionCruda, 
            urgencias: document.getElementById('urgencias').checked,
            presupuesto: document.getElementById('presupuesto').checked,
            usuarioId: usuarioActual.uid, 
            ultimaActualizacion: serverTimestamp()
        };

        const guardar = (d) => documentoIdActual
            ? updateDoc(doc(db, "servicios", documentoIdActual), d)
            : addDoc(collection(db, "servicios"), d);

        try {
            // Partes nuevas de la ficha (y las fotos, si están activadas)
            let extra = {};
            try {
                const m = await cargarFormFicha();
                extra = await m.leerDelFormulario(usuarioActual.uid);
                const problema = m.problemaEnFicha(extra);
                if (problema) {
                    mostrarToast(`⚠️ ${problema.texto}`);
                    document.getElementById(problema.campo)?.focus();
                    return;
                }
            } catch (e) {
                mostrarToast("⚠️ No se pudieron subir las fotos. Revisá tu conexión e intentá de nuevo.");
                return;
            }

            try {
                // Al crear, la fecha de alta (para "recién sumados" y la etiqueta Nuevo)
                const alta = documentoIdActual ? {} : { fechaAlta: serverTimestamp() };
                const ref = await guardar({ ...datos, ...extra, ...alta });
                quitarFichaPendiente(documentoIdActual || (ref && ref.id));
                mostrarToast("✅ Ficha guardada con éxito");
            } catch (error) {
                // Si las reglas nuevas todavía no están publicadas, Firestore
                // rechaza los campos nuevos: se guarda lo de siempre y se avisa.
                if (error && error.code !== 'permission-denied') throw error;
                const { CAMPOS_BASE } = await cargarFormFicha();
                const base = Object.fromEntries(Object.entries(datos).filter(([k]) => CAMPOS_BASE.includes(k)));
                base.descripcion = base.descripcion.slice(0, 400);
                const ref = await guardar(base);
                const id = documentoIdActual || (ref && ref.id);
                guardarFichaPendiente(id, { ...extra, descripcion: datos.descripcion });
                mostrarToast("✅ Guardado. Horarios, mapa y pagos quedaron en este celular y se suben solos apenas se activen.");
            }
            serviciosCargados = false; 
            mostrarDashboard();
        } catch (error) { 
            mostrarToast("⚠️ Error al guardar. Intente nuevamente."); 
        } finally { 
            btnSubmit.innerHTML = "Guardar ficha"; 
            btnSubmit.disabled = false; 
        }
    });
}

// ==========================================
// COMPARTIR Y FAVORITOS
// ==========================================
window.toggleFavorito = async function(id) {
    try {
        const nuevosFavoritos = EstadoDirectorio.toggleFavorito(id);
        const estaEnFavs = nuevosFavoritos.includes(id);
        // Con sesión iniciada, también se guarda en la cuenta (sin frenar nada)
        if (usuarioActual) {
            setDoc(doc(db, "usuarios", usuarioActual.uid), { favoritos: nuevosFavoritos }, { merge: true }).catch(() => {});
        }

        mostrarToast(estaEnFavs ? "❤️ Guardado. Lo encontrás en ❤️ Guardados" : "❌ Quitado de guardados");
        if (filtroActivo === 'favoritos') aplicarFiltros();

        const cardFavBtn = document.querySelector(`.tarjeta-servicio[data-id="${id}"] .btn-fav-card`);
        if (cardFavBtn) {
            if (estaEnFavs) {
                cardFavBtn.classList.add('active');
                cardFavBtn.innerHTML = SVG_HEART_FILLED;
            } else {
                cardFavBtn.classList.remove('active');
                cardFavBtn.innerHTML = SVG_HEART_EMPTY;
            }
        }

        const btnModal = document.getElementById('btn-fav-modal');
        if (btnModal && btnModal.dataset.id === id) {
            btnModal.innerHTML = estaEnFavs ? '❤️ Quitar Favorito' : '🤍 Guardar Favorito';
        }

        const contFavoritos = document.getElementById('contenido-mis-favoritos');
        if (contFavoritos && !contFavoritos.classList.contains('hidden')) {
            renderizarMisFavoritosDash();
        }

    } catch (error) {
        EstadoDirectorio.toggleFavorito(id);
        mostrarToast("⚠️ Hubo un problema de conexión");
    }
};

// ==========================================
// RECOMENDACIONES DE VECINOS
// ==========================================
const recomendadosPorMi = new Map(); // id → true/false (lo que ya se consultó)

async function actualizarBotonRecomendar() {
    const boton = modalBody && modalBody.querySelector('.btn-recomendar');
    if (!boton) return;
    const id = boton.dataset.id;
    const data = EstadoDirectorio.getServicio(id);
    if (!data) return;
    const pintar = () => pintarBoton(boton, { recomendado: recomendadosPorMi.get(id) === true, cantidad: data.recomendaciones });
    pintar();
    if (usuarioActual && !recomendadosPorMi.has(id)) {
        recomendadosPorMi.set(id, await yaRecomendo(fsLite, db, id, usuarioActual.uid));
        if (boton.isConnected && boton.dataset.id === id) pintar();
    }
}

async function recomendar(boton) {
    const id = boton.dataset.id;
    const data = EstadoDirectorio.getServicio(id);
    if (!data || boton.disabled) return;
    try {
        if (!usuarioActual) {
            const m = await cargarAuth();
            mostrarToast("Iniciá sesión con Google para recomendar (una vez por profesional).");
            const r = await m.signInWithPopup(auth, new m.GoogleAuthProvider(), m.browserPopupRedirectResolver);
            usuarioActual = r.user;
            recomendadosPorMi.set(id, await yaRecomendo(fsLite, db, id, usuarioActual.uid));
        }
        if (data.usuarioId === usuarioActual.uid) {
            mostrarToast("No podés recomendar tu propio anuncio 🙂");
            return;
        }
        boton.disabled = true;
        const antes = recomendadosPorMi.get(id) === true;
        const ahora = await alternarRecomendacion(fsLite, db, id, usuarioActual.uid, antes);
        recomendadosPorMi.set(id, ahora);
        data.recomendaciones = Math.max(0, (Number(data.recomendaciones) || 0) + (ahora ? 1 : -1));
        pintarBoton(boton, { recomendado: ahora, cantidad: data.recomendaciones });
        actualizarSelloRecomendaciones(id, data.recomendaciones);
        mostrarToast(ahora ? "💙 ¡Gracias por recomendarlo!" : "Sacaste tu recomendación.");
    } catch (e) {
        if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
        mostrarToast("⚠️ No se pudo guardar. Probá de nuevo en un momento.");
    } finally {
        boton.disabled = false;
    }
}

function selloRecomendaciones(n) {
    n = Number(n) || 0;
    return n > 0 ? `<span class="sello-recomendaciones" title="${n === 1 ? '1 vecino lo recomienda' : `${n} vecinos lo recomiendan`}">👍 ${n}</span>` : '';
}

function actualizarSelloRecomendaciones(id, n) {
    const tarjeta = document.querySelector(`.tarjeta-servicio[data-id="${id}"] .info-extra`);
    if (!tarjeta) return;
    tarjeta.querySelector('.sello-recomendaciones')?.remove();
    tarjeta.insertAdjacentHTML('beforeend', selloRecomendaciones(n));
}

// "Avisar un dato incorrecto": guarda el aviso y suma 1 al contador del perfil
function avisarDatoIncorrecto(data) {
    abrirReporte({
        id: data.id,
        nombre: data.nombre,
        aviso: mostrarToast,
        enviar: async ({ motivo, detalle }) => {
            await addDoc(collection(db, "reportes"), {
                servicioId: data.id, motivo, ...(detalle ? { detalle } : {}), fecha: serverTimestamp()
            });
            updateDoc(doc(db, "servicios", data.id), { reportes: increment(1) }).catch(() => {});
        }
    });
}

window.compartirAnuncio = function(id, nombre, categoria) {
    // Se comparte la página propia del profesional: trae su nombre e imagen en la vista previa de WhatsApp
    const urlCompartir = `${window.location.origin}${urlProfesional(id, nombre)}`;
    if (navigator.share) {
        navigator.share({
            title: nombre,
            text: `Mirá este profesional en el Directorio de Santa Ana: ${nombre} (${categoria})`,
            url: urlCompartir
        }).catch(() => {}); 
    } else {
        navigator.clipboard.writeText(urlCompartir).then(() => {
            mostrarToast('✅ Enlace copiado al portapapeles');
        }).catch(() => {
            mostrarToast('📋 Copiá este enlace: ' + urlCompartir);
        });
    }
};

// ==========================================
// MODAL DE PERFIL Y ACCESIBILIDAD (A11y)
// ==========================================
const modalPerfil = document.getElementById('modal-perfil');
const modalBody = document.getElementById('modal-body');

let focoAntesDelModal = null;

// "Datos actualizados en marzo de 2026" a partir del timestamp de Firestore
function textoActualizado(data) {
    const ts = data && data.ultimaActualizacion;
    const fecha = ts && typeof ts.toDate === 'function' ? ts.toDate() : null;
    if (!fecha || isNaN(fecha)) return '';
    return `Datos actualizados en ${fecha.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}`;
}

// ---- Mensaje de WhatsApp (se puede personalizar; queda solo en este celular) ----
const CLAVE_MENSAJE = 'mensajeWhatsapp';
function preferenciasMensaje() {
    try { return JSON.parse(localStorage.getItem(CLAVE_MENSAJE) || '{}'); } catch (e) { return {}; }
}
function mensajeWhatsapp(data) {
    const { nombre = '', texto = '' } = preferenciasMensaje();
    const saludo = `Hola ${data.nombre}${nombre ? `, soy ${nombre}` : ''}.`;
    const cuerpo = texto || `Te encontré en Santa Ana Guía (${data.categoria}) y quería hacerte una consulta...`;
    return `${saludo} ${cuerpo}`;
}
async function personalizarMensaje() {
    const { abrirPreferenciasMensaje } = await import('./mensaje.js');
    abrirPreferenciasMensaje({ clave: CLAVE_MENSAJE, aviso: mostrarToast, alGuardar: () => {
        const abierto = modalBody && modalBody.querySelector('.btn-wa-flotante-modal');
        const data = abierto && EstadoDirectorio.getServicio(abierto.dataset.id);
        if (data) abierto.href = `https://wa.me/${formatearWhatsapp(data.whatsapp)}?text=${encodeURIComponent(mensajeWhatsapp(data))}`;
    } });
}

window.abrirModal = function(id) {
    const data = EstadoDirectorio.getServicio(id);
    if (!data) return;

    const docRef = doc(db, "servicios", id);
    updateDoc(docRef, { vistas: increment(1) }).catch(() => {});

    history.pushState(null, null, urlConParametros({ id }));
    inyectarSchemaGoogle(data);

    aplicarSEO({
        titulo: `${data.nombre} - ${data.categoria} en Santa Ana`,
        descripcion: `${data.nombre} — ${data.categoria} en Villa Parque Santa Ana. ${(data.descripcion || '').substring(0, 120)}...`,
        url: SITIO_ORIGEN + urlProfesional(id, data.nombre)
    });

    const waNumero = formatearWhatsapp(data.whatsapp);
    
    const esDestacado = data.destacado === true; 
    
    const mensajeWA = encodeURIComponent(mensajeWhatsapp(data));

    let badgesHTML = "";
    if (data.verificado === true) badgesHTML += `<span class="badge badge-verificado">✔ VERIFICADO</span>`;
    if (esDestacado) badgesHTML += `<span class="badge badge-destacado">DESTACADO</span>`;
    if (data.urgencias)  badgesHTML += `<span class="badge badge-red">URGENCIAS 24H</span>`;
    if (data.presupuesto) badgesHTML += `<span class="badge badge-blue">PRESUPUESTO SIN CARGO</span>`;

    let redesHTML = "";
    if (data.instagram || data.facebook) {
        redesHTML += `<div class="redes-sociales redes-sociales--separada">`;
        if (data.instagram) {
            redesHTML += `<a href="${formatearEnlace(data.instagram, 'instagram')}" target="_blank" rel="noopener noreferrer" class="btn-social btn-ig rounded-button">${SVG_IG} Instagram</a>`;
        }
        if (data.facebook) {
            redesHTML += `<a href="${formatearEnlace(data.facebook, 'facebook')}" target="_blank" rel="noopener noreferrer" class="btn-social btn-fb rounded-button">${SVG_FB} Facebook</a>`;
        }
        redesHTML += `</div>`;
    }

    const favs = EstadoDirectorio.getFavoritos();
    const esFav = favs.includes(id);
    const labelFav = esFav ? '❤️ Quitar Favorito' : '🤍 Guardar Favorito';

    if (modalBody) {
        modalBody.innerHTML = `
            <div class="modal-encabezado${logoDe(data) ? ' modal-encabezado--logo' : ''}">
                ${logoDe(data) ? `<img class="ficha-logo" src="${sanitize(logoDe(data))}" alt="" width="72" height="72">` : ''}
                <div>
                    <div class="categoria-tag categoria-tag--modal">${sanitize(data.categoria)}</div>
                    <h2 class="modal-nombre">${sanitize(data.nombre)}</h2>
                    ${data.horarios ? `<p class="ficha-abierto" data-horarios="${sanitize(data.horarios)}" hidden></p>` : ''}
                </div>
            </div>

            ${badgesHTML !== "" ? `<div class="badges-container">${badgesHTML}</div>` : ""}

            <div class="modal-sobre">
                <h4 class="modal-sobre__titulo">Qué ofrece</h4>
                <div class="modal-sobre__texto">${textoConFormato(data.descripcion, sanitize)}</div>
            </div>

            ${htmlFichaExtra(data, sanitize)}

            ${htmlRedFicha({ ...data, id }, EstadoDirectorio.getServicios(), sanitize, (x) => urlProfesional(x.id, x.nombre))}

            <div class="info-extra info-extra--modal">
                <p class="modal-dato"><strong>Modalidad:</strong> ${sanitize(data.ubicacion || 'Consultar')}</p>
                ${data.horario ? `<p class="modal-dato"><strong>Horario:</strong> ${sanitize(data.horario)}</p>` : ''}
                ${data.zona ? `<p class="modal-dato"><strong>Zona de trabajo:</strong> ${sanitize(data.zona)}</p>` : ''}
                ${textoActualizado(data) ? `<p class="modal-actualizado">${textoActualizado(data)}</p>` : ''}
            </div>

            ${redesHTML}

            <button type="button" class="btn-recomendar" data-id="${id}" aria-pressed="false"></button>

            <div class="modal-actions-row">
                <button id="btn-fav-modal" class="btn-modal-action" data-id="${id}">
                    ${labelFav}
                </button>
                <button class="btn-modal-action btn-share" data-id="${id}">
                    📤 Compartir
                </button>
                <button class="btn-modal-action btn-qr-publico" data-id="${id}">
                    📱 QR
                </button>
            </div>
            
            <button type="button" class="btn-reportar" data-id="${id}">⚠️ Avisar un dato incorrecto</button>
            <button type="button" class="btn-personalizar-mensaje">✏️ Personalizar mi mensaje de WhatsApp</button>

            <div class="modal-espaciador"></div>

            <a href="https://wa.me/${waNumero}?text=${mensajeWA}" target="_blank" rel="noopener noreferrer" class="btn-wa-flotante-modal" aria-label="Consultar por WhatsApp" data-id="${id}">
                ${SVG_WA_LOGO}
            </a>
        `;
    }

    if (modalBody) pintarAbiertos(modalBody);
    actualizarBotonRecomendar();
    // Se adelanta la carga del inicio de sesión: si la persona toca "Lo recomiendo",
    // la ventana de Google tiene que abrirse en ese mismo toque.
    cargarAuth().catch(() => {});

    if (modalPerfil) {
        if (modalPerfil.classList.contains('hidden')) focoAntesDelModal = document.activeElement;
        modalPerfil.classList.remove('hidden');
        setTimeout(() => modalPerfil.classList.add('active'), 10);
        document.body.classList.add('modal-open');
        
        setTimeout(() => enfocarCuandoVisible(modalPerfil.querySelector('.btn-close')), 50);
    }
};

window.cerrarModalPerfil = function({ sinPushState = false } = {}) {
    if (!modalPerfil) return;
    modalPerfil.classList.remove('active');
    document.body.classList.remove('modal-open');
    setTimeout(() => { modalPerfil.classList.add('hidden'); }, 300);
    devolverFoco(focoAntesDelModal);
    focoAntesDelModal = null;
    
    if (!sinPushState && new URLSearchParams(window.location.search).has('id')) {
        history.pushState(null, null, urlConParametros({ id: null }));
    }
    aplicarSEO(seoListado());
};

const btnCerrarModal = document.getElementById('btn-cerrar-modal');
if (btnCerrarModal) btnCerrarModal.addEventListener('click', () => cerrarModalPerfil());

if (modalPerfil) {
    modalPerfil.addEventListener('click', (e) => {
        if (e.target === modalPerfil) cerrarModalPerfil();
    });
}

// ----------------------------------------
// EVENTOS DE NAVEGACIÓN Y TECLADO UNIFICADOS
// ----------------------------------------
window.addEventListener('popstate', () => {
    const modal = document.getElementById('modal-perfil');
    if (modal && !modal.classList.contains('hidden')) {
        cerrarModalPerfil({ sinPushState: true });
    }
});

document.addEventListener('keydown', (e) => {
    // Con la ventanita de aviso abierta, el navegador maneja Esc y el foco
    if (document.querySelector('dialog[open]')) return;
    const modal = document.getElementById('modal-perfil');
    const modalVisible = modal && !modal.classList.contains('hidden');

    if (e.key === 'Escape' && modalVisible) {
        cerrarModalPerfil();
        return;
    }

    if (e.key === 'Tab' && modalVisible) {
        atraparFoco(e, modal);
    }
});

// ==========================================
// DELEGACIÓN DE EVENTOS CENTRALIZADA
// ==========================================
const listaServicios = document.getElementById('lista-servicios');
const selectOrden = document.getElementById('orden');
let ubicacionMia = null;
let mapaAbierto = false;
if (listaServicios) {
    listaServicios.addEventListener('click', (evento) => {
        const btnFav = evento.target.closest('.btn-fav-card');
        const btnShare = evento.target.closest('.btn-share-card');
        const btnWa = evento.target.closest('.btn-wa-card');
        const btnCta = evento.target.closest('.tarjeta-cta-unirse');
        const tarjeta = evento.target.closest('.tarjeta-servicio:not(.tarjeta-cta-unirse)');

        if (btnFav) {
            evento.stopPropagation();
            evento.preventDefault();
            const id = btnFav.dataset.id;
            toggleFavorito(id);
            return;
        }

        if (btnShare) {
            evento.stopPropagation();
            evento.preventDefault();
            const data = EstadoDirectorio.getServicio(btnShare.dataset.id);
            if (data) compartirAnuncio(data.id, data.nombre, data.categoria);
            return;
        }

        if (btnWa) {
            evento.stopPropagation();
            evento.preventDefault();
            
            const docId = btnWa.dataset.id;
            if (docId) {
                updateDoc(doc(db, "servicios", docId), { 
                    clicsWhatsapp: increment(1) 
                }).catch(() => {});
            }

            const datosWa = EstadoDirectorio.getServicio(btnWa.dataset.id);
            window.open(`https://wa.me/${btnWa.dataset.wa}?text=${encodeURIComponent(datosWa ? mensajeWhatsapp(datosWa) : '')}`, '_blank');
            return;
        }

        if (btnCta) {
            evento.stopPropagation();
            window.abrirPanelGestion();
            return;
        }

        if (tarjeta) {
            // El enlace "Ver más datos" abre el modal en vez de recargar la página,
            // salvo que el usuario quiera abrirlo en otra pestaña (Ctrl/Cmd/Shift + clic).
            const enlaceVerMas = evento.target.closest('.ver-mas-texto');
            if (enlaceVerMas) {
                if (evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
                evento.preventDefault();
            }
            abrirModal(tarjeta.dataset.id);
        }
    });
}

if (modalBody) {
    modalBody.addEventListener('click', (e) => {
        // Un vecino de "Su red en el barrio": se abre su ficha acá mismo
        const chipRed = e.target.closest('.red-chip[data-red-id]');
        if (chipRed && EstadoDirectorio.getServicio(chipRed.dataset.redId)) {
            e.preventDefault();
            abrirModal(chipRed.dataset.redId);
            return;
        }
        const btnFavModal = e.target.closest('#btn-fav-modal');
        const btnShareModal = e.target.closest('.btn-share');
        const btnWaModal = e.target.closest('.btn-wa-flotante-modal');
        const btnReportar = e.target.closest('.btn-reportar');
        const btnRecomendar = e.target.closest('.btn-recomendar');

        if (btnRecomendar) recomendar(btnRecomendar);

        if (btnReportar) {
            const data = EstadoDirectorio.getServicio(btnReportar.dataset.id);
            if (data) avisarDatoIncorrecto(data);
        }

        if (btnFavModal) {
            toggleFavorito(btnFavModal.dataset.id);
        }
        if (btnShareModal) {
            const data = EstadoDirectorio.getServicio(btnShareModal.dataset.id);
            if (data) compartirAnuncio(data.id, data.nombre, data.categoria);
        }
        if (e.target.closest('.btn-personalizar-mensaje')) personalizarMensaje();
        const btnQrPublico = e.target.closest('.btn-qr-publico');
        if (btnQrPublico) {
            const data = EstadoDirectorio.getServicio(btnQrPublico.dataset.id);
            if (data) import('./qr.js').then(({ abrirTarjetaQR }) => abrirTarjetaQR({
                url: SITIO_ORIGEN + urlProfesional(data.id, data.nombre),
                nombre: data.nombre, rubro: rubroCanonico(data.categoria), aviso: mostrarToast, publico: true,
            }));
        }
        if (btnWaModal) {
            const docId = btnWaModal.dataset.id;
            if (docId) {
                updateDoc(doc(db, "servicios", docId), { 
                    clicsWhatsapp: increment(1) 
                }).catch(() => {});
            }
        }
    });
}

const contenedorMisServicios = document.getElementById('lista-mis-servicios');
if (contenedorMisServicios) {
    contenedorMisServicios.addEventListener('click', (e) => {
        const btnEditar = e.target.closest('.btn-editar-servicio');
        const btnBorrar = e.target.closest('.btn-borrar-servicio');
        const btnQr = e.target.closest('.btn-qr-servicio');
        if (btnQr) {
            const data = misServicios.get(btnQr.dataset.id);
            if (data) import('./qr.js').then(({ abrirTarjetaQR }) => abrirTarjetaQR({
                url: SITIO_ORIGEN + urlProfesional(btnQr.dataset.id, data.nombre),
                nombre: data.nombre,
                rubro: rubroCanonico(data.categoria),
                aviso: mostrarToast
            }));
        }
        if (btnEditar) editarServicio(btnEditar.dataset.id);
        if (btnBorrar) borrarServicio(btnBorrar.dataset.id);
    });
}

const contenedorMisFavoritos = document.getElementById('lista-mis-favoritos');
if (contenedorMisFavoritos) {
    contenedorMisFavoritos.addEventListener('click', (e) => {
        const btnVer = e.target.closest('.btn-ver-anuncio');
        const btnQuitar = e.target.closest('.btn-quitar-fav');
        if (btnVer) {
            cerrarModalPerfil({ sinPushState: true });
            abrirModal(btnVer.dataset.id);
        }
        if (btnQuitar) {
            toggleFavorito(btnQuitar.dataset.id);
        }
    });
}

// ==========================================
// DIRECTORIO Y CARGA DE DATOS
// ==========================================
const contadorTexto = document.getElementById('contador-profesionales');
let filtroActivo = ""; 

// Copia de la lista en este navegador: si no hay conexión, se muestra la última que se vio
const CLAVE_COPIA = 'serviciosCopia';

function guardarCopia(lista) {
    const copia = lista.map(p => ({ ...p, ultimaActualizacion: p.ultimaActualizacion?.toMillis?.() ?? null, fechaAlta: p.fechaAlta?.toMillis?.() ?? null }));
    guardarLocal(CLAVE_COPIA, JSON.stringify(copia));
}

function leerCopia() {
    try {
        const lista = JSON.parse(leerLocal(CLAVE_COPIA));
        if (!Array.isArray(lista) || !lista.length) return null;
        return lista.map(p => {
            const fecha = (ms) => typeof ms === 'number' ? { toDate: () => new Date(ms) } : null;
            return { ...p, ultimaActualizacion: fecha(p.ultimaActualizacion), fechaAlta: fecha(p.fechaAlta) };
        });
    } catch (e) { return null; }
}

async function leerServicios() {
    try {
        const snap = await getDocs(collection(db, "servicios"));
        const lista = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        guardarCopia(lista);
        return lista;
    } catch (error) {
        const copia = leerCopia();
        if (!copia) throw error;
        mostrarToast("📴 Sin conexión: te mostramos la última lista guardada.");
        return copia;
    }
}

async function cargarServicios() {
    if (!listaServicios) return;
    
    listaServicios.innerHTML = `
        <div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>
    `;

    try {
        // Las fichas que su dueño ocultó no aparecen (siguen en su panel)
        const servicios = (await leerServicios()).filter(p => !estaOculto(p));
        listaServicios.innerHTML = ""; 
        
        if (contadorTexto) {
            contadorTexto.innerText = `Ya somos ${servicios.length} profesionales listos para ayudarte`;
        }

        const fragmentoPrincipal = document.createDocumentFragment();

        const contenedorCta = document.createElement('div');
        contenedorCta.innerHTML = `
            <article class="tarjeta-servicio tarjeta-cta-unirse fade-in-up professional-card">
                <div class="centrado cta-contenido">
                    <span class="cta-icono">🚀</span>
                    <h2 class="cta-titulo">Conseguí clientes hoy mismo</h2>
                    <p class="cta-texto">
                        Publicá gratis en 2 minutos. Oficios, profesionales, locales y emprendimientos del barrio. ¡Sumá clientes desde hoy!
                    </p>
                    <button class="btn-whatsapp rounded-button pulse-subtle btn-cta-publicar">Publicar gratis</button>
                </div>
            </article>
        `;
        fragmentoPrincipal.appendChild(contenedorCta.firstElementChild);

        if (!servicios.length) { 
            EstadoDirectorio.setServicios([]);
            listaServicios.appendChild(fragmentoPrincipal);
            serviciosCargados = true;
            return; 
        }

        // Los más recomendados primero (dentro de destacados y del resto)
        servicios.sort((a, b) => (Number(b.recomendaciones) || 0) - (Number(a.recomendaciones) || 0));

        let delayAnimacion = 0.1; 
        const favsGuardados = EstadoDirectorio.getFavoritos();
        
        const tarjetasDestacadas = [];
        const tarjetasNormales = [];
        const datosParaEstado = [];

        servicios.forEach((data) => {
            data.categoriaOriginal = data.categoria || '';
            data.categoria = rubroCanonico(data.categoria);
            
            data.indice = indexar(data);

            datosParaEstado.push(data);
            
            const esDestacado = data.destacado === true;
            
            const esFav = favsGuardados.includes(data.id);

            const waNumeroCard = formatearWhatsapp(data.whatsapp);

            const article = document.createElement('article');
            article.className = `tarjeta-servicio fade-in-up ${esDestacado ? 'tarjeta-destacada' : ''}`;
            
            article.style.animationDelay = `${Math.min(delayAnimacion, 0.5)}s`;
            article.dataset.id = data.id;

            article.innerHTML = `
                <div class="card-actions-top">
                    <button class="btn-icon-card btn-fav-card ${esFav ? 'active' : ''}" title="Favoritos" data-id="${data.id}">
                        ${esFav ? SVG_HEART_FILLED : SVG_HEART_EMPTY}
                    </button>
                    <button class="btn-icon-card btn-share-card" title="Compartir" data-id="${data.id}">
                        ${SVG_SHARE}
                    </button>
                    <button class="btn-icon-card btn-wa-card" data-wa="${waNumeroCard}" title="WhatsApp Directo" data-id="${data.id}">
                        ${SVG_WA}
                    </button>
                </div>

                <div class="tarjeta-cabecera">
                    ${logoDe(data) ? `<img class="tarjeta-logo" src="${sanitize(logoDe(data))}" alt="" width="48" height="48" loading="lazy" decoding="async">` : ''}
                    <div class="categoria-tag">${sanitize(data.categoria)}</div>
                </div>
                ${esNuevo(data) ? '<span class="etiqueta-nuevo">🆕 Nuevo en la guía</span>' : ''}
                <h2 class="titulo-con-margen">${sanitize(data.nombre)}${data.verificado === true ? '<span class="sello-verificado" role="img" aria-label="Perfil verificado" title="Perfil verificado">✔</span>' : ''}</h2>
                ${data.horarios ? `<p class="ficha-abierto ficha-abierto--tarjeta" data-horarios="${sanitize(data.horarios)}" hidden></p>` : ''}
                <p class="descripcion">${sanitize(String(data.descripcion || '').replace(/\*\*/g, ''))}</p>
                <div class="info-extra">
                    <span>📍 ${sanitize(data.direccion || data.ubicacion || 'Consultar')}</span>
                    ${data.horario ? `<span>🕒 ${sanitize(data.horario)}</span>` : ''}
                    ${data.delivery === true ? '<span>🛵 Delivery</span>' : ''}
                    ${beneficioDe(data) ? '<span class="tarjeta-beneficio">🎁 Beneficio</span>' : ''}
                    ${selloRecomendaciones(data.recomendaciones)}
                </div>

                <div class="card-footer-more">
                    <a href="${urlProfesional(data.id, data.nombre)}" class="ver-mas-texto">
                        ➕ Ver más datos
                    </a>
                </div>
            `;
            
            if (esDestacado) {
                tarjetasDestacadas.push(article);
            } else {
                tarjetasNormales.push(article);
            }
            delayAnimacion += 0.1; 
        });
        
        EstadoDirectorio.setServicios(datosParaEstado);
        
        const schemaTag = document.getElementById('schema-json');
        if (schemaTag && !new URLSearchParams(window.location.search).get('id')) {
            schemaTag.textContent = JSON.stringify({
                "@context": "https://schema.org",
                "@type": "ItemList",
                "name": "Directorio de Profesionales - Santa Ana Guía",
                "description": "Guía de servicios locales en Villa Parque Santa Ana, Córdoba",
                "url": SITIO_URL,
                "numberOfItems": datosParaEstado.length,
                "itemListElement": datosParaEstado.map((item, index) => ({
                    "@type": "ListItem",
                    "position": index + 1,
                    "url": SITIO_ORIGEN + urlProfesional(item.id, item.nombre),
                    "name": item.nombre
                }))
            });
        }
        
        tarjetasDestacadas.forEach(tarjeta => fragmentoPrincipal.appendChild(tarjeta));
        // El resto va en un orden al azar que cambia cada día: así nadie queda siempre último
        mezclarDelDia(tarjetasNormales).forEach(tarjeta => fragmentoPrincipal.appendChild(tarjeta));

        listaServicios.innerHTML = ''; // limpia skeletons iniciales
        listaServicios.appendChild(fragmentoPrincipal);
        // Orden original (destacados primero), para volver a él desde "Ordenar"
        listaServicios.querySelectorAll('.tarjeta-servicio[data-id]').forEach((t, i) => { t.dataset.orden = i; });
        pintarAbiertos(listaServicios);
        if (selectOrden && selectOrden.value) ordenarTarjetas();
        
        serviciosCargados = true; 
        cargarAgenda();

        const urlParams = new URLSearchParams(window.location.search);
        
        poblarFiltroRubro(datosParaEstado);
        restaurarFiltrosDesdeURL(urlParams);
        mostrarFiltrosUtiles();

        // Enlace "Publicar mi servicio gratis" desde las páginas de rubro
        if (urlParams.get('publicar') === '1') {
            history.replaceState(null, null, urlConParametros({ publicar: null }));
            window.abrirPanelGestion();
        }

        const idCompartido = urlParams.get('id');
        if (idCompartido) {
            if (EstadoDirectorio.getServicio(idCompartido)) {
                abrirModal(idCompartido);
            } else {
                history.replaceState(null, null, urlConParametros({ id: null }));
                mostrarToast("Ese perfil ya no está disponible.");
            }
        }

    } catch (error) { 
        listaServicios.innerHTML = "<p class='texto-error centrado'>Error de conexión. Intente refrescar la página.</p>"; 
    } finally {
        window.dispatchEvent(new Event('directorio:listo'));
    }
}

// ==========================================
// FILTROS Y BÚSQUEDA
// ==========================================
function pasaFiltroRapido(servicio, filtro, favoritos) {
    const modalidad = (servicio.ubicacion || '').toLowerCase();
    switch (filtro) {
        case 'urgencias': return servicio.urgencias === true;
        case 'online': return modalidad.includes('online');
        case 'domicilio': return modalidad.includes('domicilio');
        case 'abierto': return estadoApertura(servicio.horarios)?.abierto === true;
        case 'delivery': return servicio.delivery === true;
        case 'favoritos': return favoritos.has(servicio.id);
        case 'beneficios': return !!beneficioDe(servicio);
        case 'tarjeta': return Array.isArray(servicio.pagos) && servicio.pagos.some(m => ['mercadopago', 'debito', 'credito', 'cuentadni'].includes(m));
        default: return true;
    }
}

// Un filtro que hoy no tiene a nadie no se ofrece (aparece solo cuando alguien
// carga ese dato). "Guardados" queda siempre: depende de cada persona.
function mostrarFiltrosUtiles() {
    const servicios = EstadoDirectorio.getServicios();
    const vacio = (filtro) => filtro !== 'favoritos' && filtro !== filtroActivo && !servicios.some(s => pasaFiltroRapido(s, filtro));
    document.querySelectorAll('.filter-btn').forEach(b => { b.hidden = vacio(b.dataset.filter); });
    document.querySelectorAll('.bsheet-acciones [data-filtro-rapido]').forEach(b => { b.hidden = vacio(b.dataset.filtroRapido); });
}

function aplicarFiltros() {
    const buscador = document.getElementById('buscador');
    const textoBusqueda = buscador ? quitarAcentos(buscador.value.toLowerCase().trim()) : '';
    const encontrados = buscar(EstadoDirectorio.getServicios().map(s => [s.id, s.indice]), textoBusqueda);

    const tarjetas = document.querySelectorAll('.tarjeta-servicio:not(.tarjeta-cta-unirse)');
    let tarjetasVisibles = 0;
    const favoritosFiltro = new Set(EstadoDirectorio.getFavoritos());

    tarjetas.forEach(tarjeta => {
        const servicio = EstadoDirectorio.getServicio(tarjeta.dataset.id);
        if (!servicio) return;
        
        const coincideTexto = encontrados.ids.has(servicio.id);
        const coincideRubro = !rubroActivo || servicio.categoria === rubroActivo;

        const coincideFiltroRapido = pasaFiltroRapido(servicio, filtroActivo, favoritosFiltro);
        if (coincideTexto && coincideFiltroRapido && coincideRubro) {
            tarjeta.classList.remove('hidden');
            tarjetasVisibles++;
        } else {
            tarjeta.classList.add('hidden');
        }
    });

    const msjSinResultados = document.getElementById('mensaje-sin-resultados');
    if (msjSinResultados) {
        if (tarjetasVisibles === 0 && tarjetas.length > 0) { 
            msjSinResultados.classList.remove('hidden');
            // Con un rubro elegido y sin texto, el mensaje nombra el rubro
            const titulo = msjSinResultados.querySelector('.sin-resultados__titulo strong');
            if (titulo) titulo.textContent = filtroActivo === 'favoritos' && !textoBusqueda && !rubroActivo
                ? 'Todavía no guardaste a nadie. Tocá el ❤️ de una ficha para tenerla a mano.'
                : filtroActivo === 'beneficios' && !textoBusqueda && !rubroActivo
                ? 'Todavía nadie cargó un beneficio para vecinos. Se suma desde 👤 Mi perfil → Beneficio.'
                : filtroActivo === 'tarjeta' && !textoBusqueda && !rubroActivo
                ? 'Todavía nadie cargó que acepta Mercado Pago o tarjeta. Se suma desde 👤 Mi perfil → Envíos y pagos.'
                : filtroActivo === 'abierto' && !textoBusqueda
                ? 'No hay nadie abierto ahora con ese filtro (o todavía no cargaron sus horarios).'
                : rubroActivo && !textoBusqueda
                ? `¡Todavía no hay nadie de ${rubroActivo.toLowerCase()} en la guía!`
                : '¡Ups! No hay nadie registrado con esa búsqueda todavía.';
            // Invitación con lo que se buscó (o el rubro elegido)
            const btnInvitar = document.getElementById('btn-invitar');
            if (btnInvitar) btnInvitar.href = enlaceInvitacion((buscador && buscador.value.trim()) || rubroActivo);
        } else {
            msjSinResultados.classList.add('hidden');
        }
    }

    // Guardar los filtros en la URL (sin crear entradas nuevas en el historial)
    history.replaceState(null, null, urlConParametros({
        q: buscador ? buscador.value.trim() : '',
        filtro: filtroActivo,
        rubro: rubroActivo,
        categoria: null // parámetro viejo, reemplazado por "q"
    }));
    if (!new URLSearchParams(window.location.search).has('id')) aplicarSEO(seoListado());
    if (mapaAbierto) actualizarMapaDirectorio();

    // Cuántos resultados hay y, mientras se filtra, sin la tarjeta de "Publicá gratis"
    const filtrando = !!(textoBusqueda || filtroActivo || rubroActivo);
    document.body.classList.toggle('filtrando', filtrando);
    const cta = document.querySelector('.tarjeta-cta-unirse');
    if (cta) cta.classList.toggle('hidden', filtrando);
    const conteo = document.getElementById('conteo-resultados');
    if (conteo && tarjetas.length) {
        const n = tarjetasVisibles;
        const que = textoBusqueda ? ` para “${encontrados.corregida || buscador.value.trim()}”` : rubroActivo ? ` en ${rubroActivo}` : '';
        conteo.textContent = filtrando
            ? (n ? `${n} ${n === 1 ? 'resultado' : 'resultados'}${que}` : '')
            : `${tarjetas.length} en la guía`;
    }

    clearTimeout(timeoutRegistroBusqueda);
    if (tarjetasVisibles === 0 && tarjetas.length > 0 && textoBusqueda.length >= 3) {
        timeoutRegistroBusqueda = setTimeout(() => registrarBusquedaSinResultados(textoBusqueda), 2000);
    }
}

// ==========================================
// FILTRO POR RUBRO Y FILTROS EN LA URL
// ==========================================
let rubroActivo = "";
let timeoutRegistroBusqueda;

let conteoRubros = {};

function poblarFiltroRubro(servicios) {
    const select = document.getElementById('filtro-rubro');
    const conteo = {};
    servicios.forEach(s => { if (s.categoria) conteo[s.categoria] = (conteo[s.categoria] || 0) + 1; });
    conteoRubros = conteo;
    pintarHojaRubros();
    if (!select) return;
    select.innerHTML = '';
    select.appendChild(new Option(`📋 Todos los rubros (${servicios.length})`, ''));
    // Solo los rubros que tienen a alguien, agrupados en servicios y locales
    GRUPOS_RUBROS.forEach(g => {
        const conDatos = g.rubros.filter(([r]) => conteo[r]);
        if (!conDatos.length) return;
        const grupo = document.createElement('optgroup');
        grupo.label = g.titulo;
        conDatos.forEach(([r]) => grupo.appendChild(new Option(`${r} (${conteo[r]})`, r)));
        select.appendChild(grupo);
    });
    if (conteo['Otros']) select.appendChild(new Option(`Otros (${conteo['Otros']})`, 'Otros'));
}

// Elige un rubro desde cualquier lado (select de arriba o menú de abajo).
// Si el rubro todavía no tiene a nadie, igual se puede elegir: aparece
// el mensaje para invitar a alguien de ese rubro por WhatsApp.
function elegirRubro(rubro) {
    const select = document.getElementById('filtro-rubro');
    if (select && rubro && ![...select.options].some(o => o.value === rubro)) {
        select.appendChild(new Option(`${rubro} (0)`, rubro));
    }
    if (select) { select.value = rubro; select.classList.toggle('active', !!rubro); }
    rubroActivo = rubro;
    aplicarFiltros();
    pintarHojaRubros();
}

function restaurarFiltrosDesdeURL(params) {
    const buscador = document.getElementById('buscador');
    const q = params.get('q') || params.get('categoria') || '';
    if (buscador && q) buscador.value = q;

    const filtro = params.get('filtro') || '';
    const btnFiltro = filtro && document.querySelector(`.filter-btn[data-filter="${CSS.escape(filtro)}"]`);
    if (btnFiltro) { btnFiltro.classList.add('active'); filtroActivo = filtro; }

    const select = document.getElementById('filtro-rubro');
    const rubro = params.get('rubro') ? rubroCanonico(params.get('rubro')) : '';
    // Un rubro de la lista se acepta aunque nadie lo tenga todavía (así se
    // puede compartir el enlace para invitar); uno desconocido se ignora.
    const existe = select && [...select.options].some(o => o.value === rubro);
    if (select && rubro && (existe || rubro !== 'Otros')) {
        if (!existe) select.appendChild(new Option(`${rubro} (0)`, rubro));
        select.value = rubro; rubroActivo = rubro; select.classList.add('active');
    }

    if (q || filtroActivo || rubroActivo) aplicarFiltros();
}

const selectRubro = document.getElementById('filtro-rubro');
if (selectRubro) {
    selectRubro.addEventListener('change', () => { elegirRubro(selectRubro.value); if (selectRubro.value) llevarAResultados(); });
}

// Registra (una vez por sesión y término) lo que la gente busca y no encuentra,
// para saber qué rubros faltan. Solo se puede escribir; se lee desde la consola de Firebase.
const busquedasRegistradas = new Set();
function registrarBusquedaSinResultados(termino) {
    const t = termino.slice(0, 60);
    if (busquedasRegistradas.has(t)) return;
    busquedasRegistradas.add(t);
    addDoc(collection(db, "busquedas_sin_resultado"), { termino: t, fecha: serverTimestamp() }).catch(() => {});
}

let timeoutBusqueda;
const inputBuscador = document.getElementById('buscador');
if (inputBuscador) {
    inputBuscador.addEventListener('input', () => {
        clearTimeout(timeoutBusqueda);
        timeoutBusqueda = setTimeout(() => {
            aplicarFiltros();
            if (inputBuscador.value.trim().length >= 2) llevarAResultados();
        }, 300);
    });
    // Enter en el teclado del celular: cierra el teclado y muestra los resultados
    inputBuscador.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        clearTimeout(timeoutBusqueda);
        aplicarFiltros();
        inputBuscador.blur();
        llevarAResultados();
    });
}

// Baja la pantalla hasta los resultados (con el buscador fijo arriba),
// para no tener que scrollear toda la cabecera después de buscar.
function llevarAResultados() {
    const destino = document.getElementById('barra-resultados') || listaServicios;
    if (!destino) return;
    // 84px: lo que ocupa el buscador cuando queda fijo arriba
    const objetivo = Math.max(destino.getBoundingClientRect().top + window.scrollY - 84, medirUmbralBuscador() + 2);
    if (window.scrollY >= objetivo - 10) return; // ya se ven
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: objetivo, behavior: reducir ? 'auto' : 'smooth' });
}

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        if (btn.classList.contains('active')) {
            btn.classList.remove('active');
            filtroActivo = "";
        } else {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filtroActivo = btn.dataset.filter;
        }
        aplicarFiltros();
        pintarHojaRubros();
        if (filtroActivo) llevarAResultados();
    });
});

const searchContainer = document.querySelector('.search-container');
const header = document.getElementById('main-header');

// El buscador queda fijo arriba apenas sale de la pantalla
let umbralBuscadorFijo = 0;
function medirUmbralBuscador() {
    if (searchContainer && !searchContainer.classList.contains('sticky-search')) {
        umbralBuscadorFijo = searchContainer.getBoundingClientRect().bottom + window.scrollY;
    }
    return umbralBuscadorFijo;
}

if (searchContainer && header) {
    window.addEventListener('scroll', () => {
        if (window.scrollY > medirUmbralBuscador()) {
            searchContainer.classList.add('sticky-search');
            document.body.classList.add('has-sticky-search');
        } else {
            searchContainer.classList.remove('sticky-search');
            document.body.classList.remove('has-sticky-search');
        }
    });
}

// ==========================================
// ORDENAR LA LISTA Y VISTA DE MAPA
// ==========================================

// Mezcla estable durante el día (todos ven el mismo orden hoy; mañana cambia)
function mezclarDelDia(lista) {
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Cordoba' });
    let semilla = [...hoy].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
    const azar = () => { semilla = (semilla + 0x6D2B79F5) >>> 0; let x = semilla; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const r = [...lista];
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
}

// Se sumó a la guía en los últimos 30 días
function esNuevo(data) {
    const f = data && data.fechaAlta;
    const t = f && typeof f.toDate === 'function' ? +f.toDate() : 0;
    return t > 0 && Date.now() - t < 30 * 864e5;
}

function ordenarTarjetas() {
    if (!listaServicios) return;
    const criterio = selectOrden ? selectOrden.value : '';
    const dato = (t) => EstadoDirectorio.getServicio(t.dataset.id) || {};
    const original = (a, b) => (+a.dataset.orden || 0) - (+b.dataset.orden || 0);
    const abierto = (t) => estadoApertura(dato(t).horarios)?.abierto === true;
    const ms = (u) => u && typeof u.toDate === 'function' ? +u.toDate() || 0 : 0;
    const fecha = (t) => ms(dato(t).ultimaActualizacion);
    const alta = (t) => ms(dato(t).fechaAlta);
    const distancia = (t) => ubicacionMia && tieneUbicacion(dato(t)) ? distanciaKm(ubicacionMia, dato(t)) : Infinity;
    const criterios = {
        az: (a, b) => String(dato(a).nombre || '').localeCompare(String(dato(b).nombre || ''), 'es'),
        abiertos: (a, b) => abierto(b) - abierto(a) || original(a, b),
        cerca: (a, b) => distancia(a) - distancia(b) || original(a, b),
        nuevos: (a, b) => alta(b) - alta(a) || fecha(b) - fecha(a),
        recientes: (a, b) => fecha(b) - fecha(a),
    };
    [...listaServicios.querySelectorAll('.tarjeta-servicio[data-id]')]
        .sort(criterios[criterio] || original)
        .forEach(t => listaServicios.appendChild(t));
}

if (selectOrden) {
    selectOrden.addEventListener('change', () => {
        if (selectOrden.value === 'cerca' && !ubicacionMia) {
            if (!navigator.geolocation) { mostrarToast('Tu navegador no permite usar la ubicación.'); selectOrden.value = ''; return; }
            mostrarToast('📡 Buscando tu ubicación…');
            navigator.geolocation.getCurrentPosition((pos) => {
                ubicacionMia = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                ordenarTarjetas();
                mostrarToast('Primero los más cercanos (de los que marcaron su ubicación).');
            }, () => {
                mostrarToast('⚠️ No pudimos usar tu ubicación.');
                selectOrden.value = '';
                ordenarTarjetas();
            }, { timeout: 15000, maximumAge: 600000 });
            return;
        }
        ordenarTarjetas();
    });
}

let mapaDirectorioPromesa = null;
const btnVerMapa = document.getElementById('btn-ver-mapa');
const contMapa = document.getElementById('mapa-directorio');

// Fichas visibles (con los filtros de ahora) que marcaron su ubicación
function fichasParaMapa() {
    return [...document.querySelectorAll('.tarjeta-servicio[data-id]:not(.hidden)')]
        .map(t => EstadoDirectorio.getServicio(t.dataset.id))
        .filter(p => p && tieneUbicacion(p))
        .map(p => ({ id: p.id, nombre: p.nombre, categoria: p.categoria, lat: p.lat, lng: p.lng, icono: iconoRubro(p.categoria) }));
}

async function actualizarMapaDirectorio() {
    const fichas = fichasParaMapa();
    const aviso = document.getElementById('mapa-directorio-aviso');
    if (aviso) {
        aviso.hidden = false;
        aviso.textContent = fichas.length
            ? `${fichas.length === 1 ? '1 lugar' : `${fichas.length} lugares`} en el mapa. Solo aparecen quienes marcaron su ubicación; los que atienden a domicilio u online no figuran.`
            : 'Todavía nadie de esta búsqueda marcó su ubicación en el mapa. ¡Si tenés un local, cargala desde 👤 Mi perfil!';
    }
    if (!mapaDirectorioPromesa) {
        mapaDirectorioPromesa = import('./mapa.js').then(m => m.mapaDirectorio(document.getElementById('mapa-directorio-lienzo'), fichas, (id) => abrirModal(id)));
        return mapaDirectorioPromesa.catch(() => { mapaDirectorioPromesa = null; mostrarToast('⚠️ No se pudo cargar el mapa.'); });
    }
    const mapa = await mapaDirectorioPromesa;
    mapa.actualizar(fichas);
    mapa.refrescar();
}

if (btnVerMapa && contMapa) {
    btnVerMapa.addEventListener('click', () => {
        mapaAbierto = !mapaAbierto;
        contMapa.hidden = !mapaAbierto;
        btnVerMapa.setAttribute('aria-pressed', String(mapaAbierto));
        btnVerMapa.textContent = mapaAbierto ? '📋 Ocultar mapa' : '🗺️ Ver mapa';
        if (mapaAbierto) actualizarMapaDirectorio();
    });
}

// ==========================================
// MENÚ INFERIOR (celulares) Y HOJA DE RUBROS
// ==========================================
const bnav = document.getElementById('bnav');
const bsheet = document.getElementById('bsheet');
let grupoHoja = 'servicios';

function pintarHojaRubros() {
    const grid = document.getElementById('bsheet-grid');
    if (!grid) return;
    const grupo = GRUPOS_RUBROS.find(g => g.id === grupoHoja) || GRUPOS_RUBROS[0];
    grid.innerHTML = grupo.rubros.map(([r]) => {
        const n = conteoRubros[r] || 0;
        return `<button type="button" class="bsheet-item${n ? '' : ' bsheet-item--vacio'}${r === rubroActivo ? ' activo' : ''}" data-rubro="${sanitize(r)}" aria-label="${sanitize(r)}: ${n === 1 ? '1 publicado' : `${n} publicados`}">
            <span class="bsheet-ico" aria-hidden="true">${iconoRubro(r)}${n ? `<span class="bsheet-num">${n}</span>` : ''}</span>
            <span>${sanitize(r)}</span>
        </button>`;
    }).join('');
    document.querySelectorAll('.bsheet-pestanas [data-grupo]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.grupo === grupo.id)));
    document.querySelectorAll('.bsheet-acciones [data-filtro-rapido]').forEach(b => b.classList.toggle('activo', b.dataset.filtroRapido === filtroActivo));
}

function marcarBnav(cual) {
    if (!bnav) return;
    bnav.querySelectorAll('[data-bnav]').forEach(b => {
        if (b.dataset.bnav !== 'rubros') b.classList.toggle('activo', b.dataset.bnav === cual);
    });
}

function abrirHoja() {
    if (!bsheet) return;
    // Abre en la pestaña del rubro elegido (si es un local, en "Locales")
    const g = GRUPOS_RUBROS.find(g => g.rubros.some(([r]) => r === rubroActivo));
    if (g) grupoHoja = g.id;
    pintarHojaRubros();
    bsheet.hidden = false;
    document.body.classList.add('bsheet-on');
    bnav.querySelector('[data-bnav="rubros"]').setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => requestAnimationFrame(() => bsheet.classList.add('abierta')));
    bsheet.querySelector('.bsheet-x')?.focus();
}

function cerrarHoja() {
    if (!bsheet || bsheet.hidden) return;
    bsheet.classList.remove('abierta');
    document.body.classList.remove('bsheet-on');
    bnav.querySelector('[data-bnav="rubros"]').setAttribute('aria-expanded', 'false');
    setTimeout(() => { bsheet.hidden = true; }, 280);
}

function volverAlDirectorio() {
    if (vistaPanel && !vistaPanel.classList.contains('hidden')) btnVolverDirectorio?.click();
}

if (bnav && bsheet) {
    document.body.classList.add('con-bnav');

    bnav.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bnav]');
        if (!b) return;
        const accion = b.dataset.bnav;
        if (accion === 'rubros') { bsheet.hidden ? abrirHoja() : cerrarHoja(); return; }
        cerrarHoja();
        if (accion === 'inicio') {
            volverAlDirectorio();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (accion === 'buscar') {
            volverAlDirectorio();
            const input = document.getElementById('buscador');
            if (input) { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); input.focus({ preventScroll: true }); }
        } else if (accion === 'publicar' || accion === 'perfil') {
            abrirPanelGestion();
        }
        marcarBnav(accion === 'publicar' ? 'publicar' : accion === 'perfil' ? 'perfil' : 'inicio');
    });

    bsheet.addEventListener('click', (e) => {
        if (e.target.closest('[data-cerrar]')) { cerrarHoja(); return; }
        const pestana = e.target.closest('[data-grupo]');
        if (pestana) { grupoHoja = pestana.dataset.grupo; pintarHojaRubros(); return; }
        const rapido = e.target.closest('[data-filtro-rapido]');
        if (rapido) {
            document.querySelector(`.filter-btn[data-filter="${CSS.escape(rapido.dataset.filtroRapido)}"]`)?.click();
            pintarHojaRubros();
            return;
        }
        const item = e.target.closest('[data-rubro]');
        if (item) {
            volverAlDirectorio();
            elegirRubro(item.dataset.rubro);
            cerrarHoja();
            marcarBnav('inicio');
            llevarAResultados();
        }
        if (e.target.closest('.bsheet-sumar')) cerrarHoja();
    });

    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !bsheet.hidden) cerrarHoja(); });
    btnVolverDirectorio?.addEventListener('click', () => marcarBnav('inicio'));
    btnNavPanel?.addEventListener('click', () => marcarBnav('perfil'));
}

cargarServicios();
