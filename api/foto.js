// Sirve las fotos de las fichas: /foto/<nombre> → este archivo (ver vercel.json).
// Las fotos se guardan gratis como texto (data URL) en Firestore, colección
// "fotos" (las sube formulario-ficha.js). Acá se leen y se devuelven como
// imagen. Cada nombre es único y la foto no cambia nunca, así que la CDN de
// Vercel la guarda un año: Firestore se lee una sola vez por foto.
const PROYECTO = 'directorio-santa-ana';
const NOMBRE = /^[a-z0-9-]{8,40}\.(webp|jpg)$/;
const DATA = /^data:(image\/(?:webp|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/;

export default async function handler(req, res) {
    const nombre = String(req.query?.n || '');
    const noEsta = (seg) => {
        res.setHeader('Cache-Control', `public, max-age=60, s-maxage=${seg}`);
        res.status(404).send('Foto no encontrada');
    };
    if (!NOMBRE.test(nombre)) return noEsta(86400);
    let r;
    try {
        r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROYECTO}/databases/(default)/documents/fotos/${nombre}`);
    } catch {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(502).send('Error al leer la foto');
    }
    if (!r.ok) return noEsta(300);
    const doc = await r.json().catch(() => null);
    const m = DATA.exec(doc?.fields?.data?.stringValue || '');
    if (!m) return noEsta(300);
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(Buffer.from(m[2], 'base64'));
}
