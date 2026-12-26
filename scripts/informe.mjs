// ==========================================
// Informe de la guía (/informe): números generales para vecinos, comercios
// y la Municipalidad. Se arma con cada publicación (y cada día, con la tarea
// diaria) a partir de los datos públicos de las fichas.
// Solo totales: no muestra datos personales ni rankings de personas.
// ==========================================
import { RUBROS, rubroSugerido } from '../rubros.js';
import { ZONAS, conexiones, beneficioDe, tieneUbicacion, logoDe, fotosDe } from '../ficha.js';

const ZONA_HORARIA = 'America/Argentina/Cordoba';
const num = (n) => Number(n) || 0;
const fmt = (n) => n.toLocaleString('es-AR');
const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
const ORDINAL = ['1.er', '2.º', '3.er', '4.º'];

function trimestreDe(fecha) {
    const partes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA, year: 'numeric', month: 'numeric' }).formatToParts(fecha);
    const anio = Number(partes.find(p => p.type === 'year').value);
    const mes = Number(partes.find(p => p.type === 'month').value);
    const t = Math.floor((mes - 1) / 3);
    return { clave: anio * 10 + t, nombre: `${ORDINAL[t]} trimestre ${anio}` };
}

const fechaValida = (f) => f instanceof Date && !isNaN(f);
const fechaAltaDe = (p) => [p.fechaAlta, p.creado].find(fechaValida) || null;

const tienePagos = (p) => (Array.isArray(p.pagos) && p.pagos.length > 0) || p.pago_tarjeta === true || p.pago_efectivo === true || p.pago_transferencia === true;
const aceptaTarjeta = (p) => (Array.isArray(p.pagos) && p.pagos.some(x => ['mercadopago', 'debito', 'credito', 'cuentadni'].includes(x))) || p.pago_tarjeta === true;

/** Tabla con barras: filas = [{ nombre, valor, texto? }] */
function tablaBarras(titulo, filas, { unidad = '', columna = 'Cantidad' } = {}) {
    const max = Math.max(1, ...filas.map(f => f.valor));
    return `<table class="informe-tabla">
                <caption class="sr-only">${titulo}</caption>
                <thead><tr><th scope="col">${titulo}</th><th scope="col" class="informe-tabla__num">${columna}</th></tr></thead>
                <tbody>${filas.map(f => `
                    <tr><th scope="row"><span class="informe-barra__nombre">${f.nombre}</span><span class="informe-barra" aria-hidden="true"><span style="width:${Math.max(f.valor > 0 ? 2 : 0, Math.round(f.valor / max * 100))}%"></span></span></th><td class="informe-tabla__num">${f.texto ?? fmt(f.valor) + unidad}</td></tr>`).join('')}
                </tbody>
            </table>`;
}

export function paginaInforme({ perfiles, lugar, eventos = 0, ahora = new Date() }) {
    const total = perfiles.length;
    const corte = ahora.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA_HORARIA });
    const actual = trimestreDe(ahora);

    // Por rubro
    const porRubro = {};
    perfiles.forEach(p => { porRubro[p.rubro] = (porRubro[p.rubro] || 0) + 1; });
    const rubros = Object.entries(porRubro).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
    const enOtros = new Set(perfiles.map(rubroSugerido)); // ya hay alguien, anotado en "Otros"
    const faltan = RUBROS.filter(r => r !== 'Otros' && !porRubro[r] && !enOtros.has(r));

    // Altas por trimestre
    const altas = new Map();
    let sinFecha = 0;
    perfiles.forEach(p => {
        const f = fechaAltaDe(p);
        if (!f) { sinFecha++; return; }
        const t = trimestreDe(f);
        const g = altas.get(t.clave) || { ...t, valor: 0 };
        g.valor++;
        altas.set(t.clave, g);
    });
    // Todos los trimestres desde el primero hasta el actual (también los que no tuvieron altas)
    const primera = Math.min(actual.clave, ...altas.keys());
    for (let c = primera; c <= actual.clave; c = c % 10 === 3 ? (Math.floor(c / 10) + 1) * 10 : c + 1) {
        if (!altas.has(c)) altas.set(c, { clave: c, nombre: `${ORDINAL[c % 10]} trimestre ${Math.floor(c / 10)}`, valor: 0 });
    }
    const filasAltas = [...altas.values()].sort((a, b) => a.clave - b.clave);
    const altasActual = altas.get(actual.clave).valor;

    // Modalidad
    const filasZonas = ZONAS.map(z => ({ nombre: `${z.icono} ${z.nombre}`, valor: perfiles.filter(z.coincide).length })).filter(z => z.valor > 0);

    // Cómo están completas las fichas
    const unAnio = ahora.getTime() - 365 * 864e5;
    const completas = [
        ['🕒 Con días y horarios', perfiles.filter(p => p.horarios || p.horario).length],
        ['📍 Con dirección o mapa', perfiles.filter(p => p.direccion || tieneUbicacion(p)).length],
        ['💳 Con medios de pago', perfiles.filter(tienePagos).length],
        ['📷 Con logo o fotos', perfiles.filter(p => logoDe(p) || fotosDe(p).length).length],
        ['🎁 Con beneficio para vecinos', perfiles.filter(p => beneficioDe(p)).length],
        ['✔ Verificadas por la administración', perfiles.filter(p => p.verificado === true).length],
        ['🔄 Actualizadas en el último año', perfiles.filter(p => fechaValida(p.ultimaActualizacion) && p.ultimaActualizacion.getTime() >= unAnio).length],
    ].map(([nombre, n]) => ({ nombre, valor: pct(n, total), texto: `${pct(n, total)} % (${fmt(n)})` }));

    // Uso
    const vistas = perfiles.reduce((s, p) => s + num(p.vistas), 0);
    const clics = perfiles.reduce((s, p) => s + num(p.clicsWhatsapp), 0);
    const recomendaciones = perfiles.reduce((s, p) => s + num(p.recomendaciones), 0);
    const red = conexiones(perfiles);
    const enRed = new Set(red.flatMap(c => [c.de, c.a])).size;
    const urgencias = perfiles.filter(p => p.urgencias === true).length;
    const delivery = perfiles.filter(p => p.delivery === true).length;
    const tarjeta = perfiles.filter(aceptaTarjeta).length;

    const cuerpo = `
        <article class="informe">
            <div class="informe-encabezado">
                <div>
                    <p class="informe-ceja">Informe de la guía · ${actual.nombre}</p>
                    <h1 class="pagina-titulo">Santa Ana Guía en números</h1>
                    <p class="pagina-intro">Oficios, profesionales y comercios de ${lugar}, Córdoba. Datos al ${corte}.</p>
                </div>
                <button type="button" class="rounded-button informe-imprimir" data-imprimir>🖨️ Imprimir o guardar en PDF</button>
            </div>

            <div class="informe-cifras">
                <div><strong>${fmt(total)}</strong><span>fichas publicadas</span></div>
                <div><strong>${fmt(altasActual)}</strong><span>altas en el ${actual.nombre.replace(/ \d+$/, '')}</span></div>
                <div><strong>${fmt(rubros.length)}</strong><span>rubros con al menos una ficha</span></div>
                <div><strong>${fmt(red.length)}</strong><span>${red.length === 1 ? 'conexión' : 'conexiones'} en la red del barrio</span></div>
            </div>

            <section class="informe-seccion">
                <h2>Altas por trimestre</h2>
                <p class="informe-ayuda">Cuántas fichas nuevas se sumaron en cada trimestre${sinFecha ? ` (${fmt(sinFecha)} sin fecha de alta registrada)` : ''}.</p>
                ${tablaBarras('Trimestre', filasAltas, { columna: 'Fichas nuevas' })}
            </section>

            <section class="informe-seccion">
                <h2>Fichas por rubro</h2>
                ${tablaBarras('Rubro', rubros.map(([nombre, valor]) => ({ nombre, valor })), { columna: 'Fichas' })}
                ${faltan.length ? `<p class="informe-ayuda"><strong>Rubros que todavía no tienen a nadie:</strong> ${faltan.join(', ')}.</p>` : ''}
            </section>

            <section class="informe-seccion">
                <h2>Cómo atienden</h2>
                <p class="informe-ayuda">Una ficha puede estar en más de una modalidad.</p>
                ${tablaBarras('Modalidad', [
                    ...filasZonas,
                    { nombre: '🚨 Atienden urgencias', valor: urgencias },
                    { nombre: '🛵 Hacen delivery', valor: delivery },
                    { nombre: '💳 Aceptan tarjeta o Mercado Pago', valor: tarjeta },
                ], { columna: 'Fichas' })}
            </section>

            <section class="informe-seccion">
                <h2>Qué tan completas están las fichas</h2>
                <p class="informe-ayuda">Porcentaje del total de fichas. Una ficha completa se encuentra más fácil.</p>
                ${tablaBarras('Dato cargado', completas, { columna: 'Fichas' })}
            </section>

            <section class="informe-seccion">
                <h2>Uso de la guía</h2>
                <div class="informe-cifras informe-cifras--chicas">
                    <div><strong>${fmt(vistas)}</strong><span>veces que se abrió una ficha</span></div>
                    <div><strong>${fmt(clics)}</strong><span>contactos por WhatsApp desde la guía</span></div>
                    <div><strong>${fmt(recomendaciones)}</strong><span>recomendaciones de vecinos</span></div>
                    <div><strong>${fmt(enRed)}</strong><span>${enRed === 1 ? 'ficha conectada' : 'fichas conectadas'} en la red</span></div>
                    <div><strong>${fmt(eventos)}</strong><span>${eventos === 1 ? 'evento próximo' : 'eventos próximos'} en la agenda</span></div>
                </div>
                <p class="informe-ayuda">Vistas y contactos son totales acumulados desde que la guía empezó a contarlos.</p>
            </section>

            <section class="informe-seccion informe-nota">
                <h2>Sobre estos datos</h2>
                <p>Se calculan solos a partir de lo que cada vecino cargó en su ficha. Son totales generales: no incluyen nombres, teléfonos ni datos personales. Las fichas ocultas no se cuentan. Para más detalle, <a href="/sobre">conocé la guía</a> o mirá <a href="/red">la red del barrio</a>.</p>
            </section>
        </article>`;

    return {
        ruta: '/informe',
        titulo: `Informe de la guía: ${actual.nombre} | Santa Ana Guía`,
        descripcion: `Santa Ana Guía en números: ${total} fichas de ${rubros.length} rubros en ${lugar}, Córdoba. Altas por trimestre, rubros, modalidades y uso de la guía.`,
        cuerpo,
        datos: [{
            '@context': 'https://schema.org', '@type': 'Dataset',
            name: `Santa Ana Guía en números (${actual.nombre})`,
            description: `Totales generales de las fichas de Santa Ana Guía, ${lugar}, Córdoba.`,
            temporalCoverage: ahora.toISOString().slice(0, 10),
            isAccessibleForFree: true,
        }],
    };
}
