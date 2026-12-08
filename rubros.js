// ==========================================
// RUBROS: lista oficial, equivalencias y direcciones de las páginas.
// Lo usan la guía (app.js), las estadísticas y el generador de páginas
// (scripts/generar-sitio.mjs), así todo agrupa y enlaza igual.
// ==========================================

// Rubros que ofrece el formulario (en este orden). "Otros" siempre al final.
export const RUBROS = [
    'Albañilería y Construcción',
    'Belleza y Cuidado Personal',
    'Carpintería',
    'Clases Particulares',
    'Cuidado de Personas',
    'Electricidad',
    'Eventos y Fiestas',
    'Fletes y Mudanzas',
    'Gastronomía',
    'Herrería',
    'Jardinería y Poda',
    'Limpieza',
    'Mascotas y Veterinaria',
    'Mecánica y Talleres',
    'Plomería y Gas',
    'Refrigeración (Aires/Heladeras)',
    'Salud Mental y Psicología',
    'Salud y Bienestar',
    'Servicios Profesionales',
    'Tecnología y PC',
    'Transporte (Taxis/Remis)',
    'Otros',
];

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

// Saca el id de una dirección /profesional/<nombre>-<id>
export function idDesdeUrlProfesional(ruta) {
    const m = /^\/profesional\/(?:.*-)?([A-Za-z0-9]{15,40})\/?$/.exec(ruta || '');
    return m ? m[1] : null;
}
