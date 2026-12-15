// Pruebas del sitio generado (dist/) en un navegador de verdad.
// Imita a Vercel sirviendo dist/ en la dirección real, lee los datos reales de
// Firestore y BLOQUEA toda escritura, así no deja vistas, clics ni avisos falsos.
// Correr desde tests/, después de "node scripts/generar-sitio.mjs": npm run sitio
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const BASE = 'https://basesantaana.vercel.app';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain' };

// Como Vercel con cleanUrls: /x → x.html, / → index.html, si no existe → 404.html
function servir(ruta) {
    let p = decodeURIComponent(new URL(ruta.request().url()).pathname);
    // El script de estadísticas de Vercel solo existe en Vercel
    if (p.startsWith('/_vercel/')) return ruta.fulfill({ body: '', contentType: 'text/javascript' });
    if (p === '/') p = '/index.html';
    let f = path.join(DIST, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, p + '.html');
    if (fs.existsSync(f)) return ruta.fulfill({ body: fs.readFileSync(f), contentType: TIPOS[path.extname(f)] || '' });
    return ruta.fulfill({ status: 404, body: fs.readFileSync(path.join(DIST, '404.html')), contentType: TIPOS['.html'] });
}

const resultados = [];
const ok = (condicion, nombre) => resultados.push(`${condicion ? 'PASS' : 'FAIL'} ${nombre}`);

const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('splashVisto', '1'); } catch (e) {} });
await ctx.route(BASE + '/**', servir);
const escrituras = [];
await ctx.route(/firestore\.googleapis\.com\/.*(:commit|\/Write\/)/, (r) => { escrituras.push(r.request().postData() || ''); r.abort(); });
const pedidos = [];
ctx.on('request', (r) => pedidos.push(r.url()));
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(`${p.url()} → ${e.message}`));

try {
    // Portada
    await p.goto(BASE + '/');
    await p.waitForSelector('.tarjeta-servicio[data-id]', { state: 'attached', timeout: 30000 });
    const tarjetas = await p.locator('.tarjeta-servicio[data-id]').count();
    ok(tarjetas > 0, `portada: muestra ${tarjetas} profesionales`);
    const modulos = pedidos.filter((u) => u.includes('firebasejs')).map((u) => u.split('/').pop());
    ok(modulos.includes('firebase-firestore-lite.js') && !modulos.includes('firebase-firestore.js') && !modulos.includes('firebase-auth.js'),
        `portada: solo carga Firebase liviano (${modulos.join(', ')})`);
    ok(await p.locator('.rubros-portada a').count() > 0, 'portada: enlaces a las páginas de rubro');
    ok(await p.locator('script[src="/_vercel/insights/script.js"]').count() === 1, 'portada: mide visitas (Vercel Analytics)');
    ok(await p.locator('#btn-instalar').isHidden(), 'portada: "Instalar app" oculto hasta que el navegador lo ofrece');
    const sw = await p.evaluate(async () => {
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 10000))]);
        if (!reg) return null;
        await new Promise((r) => setTimeout(r, 1500));
        const claves = await caches.keys();
        const guardados = claves.length ? (await (await caches.open(claves[0])).keys()).length : 0;
        return { activo: !!reg.active, guardados };
    });
    ok(sw?.activo && sw.guardados >= 10, `app instalable: service worker activo con ${sw?.guardados} archivos guardados`);

    // Búsqueda
    await p.fill('#buscador', 'zzzzzz-nada');
    await p.waitForTimeout(500);
    ok(await p.locator('.tarjeta-servicio[data-id]:visible').count() === 0, 'búsqueda: sin coincidencias no muestra tarjetas');
    const invitar = await p.getAttribute('#btn-invitar', 'href');
    ok(invitar.startsWith('https://wa.me/?text=') && decodeURIComponent(invitar).includes('zzzzzz-nada'), 'búsqueda: sin resultados ofrece invitar por WhatsApp con lo buscado');
    await p.fill('#buscador', '');

    // Perfil en la guía + aviso de dato incorrecto
    await p.locator('.tarjeta-servicio[data-id] h2').first().click();
    await p.waitForSelector('#modal-perfil.active');
    ok(/Lo recomiendo/.test(await p.textContent('#modal-perfil .btn-recomendar')), 'perfil: botón "Lo recomiendo"');
    await p.click('.btn-reportar');
    ok(await p.locator('dialog.dialogo-reporte[open]').count() === 1, 'perfil: abre "Avisar un dato incorrecto"');
    await p.keyboard.press('Escape');
    ok(await p.locator('dialog[open]').count() === 0 && await p.locator('#modal-perfil.active').count() === 1, 'perfil: Esc cierra solo la ventanita');
    await p.keyboard.press('Escape');

    // Panel: el inicio de sesión se carga al abrir "Publicar"
    await p.click('#btn-publicar');
    await p.waitForFunction(() => !document.getElementById('btn-login').disabled, null, { timeout: 20000 });
    ok(pedidos.some((u) => u.endsWith('firebase-auth.js')), 'panel: carga el inicio de sesión al abrir "Publicar"');
    ok(await p.locator('#horario').count() === 1 && await p.locator('#zona').count() === 1, 'formulario: tiene horario y zona de trabajo');

    // Código QR: la tarjeta se genera y el QR lleva a la dirección pedida
    const destino = BASE + '/profesional/prueba-abc123def456ghi789jk';
    await p.evaluate((url) => import('/qr.js').then((m) => m.abrirTarjetaQR({ url, nombre: 'Prueba de QR', rubro: 'Otros', aviso: () => {} })), destino);
    await p.waitForSelector('dialog.dialogo-qr[open] img[src^="blob:"]', { timeout: 20000 });
    const [descarga] = await Promise.all([p.waitForEvent('download'), p.click('.dialogo-qr__descargar')]);
    const png = PNG.sync.read(fs.readFileSync(await descarga.path()));
    const leido = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    ok(leido?.data === destino, `QR: se lee y lleva a ${leido?.data}`);

    // Página de rubro y de profesional
    const rubro = fs.readdirSync(path.join(DIST, 'rubro'))[0].replace(/\.html$/, '');
    await p.goto(`${BASE}/rubro/${rubro}`);
    ok(await p.locator('.tarjeta-servicio').count() > 0, `rubro: /rubro/${rubro} tiene profesionales`);
    await p.click('.tarjeta-servicio .tarjeta-enlace');
    await p.waitForLoadState('load');
    ok(new URL(p.url()).pathname.startsWith('/profesional/') && await p.locator('h1').count() === 1, `profesional: ${new URL(p.url()).pathname}`);
    const negocio = await p.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).find((t) => t.includes('LocalBusiness')));
    ok(!!negocio && !negocio.includes('usuarioId'), 'profesional: datos para Google sin información privada');
    ok(/Lo recomiendo/.test(await p.textContent('.btn-recomendar')), 'profesional: botón "Lo recomiendo"');
    await p.click('.btn-reportar');
    await p.waitForSelector('dialog[open]', { timeout: 10000 });
    ok(true, 'profesional: abre "Avisar un dato incorrecto"');

    // Sin conexión: la página ya visitada abre desde la copia del service worker
    const rutaPerfil = new URL(p.url()).pathname;
    await p.waitForTimeout(1500);
    await ctx.setOffline(true);
    await p.goto(BASE + '/').catch(() => {});
    const sinSenal = await p.goto(BASE + rutaPerfil).then(() => p.locator('h1').count()).catch(() => 0);
    await ctx.setOffline(false);
    ok(sinSenal === 1, 'sin conexión: abre de nuevo la página del profesional');

    // Info útil del barrio: emergencias siempre, con enlace para llamar
    await p.goto(`${BASE}/info-util`);
    ok(await p.locator('a[href="tel:911"]').count() === 1 && await p.locator('.info-item').count() >= 7, 'info útil: números de emergencia para llamar');

    // Informe de la guía en números
    await p.goto(`${BASE}/informe`);
    const filasRubro = await p.locator('.informe-tabla').nth(1).locator('tbody tr').count();
    ok(filasRubro > 0 && await p.locator('[data-imprimir]').count() === 1, `informe: ${filasRubro} rubros y botón para imprimir`);
    ok(!/wa\.me\/549|\+549/.test(await p.content()), 'informe: sin teléfonos de vecinos');

    // Administración: pide iniciar sesión
    await p.goto(`${BASE}/admin`);
    await p.waitForSelector('#adm-ingresar', { timeout: 20000 });
    ok(true, 'administración: pide iniciar sesión con Google');

    // Página que no existe
    const r404 = await p.goto(`${BASE}/no-existe-esta-pagina`);
    ok(r404.status() === 404, 'página inexistente: 404');

    // Estadísticas
    await p.goto(`${BASE}/estadisticas`);
    await p.waitForSelector('.est-kpis', { timeout: 30000 });
    ok((await p.locator('.est-seccion h2').allTextContents()).some((t) => t.startsWith('Avisos de datos incorrectos')), 'estadísticas: carga con la sección de avisos');

    // El archivo de reglas no se publica
    ok(!fs.existsSync(path.join(DIST, 'firestore.rules')), 'publicación: firestore.rules no está en dist/');
} catch (e) {
    ok(false, `error inesperado: ${e.message}`);
} finally {
    ok(errores.length === 0, `sin errores de JavaScript ${errores.join(' | ')}`);
    await navegador.close();
}

console.log(resultados.join('\n'));
console.log(`(${escrituras.length} escrituras a Firestore bloqueadas)`);
process.exit(resultados.some((r) => r.startsWith('FAIL')) ? 1 : 0);
