// ==========================================
// Páginas institucionales: Sobre la guía, Sumate, Preguntas frecuentes y
// Privacidad y términos. Las arma generar-sitio.mjs con su plantilla.
// Cada función devuelve { ruta, titulo, descripcion, cuerpo, datos }.
// ==========================================

const WHATSAPP = '5493516575261';
const enlaceWa = (texto) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;
const ACTUALIZADO = 'diciembre de 2026';

// Enlaces entre estas páginas (también van al pie de la portada)
export const PAGINAS_INSTITUCIONALES = [
    ['/info-util', 'Info útil del barrio'],
    ['/sobre', 'Sobre la guía'],
    ['/sumate', 'Sumate gratis'],
    ['/preguntas-frecuentes', 'Preguntas frecuentes'],
    ['/privacidad', 'Privacidad y términos'],
    ['/informe', 'La guía en números'],
];

export function navInstitucional(actual = '') {
    return `<nav class="nav-institucional" aria-label="Sobre Santa Ana Guía"><ul>${PAGINAS_INSTITUCIONALES.map(([ruta, nombre]) =>
        `<li><a href="${ruta}"${ruta === actual ? ' aria-current="page"' : ''}>${nombre}</a></li>`).join('')}<li><a href="/red">La red del barrio</a></li></ul></nav>`;
}

export function paginaSobre({ lugar, cantidad, rubros, conexiones }) {
    return {
        ruta: '/sobre',
        titulo: 'Sobre la guía | Santa Ana Guía',
        descripcion: `Santa Ana Guía es el directorio gratuito de oficios, profesionales y comercios de ${lugar}, Córdoba: contacto directo por WhatsApp y una red de vecinos que se dan trabajo entre sí.`,
        cuerpo: `
        <article class="texto-largo">
            <h1 class="pagina-titulo">Sobre Santa Ana Guía</h1>
            <p class="pagina-intro">Una guía hecha por y para los vecinos de ${lugar}, Córdoba.</p>
            <div class="numeros-guia">
                <div><strong>${cantidad}</strong><span>vecinos publicados</span></div>
                <div><strong>${rubros}</strong><span>rubros</span></div>
                <div><strong>${conexiones}</strong><span>conexiones en la red</span></div>
            </div>
            <p><a href="/informe">Ver el informe completo de la guía en números →</a></p>
            <h2>Qué es</h2>
            <p>Santa Ana Guía junta en un solo lugar a los oficios, profesionales, comercios y emprendimientos del barrio. Buscás lo que necesitás, ves sus datos y le escribís directo por WhatsApp: <strong>sin intermediarios y sin comisiones</strong>.</p>
            <h2>Por qué</h2>
            <p>Cuando le compramos al vecino, la plata se queda dando vueltas en el barrio: el almacén le compra al plomero, el plomero a la pizzería, la pizzería a la verdulería. Por eso la guía tiene <a href="/red">la red del barrio</a>, donde cada uno muestra a quién le compra, y la idea que la resume: <em>lo que se compra en el barrio, vuelve al barrio</em>.</p>
            <h2>Cómo funciona</h2>
            <ul>
                <li><strong>Publicar es gratis.</strong> Cada vecino carga y mantiene su propia ficha. <a href="/sumate">Mirá cómo sumarte</a>.</li>
                <li><strong>Las recomendaciones son de vecinos.</strong> Cada persona puede marcar "Lo recomiendo" una sola vez por ficha.</li>
                <li><strong>Los datos los cuida la comunidad.</strong> Si algo está mal, cualquiera puede avisar con "⚠️ Avisar un dato incorrecto".</li>
                <li><strong>Sin publicidad paga.</strong> El orden de la lista cambia cada día para que nadie quede siempre último.</li>
            </ul>
            <h2>Quién la hace</h2>
            <p>La guía la diseña y la mantiene <strong>Nicolás Bongiorno</strong>, vecino del barrio. Si tenés una idea, querés sumar un rubro o encontraste un error, <a href="${enlaceWa('Hola, tengo una sugerencia para Santa Ana Guía')}" target="_blank" rel="noopener noreferrer">escribinos por WhatsApp</a>.</p>
            <p><a class="rounded-button btn-cta-publicar" href="/">Buscar en la guía</a></p>
        </article>`,
        datos: [{
            '@context': 'https://schema.org', '@type': 'AboutPage', name: 'Sobre Santa Ana Guía',
            about: { '@type': 'Organization', name: 'Santa Ana Guía', areaServed: `${lugar}, Córdoba, Argentina` },
        }],
    };
}

export function paginaSumate({ lugar }) {
    return {
        ruta: '/sumate',
        titulo: 'Publicá gratis tu servicio o comercio | Santa Ana Guía',
        descripcion: `Cómo sumar gratis tu oficio, profesión, comercio o emprendimiento a Santa Ana Guía, la guía de ${lugar}, Córdoba. En 2 minutos y sin comisiones.`,
        cuerpo: `
        <article class="texto-largo">
            <h1 class="pagina-titulo">Sumate gratis a la guía</h1>
            <p class="pagina-intro">Oficios, profesionales, locales y emprendimientos de ${lugar} y alrededores. Te lleva 2 minutos y no cuesta nada.</p>
            <ol class="pasos">
                <li><strong>Entrá con tu cuenta de Google.</strong> Tocá <em>Publicar</em> (o 👤 Mi perfil) y elegí "Continuar con Google". Sirve para que solo vos puedas editar tu ficha.</li>
                <li><strong>Completá lo básico.</strong> Nombre, rubro, cómo atendés, tu WhatsApp y una descripción de lo que hacés.</li>
                <li><strong>Sumá lo que te hace encontrar.</strong> Tus horarios (así aparecés en "Abierto ahora"), la dirección en el mapa, los medios de pago y si hacés envíos.</li>
                <li><strong>Ofrecé un beneficio.</strong> Por ejemplo "10% mencionando la guía": aparece con 🎁 y en el filtro de Beneficios.</li>
                <li><strong>Marcá a quién le comprás en el barrio.</strong> Así entrás a <a href="/red">la red del barrio</a> y tus proveedores también ganan visibilidad.</li>
                <li><strong>Imprimí tu cartel.</strong> Desde tu ficha, "📱 QR" → <em>Cartel para vidriera</em>: un cartel con tu código QR para el mostrador.</li>
            </ol>
            <p><a class="rounded-button btn-cta-publicar" href="/?publicar=1">Publicar mi ficha gratis</a></p>
            <h2>¿Organizás algo en el barrio?</h2>
            <p>Si tenés una ficha, podés publicar ferias, aperturas o eventos desde <strong>Mi perfil → Agenda</strong>. Aparecen en la portada hasta que pasan.</p>
            <h2>¿Conocés a alguien que debería estar?</h2>
            <p>Invitalo: <a href="https://wa.me/?text=${encodeURIComponent('¡Hola! Te comparto Santa Ana Guía, la guía de servicios y comercios del barrio. Publicar es gratis: https://basesantaana.vercel.app/sumate')}" target="_blank" rel="noopener noreferrer">💬 mandale la invitación por WhatsApp</a>.</p>
        </article>`,
        datos: [{
            '@context': 'https://schema.org', '@type': 'HowTo', name: 'Cómo publicar gratis en Santa Ana Guía',
            step: ['Entrar con tu cuenta de Google', 'Completar lo básico de tu ficha', 'Sumar horarios, mapa y medios de pago',
                'Ofrecer un beneficio para vecinos', 'Marcar a quién le comprás en el barrio', 'Imprimir tu cartel con QR']
                .map((t, i) => ({ '@type': 'HowToStep', position: i + 1, name: t })),
        }],
    };
}

const PREGUNTAS = [
    ['¿Cuesta algo publicar o buscar?', 'No. Buscar y publicar es gratis, y la guía no cobra comisiones: el contacto es directo entre vecinos por WhatsApp.'],
    ['¿Cómo publico mi servicio o comercio?', 'Tocá "Publicar" o "Mi perfil", entrá con tu cuenta de Google y completá tu ficha. En la página <a href="/sumate">Sumate</a> está el paso a paso.'],
    ['¿Cómo cambio o borro mi ficha?', 'Entrá a "Mi perfil" con la misma cuenta de Google con la que publicaste. Ahí tenés "Editar" y "Borrar". Si la querés ocultar un tiempo sin borrarla, cambiá el estado a "Oculta".'],
    ['¿Por qué no aparezco en Google todavía?', 'Las páginas de cada ficha se regeneran periódicamente (normalmente una vez por día). Después, Google puede tardar unos días en mostrarlas.'],
    ['¿Qué quiere decir "Abierto ahora"?', 'Se calcula con los horarios que cargó cada uno, con la hora de Córdoba. Si una ficha no cargó horarios, no aparece en ese filtro.'],
    ['¿Qué es "Lo recomiendo"?', 'Cualquier vecino con cuenta de Google puede recomendar una ficha una sola vez. No se publica quién recomendó a quién: solo se ve el total.'],
    ['¿Qué es la red del barrio y "Le compro al barrio"?', 'Cada ficha puede marcar a qué otros vecinos de la guía les compra o contrata. En la ficha de ellos aparece que los recomienda, y en <a href="/red">la red del barrio</a> se ve cómo se conectan todos.'],
    ['¿Qué significan "Verificado" y "Destacado"?', '"Verificado" lo pone la administración cuando confirmó que los datos son reales. "Destacado" ubica una ficha arriba de la lista.'],
    ['Vi un dato que está mal, ¿qué hago?', 'En la ficha tocá "⚠️ Avisar un dato incorrecto". Le llega a la administración y al dueño de la ficha se le avisa que revise sus datos.'],
    ['¿Necesito cuenta para guardar favoritos?', 'No. Tocá el ❤️ y queda guardado en tu celular. Si entrás con Google, se suman a tu cuenta para verlos en otros dispositivos.'],
    ['¿Cómo publico un evento en la agenda?', 'Si tenés una ficha, entrá a Mi perfil → Agenda. El evento aparece en la portada hasta que pasa.'],
    ['¿Qué hacen con mis datos?', 'Lo que cargás en tu ficha es público porque es para que te encuentren. Tu email de Google no se muestra. Está todo explicado en <a href="/privacidad">Privacidad y términos</a>.'],
];

export function paginaPreguntas() {
    const sinHtml = (t) => t.replace(/<[^>]+>/g, '');
    return {
        ruta: '/preguntas-frecuentes',
        titulo: 'Preguntas frecuentes | Santa Ana Guía',
        descripcion: 'Cómo publicar gratis, editar tu ficha, qué es "Abierto ahora", "Lo recomiendo", la red del barrio y qué pasa con tus datos en Santa Ana Guía.',
        cuerpo: `
        <article class="texto-largo">
            <h1 class="pagina-titulo">Preguntas frecuentes</h1>
            <div class="preguntas">
${PREGUNTAS.map(([p, r]) => `                <details class="pregunta"><summary>${p}</summary><p>${r}</p></details>`).join('\n')}
            </div>
            <p>¿No encontraste tu respuesta? <a href="${enlaceWa('Hola, tengo una consulta sobre Santa Ana Guía')}" target="_blank" rel="noopener noreferrer">Escribinos por WhatsApp</a>.</p>
        </article>`,
        datos: [{
            '@context': 'https://schema.org', '@type': 'FAQPage',
            mainEntity: PREGUNTAS.map(([p, r]) => ({ '@type': 'Question', name: p, acceptedAnswer: { '@type': 'Answer', text: sinHtml(r) } })),
        }],
    };
}

export function paginaPrivacidad() {
    return {
        ruta: '/privacidad',
        titulo: 'Privacidad y términos | Santa Ana Guía',
        descripcion: 'Qué datos guarda Santa Ana Guía, para qué los usa, quién los ve y cómo pedir que se corrijan o se borren. Reglas para publicar.',
        cuerpo: `
        <article class="texto-largo">
            <h1 class="pagina-titulo">Privacidad y términos</h1>
            <p class="pagina-intro">Última actualización: ${ACTUALIZADO}. Lo explicamos en simple; si tenés dudas, <a href="${enlaceWa('Hola, tengo una consulta sobre privacidad en Santa Ana Guía')}" target="_blank" rel="noopener noreferrer">escribinos</a>.</p>

            <h2>Qué datos guardamos</h2>
            <ul>
                <li><strong>Tu ficha</strong>, si publicás: lo que cargás (nombre, rubro, WhatsApp, descripción, horarios, dirección y ubicación en el mapa, medios de pago, redes, fotos, beneficio, a quién le comprás y eventos de la agenda). <strong>Es pública</strong>: la idea es que los vecinos te encuentren.</li>
                <li><strong>Tu cuenta de Google</strong>, si entrás: la usamos solo para saber que sos vos y que nadie más edite tu ficha. Tu email no se muestra en la guía.</li>
                <li><strong>Favoritos</strong>: quedan en tu celular; si entraste con Google, también en tu cuenta. Nadie más los ve.</li>
                <li><strong>"Lo recomiendo"</strong>: se guarda que tu cuenta recomendó esa ficha, para que sea uno por persona. Públicamente solo se ve el total.</li>
                <li><strong>Contadores</strong>: cuántas veces se vio una ficha y cuántas veces tocaron su WhatsApp. No guardan quién fue.</li>
                <li><strong>Búsquedas sin resultado</strong>: guardamos solo la palabra buscada (por ejemplo "cerrajero"), para saber qué rubros faltan.</li>
                <li><strong>Avisos de datos incorrectos</strong>: el motivo y el detalle que escribiste. Solo los ve la administración.</li>
                <li><strong>Estadísticas de visitas</strong>: usamos Vercel Analytics, que cuenta visitas sin cookies y sin identificarte.</li>
            </ul>

            <h2>Dónde se guardan</h2>
            <p>En Firebase (Google), con reglas que solo dejan a cada uno editar lo suyo. Los mapas son de OpenStreetMap. Al tocar "Agendar" o "WhatsApp" pasás a Google Calendar o a WhatsApp, que tienen sus propias políticas.</p>

            <h2>Tus derechos</h2>
            <p>Podés ver, corregir o borrar tu ficha cuando quieras desde <strong>Mi perfil</strong>. Si querés que borremos cualquier otro dato tuyo, o tenés una consulta, escribinos por WhatsApp y lo resolvemos. En Argentina estos derechos están protegidos por la Ley 25.326 de Protección de Datos Personales; la Agencia de Acceso a la Información Pública es el organismo de control.</p>

            <h2>Reglas para publicar</h2>
            <ul>
                <li>Publicá solo datos tuyos o de tu negocio, que sean reales y estén al día.</li>
                <li>Nada ofensivo, engañoso, ilegal ni que use datos o fotos de otras personas sin permiso.</li>
                <li>Un mismo servicio no se publica varias veces.</li>
                <li>La administración puede ocultar o borrar fichas, eventos o fotos que no cumplan estas reglas.</li>
            </ul>

            <h2>Responsabilidad</h2>
            <p>Santa Ana Guía es un directorio: no presta los servicios ni vende los productos, no cobra comisiones y no interviene en los acuerdos entre vecinos. Cada uno es responsable de lo que publica y de lo que contrata. Las recomendaciones y la red reflejan lo que marcaron los vecinos, no una garantía.</p>
        </article>`,
        datos: [],
    };
}
