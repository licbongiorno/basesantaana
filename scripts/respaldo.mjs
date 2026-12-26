// Copia de seguridad diaria, tal como la devuelve Firestore, con sus fechas:
//   respaldo/servicios-AAAA-MM-DD.json → los anuncios
//   respaldo/eventos-AAAA-MM-DD.json   → la agenda del barrio
//   respaldo/fotos-AAAA-MM-DD.json     → los logos y fotos que usan los anuncios
// Lo corre GitHub todos los días (.github/workflows/actualizar-sitio.yml) y lo
// guarda 90 días como "artifact". Solo copia lo que ya es público en la web: los
// avisos y las búsquedas (privados) quedan afuera a propósito.
// Uso manual: node scripts/respaldo.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const PROYECTO = 'directorio-santa-ana';
const API_KEY = 'AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ'; // clave web pública (la misma de app.js)
const BASE = `https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents`;

async function leerColeccion(nombre) {
    const documentos = [];
    let token = '';
    do {
        const res = await fetch(`${BASE}/${nombre}?pageSize=300&key=${API_KEY}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
        if (!res.ok) throw new Error(`Firestore respondió ${res.status} al leer "${nombre}"`);
        const datos = await res.json();
        documentos.push(...(datos.documents || []));
        token = datos.nextPageToken || '';
    } while (token);
    return documentos;
}

// Las reglas no dejan listar las fotos: se piden una por una, por su nombre
async function leerFotos(servicios) {
    const nombres = new Set(servicios.flatMap(({ fields: f = {} }) =>
        [f.logo?.stringValue, ...(f.fotos?.arrayValue?.values || []).map(v => v.stringValue)]).filter(Boolean));
    const fotos = [];
    for (const nombre of nombres) {
        const res = await fetch(`${BASE}/fotos/${encodeURIComponent(nombre)}?key=${API_KEY}`);
        if (res.status === 404) { console.warn(`Aviso: la foto ${nombre} figura en un anuncio pero no existe.`); continue; }
        if (!res.ok) throw new Error(`Firestore respondió ${res.status} al leer la foto ${nombre}`);
        fotos.push(await res.json());
    }
    return fotos;
}

const fecha = new Date().toISOString().slice(0, 10);
async function guardar(coleccion, documentos) {
    await mkdir('respaldo', { recursive: true });
    const archivo = `respaldo/${coleccion}-${fecha}.json`;
    await writeFile(archivo, JSON.stringify({ fecha: new Date().toISOString(), coleccion, cantidad: documentos.length, documentos }, null, 1));
    console.log(`Respaldo guardado: ${archivo} (${documentos.length})`);
}

// Primero los anuncios: si después falla otra cosa, ya quedaron guardados
const servicios = await leerColeccion('servicios');
if (!servicios.length) throw new Error('Firestore devolvió 0 anuncios: no se guarda un respaldo vacío.');
await guardar('servicios', servicios);
await guardar('eventos', await leerColeccion('eventos'));
await guardar('fotos', await leerFotos(servicios));
