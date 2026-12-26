# Estado del proyecto y pasos pendientes

Última revisión: 26 de diciembre de 2026.

## Ya está hecho

- **Reglas de Firebase:** se publican solas desde GitHub cada vez que cambian (el secreto
  `FIREBASE_SERVICE_ACCOUNT` ya está cargado). Horarios, mapa, pagos, beneficios, agenda y
  red del barrio funcionan con los datos reales.
- **Fotos gratis:** se achican en el celular y se guardan en Firestore (colección `fotos`),
  sin Firebase Storage ni plan Blaze. La web las muestra en `/foto/<nombre>`.
- **Pruebas automáticas:** reglas (emulador) y sitio (navegador) corren en cada cambio.
- **Respaldo diario** de los anuncios, la agenda y las fotos en la pestaña Actions (se guarda 90 días).
- **GitHub Actions** actualizadas a Node 22 (Node 20 deja de estar disponible en GitHub).

## Falta un solo paso (5 minutos): actualización diaria de las páginas de Google

La tarea diaria que regenera las páginas por rubro, zona y ficha corre, pero hoy **no hace nada**
porque falta el secreto `VERCEL_DEPLOY_HOOK`. Sin él, una ficha nueva aparece enseguida en la
portada, pero su página propia (la que encuentra Google) recién se crea con el próximo cambio de código.

1. Vercel → proyecto **basesantaana** → Settings → Git → **Deploy Hooks** →
   nombre `diario`, rama `main` → Create Hook. Copiá la URL.
2. GitHub → https://github.com/licbongiorno/basesantaana/settings/secrets/actions →
   **New repository secret** → nombre `VERCEL_DEPLOY_HOOK` → pegá la URL → Guardar.
3. GitHub → pestaña **Actions** → "Actualizar páginas del sitio" → **Run workflow** para probarlo.

## Nuevo: Info útil del barrio e informe en números

- **/info-util**: los números de emergencia (911, 100, 107, 103, 144, 102, 141) ya aparecen solos.
  El resto (Municipalidad, dispensario, farmacias de turno, escuelas, transporte, servicios) se carga
  desde **/admin → Info útil del barrio** y se ve al instante. Cargá solo datos confirmados.
  Funciona apenas las reglas nuevas se publiquen (se publican solas al pasar los cambios a `main`).
- **/informe**: "Santa Ana Guía en números". Se actualiza solo con cada publicación (y cada día,
  cuando esté el `VERCEL_DEPLOY_HOOK`). Tiene un botón para imprimir o guardar en PDF y llevarlo a la reunión.

## Recomendado antes de presentar en la Municipalidad

- **Dominio propio** (por ejemplo `santaanaguia.com.ar`, se registra por año en NIC Argentina):
  Vercel → Settings → Domains. Se ve más serio que `basesantaana.vercel.app` en un cartel o folleto.
- **Fichas en "Otros"** (8 de 41): hay rubros nuevos (Terapias Holísticas, Legales y Gestoría,
  Cartelería y Diseño). El panel de cada dueño ("Mi perfil") le sugiere el que le corresponde y lo
  cambia desde Editar. Nada se cambia solo: conviene avisarles.
- **Sumar conexiones a la red del barrio:** hoy hay 1. Pedirle a cada vecino que marque en su
  ficha a quién le compra (Mi perfil → "Le compro al barrio").
