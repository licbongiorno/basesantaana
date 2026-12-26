// ==========================================
// Info útil del barrio (/info-util): teléfonos de emergencia, salud,
// Municipalidad, servicios públicos, farmacias de turno…
//
// - Los números de emergencia nacionales y provinciales vienen fijos acá.
// - El resto lo carga la administración desde /admin (colección "info_util"
//   de Firestore; solo un administrador puede escribirla).
// - La página la arma generar-sitio.mjs con htmlInfoUtil() y, al abrirla,
//   este mismo archivo trae los datos al día desde Firestore.
// ==========================================

export const CATEGORIAS_INFO = [
    ['emergencias', '🚨 Emergencias'],
    ['salud', '🏥 Salud y farmacias'],
    ['municipio', '🏛️ Municipalidad y trámites'],
    ['servicios', '💡 Luz, agua, gas y otros servicios'],
    ['seguridad', '👮 Seguridad'],
    ['educacion', '🎒 Escuelas y educación'],
    ['transporte', '🚌 Transporte'],
    ['otros', '📌 Otros datos útiles'],
];
const NOMBRE_CATEGORIA = Object.fromEntries(CATEGORIAS_INFO);

// Números de alcance nacional y de la provincia de Córdoba (gratuitos, las 24 h)
export const EMERGENCIAS_FIJAS = [
    { nombre: 'Policía y emergencias', telefono: '911' },
    { nombre: 'Bomberos', telefono: '100' },
    { nombre: 'Emergencias médicas', telefono: '107' },
    { nombre: 'Defensa Civil', telefono: '103' },
    { nombre: 'Violencia de género', telefono: '144', detalle: 'Atención, contención y asesoramiento. Gratuita y confidencial.' },
    { nombre: 'Derechos de niñas, niños y adolescentes', telefono: '102' },
    { nombre: 'Consumos problemáticos (SEDRONAR)', telefono: '141' },
].map((e, i) => ({ ...e, categoria: 'emergencias', fija: true, orden: i }));

const soloDigitos = (t) => String(t || '').replace(/\D/g, '');

// Enlace "tel:" (con el número tal cual, sin espacios ni guiones)
export const enlaceTelefono = (t) => soloDigitos(t) ? `tel:${soloDigitos(t)}` : '';

function enlaceWhatsappInfo(n) {
    let d = soloDigitos(n);
    if (!d) return '';
    if (d.length === 10) d = '549' + d;
    return `https://wa.me/${d}`;
}

// Solo https/http, para no mostrar enlaces raros
function enlaceSeguro(u) {
    const t = String(u || '').trim();
    if (!t) return '';
    try { const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch { return ''; }
}

/** Ordena y agrupa las entradas por categoría (las fijas de emergencia primero). */
export function agruparInfo(entradas) {
    const todas = [...EMERGENCIAS_FIJAS, ...(entradas || []).filter(e => e && e.nombre && NOMBRE_CATEGORIA[e.categoria])];
    return CATEGORIAS_INFO
        .map(([clave, nombre]) => ({
            clave, nombre,
            items: todas.filter(e => e.categoria === clave)
                .sort((a, b) => (b.fija === true) - (a.fija === true) || (Number(a.orden) || 0) - (Number(b.orden) || 0)
                    || String(a.nombre).localeCompare(String(b.nombre), 'es')),
        }))
        .filter(g => g.items.length);
}

/** HTML de la lista agrupada. esc() escapa el texto (se pasa desde afuera: sirve en Node y en el navegador). */
export function htmlInfoUtil(entradas, esc) {
    return agruparInfo(entradas).map(g => `
            <section class="info-grupo" aria-labelledby="info-${g.clave}">
                <h2 id="info-${g.clave}">${esc(g.nombre)}</h2>
                <ul class="info-lista">${g.items.map(e => {
                    const tel = enlaceTelefono(e.telefono), wa = enlaceWhatsappInfo(e.whatsapp), web = enlaceSeguro(e.enlace);
                    return `
                    <li class="info-item${e.fija ? ' info-item--fija' : ''}">
                        <div class="info-item__datos">
                            <strong class="info-item__nombre">${esc(e.nombre)}</strong>
                            ${e.detalle ? `<span class="info-item__detalle">${esc(e.detalle)}</span>` : ''}
                            ${e.direccion ? `<span class="info-item__detalle">📍 ${esc(e.direccion)}</span>` : ''}
                        </div>
                        <div class="info-item__acciones">
                            ${tel ? `<a class="info-boton info-boton--tel" href="${esc(tel)}">📞 ${esc(e.telefono)}</a>` : ''}
                            ${wa ? `<a class="info-boton info-boton--wa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>` : ''}
                            ${web ? `<a class="info-boton" href="${esc(web)}" target="_blank" rel="noopener noreferrer">🔗 Ver</a>` : ''}
                        </div>
                    </li>`;
                }).join('')}
                </ul>
            </section>`).join('');
}

// ---------- En el navegador: traer los datos al día ----------
if (typeof document !== 'undefined' && document.getElementById('info-util-lista')) {
    (async () => {
        try {
            const [{ initializeApp }, fs, { activarAppCheck }] = await Promise.all([
                import('https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js'),
                import('https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore-lite.js'),
                import('/appcheck.js'),
            ]);
            const app = initializeApp({
                apiKey: "AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ",
                authDomain: "directorio-santa-ana.firebaseapp.com",
                projectId: "directorio-santa-ana",
                storageBucket: "directorio-santa-ana.firebasestorage.app",
                messagingSenderId: "789802339881",
                appId: "1:789802339881:web:b9e74a336814fec3d55638"
            }, 'info-util');
            await activarAppCheck(app);
            const snap = await fs.getDocs(fs.collection(fs.getFirestore(app), 'info_util'));
            const entradas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            document.getElementById('info-util-lista').innerHTML = htmlInfoUtil(entradas, esc);
        } catch (e) {
            // Sin conexión o sin permiso: queda la versión publicada
        }
    })();
}
