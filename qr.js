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
const ARCOIRIS = ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#4267ac'];
const FORMATOS = {
    tarjeta: { ancho: 1080, alto: 1350 },
    cartel: { ancho: 1240, alto: 1754 }, // proporción A4/A5, para imprimir
};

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

// Código QR con margen blanco alrededor (para que lo lea cualquier celular)
function dibujarQR(ctx, qr, centroX, y0, lado) {
    const modulos = qr.getModuleCount();
    const celda = Math.floor(lado / modulos);
    const real = celda * modulos;
    const x0 = Math.round(centroX - real / 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 - 40, y0 - 40, real + 80, real + 80);
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 4; ctx.strokeRect(x0 - 40, y0 - 40, real + 80, real + 80);
    ctx.fillStyle = '#000000';
    for (let f = 0; f < modulos; f++) {
        for (let k = 0; k < modulos; k++) {
            if (qr.isDark(f, k)) ctx.fillRect(x0 + k * celda, y0 + f * celda, celda, celda);
        }
    }
    return real;
}

// Medio arcoíris como el del logo
function dibujarArcoiris(ctx, cx, cy, radio, grosor) {
    ctx.lineCap = 'butt';
    ARCOIRIS.forEach((c, i) => {
        ctx.beginPath(); ctx.strokeStyle = c; ctx.lineWidth = grosor;
        ctx.arc(cx, cy, radio - i * grosor, Math.PI, 2 * Math.PI); ctx.stroke();
    });
}

/** Dibuja la tarjeta (o el cartel para la vidriera) y devuelve el <canvas>. */
export async function dibujarTarjeta({ url, nombre, rubro, formato = 'tarjeta' }) {
    const qrcode = await cargarLibreria();
    try { await document.fonts?.ready; } catch (e) {}

    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();

    const { ancho: ANCHO, alto: ALTO } = FORMATOS[formato] || FORMATOS.tarjeta;
    const c = document.createElement('canvas');
    c.width = ANCHO; c.height = ALTO;
    const ctx = c.getContext('2d');
    const fuente = (peso, tam) => `${peso} ${tam}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, ANCHO, ALTO);

    if (formato === 'cartel') {
        // Cartel para pegar en la vidriera o el mostrador
        ctx.fillStyle = '#eef8ff'; ctx.fillRect(0, 0, ANCHO, 590);
        dibujarArcoiris(ctx, ANCHO / 2, 330, 210, 26);
        ctx.fillStyle = '#8ac926'; ctx.fillRect(ANCHO / 2 - 260, 330, 520, 26);
        ctx.fillStyle = '#01579b'; ctx.font = fuente(800, 74);
        ctx.fillText('Encontranos en', ANCHO / 2, 400 + 20);
        ctx.fillStyle = AZUL; ctx.font = fuente(800, 96);
        ctx.fillText('Santa Ana Guía', ANCHO / 2, 520);

        const real = dibujarQR(ctx, qr, ANCHO / 2, 640, 640);
        let y = 640 + real + 120;
        ctx.fillStyle = '#1a202c'; ctx.font = fuente(700, 60);
        for (const l of renglones(ctx, nombre, ANCHO - 160, 2)) { ctx.fillText(l, ANCHO / 2, y); y += 72; }
        ctx.fillStyle = AZUL; ctx.font = fuente(600, 42);
        ctx.fillText(rubro, ANCHO / 2, y + 6);
        ctx.fillStyle = '#e8590c'; ctx.font = fuente(700, 44);
        ctx.fillText('📱 Escaneá y escribinos por WhatsApp', ANCHO / 2, y + 100);

        ctx.fillStyle = AZUL; ctx.fillRect(0, ALTO - 110, ANCHO, 110);
        ctx.fillStyle = '#ffffff'; ctx.font = fuente(600, 34);
        ctx.fillText('Lo que se compra en el barrio, vuelve al barrio · Villa Parque Santa Ana', ANCHO / 2, ALTO - 55);
        return c;
    }

    // Tarjeta (para volantes o para mandar por WhatsApp)
    ctx.fillStyle = AZUL; ctx.fillRect(0, 0, ANCHO, 170);
    ctx.fillStyle = '#ffffff';
    ctx.font = fuente(700, 56); ctx.fillText('Santa Ana Guía', ANCHO / 2, 72);
    ctx.font = fuente(500, 32); ctx.fillText('Servicios y comercios de Villa Parque Santa Ana', ANCHO / 2, 128);

    ctx.fillStyle = '#1a202c'; ctx.font = fuente(700, 64);
    let y = 260;
    for (const l of renglones(ctx, nombre, ANCHO - 140, 2)) { ctx.fillText(l, ANCHO / 2, y); y += 76; }
    ctx.fillStyle = AZUL; ctx.font = fuente(600, 40);
    ctx.fillText(rubro, ANCHO / 2, y + 4);

    const y0 = y + 70;
    const real = dibujarQR(ctx, qr, ANCHO / 2, y0, 620);

    ctx.fillStyle = '#1a202c'; ctx.font = fuente(600, 40);
    const yPie = y0 + real + 110;
    ctx.fillText('Escaneá para ver la ficha', ANCHO / 2, yPie);
    ctx.fillStyle = '#4a5568'; ctx.font = fuente(500, 34);
    ctx.fillText('y escribir por WhatsApp', ANCHO / 2, yPie + 52);
    return c;
}

let dialogo = null;

/**
 * Abre la ventanita con la vista previa, "Descargar" y "Compartir".
 * publico: true cuando la abre un vecino desde la ficha (no el dueño).
 */
export async function abrirTarjetaQR({ url, nombre, rubro, aviso, publico = false }) {
    if (!dialogo) {
        dialogo = document.createElement('dialog');
        dialogo.className = 'dialogo-reporte dialogo-qr';
        dialogo.setAttribute('aria-labelledby', 'qr-titulo');
        dialogo.innerHTML = `
            <div class="dialogo-reporte__form">
                <h2 id="qr-titulo" class="dialogo-reporte__titulo"></h2>
                <p class="dialogo-reporte__ayuda dialogo-qr__ayuda"></p>
                <div class="dialogo-qr__formatos" role="group" aria-label="Formato">
                    <button type="button" data-formato="tarjeta" aria-pressed="true">🪪 Tarjeta</button>
                    <button type="button" data-formato="cartel" aria-pressed="false">🏪 Cartel para vidriera</button>
                </div>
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

    dialogo.querySelector('#qr-titulo').textContent = publico ? `Código QR de ${nombre}` : 'Tu código QR';
    dialogo.querySelector('.dialogo-qr__ayuda').textContent = publico
        ? 'Al escanearlo se abre esta ficha. Si es tu negocio, descargá el cartel e imprimilo para la vidriera o el mostrador.'
        : 'Imprimilo en volantes, pegalo en tu local o en la camioneta, o mandalo por WhatsApp. Al escanearlo se abre tu ficha.';

    let enlace = null;
    const mostrar = async (formato) => {
        let canvas;
        try { canvas = await dibujarTarjeta({ url, nombre, rubro, formato }); }
        catch (e) { aviso('⚠️ No se pudo generar el código QR. Revisá tu conexión.'); return false; }
        const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
        const archivo = `${formato === 'cartel' ? 'cartel' : 'qr'}-${slugify(nombre, 50)}.png`;
        if (enlace) URL.revokeObjectURL(enlace);
        enlace = URL.createObjectURL(blob);

        dialogo.querySelectorAll('[data-formato]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.formato === formato)));
        const img = dialogo.querySelector('.dialogo-qr__imagen');
        img.src = enlace;
        img.alt = `${formato === 'cartel' ? 'Cartel' : 'Tarjeta'} con código QR de ${nombre}`;
        const descargar = dialogo.querySelector('.dialogo-qr__descargar');
        descargar.href = enlace;
        descargar.download = archivo;

        const compartir = dialogo.querySelector('.dialogo-qr__compartir');
        const file = new File([blob], archivo, { type: 'image/png' });
        compartir.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
        compartir.onclick = async () => {
            try { await navigator.share({ files: [file], title: nombre, text: `${nombre} en Santa Ana Guía: ${url}` }); } catch (e) {}
        };
        return true;
    };
    dialogo.querySelectorAll('[data-formato]').forEach(b => { b.onclick = () => mostrar(b.dataset.formato); });

    if (!(await mostrar('tarjeta'))) return;
    const foco = document.activeElement;
    dialogo.onclose = () => { if (enlace) URL.revokeObjectURL(enlace); enlace = null; if (foco && document.contains(foco)) foco.focus(); };
    dialogo.showModal();
    dialogo.querySelector('.dialogo-qr__descargar').focus();
}
