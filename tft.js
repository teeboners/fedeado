// Teamfight Tactics: qué composiciones convienen y qué hacer en cada ronda con la que elijas. Solo cálculo.
// La guía no mira tu partida ni cambia mientras juegas: Riot prohíbe en TFT los consejos que se ajustan a lo que va pasando
// (https://developer.riotgames.com/docs/tft).
import { limpio, sentido } from './motor.js';

// shortcut: escrito a mano para el set 19: el número de cada campeón en los códigos de equipo y cómo se desbloquea. En otro set no se usa: rehacerlo cuando salga el 20.
const A_MANO = 'TFTSet19';
const NUMERO = {
  Ahri: 1001, Akali_TrueDamage: 1002, AkaliKDA: 1004, Alistar: 1005, Alune: 1006, Amumu: 1007, Annie: 1008, Aphelios: 1009, Ashe: 1010, Aurora: 1011, Bard: 1012, BaronNashor: 1013,
  Braum: 1014, Briar: 1015, Camille: 1016, Draven: 1018, DrMundo: 1019, Ekko: 1020, Elise: 1021, Evelynn: 1022, Ezreal: 1023, Galio: 1024, Garen: 1025, Gnar: 1026, Gragas: 1027, Gwen: 1028,
  Illaoi: 1029, Janna: 1030, Jax: 1031, Jhin: 1032, Jinx: 1033, Kaisa: 1034, Karthus: 1035, Katarina: 1036, Kayle: 1037, Kayn: 1038, Kennen: 1039, Kobuko: 1040, KSante: 1041, Leona: 1042,
  Lillia: 1043, Locke: 1044, Lucian: 1045, Lulu: 1046, Lux: 1047, Malzahar: 1048, Mel: 1049, MissFortune: 1050, Neeko: 1052, Nidalee: 1053, Nunu: 1054, Pyke: 1056, Qiyana: 1057, Rell: 1058,
  RenataGlasc: 1059, Renekton: 1060, Samira: 1061, Senna: 1062, Seraphine: 1063, Sett: 1064, Shyvana: 1065, Smeech: 1066, Sona: 1068, Swain: 1069, Syndra: 1070, Taliyah: 1071, Taric: 1072,
  Teemo: 1073, Thresh: 1074, Tibbers: 1075, Tristana: 1076, TwistedFate: 1077, Varus: 1078, Vayne: 1079, Vi: 1080, Viego: 1081, Vladimir: 1082, Wukong: 1083, Xayah: 1084, Yasuo: 1085,
  Yone: 1086, Yorick: 1087, Yunara: 1088, Yuumi: 1089, Zac: 1090, Zeri: 1091, Ziggs: 1092, Zoe: 1093, Olaf: 1095, Rakan: 1096, Graves: 1097, Nasus: 1098, Mordekaiser: 1099, LeeSin: 1103,
};
const DESBLOQUEO = {
  Kobuko: 'Ziggs en 2 estrellas con un objeto puesto',
  Ashe: '2 objetos en un campeón de Pop Playero',
  Lulu: 'con Hyperpop activo, que sus campeones lancen 10 habilidades',
  Samira: '2 objetos en un campeón de Sinfonía, Renegado o Tirotruco',
  Seraphine: 'rolea 4 veces antes del carrusel de 2-4',
  Tristana: '5 asesinatos con Hyperpop activo',
  Evelynn: '3 campeones distintos de K/DA o Renegado',
  Tibbers: 'Annie en 2 estrellas con un objeto puesto',
  Alistar: 'nivel 7 y una Cota de Malla en un hechicero o tirador',
  Alune: 'nivel 7 y 4 campeones distintos de Heartsteel o Prodigio',
  Jinx: 'nivel 7 y 3 objetos en un campeón de Ionic Spark o Hitazos',
  Kayle: 'nivel 7 y 4 campeones distintos de Pentakill o Atacante Veloz',
  Thresh: 'que Sinfonía cautive a los enemigos 275 segundos en total',
  Vayne: 'nivel 7 y 5 estrellas sumadas entre campeones distintos de Rock o Tirotruco',
  Wukong: 'que tus aliados hagan 25.000 de daño con Xayah en el tablero',
  Yasuo: 'nivel 7 y 6 estrellas sumadas entre campeones distintos de True Damage o Fulminador',
  Zac: 'nivel 7 y 5 campeones distintos de Pop Playero o Coloso',
  Akali_TrueDamage: 'gana 320 de Bling de True Damage sin tener la Akali de K/DA',
  AkaliKDA: '12 estrellas sumadas entre campeones distintos de K/DA, sin tener la Akali de True Damage',
  Aphelios: 'Alune o Yone en 2 estrellas',
  Gwen: 'que los fans de Ionic Spark vitoreen 250 veces',
  Janna: 'gana 25 de oro en intereses con Xayah en el tablero',
  LeeSin: '40 de daño a otros jugadores con Xayah en el tablero',
  Mordekaiser: '9 estrellas sumadas entre campeones distintos de Pentakill',
  Pyke: 'nivel 7 y termina un combate con 85 de oro o más',
  Taliyah: 'un campeón de cada costo en los hexágonos de Pop Playero',
  Teemo: 'junta 900 de Emoción de Hyperpop',
  Vladimir: 'nivel 8 y un solo campeón en las dos filas de adelante',
  BaronNashor: 'junta a los 5 integrantes de su banda',
  Rakan: 'nivel 8 y gana 4 combates seguidos',
  Smeech: 'nivel 9 y 9 rasgos activos, sin contar los únicos',
  Sona: 'nivel 10 y que los campeones de Collab se inspiren 20 veces contra jugadores',
};
const corta = k => k.replace(/^DA_/, '').replace('19', '').replace(/_Indie$/, '').replace(/^_/, ''); // DA_19_Ahri y DA_Seraphine19_Indie -> Ahri y Seraphine

const palabra = n => new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'u');

// Del catálogo del juego queda solo lo que se usa. Los nombres en inglés de los rasgos sirven para entender los títulos de OP.GG.
export function leerCatalogo(juego, set, rasgosEn) {
  const s = juego.setData.find(x => x.mutator === set);
  if (!s) throw new Error('Todavía no están los datos del set nuevo de TFT');
  const todo = new Map(juego.items.map(i => [i.apiName, i])), por = (lista, f) => Object.fromEntries(lista.map(x => [x.apiName, f(x)]));
  const rasgo = Object.fromEntries(s.traits.map(t => [t.name, t.apiName]));
  return {
    set,
    campeones: por(s.champions, c => ({ nombre: c.name, costo: c.cost, rol: c.role ?? '', rasgos: c.traits.map(t => rasgo[t]) })),
    rasgos: por(s.traits, t => ({ nombre: t.name, en: rasgosEn[t.apiName]?.name, desde: Math.min(...t.effects.map(e => e.minUnits)) })),
    objetos: por(s.items.map(k => todo.get(k)).filter(Boolean), i => ({ nombre: i.name, de: i.composition ?? [] })),
    // Solo los que van con un rasgo o con un campeón: los demás sirven para cualquier composición.
    aumentos: s.augments.map(k => todo.get(k)).filter(Boolean).map(a => ({ nombre: a.name, rasgos: a.associatedTraits ?? [], campeones: s.champions.filter(c => palabra(c.name).test(a.desc ?? '')).map(c => c.apiName) }))
      .filter(a => a.rasgos.length || a.campeones.length),
  };
}

const moda = l => { const veces = x => l.filter(y => y === x).length; return [...l].sort((a, b) => veces(b) - veces(a) || a - b)[0]; };

// Lee una composición de OP.GG: en qué nivel rolear, a quién comprar, qué componentes juntar y quién lleva los objetos mientras tanto.
export function composicion(d, cat) {
  const { campeones: C, rasgos: R, objetos: O } = cat, deMano = cat.set === A_MANO, bloqueado = k => deMano && corta(k) in DESBLOQUEO;
  const unidades = d.units.filter(u => C[u.key]).map(u => ({ clave: u.key, costo: C[u.key].costo, estrellas: u.tier, objetos: (u.items ?? []).filter(o => O[o]) }));
  const lleno = u => u.objetos.length === 3, tanque = k => C[k].rol.includes('Tank'), esta = k => unidades.some(u => u.clave === k);
  const carga = lleno(unidades[0]) ? unidades[0] : unidades.find(u => lleno(u) && !tanque(u.clave)) ?? unidades[0];

  // Quien pide 3 estrellas y 3 objetos dice dónde quedarse: su costo más 4 es el nivel en que más sale. Coincide con OP.GG en 49 de 53.
  const lentas = unidades.filter(u => u.estrellas === 3 && lleno(u)).map(u => u.costo);
  const nivel = lentas.length ? moda(lentas) + 4 : Math.max(8, Math.min(9, unidades[0].costo + 4));
  const metas = unidades.filter(u => nivel < 8 ? u.estrellas === 3 && u.costo === nivel - 4 : nivel === 8 ? u.costo === 4 && u.estrellas > 1 : u.costo > 4);
  const busca = (metas.length ? metas : [carga]).sort((a, b) => b.objetos.length - a.objetos.length).map(u => u.clave);

  // Los títulos de OP.GG son «rasgo campeón» o «rasgo campeón/campeón», en inglés.
  const titulo = Object.values(d.name)[0], rasgo = Object.keys(R).filter(k => R[k].en && titulo.startsWith(`${R[k].en} `)).sort((a, b) => R[b].en.length - R[a].en.length)[0];
  const titulares = unidades.slice(0, titulo.slice(rasgo ? R[rasgo].en.length : 0).includes('/') ? 2 : 1).map(u => u.clave);
  const activos = Object.entries(d.traits).filter(([k, n]) => R[k] && n > 1 && n >= R[k].desde).sort((a, b) => b[1] - a[1]);

  const peso = {};
  for (const u of unidades) for (const o of u.objetos) for (const c of O[o].de) peso[c] = (peso[c] ?? 0) + (u === carga ? 2 : 1); // lo de quien hace el daño, primero

  const comparte = k => C[k].rasgos.filter(r => activos.some(([x]) => x === r)).length;
  const baratos = Object.keys(C).filter(k => C[k].costo < 3 && !bloqueado(k)), rol = C[carga.clave].rol;
  const primero = (...criterios) => (a, b) => { for (const f of criterios) { const x = f(b) - f(a); if (x) return x; } return 0; };
  const pega = k => !tanque(k) && (C[k].rol[0] === 'H' || rol[0] === 'H' || C[k].rol.slice(0, 2) === rol.slice(0, 2)); // AD o AP; los H usan los dos
  const numeros = [...unidades].sort((a, b) => a.costo - b.costo).map(u => NUMERO[corta(u.clave)]);
  return {
    id: d.id, titulo, nombre: rasgo ? `${titulares.map(k => C[k].nombre).join(' y ')} con ${R[rasgo].nombre}` : titulo,
    tier: d.integratedTier?.tier ?? null, puesto: d.integratedTier?.rank ?? Infinity, top4: d.stat.label.top4Rate, nivel, titulares, unidades, busca, carga: carga.clave,
    rasgos: activos.map(([k, n]) => [k, n]),
    pide: Object.keys(peso).sort((a, b) => peso[b] - peso[a]).slice(0, 4),
    temprano: baratos.filter(k => esta(k) || comparte(k)).sort(primero(esta, comparte, k => -C[k].costo)).slice(0, 6),
    mientras: carga.costo > 2 || bloqueado(carga.clave) ? baratos.filter(pega).sort(primero(esta, comparte, k => C[k].rol === rol)).slice(0, 3) : [],
    desbloqueos: unidades.filter(u => bloqueado(u.clave)).map(u => [u.clave, DESBLOQUEO[corta(u.clave)]]),
    // Los «Tour Prismático» son misiones: solo rinden si completas lo que piden.
    aumentos: cat.aumentos.filter(a => a.rasgos.length ? a.rasgos.includes(rasgo) : titulares.some(k => a.campeones.includes(k))).map(a => a.nombre).filter(n => !n.startsWith('Tour Prismático')),
    codigo: deMano && numeros.every(Boolean) ? `02${Array.from({ length: 10 }, (_, i) => (numeros[i] ?? 0).toString(16).padStart(3, '0')).join('')}${cat.set}` : null,
  };
}

// Qué hacer en cada ronda: la acción, si gasta o guarda oro, y cuánto te tiene que quedar (`oro`).
// Niveles y oro: guías de BunnyMuffins, MetaBot y TFT Ninja para el set 19. Quien termina entre los 4 primeros suele ser nivel 4 en 2-1, 5 en 2-5, 6 en 3-2, 7 en 4-1 y 8 en 4-5.
export function rondas(c, nombre) {
  const temprana = c.desbloqueos.find(([k]) => corta(k) === 'Seraphine')?.[0], siguen = c.unidades.filter(u => u.estrellas === 3 && u.costo === 2).map(u => u.clave);
  const cerrados = c.desbloqueos.filter(([k]) => k !== temprana && c.busca.includes(k)); // no salen en la tienda hasta cumplir lo que piden
  // Piden un nivel que todavía no tienes, o tener en la mesa a alguien que todavía no sale: Wukong, a Xayah.
  const luego = ([, como]) => como.match(/nivel (\d+)/)?.[1] >= c.nivel || c.unidades.some(u => u.costo > 2 && palabra(nombre(u.clave)).test(como));
  const primero = 'el que dé oro u objetos. Es temprano para casarte con un rasgo.', tercero = 'el que te haga más fuerte ahora mismo. Para ganar oro ya es tarde.';
  const segundo = c.aumentos.length ? `el que dé objetos, o ${c.aumentos.length > 1 ? 'alguno de estos: ' : ''}${c.aumentos.join(', ')}.` : 'el que dé objetos. Si vienes perdiendo mucha vida, uno que te haga más fuerte ya.';
  const gasta = (ronda, accion, texto, mas) => ({ ronda, tono: 'gasta', accion, texto, ...mas }), guarda = (ronda, accion, texto, mas) => ({ ronda, tono: 'guarda', accion, oro: 50, texto, ...mas });
  const lento = 'Así cada ronda, hasta tenerlos en 3 estrellas.', juntar = 'Compra solo a los de tu composición. Nivel 7 en 3-5 si después te quedan', busca = { caras: c.busca };
  const medio = {
    5: [
      gasta('3-1', 'Rolea hasta quedar en 30', 'Busca a estos en 2 estrellas.', { oro: 30, ...busca }),
      guarda('Desde 3-2', 'Guarda 50 y rolea el resto', `${lento} El nivel 5 llega solo.`, { aumento: segundo }),
      gasta('4-2', 'Sube a nivel 6', `Cuando ya estén en 3 estrellas; antes no.${siguen.length ? ' Ahí haz lo mismo con estos.' : ''}`, { caras: siguen, aumento: tercero }),
    ],
    6: [
      gasta('3-2', 'Sube a nivel 6 y rolea', 'Busca a estos en 2 estrellas.', { ...busca, aumento: segundo }),
      guarda('Desde 3-3', 'Guarda 50 y rolea el resto', `${lento} Después, nivel 7 cerca de 4-5 y nivel 8 cerca de 5-2.`),
      { ronda: '4-2', accion: 'Elige el tercer aumento', texto: 'El que te haga más fuerte ahora mismo. Para ganar oro ya es tarde.' },
    ],
    7: [
      gasta('3-2', 'Sube a nivel 6', '', { aumento: segundo }),
      guarda('3-3 a 3-7', 'Guarda hasta 50', `${juntar} 40.`),
      gasta('4-1', 'Sube a nivel 7 y rolea', 'Busca a estos en 2 estrellas.', busca),
      guarda('Desde 4-2', 'Guarda 50 y rolea el resto', `${lento} Después, nivel 8.`, { aumento: tercero }),
    ],
    8: [
      gasta('3-2', 'Sube a nivel 6', '', { aumento: segundo }),
      guarda('3-3 a 4-1', 'Guarda hasta 50', `${juntar} 30; si no, en 4-1.`),
      gasta('4-2 a 4-5', 'Sube a nivel 8 y rolea', 'Es el gran gasto de la partida. Busca a estos en 2 estrellas.', { oro: 20, ...busca, aumento: tercero }),
      gasta('5-2 a 5-5', 'Sube a nivel 9', 'Cuando vuelvas a juntar 50.'),
    ],
    9: [
      gasta('3-2', 'Sube a nivel 6', '', { aumento: segundo }),
      guarda('3-3 a 4-1', 'Guarda hasta 50', `${juntar} 30; si no, en 4-1.`),
      gasta('4-2 a 4-5', 'Sube a nivel 8', 'Rolea solo lo justo para dejar de perder.', { aumento: tercero }),
      gasta('5-2 a 5-5', 'Sube a nivel 9 y rolea', 'Aquí salen los de 5 de oro. Busca a estos.', busca),
    ],
  }[c.nivel];
  const tirada = medio.findIndex(r => r.caras === c.busca);
  const abre = (ronda, pasos) => pasos.length ? [{ ronda, accion: 'Desbloquea', texto: 'Solo entonces sale en la tienda, a la derecha. Guarda una copia: sin ella, aparece cada vez menos.', pasos }] : [];
  medio.splice(tirada, 1, ...abre(`Antes de ${medio[tirada].ronda.split(' ')[0]}`, cerrados.filter(x => !luego(x))), medio[tirada], ...abre('Luego', cerrados.filter(luego)));
  return [
    gasta('1-2 a 1-4', 'Compra parejas', 'Y a cualquiera de estos. No subas de nivel ni rolees todavía.', { caras: c.temprano }),
    c.nivel === 5
      ? guarda('2-1 a 2-7', 'Guarda hasta 50', 'No compres experiencia: en nivel 4 salen más campeones de 1 de oro. Compra cada copia de estos.', { ...busca, aumento: primero })
      : gasta('2-1', 'Sube a nivel 4', 'Es una sola compra de experiencia. Sin un cuarto campeón que poner, espera a 2-3.', { aumento: primero }),
    temprana && gasta('Antes de 2-4', 'Rolea 4 veces', 'Son 8 de oro: así desbloqueas a Seraphine.', { caras: [temprana] }),
    { ronda: '2-4', accion: 'Saca del carrusel', texto: 'En este orden. Igual en 3-4, 4-4 y 5-4.', piezas: c.pide },
    c.nivel > 5 && gasta('2-5', 'Sube a nivel 5', 'Solo si después te quedan 10 de oro. Si no, guarda.', { oro: 10 }),
    { ronda: '2-7', accion: 'Arma objetos', texto: `Con 3 o 4 componentes en la banca, sin esperar el perfecto. ${c.mientras.length ? `Hasta que salga ${nombre(c.carga)}, los lleva uno de estos.` : `Los de daño, para ${nombre(c.carga)}.`}`, caras: c.mientras },
    ...medio,
    gasta('Bajo 40 de vida', 'Gasta todo', 'Sube o rolea hasta que tu mesa gane. El oro no sirve si quedas fuera.', { oro: 0 }),
  ].filter(Boolean);
}

// ---------- Notas de parche ----------

const CAMBIA = /→|&gt;&gt;&gt;|>>>/;
const MENOS_ES_MEJOR = /(^|: )(Man[aá]( básico| total[^:]*)?|[^:]*(necesari|mínima para|enalización)[^:]*): /; // en TFT el maná es lo que falta para lanzar la habilidad

// Las notas son listas dentro de listas: el nombre y, debajo, lo que cambió. Devuelve cada línea con los títulos que tiene encima.
function lineas(html) {
  const pila = [{ texto: '', hijos: [] }];
  for (const [t, etiqueta] of html.matchAll(/<(\/?(?:ul|li))\b[^>]*>|<[^>]+>|[^<]+/g)) {
    if (etiqueta === 'li') { const n = { texto: '', hijos: [] }; pila.at(-1).hijos.push(n); pila.push(n); }
    else if (etiqueta === '/li') { if (pila.length > 1) pila.pop(); }
    else if (!etiqueta && t[0] !== '<') pila.at(-1).texto += t;
  }
  const es = n => !n.hijos.length || CAMBIA.test(n.texto);
  // `de` es la posición del título al que pertenece la línea: el primero que tiene cambios justo debajo. Los de más arriba son categorías.
  const bajar = (nodos, encima, de) => {
    const suyo = de ?? (nodos.some(es) ? encima.length - 1 : null);
    return nodos.flatMap(n => { const texto = limpio(n.texto); return [...es(n) ? [{ encima, de: suyo, texto }] : [], ...bajar(n.hijos, es(n) ? encima : [...encima, texto.replace(/:$/, '')], suyo)]; });
  };
  return bajar(pila[0].hijos, [], null);
}

// `nombres` son los campeones, rasgos y objetos del set. Lo demás que se muestra son los aumentos; los arreglos de errores quedan fuera.
export function leerNotas(html, nombres, ajuste = false) {
  const conocido = new Map(nombres.map(n => [n.replace(/ y Willump$/, ''), n])), cambios = new Map(), sinNota = t => t.replace(/ \(.*\)$/, ''); // Riot escribe «Nunu» a secas y «Akali (K/DA)»
  for (const [, seccion, cuerpo] of html.matchAll(/<section data-testid="CharacterChanges" id="([^"]+)"([\s\S]*?)<\/section>/g)) {
    if ((seccion === 'MID-PATCH UPDATES') !== ajuste || (!ajuste && !/^(LARGE CHANGES|SMALL CHANGES|AUGMENTS|ITEMS|ARTIFACTS)$/.test(seccion))) continue;
    const motivos = [...cuerpo.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => limpio(m[1]).match(/^([^:]{2,60}): (.+)/)).filter(Boolean);
    for (const { encima, de, texto } of lineas(cuerpo)) {
      // Los de costo 4 y 5 en 3 estrellas casi no se ven: harían parecer que el campeón cambió para todos.
      if (encima.some(t => /costo de 3 estrellas/i.test(t))) continue;
      const i = encima.findLastIndex(t => conocido.has(sinNota(t))); // a veces un objeto queda metido dentro de otro
      const suelto = i < 0 && !encima.length && CAMBIA.test(texto) && [...conocido.keys()].find(n => palabra(n).test(texto.split(/→|>>>/)[0]));
      const propio = i >= 0 ? sinNota(encima[i]) : suelto || (seccion === 'AUGMENTS' && encima[de]);
      if (!propio || texto === propio) continue;
      if (!cambios.has(propio)) cambios.set(propio, { nombre: conocido.get(propio) ?? propio, porque: motivos.find(([, quienes]) => palabra(propio).test(quienes))?.[2] ?? '', lineas: [] });
      cambios.get(propio).lineas.push([...encima.slice((i < 0 ? de ?? -1 : i) + 1), texto.replace(/ ?(→|>>>) ?/, ' ⇒ ')].join(': '));
    }
  }
  return [...cambios.values()].map(c => ({ ...c, sentido: sentido(c.lineas.map(l => MENOS_ES_MEJOR.test(l) ? `Costo: ${l.split(': ').at(-1)}` : l)) }));
}
