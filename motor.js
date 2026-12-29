// Decide qué recomendar. Solo cálculo: ni red ni pantalla, para poder probarlo con partidas grabadas.
// Base: lo que arma la comunidad (popularidad y victorias). Ajuste: lo que se ve en la partida.
// Todo se mide en puntos, y un punto equivale más o menos a un 1 % de victorias.

export const LINEAS = {
  top: { nombre: 'Top', lcu: 'top', vivo: 'TOP', pro: 'Top' },
  jungle: { nombre: 'Jungla', lcu: 'jungle', vivo: 'JUNGLE', pro: 'Jungle' },
  mid: { nombre: 'Mid', lcu: 'middle', vivo: 'MIDDLE', pro: 'Mid' },
  adc: { nombre: 'ADC', lcu: 'bottom', vivo: 'BOTTOM', pro: 'Bot' },
  support: { nombre: 'Soporte', lcu: 'utility', vivo: 'UTILITY', pro: 'Support' },
};
export const lineaDe = (campo, valor) => Object.keys(LINEAS).find(l => LINEAS[l][campo] === valor) ?? null;

export const ESTILOS = {
  TANK: { nombre: 'Tanque', clase: 'tanque' },
  FIGHTER: { nombre: 'Luchador', clase: 'luchador' },
  SLAYER: { nombre: 'Asesino', clase: 'asesino' },
  MARKSMAN: { nombre: 'Tirador', clase: 'tirador' },
  MAGE: { nombre: 'Mago', clase: 'mago' },
  CONTROLLER: { nombre: 'Apoyo', clase: 'apoyo' },
};

export const LO_JUEGAS = 10000; // puntos de maestría desde los que un campeón cuenta como «de los que ya juegas»

const limitar = (n, min, max) => Math.max(min, Math.min(max, n));
const pct = n => Math.round(n * 100);
const juntar = nombres => nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
// Con pocas partidas, el porcentaje se acerca al promedio: 3 de 3 no es un 100 %.
export const suavizar = (ganadas, jugadas, promedio, peso) => (ganadas + peso * promedio) / (jugadas + peso);

// ---------- Objetos ----------

const ATRIBUTOS = {
  ad: /^de Daño de Ataque/, ap: /^de Poder de Habilidad/, vida: /^de Vida$/, arm: /^de Armadura/, rm: /^de Resistencia Mágica/,
  critico: /^de Probabilidad de Golpe Crítico/, velAtq: /^de Velocidad de Ataque/, letalidad: /^de Letalidad/,
  penArm: /^de Penetración de Armadura/, penMag: /^(de )?Penetración de Magia/, tenacidad: /^de Tenacidad/,
  robo: /^de (Robo de Vida|Omnivampirismo)/, cura: /^de poder de curaciones/,
};

// dd: ficha de Data Dragon en español. extra: { nivel, grupos } de los archivos del juego, o nada si no se pudieron leer.
export function leerObjeto(id, dd, extra) {
  const o = { id: +id, nombre: dd.name, oro: dd.gold.total, de: (dd.from ?? []).map(Number), base: dd.specialRecipe ?? null, grupos: extra?.grupos ?? [], ...Object.fromEntries(Object.keys(ATRIBUTOS).map(k => [k, 0])) };
  const stats = dd.description.match(/<stats>([\s\S]*?)<\/stats>/)?.[1] ?? '';
  for (const [, n, , texto] of stats.matchAll(/<attention>\s*([\d.]+)(%?)\s*<\/attention>\s*([^<]*)/g)) {
    const k = Object.keys(ATRIBUTOS).find(k => ATRIBUTOS[k].test(texto.trim()));
    if (k) o[k] = +n;
  }
  const texto = dd.description.replace(/<[^>]+>/g, ' ');
  o.cortaCura = /Heridas/.test(texto);
  o.antiCritico = /menos de daño de los golpes críticos/i.test(texto);
  o.antiAtaques = /reduce[^.]*(velocidad de ataque|daño recibido de los ataques)/i.test(texto);
  o.antiEscudo = /escudos?[^.]*(reduce|menos)|reduce[^.]*escudo/i.test(texto) && o.ad > 0;
  o.apoya = /<attention>[^<]*<\/attention>\s*de Regen\. de Maná/.test(stats) || (/aliad/i.test(texto) && !o.ad && o.oro <= 2400);
  o.rompeArm = o.penArm > 0 || /reduces? la Armadura/i.test(texto);
  o.salva = /estasis|te revive|resucita|bloquea la siguiente habilidad|escudo de hechizos/i.test(texto);
  o.botas = dd.tags.includes('Boots') && dd.gold.total > 300;
  o.completo = !o.botas && (extra ? extra.nivel === 5 && dd.gold.total > 1500 : dd.gold.total >= 2200 && !dd.into?.length);
  o.clase = clase(o);
  return o;
}

function clase(o) {
  if (o.botas) return o.velAtq ? 'tirador' : o.penMag ? 'mago' : 'neutra';
  if (o.cura || o.apoya) return 'apoyo';
  if (o.critico || (o.ad && o.ap && o.velAtq)) return 'tirador';
  if (o.letalidad) return 'asesino';
  if (o.ap) return 'mago';
  if (o.ad) return o.velAtq && !o.vida ? 'tirador' : 'luchador';
  return o.velAtq ? 'tirador' : 'tanque';
}

const chocan = (a, b) => (a.base ?? a.id) === (b.base ?? b.id) || a.grupos.some(g => b.grupos.includes(g));

// ---------- Lectura de la partida ----------

// Uno muy resistente cuenta 1 y uno a medias 0,5: menos de 1 es un equipo sin nadie al frente.
const frente = js => js.reduce((s, j) => s + ({ 3: 1, 2: 0.5 }[j.ficha?.aguante] ?? 0), 0);
export const valor = (j, objetos) => j.objetos.reduce((s, id) => s + (objetos.get(id)?.oro ?? 0), 0);
const suma = (j, objetos, k) => j.objetos.reduce((s, id) => s + (objetos.get(id)?.[k] ?? 0), 0);

// Qué parte del daño de un jugador es mágica (0 a 1), según su campeón y lo que ya compró.
function magico(j, objetos) {
  const base = { kMagic: 0.9, kPhysical: 0.1, kMixed: 0.5 }[j.ficha?.dano] ?? 0.5;
  const ap = suma(j, objetos, 'ap'), ad = suma(j, objetos, 'ad') * 1.6, cuanto = Math.min(0.8, (ap + ad) / 250);
  // Mientras más daño compró, más manda lo comprado: hay campeones físicos que se arman de magia, y al revés.
  return ap + ad < 60 ? base : base * (1 - cuanto) + (ap / (ap + ad)) * cuanto;
}

// Qué tan fuerte va alguien, en oro: sus objetos más su nivel, que también es daño y vida. La base evita exagerar al empezar.
const poder = (j, objetos) => 3000 + valor(j, objetos) + 300 * j.nivel;

// Tú contra tu rival de línea. Para cambiar de estado hay que pasar el borde con holgura: así no salta con cada compra.
function medirDuelo(yo, rival, objetos, antes) {
  const mio = poder(yo, objetos), suyo = poder(rival, objetos), borde = estado => antes === estado ? 1.05 : 1.12;
  // Antes del nivel 3 solo se vería quién compró primero.
  // El oro que tienes sin gastar no es fuerza todavía, pero si con él lo alcanzas, no vas perdiendo.
  const estado = yo.nivel < 3 ? 'parejo' : mio / suyo >= borde('arriba') ? 'arriba' : suyo / mio >= borde('abajo') && mio + (yo.oro ?? 0) < suyo ? 'abajo' : 'parejo';
  return { estado, oro: valor(yo, objetos) - valor(rival, objetos), parte: mio / (mio + suyo) };
}

// Un jugador: { clave, nombre, ficha:{dano,golpe,aguante,control,autocura,cura,ataques,rafaga}, objetos:[id], nivel, k, d, a }
// yo: además { oro, mataron: { clave: veces } }. rival: la clave del rival de línea. antes: la lectura anterior, { amenaza, duelo }.
export function leerPartida(aliados, rivales, objetos, { yo = null, rival = null, antes = {} } = {}) {
  const todos = [...aliados, ...rivales, ...yo ? [yo] : []], media = todos.reduce((s, j) => s + poder(j, objetos), 0) / (todos.length || 1);
  const ventajaDe = j => poder(j, objetos) / media;
  const medir = lista => {
    const js = lista.map(j => {
      const ventaja = ventajaDe(j);
      return { ...j, ventaja, magico: magico(j, objetos), peso: (j.ficha?.golpe ?? 2) ** 1.3 * ventaja ** 2 };
    });
    const total = js.reduce((s, j) => s + j.peso, 0) || 1;
    return { js: js.map(j => ({ ...j, peso: j.peso / total })), mag: js.reduce((s, j) => s + j.peso * j.magico, 0) / total };
  };
  const r = medir(rivales), a = medir(aliados);
  const con = f => r.js.filter(f).sort((x, y) => y.peso - x.peso);
  const enfrente = rivales.find(j => j.clave === rival), duelo = yo && enfrente ? medirDuelo(yo, enfrente, objetos, antes.duelo) : null;
  const fuerte = (j, minimo = 1.2) => j.ventaja >= minimo && j.k > j.d && j.ficha?.golpe >= 2;
  // De quién hay que cuidarse más, y por qué. Quien ya lo era se mantiene mientras siga cerca.
  const porque = j => {
    const veces = yo?.mataron?.[j.clave] ?? 0;
    return fuerte(j, antes.amenaza === j.clave ? 1.12 : 1.2) ? 'va muy fuerte' : veces >= 2 && veces >= yo.d * 0.4 ? `ya te mató ${veces} veces` : j.clave === rival && duelo?.estado === 'abajo' && j.ficha?.golpe >= 2 ? 'te va ganando' : null;
  };
  const urge = j => j.ventaja + 0.05 * (yo?.mataron?.[j.clave] ?? 0) + (antes.amenaza === j.clave ? 0.1 : 0);
  const amenaza = r.js.map(j => ({ ...j, porque: porque(j) })).filter(j => j.porque).sort((x, y) => urge(y) - urge(x))[0] ?? null;
  return {
    duelo, amenaza, miVentaja: yo && ventajaDe(yo), voyFuerte: !!yo && fuerte({ ...yo, ventaja: ventajaDe(yo) }),
    aliadoFuerte: a.js.filter(j => fuerte(j)).sort((x, y) => y.ventaja - x.ventaja)[0] ?? null,
    rivales: r.js.sort((x, y) => y.peso - x.peso), aliados: a.js,
    mag: rivales.length ? r.mag : 0.5, fis: rivales.length ? 1 - r.mag : 0.5, magAliado: a.mag,
    curan: con(j => j.ficha?.autocura || j.ficha?.cura >= 2 || suma(j, objetos, 'robo') >= 10),
    duros: con(j => j.ficha?.aguante >= 3 || suma(j, objetos, 'arm') + suma(j, objetos, 'rm') >= 90),
    // Con tu rival de línea basta con menos: es a quien más le pegas.
    conArmadura: con(j => suma(j, objetos, 'arm') >= (j.clave === rival ? 40 : 70)), conResistencia: con(j => suma(j, objetos, 'rm') >= (j.clave === rival ? 40 : 60)),
    criticos: con(j => suma(j, objetos, 'critico') >= 25), atacan: con(j => j.ficha?.ataques && j.magico < 0.7),
    frenan: con(j => j.ficha?.control >= 3), escudos: con(j => j.ficha?.escudos),
    frenteRival: rivales.length >= 4 ? frente(r.js) : 1.5, sinFrente: aliados.length >= 3 && frente(a.js) < 1,
  };
}

// ---------- Puntaje de objetos ----------

// Cuánto pesa la defensa de un objeto: entera en botas y objetos de tanque; en los de daño, poco más de la mitad.
const defensa = (o, cuanta, mucha) => o.botas ? 1 : Math.min(1, cuanta / mucha) * (o.clase === 'tanque' ? 1 : 0.6);

// Cuántos rivales son, pero contando más a los que van fuertes y menos a los que van quedando atrás.
const cuenta = js => js.reduce((s, j) => s + limitar(j.ventaja, 0.5, 1.6), 0);

// Qué parte del daño que te entra sería mágica (0 a 1), contando lo que tus objetos terminados ya frenan. Así la defensa
// sigue al daño del otro equipo, y cuando ya tienes bastante de una, la otra empieza a valer más.
function entra(p, yo) {
  const pasa = (parte, k) => parte / (100 + yo.objetos.reduce((s, o) => s + (o.completo || o.botas ? o[k] : 0), 0));
  const m = pasa(p.mag, 'rm'), f = pasa(p.fis, 'arm');
  return m / (m + f);
}
// Pesa más que la popularidad: el objeto más comprado no sirve si defiende del daño que no te hacen.
// En un objeto de daño la defensa correcta es un extra, pero la equivocada se paga entera.
const contraDano = (parte, o, cuanta, mucha) => limitar((parte - 0.5) * 50, -12, 8) * (parte < 0.5 ? Math.min(1, cuanta / mucha) : defensa(o, cuanta, mucha));
const deQuien = (p, es) => { const j = p.rivales.find(es); return j ? `, sobre todo ${j.nombre}` : ''; };

// Cada regla devuelve [puntos, por qué]. Solo se muestra el porqué cuando suma.
const REGLAS = [
  (o, p, yo) => o.arm && !o.rm && [contraDano(1 - entra(p, yo), o, o.arm, 45), p.fis >= 0.5 ? `${pct(p.fis)} % de daño físico${deQuien(p, j => j.magico < 0.5)}` : 'Completa la resistencia mágica con armadura'],
  (o, p, yo) => o.rm && !o.arm && [contraDano(entra(p, yo), o, o.rm, 40), p.mag >= 0.5 ? `${pct(p.mag)} % de daño mágico${deQuien(p, j => j.magico > 0.5)}` : 'Completa la armadura con resistencia mágica'],
  (o, p, yo) => o.cortaCura && !yo.objetos.some(x => x.cortaCura) && (p.curan.length ? [limitar(cuenta(p.curan) * 2, 1.5, 5), `Corta la curación de ${juntar(p.curan.slice(0, 2).map(j => j.nombre))}`] : [-2]),
  (o, p) => o.rompeArm && (p.conArmadura.length ? [1.5 + cuenta(p.conArmadura), `${juntar(p.conArmadura.slice(0, 2).map(j => j.nombre))} ya ${p.conArmadura.length > 1 ? 'llevan' : 'lleva'} armadura`] : p.duros.length >= 2 ? [1.5, `Atraviesa a ${juntar(p.duros.slice(0, 2).map(j => j.nombre))}`] : [-1]),
  (o, p) => o.penMag >= 20 && (p.conResistencia.length ? [1.5 + cuenta(p.conResistencia), `${juntar(p.conResistencia.slice(0, 2).map(j => j.nombre))} ya ${p.conResistencia.length > 1 ? 'llevan' : 'lleva'} resistencia mágica`] : [-1]),
  (o, p) => o.letalidad && (p.frenteRival < 1 ? [1.5, 'Nadie del otro equipo aguanta mucho'] : p.frenteRival >= 2.5 ? [-2] : [0]),
  (o, p) => o.antiCritico && p.criticos.length && [1.5 + cuenta(p.criticos), `Frena los críticos de ${p.criticos[0].nombre}`],
  (o, p) => o.antiAtaques && (p.atacan.length ? [limitar(cuenta(p.atacan) * 1.2, 0, 3), `Frena los ataques de ${juntar(p.atacan.slice(0, 2).map(j => j.nombre))}`] : [-1]),
  (o, p) => o.tenacidad && (p.frenan.length >= 3 ? [2, `${juntar(p.frenan.slice(0, 2).map(j => j.nombre))} te dejan sin moverte`] : [0]),
  (o, p) => o.antiEscudo && (p.escudos.length >= 3 ? [2.5, `Rompe los escudos de ${juntar(p.escudos.slice(0, 2).map(j => j.nombre))}`] : [-2]),
  (o, p) => o.salva && p.amenaza && [1.5, `Te salva de ${p.amenaza.nombre}, que ${p.amenaza.porque}`],
  (o, p) => p.amenaza && [2.5 * Math.max(p.amenaza.magico < 0.6 && o.arm ? defensa(o, o.arm, 45) : 0, p.amenaza.magico > 0.4 && o.rm ? defensa(o, o.rm, 40) : 0), !o.salva && `Te protege de ${p.amenaza.nombre}, que ${p.amenaza.porque}`],
  (o, p) => (o.ad || o.ap) && !o.arm && !o.rm && !p.amenaza && p.duelo?.estado === 'arriba' && [1.5, 'Vas ganando tu duelo: aprovecha para pegar más'],
];

export function puntuar(o, dato, puesto, partida, yo, estilo) {
  const cuota = dato.play / puesto.total;
  const gana = suavizar(dato.win, dato.play, puesto.gana, 150);
  const vistos = Math.min(1, partida.rivales.length / 5); // con pocos rivales a la vista, lo que se ve de ellos pesa menos
  const partes = [
    [limitar(1.5 * Math.log2(cuota / 0.1), -4, 3.5)],
    // Tope bajo a propósito: objetos como Ángel Guardián ganan mucho porque los compra quien ya va ganando.
    [limitar((gana - puesto.gana) * 60, -2, 2)],
    [estilo ? (o.clase === estilo.clase ? 1.5 : estilo.ajenas.includes(o.clase) ? estilo.castigo : 0) : 0],
    ...REGLAS.map(r => r(o, partida, yo) || [0]).map(([n, t]) => [n * vistos, t]),
  ];
  const porques = partes.slice(3).filter(([n, t]) => t && n >= 1.4).sort((a, b) => b[0] - a[0]).map(([, t]) => t);
  return { ...o, puntos: partes.reduce((s, [n]) => s + n, 0), cuota, gana, jugadas: dato.play, porques };
}

const puestoDe = lista => {
  const total = lista.reduce((s, x) => s + x.play, 0) || 1;
  return { total, gana: lista.reduce((s, x) => s + x.win, 0) / total || 0.5 };
};

// Qué compró después quien ya llevaba justo estos objetos. guia.combos: [{ids, play, win}]
function despuesDe(guia, llevo) {
  const m = new Map();
  for (const c of guia.combos) {
    const resto = c.ids.filter(id => !llevo.includes(id));
    if (c.ids.length !== llevo.length + 1 || resto.length !== 1) continue;
    const x = m.get(resto[0]) ?? { id: resto[0], play: 0, win: 0 };
    x.play += c.play; x.win += c.win; m.set(x.id, x);
  }
  return m;
}

// Los candidatos para el objeto número n, del mejor al peor. guia.puestos[n]: [{id, play, win}]
function candidatos(guia, n, partida, yo, objetos, estilo) {
  let lista = guia.puestos[Math.min(n, guia.puestos.length - 1)] ?? [];
  // Los objetos poco comunes entran con poco peso, para que aparezcan cuando la partida de verdad los pide.
  // Un estilo que casi nadie juega busca los suyos en cualquier puesto.
  if (n || estilo?.raro) {
    const otros = new Map((estilo?.raro ? [...guia.finales, ...guia.puestos.flat()] : guia.finales).map(d => [d.id, d]));
    lista = [...lista, ...[...otros.values()].filter(d => !lista.some(x => x.id === d.id)).map(d => ({ ...d, play: d.play * 0.2, win: d.win * 0.2 }))];
  }
  const despues = [...despuesDe(guia, yo.objetos.filter(o => o.completo).map(o => o.base ?? o.id)).values()];
  const vistas = puestoDe(despues).total;
  if (n && vistas >= 60) { // lo que siguió a tu combinación pesa 70 %; el resto, lo habitual en ese puesto
    const total = puestoDe(lista).total, m = new Map(lista.map(d => [d.id, d]));
    lista = [...new Set([...m.keys(), ...despues.map(d => d.id)])].map(id => {
      const a = m.get(id) ?? { play: 0, win: 0 }, b = despues.find(d => d.id === id) ?? { play: 0, win: 0 }, k = total / vistas;
      return { id, play: a.play * 0.3 + b.play * k * 0.7, win: a.win * 0.3 + b.win * k * 0.7 };
    });
    estilo = estilo && { ...estilo, castigo: -1 }; // la combinación ya dice casi todo sobre el estilo
  }
  let pares = lista.map(d => [objetos.get(d.id), d]).filter(([o]) => o?.completo && !yo.objetos.some(x => x.completo && chocan(x, o)));
  // Un estilo que casi nadie juega se arma solo con objetos de su clase: comparado con el resto, siempre perdería.
  const propios = estilo?.raro ? pares.filter(([o]) => o.clase === estilo.clase) : [];
  if (propios.length) pares = propios;
  const puesto = puestoDe(pares.map(([, d]) => d));
  return pares.filter(([, d]) => d.play / puesto.total >= 0.004).map(([o, d]) => puntuar(o, d, puesto, partida, yo, estilo)).sort((a, b) => b.puntos - a.puntos);
}

export function mejoresBotas(guia, partida, yo, objetos, estilo) {
  // En un estilo que casi nadie juega, lo que calzan los demás dice poco: su popularidad pesa la mitad.
  const botas = estilo?.raro ? guia.botas.map(d => ({ ...d, play: Math.sqrt(d.play), win: d.win / Math.sqrt(d.play) })) : guia.botas;
  const puesto = puestoDe(botas);
  return botas.map(d => [objetos.get(d.id), d]).filter(([o]) => o?.botas).map(([o, d]) => puntuar(o, d, puesto, partida, yo, estilo)).sort((a, b) => b.puntos - a.puntos);
}

// Lo que ya pagaste empuja hacia los objetos de tu estilo que usan esas piezas: mil de oro vale 5 puntos, porque dejarlos
// quietos es quedarse atrás. A uno de otro estilo no lo empuja: desde EMPEZADO se ofrece aparte, y decide quien juega.
export const EMPEZADO = 800;
const loPagado = (o, inventario, objetos) => o.oro - falta(o.id, [...inventario], objetos);
export const TUS_PIEZAS = 'Ya tienes parte de sus piezas';
const conPiezas = (lista, inventario, objetos, estilo) => lista.map(o => {
  const pagado = loPagado(o, inventario, objetos), empuja = !estilo || o.clase === estilo.clase;
  return { ...o, pagado, puntos: o.puntos + (empuja ? pagado / 200 : 0), porques: pagado / o.oro >= 0.25 ? [...o.porques, TUS_PIEZAS] : o.porques };
});

// El camino completo: lo que ya tienes y lo que sigue, hasta llenar los espacios.
// `receta`: la build de otra persona que se quiere seguir, en orden. Manda sobre el puntaje; lo que falte se completa como siempre.
// `fijos`: lo que se venía recomendando. Lleva tres puntos de ventaja, para que la sugerencia no salte entre dos parejos.
export function camino(guia, estilo, partida, inventario, objetos, { espacios = 6, fijos = [], receta = [] } = {}) {
  const firmes = lista => lista.map(o => fijos.includes(o.id) ? { ...o, puntos: o.puntos + 3 } : o).sort((a, b) => b.puntos - a.puntos);
  const tengo = inventario.map(id => objetos.get(id)).filter(Boolean);
  const hechos = tengo.filter(o => o.completo), botas = tengo.find(o => o.botas);
  const yo = { objetos: [...tengo] };
  const sigue = [], alternativas = [], pasos = receta.map(id => objetos.get(id)).filter(o => o?.completo && !hechos.some(x => chocan(x, o)));
  let n = hechos.length, empezado = null, contraste = null;
  const cupo = espacios - 1; // un espacio es para las botas
  while (n < cupo && sigue.length < cupo) {
    let lista = candidatos(guia, n, partida, yo, objetos, estilo);
    if (!sigue.length) lista = firmes(conPiezas(lista, inventario, objetos, estilo));
    const paso = pasos.shift();
    if (paso) {
      const suyo = lista.find(o => o.id === paso.id) ?? { ...paso, puntos: -Infinity, cuota: 0, porques: [] }, mejor = lista[0];
      // Se sigue la receta, pero si la partida pide claramente otra cosa, se dice.
      if (!sigue.length && mejor && mejor.puntos - suyo.puntos >= 3) contraste = mejor;
      lista = [suyo, ...lista.filter(o => o !== suyo)];
    }
    if (!lista.length) break;
    // El primer objeto define el estilo: va el mejor de ese estilo.
    const propio = n === 0 && estilo && !paso ? lista.findIndex(o => o.clase === estilo.clase) : 0;
    if (propio > 0) lista.unshift(...lista.splice(propio, 1));
    if (!sigue.length) {
      if (estilo && !paso) empezado = lista.slice(1).filter(o => o.pagado >= EMPEZADO && o.clase !== estilo.clase).sort((a, b) => b.pagado / b.oro - a.pagado / a.oro)[0] ?? null;
      alternativas.push(...lista.slice(1).filter(o => o !== empezado).slice(0, 3));
    }
    sigue.push(lista[0]); yo.objetos.push(lista[0]); n++;
  }
  // Las botas se compran temprano: se eligen por lo que llevas, no por lo que vas a tener al final.
  const calzado = botas ? [] : firmes(mejoresBotas(guia, partida, { objetos: tengo }, objetos, estilo));
  if (calzado.length) sigue.splice(hechos.length ? 0 : 1, 0, calzado[0]);
  return { hechos: botas ? [...hechos, botas] : hechos, sigue, alternativas, empezado, contraste };
}

// Builds completas de otras personas contra el mismo rival. combos: [{ids en orden de compra, play, win}].
// Se eligen por sus tres primeros objetos, que son los que juntan suficientes partidas, y cada una sigue como la terminó más gente.
// Las que pierden casi siempre no se muestran. Primero van las que comparten más con lo que ya tienes.
export function buildsDeOtros(combos, llevo, cuantas = 3) {
  const comunes = ids => ids.filter(id => llevo.includes(id)).length, vistas = new Set();
  return combos.filter(c => c.ids.length === 3 && c.play >= 10 && c.win / c.play >= 0.45).sort((a, b) => comunes(b.ids) - comunes(a.ids) || b.play - a.play)
    .filter(c => { const k = [...c.ids].sort().join(); return !vistas.has(k) && vistas.add(k); })
    .map(c => ({ ...c, ids: combos.filter(x => c.ids.every((id, i) => x.ids[i] === id)).sort((a, b) => b.ids.length - a.ids.length || b.play - a.play)[0].ids }))
    .filter(c => c.ids.length >= 5).slice(0, cuantas); // con menos no es una build completa
}

// ---------- Compra ----------

// Cuánto oro ganas por minuto, según los últimos cuatro. historia: [{ minuto, total }], donde total es lo comprado más lo que tienes.
// Las bajadas no cuentan: son pociones o ventas, no oro perdido.
export function oroPorMinuto(historia) {
  const fin = historia.at(-1), desde = historia.findLastIndex(x => fin.minuto - x.minuto >= 4), tramo = historia.slice(Math.max(0, desde));
  const minutos = fin ? fin.minuto - tramo[0].minuto : 0;
  return minutos < 2 ? null : tramo.slice(1).reduce((s, x, i) => s + Math.max(0, x.total - tramo[i].total), 0) / minutos;
}

// Cuánto falta para un objeto, usando los componentes que ya están en la bolsa (los va gastando).
export function falta(id, bolsa, objetos) {
  const i = bolsa.indexOf(id);
  if (i >= 0) { bolsa.splice(i, 1); return 0; }
  const o = objetos.get(id);
  if (!o) return 0;
  const piezas = o.de.reduce((s, x) => s + (objetos.get(x)?.oro ?? 0), 0);
  return o.oro - piezas + o.de.reduce((s, x) => s + falta(x, bolsa, objetos), 0);
}

// Qué comprar ahora mismo. `plan`: los objetos que siguen, en orden; al completar uno, lo que sobra va al próximo.
// `antes`: lo que conviene llevar primero si todavía no alcanza para completar nada (las botas básicas).
export function comprar(plan, inventario, oro, objetos, antes = []) {
  const bolsa = [...inventario], ahora = [];
  let queda = oro;
  const cuesta = id => falta(id, [...bolsa], objetos);
  const llevar = id => { const costo = falta(id, bolsa, objetos); bolsa.push(id); queda -= costo; ahora.push({ ...objetos.get(id), costo }); };
  const costo = cuesta(plan[0]);
  if (costo > oro) for (const id of antes) if (cuesta(id) <= queda) llevar(id);
  for (const objetivo of plan) {
    if (cuesta(objetivo) <= queda) { llevar(objetivo); continue; }
    for (;;) {
      // Las piezas que faltan, sin contar las que ya se tienen ni lo que cuelga de ellas.
      const libre = [...bolsa], piezas = [];
      const bajar = id => { const i = libre.indexOf(id); if (i >= 0) { libre.splice(i, 1); return; } if (id !== objetivo) piezas.push(id); for (const x of objetos.get(id)?.de ?? []) bajar(x); };
      bajar(objetivo);
      const mejor = piezas.map(id => [id, cuesta(id)]).filter(([, c]) => c > 0 && c <= queda).sort((a, b) => b[1] - a[1])[0];
      if (!mejor) break;
      llevar(mejor[0]);
    }
    break;
  }
  return { costo, falta: Math.max(0, costo - oro), ahora };
}

// ---------- Estilos ----------

const MINIMO = 200; // con menos partidas, un porcentaje de estilo no dice nada

// Reparte objetos entre los estilos según su clase: [{ nombre:'TANK', play, win, cuota }]
export function porEstilo(lista, objetos) {
  const suma = (l, k) => l.reduce((s, d) => s + d[k], 0), total = suma(lista, 'play') || 1;
  return Object.entries(ESTILOS).map(([nombre, { clase }]) => {
    const suyos = lista.filter(d => objetos.get(d.id)?.clase === clase), play = suma(suyos, 'play');
    return { nombre, play, win: suma(suyos, 'win'), cuota: play / total };
  });
}

// Qué más llevaba quien armó algo parecido a lo que ya tienes. Parte por las combinaciones con más objetos en común y menos
// de sobra, y suma las siguientes solo si faltan partidas: las largas las completa casi siempre quien va ganando.
function acompanan(guia, llevo) {
  const con = guia.combos.map(c => ({ ...c, resto: c.ids.filter(id => !llevo.includes(id)) })).filter(c => c.resto.length && c.resto.length < c.ids.length);
  const lista = [];
  let jugadas = 0;
  for (const [, grupo] of [...Map.groupBy(con, c => (c.ids.length - c.resto.length) * 10 - c.resto.length)].sort(([a], [b]) => b - a)) {
    if (jugadas >= MINIMO) break;
    for (const c of grupo) { jugadas += c.play; lista.push(...c.resto.map(id => ({ id, play: c.play, win: c.win }))); }
  }
  return lista;
}

// guia.estilos: lo que se juega en general. Con algo terminado manda lo que siguió a esos mismos objetos:
// una build puede partir de luchador y seguir de tirador.
export function ordenarEstilos(guia, partida, inventario = [], objetos = new Map()) {
  const hechos = inventario.map(id => objetos.get(id)).filter(o => o?.completo), siguio = porEstilo(acompanan(guia, hechos.map(o => o.base ?? o.id)), objetos);
  const conLoTuyo = siguio.reduce((s, e) => s + e.play, 0) >= MINIMO, estilos = conLoTuyo ? siguio : guia.estilos, puesto = puestoDe(estilos);
  const visibles = estilos.filter(e => ESTILOS[e.nombre] && e.cuota >= 0.05);
  const n = partida.aliados.length, EMPEZASTE = 'Es lo que ya empezaste a armar';
  // Si casi nadie armó algo parecido a lo tuyo, manda lo que ya terminaste, aunque sea un estilo poco común.
  const terminado = clase => conLoTuyo ? 0 : 6 * hechos.filter(o => o.clase === clase).length / (hechos.length || 1);
  // Los que casi nadie juega se ofrecen igual, al final, si hay con qué armarlos: a veces uno quiere ir de tanque y ya.
  const posibles = [...new Set([...guia.puestos.flat(), ...guia.finales].map(d => d.id))].map(id => objetos.get(id)).filter(o => o?.completo && !hechos.includes(o));
  const raros = Object.keys(ESTILOS).filter(id => !visibles.some(e => e.nombre === id) && posibles.filter(o => o.clase === ESTILOS[id].clase).length >= 3).map(id => {
    const visto = estilos.find(e => e.nombre === id), tuyo = terminado(ESTILOS[id].clase);
    return { id, ...ESTILOS[id], conLoTuyo, gana: visto?.play >= MINIMO ? suavizar(visto.win, visto.play, puesto.gana, 300) : null, cuota: visto?.cuota ?? 0, jugadas: visto?.play ?? 0, puntos: tuyo || -99, porques: tuyo ? [EMPEZASTE] : [], ajenas: Object.keys(ESTILOS).filter(x => x !== id).map(x => ESTILOS[x].clase), castigo: -3, raro: true };
  });
  return [...visibles.map(e => {
    const { nombre, clase } = ESTILOS[e.nombre], gana = suavizar(e.win, e.play, puesto.gana, 300);
    const partes = [[(gana - 0.5) * 100], [limitar(Math.log2(e.cuota / 0.3), -3, 1)]];
    if (partida.sinFrente && clase === 'tanque') partes.push([2, 'A tu equipo le falta alguien que aguante']);
    if (partida.sinFrente && clase === 'luchador') partes.push([0.7, 'A tu equipo le falta alguien que aguante']);
    if (n >= 3 && partida.magAliado <= 0.25 && clase === 'mago') partes.push([1.5, 'Tu equipo hace casi todo su daño físico']);
    if (n >= 3 && partida.magAliado >= 0.75 && ['luchador', 'asesino', 'tirador'].includes(clase)) partes.push([1.5, 'Tu equipo hace casi todo su daño mágico']);
    if (partida.voyFuerte && !['tanque', 'apoyo'].includes(clase)) partes.push([1, 'Vas fuerte: tu equipo cuenta con tu daño']);
    if (partida.aliadoFuerte && partida.miVentaja < 0.95 && ['tanque', 'apoyo'].includes(clase)) partes.push([1.5, `${partida.aliadoFuerte.nombre} va muy fuerte: conviene cuidar a tu equipo`]);
    if (partida.frenteRival >= 2.5 && clase === 'asesino') partes.push([-2]);
    if (partida.duros.length >= 2 && clase === 'tirador') partes.push([1, `Rinde contra ${juntar(partida.duros.slice(0, 2).map(j => j.nombre))}`]);
    if (partida.frenteRival < 1 && clase === 'asesino') partes.push([1.5, 'Nadie del otro equipo aguanta mucho']);
    const pagado = Math.max(0, ...posibles.filter(o => o.clase === clase).map(o => loPagado(o, inventario, objetos)));
    const tuyo = terminado(clase) + (pagado >= EMPEZADO ? pagado / 200 : 0);
    if (tuyo) partes.push([tuyo, EMPEZASTE]);
    return { id: e.nombre, nombre, clase, conLoTuyo, gana, cuota: e.cuota, jugadas: e.play, puntos: partes.reduce((s, [x]) => s + x, 0), porques: partes.filter(([, t]) => t).map(([, t]) => t), ajenas: visibles.filter(x => x !== e).map(x => ESTILOS[x.nombre].clase), castigo: -3, raro: false };
  }), ...raros].sort((a, b) => b.puntos - a.puntos);
}

// ---------- Habilidades y combos ----------

const R_DE_REGALO = [43, 60, 76, 126]; // Karma, Elise, Nidalee y Jayce empiezan con la R puesta, sin gastar un punto

// El orden de los 18 niveles. OP.GG llega al 15: el resto llena lo que falta. Udyr y Aphelios usan otro sistema y quedan como vienen.
export function ordenCompleto(niveles, prioridad = []) {
  const orden = niveles.map(x => x[0]).filter(k => 'QWER'.includes(k)), van = k => orden.filter(x => x === k).length;
  return orden.length === 15 && van('R') === 2 ? [...orden, 'R', ...prioridad.flatMap(k => Array(Math.max(0, 5 - van(k))).fill(k))].slice(0, 18) : orden;
}

// Qué subir ahora y qué viene después, según los puntos que ya pusiste: si te saliste del orden, se retoma desde ahí.
export function subir(orden, clave, nivel, puntos) {
  const tengo = puntos ? { ...puntos } : Object.fromEntries([...'QWER'].map(k => [k, orden.slice(0, nivel).filter(x => x === k).length]));
  if (puntos && R_DE_REGALO.includes(clave)) tengo.R = Math.max(0, tengo.R - 1);
  const libres = Math.max(0, nivel - Object.values(tengo).reduce((s, n) => s + n, 0)), vistas = {};
  const faltan = orden.filter(k => (vistas[k] = (vistas[k] ?? 0) + 1) > (tengo[k] ?? 0));
  return faltan.length ? { ahora: faltan.slice(0, libres), luego: faltan.slice(libres, libres + 4), nivel: nivel + 1 } : null;
}

// Los combos vienen escritos a mano: «QWAQ», «Q + E + AA», «Flash Ult Full Combo». El que no se entiende entero se descarta.
// Tiamet se omite: el combo es el mismo sin ese objeto.
export function leerCombo(texto) {
  const pasos = [], paso = /[\s+.,]*(flash|A+|[QWERFP])(?:\s?\d)?/iy, s = texto.replace(/tiamet/gi, '').replace(/[\s+]+$/, '');
  while (paso.lastIndex < s.length) {
    const t = paso.exec(s)?.[1];
    if (!t || (t.length === 1 && t !== t.toUpperCase())) return null;
    const tecla = /^f/i.test(t) ? 'Flash' : t[0].toUpperCase(), veces = t.length > 2 && tecla === 'A' ? t.length : 1; // «A» y «AA» son un golpe; «AAAA», cuatro
    if (pasos.at(-1)?.tecla === tecla) pasos.at(-1).veces += veces; else pasos.push({ tecla, veces });
  }
  return pasos;
}

// Uno para antes de tener la R y otro con ella. Primero los que no gastan Flash, los que usan más habilidades y los más cortos.
export function elegirCombos(lista) {
  const usa = (c, k) => c.pasos.some(p => p.tecla === k), distintas = c => [...'QWER'].filter(k => usa(c, k)).length;
  const buenos = lista.map(c => ({ pasos: leerCombo(c.nombre), video: c.video })).filter(c => c.pasos?.length >= 2 && c.pasos.length <= 10 && distintas(c) + usa(c, 'A') >= 2)
    .sort((a, b) => usa(a, 'Flash') - usa(b, 'Flash') || distintas(b) - distintas(a) || a.pasos.length - b.pasos.length);
  return { corto: buenos.find(c => !usa(c, 'R')) ?? null, completo: buenos.find(c => usa(c, 'R')) ?? null };
}

// ---------- Selección de campeones ----------

// Reparte a los rivales por línea según dónde se juega cada uno. juega(clave) -> { top: 0.8, ... }
export function repartir(claves, juega) {
  const lineas = Object.keys(LINEAS);
  let mejor = { puntos: -Infinity, orden: {} };
  const probar = (i, orden, puntos) => {
    if (i === claves.length) { if (puntos > mejor.puntos) mejor = { puntos, orden: { ...orden } }; return; }
    for (const l of lineas) if (!orden[l]) { orden[l] = claves[i]; probar(i + 1, orden, puntos + Math.log((juega(claves[i])?.[l] ?? 0) + 0.01)); delete orden[l]; }
  };
  probar(0, {}, 0);
  return mejor.orden;
}

// meta: campeones de tu línea [{clave, nombre, play, win, nivel, puesto}]. contra: { clave: {play, win} } desde tu lado, ante el rival de línea.
export function elegir(meta, { fuera, mios, rival, contra, aliados, fichas }) {
  const n = aliados.length, aguantan = aliados.some(j => j.ficha?.aguante >= 3);
  const magAliado = n ? aliados.reduce((s, j) => s + ({ kMagic: 1, kPhysical: 0, kMixed: 0.5 }[j.ficha?.dano] ?? 0.5), 0) / n : 0.5;
  return meta.filter(c => !fuera.has(c.clave)).map(c => {
    const partes = [[(suavizar(c.win, c.play, 0.5, 500) - 0.5) * 100], [{ 0: 3.5, 1: 2.5, 2: 1.5, 3: 0, 4: -1.5, 5: -3 }[c.nivel] ?? -3]];
    const vs = contra?.[c.clave], ficha = fichas?.[c.clave];
    let ganaVs = null;
    if (vs?.play >= 50) { ganaVs = suavizar(vs.win, vs.play, 0.5, 200); partes.push([limitar((ganaVs - 0.5) * 100, -6, 6), ganaVs >= 0.51 && `Le gana a ${rival} el ${(ganaVs * 100).toFixed(0)} % de las veces`]); }
    if (n >= 2 && !aguantan && ficha?.aguante >= 3) partes.push([1.5, 'A tu equipo le falta alguien que aguante']);
    if (n >= 2 && magAliado <= 0.25 && ficha?.dano === 'kMagic') partes.push([1.5, 'A tu equipo le falta daño mágico']);
    if (n >= 2 && magAliado >= 0.75 && ficha?.dano === 'kPhysical') partes.push([1.5, 'A tu equipo le falta daño físico']);
    const puntosMaestria = mios.get(c.clave) ?? 0;
    // Conocer al campeón pesa más que el meta: quien juega poco rinde con lo que ya sabe usar.
    if (puntosMaestria >= LO_JUEGAS) partes.push([limitar(Math.log10(puntosMaestria / LO_JUEGAS) * 3 + 1.5, 1.5, 5)]);
    return { ...c, ganaVs, loJuegas: puntosMaestria >= LO_JUEGAS, puntos: partes.reduce((s, [x]) => s + x, 0), porques: partes.filter(([x, t]) => t && x > 0).sort((a, b) => b[0] - a[0]).map(([, t]) => t) };
  }).sort((a, b) => b.puntos - a.puntos);
}

// ---------- Notas de parche ----------

// El texto de un trozo de HTML de las notas de Riot.
export const limpio = t => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ¿Mejora o empeora? Compara los números de «antes ⇒ después»; en enfriamientos y costos, bajar es mejorar.
export function sentido(cambios) {
  let sube = 0, baja = 0;
  for (const c of cambios) {
    const [antes, despues] = c.split('⇒');
    if (!despues) continue;
    const nums = t => (t.replace(/^[^:]*:/, '').match(/\d+(?:[.,]\d+)?/g) ?? []).map(x => +x.replace(',', '.'));
    const a = nums(antes), d = nums(despues), n = Math.min(a.length, d.length);
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.sign(d[i] - a[i]);
    if (/enfriamiento|cost[eo]|recarga|tiempo de lanzamiento|precio/i.test(antes.split(':')[0])) s = -s;
    if (s > 0) sube++; else if (s < 0) baja++;
  }
  // Si hay de las dos cosas y ninguna domina, es un ajuste.
  return sube > baja * 2 ? 'mejora' : baja > sube * 2 ? 'empeora' : 'cambia';
}
