// ==========================================
// Código de las páginas de rubro y de profesional (generadas por
// scripts/generar-sitio.mjs). Es liviano a propósito: el contenido ya viene
// en el HTML; acá solo se suman vistas y clics, y se maneja "Compartir".
// ==========================================

// Tema oscuro, si la persona lo eligió en la guía
try {
    if (localStorage.getItem('theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
} catch (e) {}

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
        return { db: fs.getFirestore(app), fs };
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
