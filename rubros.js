// ==========================================
// RUBROS: lista oficial, equivalencias y direcciones de las páginas.
// Lo usan la guía (app.js), las estadísticas y el generador de páginas
// (scripts/generar-sitio.mjs), así todo agrupa y enlaza igual.
// ==========================================

// Rubros en dos grupos: quienes ofrecen un servicio y los locales o
// comercios del barrio (venden productos). Cada uno con su ícono para el
// menú de rubros. "Otros" siempre al final, fuera de los grupos.
export const GRUPOS_RUBROS = [
    {
        id: 'servicios', titulo: 'Servicios', icono: '🛠️',
        rubros: [
            ['Albañilería y Construcción', '🧱'],
            ['Belleza y Cuidado Personal', '💇'],
            ['Carpintería', '🪚'],
            ['Cartelería y Diseño', '🎨'],
            ['Clases Particulares', '📚'],
            ['Cuidado de Personas', '🤝'],
            ['Electricidad', '⚡'],
            ['Eventos y Fiestas', '🎉'],
            ['Fletes y Mudanzas', '🚚'],
            ['Herrería', '⚒️'],
            ['Jardinería y Poda', '🌿'],
            ['Legales y Gestoría', '⚖️'],
            ['Limpieza', '🧽'],
            ['Mascotas y Veterinaria', '🐾'],
            ['Mecánica y Talleres', '🚗'],
            ['Plomería y Gas', '🔧'],
            ['Refrigeración (Aires/Heladeras)', '❄️'],
            ['Salud Mental y Psicología', '🧠'],
            ['Salud y Bienestar', '🩺'],
            ['Servicios Profesionales', '💼'],
            ['Tecnología y PC', '💻'],
            ['Terapias Holísticas', '🧘'],
            ['Transporte (Taxis/Remis)', '🚕'],
        ],
    },
    {
        id: 'locales', titulo: 'Locales y comercios', icono: '🏪',
        rubros: [
            ['Almacén y Despensa', '🛒'],
            ['Carnicería y Pollería', '🥩'],
            ['Verdulería', '🥬'],
            ['Panadería y Confitería', '🥖'],
            ['Pizzería y Rotisería', '🍕'],
            ['Heladería', '🍦'],
            ['Gastronomía', '🍽️'],
            ['Kiosco y Bebidas', '🥤'],
            ['Ferretería y Corralón', '🔩'],
            ['Farmacia y Perfumería', '💊'],
            ['Ropa y Calzado', '👕'],
            ['Librería y Regalería', '🎁'],
            ['Forrajería y Pet Shop', '🦴'],
            ['Vivero', '🪴'],
            ['Lavadero', '🧺'],
            ['Gomería', '🛞'],
            ['Emprendimientos y Productos Caseros', '🫙'],
        ],
    },
];

// Lista plana (formulario, filtros, páginas): servicios, locales y "Otros"
export const RUBROS = [...GRUPOS_RUBROS.flatMap(g => g.rubros.map(([r]) => r)), 'Otros'];

const ICONOS = new Map(GRUPOS_RUBROS.flatMap(g => g.rubros));
export const iconoRubro = (rubro) => ICONOS.get(rubro) || '📌';

// Nombres de rubros de versiones anteriores del formulario → rubro actual.
// Los datos guardados no se modifican: se agrupan al mostrarlos, y cuando el
// profesional edita su anuncio el formulario ya le propone el rubro actual.
const EQUIVALENCIAS = {
    'Educación y Clases': 'Clases Particulares',
    'Estética y Belleza': 'Belleza y Cuidado Personal',
    'Fletes y Logística': 'Fletes y Mudanzas',
    'Servicio Doméstico y Limpieza': 'Limpieza',
    'Salud y Médicos': 'Salud y Bienestar',
    'Electricidad y Refrigeración': 'Electricidad',
    // Nombres cortos o parecidos de locales
    'Almacén': 'Almacén y Despensa',
    'Despensa': 'Almacén y Despensa',
    'Carnicería': 'Carnicería y Pollería',
    'Pollería': 'Carnicería y Pollería',
    'Panadería': 'Panadería y Confitería',
    'Pizzería': 'Pizzería y Rotisería',
    'Rotisería': 'Pizzería y Rotisería',
    'Kiosco': 'Kiosco y Bebidas',
    'Ferretería': 'Ferretería y Corralón',
    'Farmacia': 'Farmacia y Perfumería',
    'Forrajería': 'Forrajería y Pet Shop',
    'Emprendimientos': 'Emprendimientos y Productos Caseros',
    'Helados': 'Heladería',
    'Lavandería': 'Lavadero',
    'Lavadero de Ropa': 'Lavadero',
    'Gomero': 'Gomería',
};

const normalizar = (texto) => String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim();

const POR_NOMBRE = new Map([
    ...RUBROS.map(r => [normalizar(r), r]),
    ...Object.entries(EQUIVALENCIAS).map(([viejo, actual]) => [normalizar(viejo), actual]),
]);

// Devuelve el rubro oficial para cualquier nombre guardado (los desconocidos van a "Otros")
export function rubroCanonico(categoria) {
    return POR_NOMBRE.get(normalizar(categoria)) || 'Otros';
}

// Para las fichas que quedaron en "Otros": qué rubro les iría mejor. Es solo una
// sugerencia para su dueño (en "Mi perfil"); nunca se le cambia el rubro a nadie.
const SUGERENCIAS = [
    [/holistic|reiki|constelacion|akashic/, 'Terapias Holísticas'],
    [/abogad|juridic|gestoria/, 'Legales y Gestoría'],
    [/letrero|cartel|rotulacion/, 'Cartelería y Diseño'],
    [/durlock|steel|albanil/, 'Albañilería y Construcción'],
    [/educativ|clases/, 'Clases Particulares'],
    [/plantas|vivero/, 'Vivero'],
];
export function rubroSugerido(ficha) {
    if (rubroCanonico(ficha.categoria) !== 'Otros') return '';
    const texto = normalizar(`${ficha.nombre || ''} ${ficha.descripcion || ''}`);
    return SUGERENCIAS.find(([patron]) => patron.test(texto))?.[1] || '';
}

// "Plomería y Gas" → "plomeria-y-gas"
export function slugify(texto, max = 60) {
    return normalizar(texto)
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, max)
        .replace(/-+$/g, '') || 'perfil';
}

export const urlRubro = (rubro) => `/rubro/${slugify(rubro)}`;

// El id de Firestore va al final: si el profesional cambia el nombre, la
// página 404 todavía puede encontrarlo y redirigir.
export const urlProfesional = (id, nombre) => `/profesional/${slugify(nombre, 50)}-${id}`;

// Mensaje para invitar por WhatsApp a alguien de un rubro (o de lo que se buscó).
// Sin número de destino: WhatsApp deja elegir a quién mandarlo.
export function enlaceInvitacion(queHace, { yaHay = false } = {}) {
    const que = String(queHace || '').trim();
    const texto = que && yaHay
        ? `¡Hola! En Santa Ana Guía, la guía de servicios y comercios de Villa Parque Santa Ana, los vecinos buscan "${que.toLowerCase()}". Si trabajás en eso o tenés un local, sumate gratis en 2 minutos y que te encuentren: https://basesantaana.vercel.app/?publicar=1`
        : que
        ? `¡Hola! En Santa Ana Guía, la guía de servicios y comercios de Villa Parque Santa Ana, los vecinos están buscando "${que.toLowerCase()}" y todavía no hay nadie. ¿Lo hacés vos o conocés a alguien? Publicar es gratis y lleva 2 minutos: https://basesantaana.vercel.app/?publicar=1`
        : `¡Hola! ¿Tenés un local o ofrecés algún servicio en Villa Parque Santa Ana? Sumate gratis a Santa Ana Guía, la guía de servicios y comercios del barrio, en 2 minutos: https://basesantaana.vercel.app/?publicar=1`;
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

// Saca el id de una dirección /profesional/<nombre>-<id>
export function idDesdeUrlProfesional(ruta) {
    const m = /^\/profesional\/(?:.*-)?([A-Za-z0-9]{15,40})\/?$/.exec(ruta || '');
    return m ? m[1] : null;
}
