// ==========================================
// "Avisar un dato incorrecto": ventanita compartida por la guía (app.js)
// y las páginas de cada profesional (pagina.js).
// Usa <dialog>, que ya trae Esc para cerrar y mantiene el foco adentro.
// ==========================================

export const MOTIVOS = [
    ['whatsapp', 'El WhatsApp no anda o es de otra persona'],
    ['no-trabaja', 'Ya no ofrece este servicio'],
    ['datos', 'Hay datos equivocados (rubro, zona, descripción)'],
    ['otro', 'Otro motivo'],
];

const CLAVE = 'avisosEnviados';

function yaAviso(id) {
    try { return JSON.parse(sessionStorage.getItem(CLAVE) || '[]').includes(id); } catch (e) { return false; }
}

function marcarAviso(id) {
    try {
        const lista = JSON.parse(sessionStorage.getItem(CLAVE) || '[]');
        lista.push(id);
        sessionStorage.setItem(CLAVE, JSON.stringify(lista));
    } catch (e) {}
}

let dialogo = null;

function crearDialogo() {
    dialogo = document.createElement('dialog');
    dialogo.className = 'dialogo-reporte';
    dialogo.setAttribute('aria-labelledby', 'reporte-titulo');
    dialogo.innerHTML = `
        <form method="dialog" class="dialogo-reporte__form">
            <h2 id="reporte-titulo" class="dialogo-reporte__titulo">Avisar un dato incorrecto</h2>
            <p class="dialogo-reporte__ayuda">Sobre <strong class="dialogo-reporte__nombre"></strong>. El aviso es anónimo y nos ayuda a mantener la guía al día.</p>
            <fieldset class="dialogo-reporte__motivos">
                <legend>¿Qué pasa?</legend>
                ${MOTIVOS.map(([valor, texto], i) => `
                    <label class="dialogo-reporte__opcion">
                        <input type="radio" name="motivo" value="${valor}" ${i === 0 ? 'required' : ''}> ${texto}
                    </label>`).join('')}
            </fieldset>
            <label class="dialogo-reporte__etiqueta" for="reporte-detalle">Detalle (opcional)</label>
            <textarea id="reporte-detalle" name="detalle" maxlength="300" rows="3" placeholder="Por ejemplo: el número da apagado"></textarea>
            <p class="dialogo-reporte__estado" role="status" aria-live="polite"></p>
            <div class="dialogo-reporte__botones">
                <button type="button" class="btn-modal-action dialogo-reporte__cancelar" value="cancelar">Cancelar</button>
                <button type="submit" class="dialogo-reporte__enviar">Enviar aviso</button>
            </div>
        </form>`;
    document.body.appendChild(dialogo);
    dialogo.querySelector('.dialogo-reporte__cancelar').addEventListener('click', () => dialogo.close());
    // Tocar fuera de la ventanita la cierra
    dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
}

/**
 * Abre la ventanita para avisar sobre un perfil.
 * enviar({ motivo, detalle }) guarda el aviso y devuelve una promesa.
 * aviso(texto) muestra un mensaje breve (toast) al terminar.
 */
export function abrirReporte({ id, nombre, enviar, aviso }) {
    if (yaAviso(id)) {
        aviso('✅ Ya recibimos tu aviso sobre este perfil. ¡Gracias!');
        return;
    }
    if (!dialogo) crearDialogo();
    const form = dialogo.querySelector('form');
    const estado = dialogo.querySelector('.dialogo-reporte__estado');
    const btnEnviar = dialogo.querySelector('.dialogo-reporte__enviar');
    const foco = document.activeElement;

    form.reset();
    estado.textContent = '';
    btnEnviar.disabled = false;
    dialogo.querySelector('.dialogo-reporte__nombre').textContent = nombre;

    form.onsubmit = async (e) => {
        e.preventDefault();
        const motivo = form.motivo.value;
        const detalle = form.detalle.value.trim().slice(0, 300);
        btnEnviar.disabled = true;
        estado.textContent = 'Enviando…';
        try {
            await enviar({ motivo, ...(detalle ? { detalle } : {}) });
            marcarAviso(id);
            dialogo.close();
            aviso('✅ ¡Gracias! Vamos a revisar este perfil.');
        } catch (err) {
            btnEnviar.disabled = false;
            estado.textContent = 'No se pudo enviar. Revisá tu conexión y probá de nuevo.';
        }
    };
    dialogo.onclose = () => { if (foco && document.contains(foco)) foco.focus(); };
    dialogo.showModal();
}
