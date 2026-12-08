// ==========================================
// Firebase App Check: hace que solo esta web (y no un programa cualquiera)
// pueda escribir en la base de datos, para frenar a quien quiera inflar
// contadores o mandar avisos falsos en masa.
//
// Está APAGADO mientras CLAVE_RECAPTCHA esté vacía. Para encenderlo:
//   1. Firebase → App Check → Apps → la app web → reCAPTCHA v3 → registrar.
//      (Pide crear una clave en https://www.google.com/recaptcha/admin con el
//      dominio basesantaana.vercel.app; la "clave del sitio" va acá abajo).
//   2. Publicar la web con la clave y dejarla UNA SEMANA sin "aplicar", mirando
//      en App Check que casi todas las solicitudes lleguen "verificadas".
//   3. Recién ahí, App Check → Firestore → "Aplicar" (Enforce).
// Ojo: suma la descarga de reCAPTCHA (~150 KB), así que baja un poco la velocidad.
// ==========================================
export const CLAVE_RECAPTCHA = '';

export async function activarAppCheck(app) {
    if (!CLAVE_RECAPTCHA) return;
    try {
        const m = await import('https://www.gstatic.com/firebasejs/10.8.1/firebase-app-check.js');
        m.initializeAppCheck(app, { provider: new m.ReCaptchaV3Provider(CLAVE_RECAPTCHA), isTokenAutoRefreshEnabled: true });
    } catch (e) { /* sin App Check la web sigue funcionando mientras no esté "aplicado" */ }
}
