// Pruebas de las reglas de Firestore contra el emulador (no toca datos reales).
// Correr desde tests/: npm run reglas
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, setDoc, addDoc, updateDoc, deleteDoc, getDoc, getDocs, collection, serverTimestamp, increment, writeBatch } from 'firebase/firestore';
import fs from 'fs';
import * as fsMod from 'firebase/firestore';
import { alternarRecomendacion, yaRecomendo } from '../recomendar.js';
const env = await initializeTestEnvironment({ projectId: 'demo-santa-ana', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url),'utf8'), host:'127.0.0.1', port:8085 } });
const form = (uid) => ({ nombre:'Juan Plomero', categoria:'Plomería', ubicacion:'A domicilio', whatsapp:'3511234567', instagram:'', facebook:'', descripcion:'Arreglos', urgencias:true, presupuesto:false, usuarioId:uid, ultimaActualizacion: serverTimestamp() });
// documento existente "legado" con campos extra
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(),'servicios','s1'), { ...form('ana'), ultimaActualizacion: new Date(), destacado:false, vistas:5 }); });
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(),'servicios','s2'), { ...form('ana'), ultimaActualizacion: new Date() }); });
const ana = env.authenticatedContext('ana').firestore(), beto = env.authenticatedContext('beto').firestore(), anon = env.unauthenticatedContext().firestore();
const r = []; const t = async (name, p) => { try { await p; r.push('PASS '+name); } catch(e){ r.push('FAIL '+name+' :: '+e.message.slice(0,120)); } };
await t('anónimo lee', ok(getDoc(doc(anon,'servicios','s1'))));
await t('ana crea su anuncio', ok(addDoc(collection(ana,'servicios'), form('ana'))));
await t('no logueado no crea', no(addDoc(collection(anon,'servicios'), form('x'))));
await t('crear a nombre de otro', no(addDoc(collection(beto,'servicios'), form('ana'))));
await t('crear con destacado', no(addDoc(collection(ana,'servicios'), {...form('ana'), destacado:true})));
await t('crear con vistas', no(addDoc(collection(ana,'servicios'), {...form('ana'), vistas:999})));
await t('whatsapp inválido', no(addDoc(collection(ana,'servicios'), {...form('ana'), whatsapp:'abc'})));
await t('descripción de 1200', ok(addDoc(collection(ana,'servicios'), {...form('ana'), descripcion:'x'.repeat(1200)})));
await t('descripción > 1200', no(addDoc(collection(ana,'servicios'), {...form('ana'), descripcion:'x'.repeat(1201)})));
await t('ana edita (form completo)', ok(updateDoc(doc(ana,'servicios','s1'), form('ana'))));
await t('ana se pone destacado', no(updateDoc(doc(ana,'servicios','s1'), {...form('ana'), destacado:true})));
await t('ana se infla vistas', no(updateDoc(doc(ana,'servicios','s1'), {...form('ana'), vistas:1000})));
await t('ana cambia dueño', no(updateDoc(doc(ana,'servicios','s1'), {...form('ana'), usuarioId:'beto'})));
await t('beto edita anuncio de ana', no(updateDoc(doc(beto,'servicios','s1'), form('beto'))));
await t('anónimo suma vista', ok(updateDoc(doc(anon,'servicios','s1'), { vistas: increment(1) })));
await t('anónimo suma clic WA (campo nuevo)', ok(updateDoc(doc(anon,'servicios','s1'), { clicsWhatsapp: increment(1) })));
await t('anónimo suma 10 vistas', no(updateDoc(doc(anon,'servicios','s1'), { vistas: increment(10) })));
await t('anónimo pone vistas en texto', no(updateDoc(doc(anon,'servicios','s1'), { vistas: '<img src=x onerror=alert(1)>' })));
await t('anónimo vista + cambia nombre', no(updateDoc(doc(anon,'servicios','s1'), { vistas: increment(1), nombre:'hack' })));
await t('anónimo borra', no(deleteDoc(doc(anon,'servicios','s1'))));
await t('beto borra de ana', no(deleteDoc(doc(beto,'servicios','s1'))));
await t('ana guarda favoritos', ok(setDoc(doc(ana,'usuarios','ana'), { favoritos:['s1'] }, { merge:true })));
await t('ana lee sus favoritos', ok(getDoc(doc(ana,'usuarios','ana'))));
await t('beto lee favoritos de ana', no(getDoc(doc(beto,'usuarios','ana'))));
await t('usuarios con campo extra', no(setDoc(doc(ana,'usuarios','ana'), { admin:true }, { merge:true })));
await t('ana borra su anuncio', ok(deleteDoc(doc(ana,'servicios','s1'))));
const bus = (c, d) => addDoc(collection(c,'busquedas_sin_resultado'), d);
await t('anónimo registra búsqueda', ok(bus(anon, { termino:'cerrajero', fecha: serverTimestamp() })));
await t('búsqueda con campo extra', no(bus(anon, { termino:'cerrajero', fecha: serverTimestamp(), x:1 })));
await t('búsqueda muy larga', no(bus(anon, { termino:'x'.repeat(61), fecha: serverTimestamp() })));
await t('búsqueda con fecha falsa', no(bus(anon, { termino:'cerrajero', fecha: new Date(2000,1,1) })));
await t('anónimo no puede leer búsquedas', no(getDoc(doc(anon,'busquedas_sin_resultado','x'))));
await t('logueado no puede leer búsquedas', no(getDoc(doc(ana,'busquedas_sin_resultado','x'))));
await t('verificado: dueña no puede marcarse', no(updateDoc(doc(ana,'servicios','s2'), {...form('ana'), verificado:true})));
const rep = (c, d) => addDoc(collection(c,'reportes'), d);
await t('aviso válido', ok(rep(anon, { servicioId:'s2', motivo:'whatsapp', fecha: serverTimestamp() })));
await t('aviso con detalle', ok(rep(anon, { servicioId:'s2', motivo:'otro', detalle:'Se mudó a Córdoba', fecha: serverTimestamp() })));
await t('aviso de perfil inexistente', no(rep(anon, { servicioId:'nada', motivo:'whatsapp', fecha: serverTimestamp() })));
await t('aviso con motivo inventado', no(rep(anon, { servicioId:'s2', motivo:'spam', fecha: serverTimestamp() })));
await t('aviso detalle > 300', no(rep(anon, { servicioId:'s2', motivo:'otro', detalle:'x'.repeat(301), fecha: serverTimestamp() })));
await t('aviso con campo extra', no(rep(anon, { servicioId:'s2', motivo:'otro', fecha: serverTimestamp(), ip:'1' })));
await t('aviso fecha falsa', no(rep(anon, { servicioId:'s2', motivo:'otro', fecha: new Date(2000,1,1) })));
await t('nadie lee avisos', no(getDoc(doc(ana,'reportes','x'))));
await t('anónimo suma 1 reporte', ok(updateDoc(doc(anon,'servicios','s2'), { reportes: increment(1) })));
await t('anónimo suma 5 reportes', no(updateDoc(doc(anon,'servicios','s2'), { reportes: increment(5) })));
await t('dueña borra sus reportes', no(updateDoc(doc(ana,'servicios','s2'), {...form('ana'), reportes:0})));
await t('crea con horario y zona', ok(addDoc(collection(ana,'servicios'), {...form('ana'), horario:'Lun a sáb 8 a 18', zona:'Santa Ana y alrededores'})));
await t('crea sin horario (web vieja)', ok(addDoc(collection(ana,'servicios'), form('ana'))));
await t('horario > 80', no(addDoc(collection(ana,'servicios'), {...form('ana'), horario:'x'.repeat(81)})));
await t('zona no texto', no(addDoc(collection(ana,'servicios'), {...form('ana'), zona: 5})));
await t('edita agregando horario', ok(updateDoc(doc(ana,'servicios','s2'), {...form('ana'), horario:'Lunes a viernes', zona:''})));
await t('crea sin descripción', no(addDoc(collection(ana,'servicios'), (({descripcion, ...x}) => x)(form('ana')))));

// ---- Ficha ampliada (ver ficha.js) ----
const ficha = { horarios:'1=09:00-13:00,17:00-21:00|6=20:00-02:00', direccion:'Av. San Martín 123', lat:-31.45, lng:-64.35,
  telefono:'3514567890', web:'https://mipizzeria.com.ar', email:'hola@mipizzeria.com.ar', googleMaps:'https://maps.app.goo.gl/abc123',
  delivery:true, pagos:['efectivo','mercadopago'], estado:'activo', logo:'k3j9x2ab.webp', fotos:['a1b2c3d4.webp','e5f6g7h8.jpg'] };
await t('crea ficha completa', ok(addDoc(collection(ana,'servicios'), {...form('ana'), ...ficha})));
await t('ficha con campos vacíos', ok(addDoc(collection(ana,'servicios'), {...form('ana'), horarios:'', web:'', email:'', telefono:'', googleMaps:'', logo:'', fotos:[], pagos:[], lat:null, lng:null})));
await t('edita sumando ficha', ok(updateDoc(doc(ana,'servicios','s2'), {...form('ana'), ...ficha})));
await t('edita sacando ubicación', ok(updateDoc(doc(ana,'servicios','s2'), {...form('ana'), lat:null, lng:null})));
await t('horario mal escrito', no(addDoc(collection(ana,'servicios'), {...form('ana'), horarios:'lunes de 9 a 13'})));
await t('horario hora 25', no(addDoc(collection(ana,'servicios'), {...form('ana'), horarios:'1=25:00-26:00'})));
await t('horario día 8', no(addDoc(collection(ana,'servicios'), {...form('ana'), horarios:'8=09:00-13:00'})));
await t('solo latitud', no(addDoc(collection(ana,'servicios'), {...form('ana'), lat:-31.4})));
await t('ubicación fuera de Argentina', no(addDoc(collection(ana,'servicios'), {...form('ana'), lat:40.4, lng:-3.7})));
await t('ubicación en texto', no(addDoc(collection(ana,'servicios'), {...form('ana'), lat:'-31', lng:'-64'})));
await t('teléfono con letras', no(addDoc(collection(ana,'servicios'), {...form('ana'), telefono:'llamame'})));
await t('email inválido', no(addDoc(collection(ana,'servicios'), {...form('ana'), email:'nada'})));
await t('Google Maps de otro sitio', no(addDoc(collection(ana,'servicios'), {...form('ana'), googleMaps:'https://evil.com/maps'})));
await t('pago inventado', no(addDoc(collection(ana,'servicios'), {...form('ana'), pagos:['bitcoin']})));
await t('delivery en texto', no(addDoc(collection(ana,'servicios'), {...form('ana'), delivery:'si'})));
await t('estado inventado', no(addDoc(collection(ana,'servicios'), {...form('ana'), estado:'premium'})));
await t('ficha oculta', ok(addDoc(collection(ana,'servicios'), {...form('ana'), estado:'oculto'})));
await t('logo con ruta', no(addDoc(collection(ana,'servicios'), {...form('ana'), logo:'../otro/foto.webp'})));
await t('logo de otro sitio', no(addDoc(collection(ana,'servicios'), {...form('ana'), logo:'https://evil.com/x.webp'})));
await t('5 fotos', no(addDoc(collection(ana,'servicios'), {...form('ana'), fotos:['a1b2c3d4.webp','a1b2c3d5.webp','a1b2c3d6.webp','a1b2c3d7.webp','a1b2c3d8.webp']})));
await t('campo desconocido', no(addDoc(collection(ana,'servicios'), {...form('ana'), precio:100})));

// ---- Recomendaciones ----
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(),'servicios','s3'), { ...form('ana'), ultimaActualizacion: new Date(), reportes: 2 }); });
const recomendar = (c, uid, quitar = false) => { const b = writeBatch(c); const rec = doc(c,'servicios','s3','recomendaciones',uid);
  if (quitar) { b.delete(rec); b.update(doc(c,'servicios','s3'), { recomendaciones: increment(-1) }); }
  else { b.set(rec, { fecha: serverTimestamp() }); b.update(doc(c,'servicios','s3'), { recomendaciones: increment(1) }); }
  return b.commit(); };
const carla = env.authenticatedContext('carla').firestore();
await t('beto recomienda', ok(recomendar(beto, 'beto')));
await t('beto recomienda dos veces', no(recomendar(beto, 'beto')));
await t('carla recomienda', ok(recomendar(carla, 'carla')));
await t('dueña no se recomienda', no(recomendar(ana, 'ana')));
await t('anónimo no recomienda', no(recomendar(anon, 'x')));
await t('beto recomienda a nombre de carla', no(recomendar(beto, 'carla')));
await t('contador +1 sin recomendación', no(updateDoc(doc(beto,'servicios','s3'), { recomendaciones: increment(1) })));
await t('recomendación sin contador', no(setDoc(doc(env.authenticatedContext('dani').firestore(),'servicios','s3','recomendaciones','dani'), { fecha: serverTimestamp() })));
await t('contador +5 con recomendación', no((() => { const c = env.authenticatedContext('eli').firestore(); const b = writeBatch(c); b.set(doc(c,'servicios','s3','recomendaciones','eli'), { fecha: serverTimestamp() }); b.update(doc(c,'servicios','s3'), { recomendaciones: increment(5) }); return b.commit(); })()));
await t('beto ve su recomendación', ok(getDoc(doc(beto,'servicios','s3','recomendaciones','beto'))));
await t('carla no ve la de beto', no(getDoc(doc(carla,'servicios','s3','recomendaciones','beto'))));
await t('nadie lista recomendaciones', no(getDocs(collection(carla,'servicios','s3','recomendaciones'))));
await t('beto saca su recomendación', ok(recomendar(beto, 'beto', true)));
await t('beto no saca dos veces', no(recomendar(beto, 'beto', true)));
await t('carla no saca la de beto', no((() => { const b = writeBatch(carla); b.delete(doc(carla,'servicios','s3','recomendaciones','beto')); b.update(doc(carla,'servicios','s3'), { recomendaciones: increment(-1) }); return b.commit(); })()));
const fede = env.authenticatedContext('fede').firestore();
await t('recomendar.js: recomienda', (async () => { if (await alternarRecomendacion(fsMod, fede, 's3', 'fede', false) !== true) throw new Error('estado'); })());
await t('recomendar.js: ve que ya recomendó', (async () => { if (!(await yaRecomendo(fsMod, fede, 's3', 'fede'))) throw new Error('no la ve'); })());
await t('recomendar.js: saca la recomendación', (async () => { if (await alternarRecomendacion(fsMod, fede, 's3', 'fede', true) !== false) throw new Error('estado'); })());
await t('contador quedó en 1', (async () => { const d = await getDoc(doc(anon,'servicios','s3')); if (d.data().recomendaciones !== 1) throw new Error('vale ' + d.data().recomendaciones); })());

// ---- Administrador ----
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(),'admins','jefa'), { nombre: 'Jefa' }); });
const jefa = env.authenticatedContext('jefa').firestore();
await t('admin se reconoce', ok(getDoc(doc(jefa,'admins','jefa'))));
await t('otro no lee admins ajenos', no(getDoc(doc(beto,'admins','jefa'))));
await t('nadie se hace admin', no(setDoc(doc(beto,'admins','beto'), { nombre: 'yo' })));
await t('admin verifica', ok(updateDoc(doc(jefa,'servicios','s3'), { verificado: true })));
await t('admin destaca', ok(updateDoc(doc(jefa,'servicios','s3'), { destacado: true })));
await t('admin pone avisos en 0', ok(updateDoc(doc(jefa,'servicios','s3'), { reportes: 0 })));
await t('admin no pone avisos en 7', no(updateDoc(doc(jefa,'servicios','s3'), { reportes: 7 })));
await t('admin no cambia el nombre', no(updateDoc(doc(jefa,'servicios','s3'), { nombre: 'Otro' })));
await t('admin no infla recomendaciones', no(updateDoc(doc(jefa,'servicios','s3'), { recomendaciones: 99 })));
await t('verificado debe ser sí/no', no(updateDoc(doc(jefa,'servicios','s3'), { verificado: 'si' })));
await t('no admin no verifica', no(updateDoc(doc(beto,'servicios','s3'), { verificado: true })));
await t('admin lee avisos', ok(getDocs(collection(jefa,'reportes'))));
await t('admin lee búsquedas', ok(getDocs(collection(jefa,'busquedas_sin_resultado'))));
await t('usuario común no lee avisos', no(getDocs(collection(beto,'reportes'))));
await t('admin borra un aviso', ok(addDoc(collection(anon,'reportes'), { servicioId:'s3', motivo:'otro', fecha: serverTimestamp() }).catch(()=>{}).then(async () => { const l = await getDocs(collection(jefa,'reportes')); await deleteDoc(l.docs[0].ref); })));
await t('admin borra un anuncio ajeno', ok(deleteDoc(doc(jefa,'servicios','s3'))));
// Fecha de alta: solo la del servidor, solo al crear
await t('crear con fechaAlta del servidor', ok(addDoc(collection(ana,'servicios'), { ...form('ana'), fechaAlta: serverTimestamp() })));
await t('fechaAlta inventada falla', no(addDoc(collection(ana,'servicios'), { ...form('ana'), fechaAlta: new Date('2020-01-01') })));
await t('no se puede agregar fechaAlta al editar', no(updateDoc(doc(ana,'servicios','s2'), { fechaAlta: serverTimestamp() })));
// Economía circular: a quién le compra y beneficio
await t('guardar a quién le compro y un beneficio', ok(updateDoc(doc(ana,'servicios','s2'), { compraA: ['s1','s9'], beneficio: '10% mencionando la guía', ultimaActualizacion: serverTimestamp() })));
await t('más de 30 compras falla', no(updateDoc(doc(ana,'servicios','s2'), { compraA: Array.from({length:31}, (_, i) => 'x'+i), ultimaActualizacion: serverTimestamp() })));
await t('compraA que no es lista falla', no(updateDoc(doc(ana,'servicios','s2'), { compraA: 's1', ultimaActualizacion: serverTimestamp() })));
await t('beneficio de más de 120 falla', no(updateDoc(doc(ana,'servicios','s2'), { beneficio: 'x'.repeat(121), ultimaActualizacion: serverTimestamp() })));
await t('otro no puede cambiar a quién le compro', no(updateDoc(doc(beto,'servicios','s2'), { compraA: [], ultimaActualizacion: serverTimestamp() })));

// Agenda del barrio
const enDias = (n) => new Date(Date.now() + n * 864e5);
const evento = (uid, extra = {}) => ({ titulo: 'Feria de emprendedores', fecha: enDias(5), lugar: 'Plaza', descripcion: 'Vení', servicioId: 's2', usuarioId: uid, creado: serverTimestamp(), ...extra });
await t('cualquiera ve la agenda', ok(getDocs(collection(anon,'eventos'))));
await t('dueña de una ficha publica un evento', ok(setDoc(doc(ana,'eventos','e1'), evento('ana'))));
await t('sin cuenta no publica', no(setDoc(doc(anon,'eventos','e2'), evento('ana'))));
await t('no se publica a nombre de una ficha ajena', no(setDoc(doc(beto,'eventos','e3'), evento('beto'))));
await t('no se publica a nombre de otra persona', no(setDoc(doc(beto,'eventos','e4'), evento('ana'))));
await t('ficha inexistente falla', no(setDoc(doc(ana,'eventos','e5'), evento('ana', { servicioId: 'nada' }))));
await t('evento de hace un mes falla', no(setDoc(doc(ana,'eventos','e6'), evento('ana', { fecha: enDias(-30) }))));
await t('evento a más de un año falla', no(setDoc(doc(ana,'eventos','e7'), evento('ana', { fecha: enDias(400) }))));
await t('título muy corto falla', no(setDoc(doc(ana,'eventos','e8'), evento('ana', { titulo: 'ab' }))));
await t('campo extra falla', no(setDoc(doc(ana,'eventos','e9'), evento('ana', { destacado: true }))));
await t('fecha de creación inventada falla', no(setDoc(doc(ana,'eventos','e10'), evento('ana', { creado: new Date() }))));
await t('la dueña edita su evento', ok(updateDoc(doc(ana,'eventos','e1'), { titulo: 'Feria de verano' })));
await t('otro no edita el evento', no(updateDoc(doc(beto,'eventos','e1'), { titulo: 'Hackeado' })));
await t('otro no borra el evento', no(deleteDoc(doc(beto,'eventos','e1'))));
await t('la dueña borra su evento', ok(deleteDoc(doc(ana,'eventos','e1'))));
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(),'eventos','e20'), { ...evento('ana'), creado: new Date() }); });
await t('admin borra un evento ajeno', ok(deleteDoc(doc(jefa,'eventos','e20'))));
console.log(r.join('\n')); await env.cleanup(); process.exit(r.some(x=>x.startsWith('FAIL'))?1:0);
