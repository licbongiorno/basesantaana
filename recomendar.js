// ==========================================
// "👍 Lo recomiendo": cada vecino con sesión iniciada puede recomendar una
// vez a cada profesional (y sacar su recomendación). Lo usan la guía
// (app.js) y las páginas de cada profesional (pagina.js).
//
// Se guarda en servicios/{id}/recomendaciones/{uid} y, en la misma
// operación, se suma o resta 1 al contador "recomendaciones" del perfil.
// Las reglas de Firestore exigen que las dos cosas vayan juntas.
// "fs" es el módulo de Firestore (lite) y "db" la base ya iniciada.
// ==========================================

export async function yaRecomendo(fs, db, id, uid) {
    try {
        return (await fs.getDoc(fs.doc(db, 'servicios', id, 'recomendaciones', uid))).exists();
    } catch (e) {
        return false;
    }
}

/** Recomienda (o saca la recomendación). Devuelve el nuevo estado. */
export async function alternarRecomendacion(fs, db, id, uid, recomendadoAntes) {
    const lote = fs.writeBatch(db);
    const rec = fs.doc(db, 'servicios', id, 'recomendaciones', uid);
    const perfil = fs.doc(db, 'servicios', id);
    if (recomendadoAntes) {
        lote.delete(rec);
        lote.update(perfil, { recomendaciones: fs.increment(-1) });
    } else {
        lote.set(rec, { fecha: fs.serverTimestamp() });
        lote.update(perfil, { recomendaciones: fs.increment(1) });
    }
    await lote.commit();
    return !recomendadoAntes;
}

export function textoRecomendaciones(n) {
    n = Number(n) || 0;
    return n === 1 ? '1 vecino lo recomienda' : `${n} vecinos lo recomiendan`;
}

/** Pinta el botón según el estado. */
export function pintarBoton(boton, { recomendado, cantidad }) {
    boton.setAttribute('aria-pressed', recomendado ? 'true' : 'false');
    boton.classList.toggle('activo', !!recomendado);
    const n = Number(cantidad) || 0;
    boton.innerHTML = `${recomendado ? '💙 Lo recomendaste' : '👍 Lo recomiendo'}${n > 0 ? ` <span class="btn-recomendar__n">${n}</span>` : ''}`;
    boton.title = n > 0 ? textoRecomendaciones(n) : 'Sé el primero en recomendarlo';
}
