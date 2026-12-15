// ==========================================
// Código de las páginas de rubro y de profesional (generadas por
// scripts/generar-sitio.mjs). Es liviano a propósito: el contenido ya viene
// en el HTML; acá solo se suman vistas y clics, y se maneja "Compartir".
// ==========================================

// Tema oscuro, si la persona lo eligió en la guía
try {
    if (localStorage.getItem('theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
} catch (e) {}

// App instalable (ver sw.js)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Firestore "lite" se carga recién cuando hace falta sumar un contador
let firestorePromesa = null;
function firestore() {
    firestorePromesa ??= Promise.all([
        import('https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js'),
        import('/appcheck.js'),
    ]).then(async ([{ initializeApp }, fs, { activarAppCheck }]) => {
        const app = initializeApp({
            apiKey: "AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ",
            authDomain: "directorio-santa-ana.firebaseapp.com",
            projectId: "directorio-santa-ana",
            storageBucket: "directorio-santa-ana.firebasestorage.app",
            messagingSenderId: "789802339881",
            appId: "1:789802339881:web:b9e74a336814fec3d55638"
        });
        await activarAppCheck(app);
        return { app, db: fs.getFirestore(app), fs };
    });
    return firestorePromesa;
}

// Suma 1 al contador (las reglas solo permiten +1 en vistas o clicsWhatsapp)
async function sumar(id, campo) {
    try {
        const { db, fs } = await firestore();
        await fs.updateDoc(fs.doc(db, 'servicios', id), { [campo]: fs.increment(1) });
    } catch (e) { /* un contador que falla no debe molestar a nadie */ }
}

// Clic en WhatsApp: se cuenta sin frenar la apertura del enlace
document.addEventListener('click', (e) => {
    const wa = e.target.closest('[data-wa-id]');
    if (wa) sumar(wa.dataset.waId, 'clicsWhatsapp');
});

// Vista del perfil: se cuenta cuando la página ya cargó y la persona sigue ahí
const idPerfil = document.body.dataset.id;
if (idPerfil) {
    const contarVista = () => setTimeout(() => { if (document.visibilityState === 'visible') sumar(idPerfil, 'vistas'); }, 1500);
    if (document.readyState === 'complete') contarVista(); else window.addEventListener('load', contarVista, { once: true });
}

// "Abierto ahora" / "Cerrado" (la página se genera una vez; esto se calcula al abrirla)
import('/ficha.js').then(({ pintarAbiertos }) => pintarAbiertos()).catch(() => {});

// Código QR de la ficha (tarjeta o cartel para la vidriera)
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-qr-nombre]');
    if (!btn) return;
    const { abrirTarjetaQR } = await import('/qr.js');
    const canonico = document.querySelector('link[rel="canonical"]');
    abrirTarjetaQR({ url: canonico ? canonico.href : location.href, nombre: btn.dataset.qrNombre, rubro: btn.dataset.qrRubro, aviso: avisar, publico: true });
});

// Avisar un dato incorrecto (la ventanita se baja recién al tocar el botón)
document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-reportar-id]');
    if (!btn) return;
    const id = btn.dataset.reportarId;
    const { abrirReporte } = await import('/reportar.js');
    abrirReporte({
        id,
        nombre: btn.dataset.nombre || document.title,
        aviso: avisar,
        enviar: async ({ motivo, detalle }) => {
            const { db, fs } = await firestore();
            await fs.addDoc(fs.collection(db, 'reportes'), {
                servicioId: id, motivo, ...(detalle ? { detalle } : {}), fecha: fs.serverTimestamp()
            });
            sumar(id, 'reportes');
        }
    });
});

// Mensaje breve abajo de la pantalla
function avisar(texto) {
    const t = document.createElement('div');
    t.className = 'aviso-pagina';
    t.setAttribute('role', 'status');
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}

// ==========================================
// "👍 Lo recomiendo" (hace falta iniciar sesión con Google)
// ==========================================
let sesionPromesa = null;
function sesion() {
    sesionPromesa ??= Promise.all([firestore(), import('https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js')])
        .then(([{ app }, m]) => {
            const auth = m.initializeAuth(app, { persistence: [m.indexedDBLocalPersistence, m.browserLocalPersistence, m.browserSessionPersistence] });
            // Espera a saber si ya había una sesión iniciada en este navegador
            return new Promise((listo) => {
                const fin = m.onAuthStateChanged(auth, (usuario) => { fin(); listo({ auth, m, usuario }); });
            });
        })
        .catch((e) => { sesionPromesa = null; throw e; });
    return sesionPromesa;
}

const btnRecomendar = document.querySelector('[data-recomendar-id]');
if (btnRecomendar) {
    const id = btnRecomendar.dataset.recomendarId;
    const estado = { recomendado: false, cantidad: Number(btnRecomendar.dataset.cantidad) || 0 };
    let modulo = null;
    const rec = () => (modulo ??= import('/recomendar.js'));

    // Si este navegador ya tenía una sesión, se muestra si ya lo recomendó
    let haySesion = false;
    try { haySesion = localStorage.getItem('sesionIniciada') === '1'; } catch (e) {}
    if (haySesion) {
        Promise.all([sesion(), firestore(), rec()]).then(async ([{ usuario }, { db, fs }, r]) => {
            if (!usuario) return;
            estado.recomendado = await r.yaRecomendo(fs, db, id, usuario.uid);
            r.pintarBoton(btnRecomendar, estado);
        }).catch(() => {});
    }

    // Se adelanta la carga al acercar el dedo o el mouse, para que la ventana
    // de Google se abra en el mismo toque (si no, el navegador la bloquea)
    const adelantar = () => { sesion().catch(() => {}); rec(); };
    btnRecomendar.addEventListener('pointerdown', adelantar, { once: true });
    btnRecomendar.addEventListener('mouseenter', adelantar, { once: true });
    btnRecomendar.addEventListener('focus', adelantar, { once: true });

    btnRecomendar.addEventListener('click', async () => {
        if (btnRecomendar.disabled) return;
        try {
            const [{ auth, m }, { db, fs }, r] = await Promise.all([sesion(), firestore(), rec()]);
            let usuario = auth.currentUser;
            if (!usuario) {
                avisar('Iniciá sesión con Google para recomendar (una vez por profesional).');
                usuario = (await m.signInWithPopup(auth, new m.GoogleAuthProvider(), m.browserPopupRedirectResolver)).user;
                try { localStorage.setItem('sesionIniciada', '1'); } catch (e) {}
                estado.recomendado = await r.yaRecomendo(fs, db, id, usuario.uid);
            }
            const perfil = await fs.getDoc(fs.doc(db, 'servicios', id));
            if (perfil.data()?.usuarioId === usuario.uid) { avisar('No podés recomendar tu propio anuncio 🙂'); return; }
            btnRecomendar.disabled = true;
            estado.recomendado = await r.alternarRecomendacion(fs, db, id, usuario.uid, estado.recomendado);
            estado.cantidad = Math.max(0, estado.cantidad + (estado.recomendado ? 1 : -1));
            r.pintarBoton(btnRecomendar, estado);
            avisar(estado.recomendado ? '💙 ¡Gracias por recomendarlo!' : 'Sacaste tu recomendación.');
        } catch (e) {
            if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
            avisar('⚠️ No se pudo guardar. Probá de nuevo en un momento.');
        } finally {
            btnRecomendar.disabled = false;
        }
    });
}

// Compartir el perfil
const btnCompartir = document.querySelector('.btn-compartir-pagina');
if (btnCompartir) {
    btnCompartir.addEventListener('click', async () => {
        const url = location.origin + location.pathname;
        const titulo = btnCompartir.dataset.titulo || document.title;
        if (navigator.share) {
            try { await navigator.share({ title: titulo, text: `Mirá este profesional en Santa Ana Guía: ${titulo}`, url }); } catch (e) {}
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            btnCompartir.textContent = '✅ Enlace copiado';
        } catch (e) {
            prompt('Copiá este enlace:', url);
        }
    });
}

// Informe (/informe): imprimir o guardar en PDF
document.querySelector('[data-imprimir]')?.addEventListener('click', () => window.print());
