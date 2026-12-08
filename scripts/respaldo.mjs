// Copia de seguridad de los anuncios (colección "servicios").
// Guarda los documentos tal como los devuelve Firestore, con sus fechas, en
// respaldo/servicios-AAAA-MM-DD.json. Lo corre GitHub todos los días
// (.github/workflows/actualizar-sitio.yml) y lo guarda 90 días como "artifact".
// Uso manual: node scripts/respaldo.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const PROYECTO = 'directorio-santa-ana';
const API_KEY = 'AIzaSyB989b4dx4ao6So14IWRQwwZ0JybGVMFGQ'; // clave web pública (la misma de app.js)

const documentos = [];
let token = '';
do {
    const url = `https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents/servicios`
        + `?pageSize=300&key=${API_KEY}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Firestore respondió ${res.status}`);
    const datos = await res.json();
    documentos.push(...(datos.documents || []));
    token = datos.nextPageToken || '';
} while (token);

if (!documentos.length) throw new Error('Firestore devolvió 0 anuncios: no se guarda un respaldo vacío.');

const fecha = new Date().toISOString().slice(0, 10);
await mkdir('respaldo', { recursive: true });
const archivo = `respaldo/servicios-${fecha}.json`;
await writeFile(archivo, JSON.stringify({ fecha: new Date().toISOString(), coleccion: 'servicios', cantidad: documentos.length, documentos }, null, 1));
console.log(`Respaldo guardado: ${archivo} (${documentos.length} anuncios)`);
