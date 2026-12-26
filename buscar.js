// ==========================================
// BUSCADOR: encuentra a la gente como la buscan los vecinos.
//   - "plomero", "plomeros" y "plomería" son lo mismo (se compara la raíz)
//   - "gasista" o "canilla" llevan a Plomería; "uñas", a la manicura
//   - "electricsta" se corrige a "electricista" si no había resultados
// Sin navegador ni Firebase: se prueba solo en tests/buscar.test.mjs.
// ==========================================
import { rubroCanonico } from './rubros.js';

export const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const palabrasDe = (t) => normalizar(t).match(/[a-z0-9]+/g) || [];

const VACIAS = new Set(('a al algun alguien alguna busco con cerca cordoba de del donde el en hace hacen hago la las lo los mi necesito para por '
    + 'que quien quiero se servicio servicios un una unos unas y barrio').split(' '));

// Cada idea: palabras con las que la gente la busca | cómo aparece escrita en
// las fichas (comienzos de palabra;
// con "=" adelante, la palabra justa) | rubros enteros que la cubren.
// Las palabras del primer grupo también se usan para corregir errores de tipeo.
const IDEAS = [
    ['plomero plomeria gasista gas cano canos caneria canilla cloaca destapacion destapaciones termotanque calefon perdida', 'plomer gasista sanitari caneri', ['Plomería y Gas']],
    ['electricista electricidad electrico luz enchufe tablero disyuntor cortocircuito', 'electricis electricid', ['Electricidad']],
    ['refrigeracion aire acondicionado split heladera freezer', 'refriger heladera split', ['Refrigeración (Aires/Heladeras)']],
    ['lavarropas electrodomestico electrodomesticos', 'lavarrop electrodomest', []],
    ['albanil albanileria construccion obra constructor revoque techista techo durlock', 'albanil durlock =steel revoque', ['Albañilería y Construcción']],
    ['pintor pintora pintura pintar', 'pintor pintur', []],
    ['carpintero carpinteria mueble muebles', 'carpinter mueble', ['Carpintería']],
    ['herrero herreria soldador soldadura rejas reja porton', 'herrer soldad =reja =rejas porton', ['Herrería']],
    ['flete fletes fletero mudanza mudanzas', 'flete mudanza', ['Fletes y Mudanzas']],
    ['remis remisero taxi taxista transporte traslado', 'remis =taxi traslado', ['Transporte (Taxis/Remis)']],
    ['jardinero jardineria jardin pasto poda podar cesped desmalezado', 'jardin =poda =pasto cesped desmalez', ['Jardinería y Poda']],
    ['planta plantas vivero', 'planta vivero', ['Vivero']],
    ['mecanico mecanica auto autos taller moto', 'mecanic automotr', ['Mecánica y Talleres']],
    ['gomero gomeria cubierta cubiertas neumatico', 'gomeri neumatic', ['Gomería']],
    ['limpieza limpiar empleada domestica mucama', 'limpieza domestic', ['Limpieza']],
    ['ninera nineras babysitter cuidadora cuidador cuidado acompanante', 'niner cuidador acompanante', ['Cuidado de Personas']],
    ['peluquero peluqueria peluquera pelo corte barberia barbero', 'peluquer capilar barber', []],
    ['manicura manicuria manicurista unas esmaltado', 'manicur esmaltad =unas', []],
    ['maquilladora maquillaje makeup', 'maquilla makeup', []],
    ['pestanas cejas lashes lifting', 'pestana =cejas lashes', []],
    ['depilacion estetica cosmetologa belleza', 'depila cosmet estetic', ['Belleza y Cuidado Personal']],
    ['masaje masajes masajista', 'masaj', []],
    ['psicologo psicologa psicologia', 'psicolog', ['Salud Mental y Psicología']],
    ['terapia terapias terapeuta', 'terapeut terapia psicolog', ['Salud Mental y Psicología', 'Terapias Holísticas']],
    ['reiki holistica holistico constelaciones registros akashicos', 'reiki holistic constelacion akashic', ['Terapias Holísticas']],
    ['nutricionista nutricion dieta', 'nutricion dieta', []],
    ['enfermera enfermero enfermeria inyeccion inyecciones curaciones', 'enfermer paramedic inyec curacion', []],
    ['medico medica doctor doctora salud', 'medic', ['Salud y Bienestar']],
    ['abogado abogada legal juicio divorcio sucesion', 'abogad juridic divorcio', []],
    ['gestor gestora gestoria tramite tramites transferencia', 'gestor tramite', []],
    ['contador contadora contable impuestos monotributo', 'contador contable impuesto monotribut', []],
    ['profesor profesora maestro maestra clase clases apoyo escolar particular', 'profesor =profe maestr =clases docente', ['Clases Particulares']],
    ['ingles idioma idiomas', 'ingles idioma', []],
    ['teatro arte', 'teatro =arte', []],
    ['computadora computacion pc notebook informatico informatica', 'informatic computadora notebook', ['Tecnología y PC']],
    ['celular celulares', 'celular', []],
    ['web pagina paginas', '=web', []],
    ['impresion impresiones fotocopia fotocopias', 'impresion fotocopia', []],
    ['cartel carteles carteleria letrero letreros vinilo ploteo', 'cartel letrero vinilo ploteo', ['Cartelería y Diseño']],
    ['comida comidas vianda viandas catering delivery', 'comida vianda catering', ['Gastronomía', 'Pizzería y Rotisería']],
    ['sandwich sandwiches sanguche miga', 'sandwich =miga', []],
    ['pizza pizzas pizzeria empanada empanadas rotiseria', 'pizza pizzer empanada rotiser', ['Pizzería y Rotisería']],
    ['pan panaderia panadero torta tortas facturas pasteleria', 'panader torta pasteler', ['Panadería y Confitería']],
    ['bebida bebidas trago tragos kiosco', 'bebida trago kiosco', ['Kiosco y Bebidas']],
    ['almacen despensa supermercado', 'almacen despensa supermercado', ['Almacén y Despensa']],
    ['verdura verduras verduleria fruta frutas', 'verdul', ['Verdulería']],
    ['carne carniceria carnicero pollo polleria', 'carnicer poller', ['Carnicería y Pollería']],
    ['helado helados heladeria', 'heladeria helados', ['Heladería']],
    ['farmacia remedio remedios perfumeria', 'farmaci perfumer', ['Farmacia y Perfumería']],
    ['ferreteria corralon materiales', 'ferreter corralon', ['Ferretería y Corralón']],
    ['ropa calzado zapatillas indumentaria', 'indumentaria calzado', ['Ropa y Calzado']],
    ['modista costurera costura arreglos', 'modista costur', []],
    ['veterinario veterinaria perro perros gato mascota mascotas', 'veterinar mascota', ['Mascotas y Veterinaria', 'Forrajería y Pet Shop']],
    ['fiesta fiestas evento eventos cumpleanos', 'fiesta evento cumplean', ['Eventos y Fiestas']],
].map(([dicen, escrito, rubros]) => ({ dicen: dicen.split(' '), escrito: escrito.split(' '), rubros }));

const IDEAS_DE = new Map();
IDEAS.forEach((idea) => idea.dicen.forEach((p) => IDEAS_DE.set(p, [...(IDEAS_DE.get(p) || []), idea])));

// "plomeros", "plomera" y "plomería" → "plomer" (las palabras cortas quedan igual)
export function raiz(palabra) {
    let r = palabra;
    if (r.length > 4) r = r.replace(/([aeiou])s$/, '$1');
    if (r.length > 5) r = r.replace(/(ia|o|a|e)$/, '');
    return r;
}

// Prepara una ficha para buscarla
export function indexar(f) {
    const original = f.categoriaOriginal || f.categoria;
    const rubro = rubroCanonico(original);
    const texto = [f.nombre, rubro, original, f.descripcion, f.zona, f.ubicacion, f.direccion, f.beneficio].filter((t) => typeof t === 'string').join(' ');
    // Para los sinónimos no cuenta el rubro viejo: "Electricidad y Refrigeración"
    // no quiere decir que un electricista arregle heladeras.
    const propio = [f.nombre, rubro, f.descripcion].filter((t) => typeof t === 'string').join(' ');
    return { rubro, palabras: [...new Set(palabrasDe(texto))], propias: [...new Set(palabrasDe(propio))] };
}

function coincide(ficha, palabra) {
    const ideas = IDEAS_DE.get(palabra);
    if (ideas && ideas.some((i) => i.rubros.includes(ficha.rubro)
        || i.escrito.some((e) => ficha.propias.some((p) => (e[0] === '=' ? p === e.slice(1) : p.startsWith(e)))))) return true;
    // Palabras cortas que conocemos ("gas", "pan", "luz") van enteras: "gas" no es "gastronomía"
    if (ideas && palabra.length <= 4) return ficha.palabras.includes(palabra);
    const r = raiz(palabra);
    return ficha.palabras.some((p) => p.startsWith(r) || (palabra.length >= 5 && p.includes(palabra)));
}

// Letras de diferencia entre dos palabras (dos letras cambiadas de lugar cuentan una)
function distancia(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
}

function corregir(palabra, fichas) {
    if (palabra.length < 5 || IDEAS_DE.has(palabra)) return palabra;
    const maximo = palabra.length >= 8 ? 2 : 1;
    let mejor = palabra, menor = maximo + 1;
    const probar = (p) => {
        if (p.length < 5 || Math.abs(p.length - palabra.length) > maximo) return;
        const d = distancia(palabra, p);
        if (d < menor) { menor = d; mejor = p; }
    };
    for (const p of IDEAS_DE.keys()) probar(p);
    fichas.forEach((f) => f.palabras.forEach(probar));
    return mejor;
}

// Busca en [[id, indexar(ficha)], …]. Devuelve los ids que coinciden y, si
// hubo que corregir la escritura, lo que se terminó buscando.
export function buscar(fichas, consulta) {
    const limpia = normalizar(consulta).replace(/\b(villa parque )?santa ana\b/g, ' ');
    let palabras = palabrasDe(limpia).filter((p) => !VACIAS.has(p));
    if (!palabras.length) palabras = palabrasDe(consulta);
    if (!palabras.length) return { ids: new Set(fichas.map(([id]) => id)), corregida: '' };
    const con = (lista) => new Set(fichas.filter(([, f]) => lista.every((p) => coincide(f, p))).map(([id]) => id));

    const ids = con(palabras);
    if (ids.size) return { ids, corregida: '' };
    const indices = fichas.map(([, f]) => f);
    // Solo se corrige lo que no aparece en ninguna ficha
    const nuevas = palabras.map((p) => (indices.some((f) => coincide(f, p)) ? p : corregir(p, indices)));
    if (nuevas.join(' ') === palabras.join(' ')) return { ids, corregida: '' };
    const otros = con(nuevas);
    return { ids: otros, corregida: otros.size ? nuevas.join(' ') : '' };
}
