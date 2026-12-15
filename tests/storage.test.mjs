// Pruebas de storage.rules (fotos de las fichas) contra el emulador.
// Correr desde tests/: npm run reglas (corre junto con las de Firestore)
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getBytes, deleteObject } from 'firebase/storage';
import fs from 'fs';

const env = await initializeTestEnvironment({
    projectId: 'demo-santa-ana',
    storage: { rules: fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9199 },
});
const ana = env.authenticatedContext('ana').storage();
const beto = env.authenticatedContext('beto').storage();
const anon = env.unauthenticatedContext().storage();

const foto = (kb) => new Uint8Array(kb * 1024).fill(7);
const webp = { contentType: 'image/webp' };

const r = [];
const t = async (nombre, p) => { try { await p; r.push('PASS ' + nombre); } catch (e) { r.push('FAIL ' + nombre + ' :: ' + String(e.message).slice(0, 120)); } };

await t('ana sube su foto', ok(uploadBytes(ref(ana, 'fichas/ana/k3j9x2ab-c1.webp'), foto(150), webp)));
await t('ana sube jpg', ok(uploadBytes(ref(ana, 'fichas/ana/k3j9x2ab-c2.jpg'), foto(150), { contentType: 'image/jpeg' })));
await t('cualquiera ve la foto', ok(getBytes(ref(anon, 'fichas/ana/k3j9x2ab-c1.webp'))));
await t('anónimo no sube', no(uploadBytes(ref(anon, 'fichas/ana/k3j9x2ab-c3.webp'), foto(10), webp)));
await t('beto no sube en la carpeta de ana', no(uploadBytes(ref(beto, 'fichas/ana/k3j9x2ab-c4.webp'), foto(10), webp)));
await t('foto de más de 700 KB', no(uploadBytes(ref(ana, 'fichas/ana/k3j9x2ab-c5.webp'), foto(800), webp)));
await t('archivo que no es imagen', no(uploadBytes(ref(ana, 'fichas/ana/k3j9x2ab-c6.webp'), foto(10), { contentType: 'text/html' })));
await t('nombre de archivo raro', no(uploadBytes(ref(ana, 'fichas/ana/Hola Mundo.webp'), foto(10), webp)));
await t('svg (puede llevar código)', no(uploadBytes(ref(ana, 'fichas/ana/k3j9x2ab-c7.svg'), foto(10), { contentType: 'image/svg+xml' })));
await t('fuera de la carpeta fichas', no(uploadBytes(ref(ana, 'otra/k3j9x2ab-c8.webp'), foto(10), webp)));
await t('beto no borra la de ana', no(deleteObject(ref(beto, 'fichas/ana/k3j9x2ab-c1.webp'))));
await t('ana borra la suya', ok(deleteObject(ref(ana, 'fichas/ana/k3j9x2ab-c1.webp'))));

console.log(r.join('\n'));
await env.cleanup();
process.exit(r.some(x => x.startsWith('FAIL')) ? 1 : 0);
