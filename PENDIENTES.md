# Pasos pendientes en Firebase y GitHub

La web ya funciona sin estos pasos. Mientras no estén hechos, los vecinos pueden cargar
los datos nuevos de la ficha (horarios, dirección, mapa, teléfono, pagos…), pero se guardan
solo en su celular; se suben solos apenas se hagan los pasos 1 o 2 y la persona vuelva a entrar.

> **Qué depende de las reglas nuevas:** horarios, mapa, pagos, fecha de alta, "Le compro al barrio",
> beneficios y la **Agenda del barrio**. Hasta que se publiquen, la agenda no aparece en la portada
> y la red del barrio (/red) se ve con los vecinos pero sin conexiones.

## 1. Publicar las reglas nuevas automáticamente (recomendado, una sola vez)

Con esto, cada vez que cambien las reglas, GitHub las publica solo después de probarlas.

1. Entrá a https://console.cloud.google.com/iam-admin/serviceaccounts?project=directorio-santa-ana
2. **Crear cuenta de servicio** → nombre `publicar-reglas` → Crear y continuar.
3. Dale estos dos roles y terminá:
   - **Administrador de Firebase Rules** (Firebase Rules Admin)
   - **Consumidor de Service Usage** (Service Usage Consumer)
4. Abrí la cuenta creada → pestaña **Claves** → Agregar clave → Crear clave nueva → **JSON**.
   Se descarga un archivo.
5. En GitHub: https://github.com/licbongiorno/basesantaana/settings/secrets/actions
   → **New repository secret** → nombre `FIREBASE_SERVICE_ACCOUNT` → pegá todo el contenido del archivo → Guardar.
   Después borrá el archivo de tu compu.
6. En GitHub → pestaña **Actions** → "Publicar reglas de Firebase" → **Run workflow**.

## 2. (Alternativa manual) Pegar las reglas a mano

Si preferís no hacer el paso 1: Firebase Console → Firestore Database → **Reglas** →
reemplazá todo por el contenido de `firestore.rules` de este repositorio → **Publicar**.

## 3. Activar las fotos (cuando quieras)

1. Firebase Console → **Storage** → Comenzar. Si pide pasar al plan **Blaze** (pago por uso),
   aceptalo: para el tamaño de la guía el uso entra en la parte gratuita.
2. Poné una alerta de gasto para dormir tranquilo: https://console.cloud.google.com/billing/budgets
   → Crear presupuesto → monto **$1** (o el mínimo) → alertas al 50 % y 100 %.
3. En GitHub → Settings → Secrets and variables → Actions → pestaña **Variables** →
   New variable → nombre `STORAGE_ACTIVO`, valor `true`.
4. Avisame y cambio `FOTOS_ACTIVAS` a `true` en `ficha.js` (es una sola línea) y publico.
   Las reglas de Storage (`storage.rules`) ya están escritas y probadas: solo el dueño puede
   subir fotos a su ficha, de hasta 700 KB, y las fotos se comprimen en el celular antes de subir.

## 4. Actualización diaria de las páginas de Google

Ya existe la tarea diaria que regenera las páginas por rubro y por ficha. Necesita el secreto
`VERCEL_DEPLOY_HOOK` en GitHub (Vercel → proyecto → Settings → Git → Deploy Hooks → crear uno
para `main` y pegar la URL como secreto). Si ya lo cargaste, no hay que hacer nada.
