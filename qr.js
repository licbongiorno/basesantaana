// ==========================================
// Tarjeta con código QR para cada profesional (desde su panel).
// Arma una imagen lista para imprimir o mandar por WhatsApp: al escanearla
// se abre la página del profesional en la guía.
// ==========================================

import { slugify } from './rubros.js';

// Librería del QR (MIT), fijada a una versión exacta y verificada con su huella:
// si el archivo del CDN cambiara, el navegador no lo ejecuta.
const QR_URL = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
const QR_SRI = 'sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k';

let libreria = null;
function cargarLibreria() {
    libreria ??= new Promise((resolver, rechazar) => {
        if (window.qrcode) return resolver(window.qrcode);
        const s = document.createElement('script');
        s.src = QR_URL;
        s.integrity = QR_SRI;
        s.crossOrigin = 'anonymous';
        s.onload = () => resolver(window.qrcode);
        s.onerror = () => { libreria = null; rechazar(new Error('No se pudo cargar el generador de QR')); };
        document.head.appendChild(s);
    });
    return libreria;
}

const AZUL = '#0277bd';
const ANCHO = 1080, ALTO = 1350;

// Corta un texto en renglones que entren en "ancho"
function renglones(ctx, texto, ancho, maximo) {
    const palabras = String(texto || '').split(/\s+/).filter(Boolean);
    const lineas = [];
    let actual = '';
    for (const p of palabras) {
        const prueba = actual ? `${actual} ${p}` : p;
        if (ctx.measureText(prueba).width <= ancho || !actual) actual = prueba;
        else { lineas.push(actual); actual = p; }
    }
    if (actual) lineas.push(actual);
    if (lineas.length > maximo) {
        lineas.length = maximo;
        lineas[maximo - 1] = lineas[maximo - 1].replace(/\s*\S*$/, '') + '…';
    }
    return lineas;
}

/** Dibuja la tarjeta y devuelve el <canvas>. */
export async function dibujarTarjeta({ url, nombre, rubro }) {
    const qrcode = await cargarLibreria();
    try { await document.fonts?.ready; } catch (e) {}

    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();

    const c = document.createElement('canvas');
    c.width = ANCHO; c.height = ALTO;
    const ctx = c.getContext('2d');
    const fuente = (peso, tam) => `${peso} ${tam}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

    // Fondo y franja superior
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, ANCHO, ALTO);
    ctx.fillStyle = AZUL; ctx.fillRect(0, 0, ANCHO, 170);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = fuente(700, 56); ctx.fillText('Santa Ana Guía', ANCHO / 2, 72);
    ctx.font = fuente(500, 32); ctx.fillText('Profesionales de Villa Parque Santa Ana', ANCHO / 2, 128);

    // Nombre y rubro
    ctx.fillStyle = '#1a202c'; ctx.font = fuente(700, 64);
    let y = 260;
    for (const l of renglones(ctx, nombre, ANCHO - 140, 2)) { ctx.fillText(l, ANCHO / 2, y); y += 76; }
    ctx.fillStyle = AZUL; ctx.font = fuente(600, 40);
    ctx.fillText(rubro, ANCHO / 2, y + 4);

    // Código QR (con margen blanco alrededor, para que lo lea cualquier celular)
    const lado = 620;
    const modulos = qr.getModuleCount();
    const celda = Math.floor(lado / modulos);
    const real = celda * modulos;
    const x0 = Math.round((ANCHO - real) / 2), y0 = y + 70;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 - 40, y0 - 40, real + 80, real + 80);
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 4; ctx.strokeRect(x0 - 40, y0 - 40, real + 80, real + 80);
    ctx.fillStyle = '#000000';
    for (let f = 0; f < modulos; f++) {
        for (let k = 0; k < modulos; k++) {
            if (qr.isDark(f, k)) ctx.fillRect(x0 + k * celda, y0 + f * celda, celda, celda);
        }
    }

    // Instrucción al pie
    ctx.fillStyle = '#1a202c'; ctx.font = fuente(600, 40);
    const yPie = y0 + real + 110;
    ctx.fillText('Escaneá para ver mi perfil', ANCHO / 2, yPie);
    ctx.fillStyle = '#4a5568'; ctx.font = fuente(500, 34);
    ctx.fillText('y escribirme por WhatsApp', ANCHO / 2, yPie + 52);
    return c;
}

let dialogo = null;

/** Abre la ventanita con la vista previa, "Descargar" y "Compartir". */
export async function abrirTarjetaQR({ url, nombre, rubro, aviso }) {
    let canvas;
    try { canvas = await dibujarTarjeta({ url, nombre, rubro }); }
    catch (e) { aviso('⚠️ No se pudo generar el código QR. Revisá tu conexión.'); return; }

    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const archivo = `qr-${slugify(nombre, 50)}.png`;
    const enlace = URL.createObjectURL(blob);

    if (!dialogo) {
        dialogo = document.createElement('dialog');
        dialogo.className = 'dialogo-reporte dialogo-qr';
        dialogo.setAttribute('aria-labelledby', 'qr-titulo');
        dialogo.innerHTML = `
            <div class="dialogo-reporte__form">
                <h2 id="qr-titulo" class="dialogo-reporte__titulo">Tu código QR</h2>
                <p class="dialogo-reporte__ayuda">Imprimilo en volantes, pegalo en tu local o en la camioneta, o mandalo por WhatsApp. Al escanearlo se abre tu perfil.</p>
                <img class="dialogo-qr__imagen" alt="">
                <div class="dialogo-reporte__botones">
                    <button type="button" class="btn-modal-action dialogo-qr__cerrar">Cerrar</button>
                    <button type="button" class="btn-modal-action dialogo-qr__compartir">📤 Compartir</button>
                    <a class="dialogo-reporte__enviar dialogo-qr__descargar">⬇️ Descargar</a>
                </div>
            </div>`;
        document.body.appendChild(dialogo);
        dialogo.querySelector('.dialogo-qr__cerrar').addEventListener('click', () => dialogo.close());
        dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
    }

    const img = dialogo.querySelector('.dialogo-qr__imagen');
    img.src = enlace;
    img.alt = `Tarjeta con código QR de ${nombre}`;
    const descargar = dialogo.querySelector('.dialogo-qr__descargar');
    descargar.href = enlace;
    descargar.download = archivo;

    const compartir = dialogo.querySelector('.dialogo-qr__compartir');
    const file = new File([blob], archivo, { type: 'image/png' });
    const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    compartir.hidden = !puedeCompartir;
    compartir.onclick = async () => {
        try { await navigator.share({ files: [file], title: nombre, text: `Mi perfil en Santa Ana Guía: ${url}` }); } catch (e) {}
    };

    const foco = document.activeElement;
    dialogo.onclose = () => { URL.revokeObjectURL(enlace); if (foco && document.contains(foco)) foco.focus(); };
    dialogo.showModal();
    descargar.focus();
}
