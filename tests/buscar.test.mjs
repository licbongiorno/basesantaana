// Pruebas del buscador (buscar.js) y de la sugerencia de rubro, con fichas
// inventadas: no usan la red.   node buscar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexar, buscar } from '../buscar.js';
import { rubroSugerido } from '../rubros.js';

const FICHAS = {
    plomeria: { nombre: 'Plomería López', categoria: 'Plomería y Gas', descripcion: 'Instalaciones en termofusión.' },
    electricista: { nombre: 'Juan', categoria: 'Electricidad y Refrigeración', descripcion: 'Electricista habilitado.' },
    frio: { nombre: 'LM', categoria: 'Electricidad y Refrigeración', descripcion: 'Técnico en refrigeración y lavarropas.' },
    pinta: { nombre: 'MZ', categoria: 'Albañilería y Construcción', descripcion: 'Servicio de pintura.' },
    jardin: { nombre: 'Ramón', categoria: 'Jardinería y Poda', descripcion: 'Corte de pasto.' },
    herrero: { nombre: 'VC', categoria: 'Herrería', descripcion: 'Estructuras.' },
    taller: { nombre: 'Taller Páez', categoria: 'Mecánica y Talleres', descripcion: 'Frenos.' },
    abogada: { nombre: 'Ana - Abogada', categoria: 'Otros', descripcion: 'Divorcios y contratos.' },
    nutri: { nombre: 'Lic. en Nutrición', categoria: 'Salud y Médicos', descripcion: 'Consultas.' },
    unas: { nombre: 'Giselle, manicurista', categoria: 'Estética y Belleza', descripcion: 'Semipermanente.' },
    sandwich: { nombre: 'Fábrica de miga', categoria: 'Gastronomía', descripcion: 'Sándwich de miga.' },
    profe: { nombre: 'Jimena, profe de inglés', categoria: 'Educación y Clases', descripcion: 'Todos los niveles.' },
    psico: { nombre: 'Lic. Díaz', categoria: 'Salud Mental y Psicología', descripcion: 'Atención profesional.' },
    reiki: { nombre: 'Sol, terapeuta holística', categoria: 'Otros', descripcion: 'Reiki.' },
    fletes: { nombre: 'Javier', categoria: 'Fletes y Logística', descripcion: 'Caja grande.', ubicacion: 'A domicilio' },
};
const LISTA = Object.entries(FICHAS).map(([id, f]) => [id, indexar(f)]);
const ids = (q) => [...buscar(LISTA, q).ids].sort();

const CASOS = {
    plomero: ['plomeria'], plomeros: ['plomeria'], PLOMERÍA: ['plomeria'], plom: ['plomeria'], gasista: ['plomeria'], gas: ['plomeria'],
    electricista: ['electricista', 'frio'], heladera: ['frio'], 'aire acondicionado': ['frio'], pintor: ['pinta'], jardinero: ['jardin'],
    herrero: ['herrero'], mecánico: ['taller'], abogado: ['abogada'], nutricionista: ['nutri'], uñas: ['unas'], manicura: ['unas'],
    mudanza: ['fletes'], 'plomero en santa ana': ['plomeria'], 'busco un plomero': ['plomeria'], 'flete a domicilio': ['fletes'],
    comida: ['sandwich'], maestra: ['profe'], psicólogo: ['psico'], terapia: ['psico', 'reiki'], 'zzzzzz-nada': [], veterinario: [], pizza: [], niñera: [],
};
for (const [q, esperado] of Object.entries(CASOS)) {
    test(`busca "${q}"`, () => assert.deepEqual(ids(q), [...esperado].sort()));
}

test('corrige errores de tipeo y avisa qué buscó', () => {
    assert.equal(buscar(LISTA, 'electricsta').corregida, 'electricista');
    assert.deepEqual(ids('plomreo'), ['plomeria']);
    assert.equal(buscar(LISTA, 'plomero').corregida, '');
});
test('sin texto muestra a todos', () => assert.equal(buscar(LISTA, '  ').ids.size, LISTA.length));
test('la gente se encuentra por su nombre', () => assert.deepEqual(ids('ramon'), ['jardin']));

test('sugiere un rubro solo a las fichas en "Otros"', () => {
    assert.equal(rubroSugerido(FICHAS.abogada), 'Legales y Gestoría');
    assert.equal(rubroSugerido({ nombre: 'Sonia', categoria: 'Otros', descripcion: 'Reiki y talleres grupales' }), 'Terapias Holísticas');
    assert.equal(rubroSugerido({ nombre: 'X', categoria: 'Otros', descripcion: 'Algo distinto' }), '');
    assert.equal(rubroSugerido({ ...FICHAS.abogada, categoria: 'Servicios Profesionales' }), '');
});
