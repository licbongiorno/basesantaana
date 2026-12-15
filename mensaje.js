// ==========================================
// "Personalizar mi mensaje de WhatsApp": nombre y texto inicial que se usan
// al escribirle a cualquier ficha. Queda guardado solo en este dispositivo.
// ==========================================

let dialogo = null;

export function abrirPreferenciasMensaje({ clave, aviso, alGuardar }) {
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(clave) || '{}'); } catch (e) {}

    if (!dialogo) {
        dialogo = document.createElement('dialog');
        dialogo.className = 'dialogo-reporte';
        dialogo.setAttribute('aria-labelledby', 'mensaje-titulo');
        dialogo.innerHTML = `
            <form method="dialog" class="dialogo-reporte__form">
                <h2 id="mensaje-titulo" class="dialogo-reporte__titulo">Tu mensaje de WhatsApp</h2>
                <p class="dialogo-reporte__ayuda">Se usa cada vez que le escribís a alguien de la guía. Queda guardado solo en este celular o compu. Evitá poner datos sensibles.</p>
                <div class="grupo-input"><label for="mensaje-nombre">Tu nombre (opcional)</label>
                    <input id="mensaje-nombre" maxlength="40" autocomplete="given-name" placeholder="Ej: Laura, del barrio Los Álamos"></div>
                <div class="grupo-input"><label for="mensaje-texto">Mensaje inicial (opcional)</label>
                    <textarea id="mensaje-texto" rows="3" maxlength="200" placeholder="Te encontré en Santa Ana Guía y quería hacerte una consulta..."></textarea></div>
                <p class="dialogo-reporte__ayuda">Vista previa: <em class="mensaje-vista"></em></p>
                <div class="dialogo-reporte__botones">
                    <button type="button" class="btn-modal-action" data-accion="borrar">Usar el de siempre</button>
                    <button type="submit" class="dialogo-reporte__enviar" value="guardar">Guardar</button>
                </div>
            </form>`;
        document.body.appendChild(dialogo);
        dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
    }

    const nombre = dialogo.querySelector('#mensaje-nombre');
    const texto = dialogo.querySelector('#mensaje-texto');
    const vista = dialogo.querySelector('.mensaje-vista');
    const pintar = () => {
        const n = nombre.value.trim();
        vista.textContent = `Hola Pizzería Don Ángel${n ? `, soy ${n}` : ''}. ${texto.value.trim() || 'Te encontré en Santa Ana Guía (…) y quería hacerte una consulta...'}`;
    };
    nombre.value = prefs.nombre || '';
    texto.value = prefs.texto || '';
    nombre.oninput = texto.oninput = pintar;
    pintar();

    dialogo.querySelector('[data-accion="borrar"]').onclick = () => {
        try { localStorage.removeItem(clave); } catch (e) {}
        dialogo.close();
        aviso('Listo: se usa el mensaje de siempre.');
        alGuardar();
    };
    dialogo.onclose = () => {
        if (dialogo.returnValue !== 'guardar') return;
        dialogo.returnValue = '';
        try { localStorage.setItem(clave, JSON.stringify({ nombre: nombre.value.trim(), texto: texto.value.trim() })); } catch (e) {}
        aviso('✅ Mensaje guardado en este dispositivo.');
        alGuardar();
    };
    dialogo.showModal();
    nombre.focus();
}
