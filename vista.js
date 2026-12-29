// Arma lo que muestra cada pantalla: junta los datos de internet con lo que pasa en la partida.
import * as D from './datos.js';
import * as T from './tft.js';
import * as M from './motor.js';

const GRIETA = 11, ABISMO = 12, BOTAS = 1001; // los números que usa Riot para los mapas y las botas básicas
const LINEAS = Object.keys(M.LINEAS);
const aviso = texto => ({ tipo: 'aviso', texto });
const SIN_MODO = aviso('Este modo no tiene recomendaciones. Funciona en la Grieta del Invocador y en ARAM.');

const campeon = (cat, clave) => {
  const c = cat.porClave.get(clave);
  return c ? { clave, nombre: c.nombre, img: `${D.DD}/cdn/${cat.version}/img/champion/${c.id}.png` } : null;
};
const objeto = (cat, o) => ({ id: o.id, nombre: o.nombre, oro: o.oro, img: `${D.DD}/cdn/${cat.version}/img/item/${o.id}.png` });
const agrupar = (cat, ids = []) => [...new Set(ids)].map(id => cat.objetos.get(id)).filter(Boolean).map(o => ({ ...objeto(cat, o), veces: ids.filter(id => id === o.id).length }));

// Si el parche vigente tocó a un campeón, cómo quedó y por qué.
async function cambio(cat, clave) {
  const p = D.parche(cat.version), n = await D.notas(p).catch(() => null); // las notas pueden salir después que el parche
  const c = n?.campeones.find(c => cat.porNombre.get(c.nombre)?.clave === clave);
  return c ? { parche: p, sentido: c.sentido, porque: c.porque, detalles: c.detalles } : null;
}

// Cómo va la partida: tu duelo, quién va más fuerte en cada equipo y la diferencia entre los dos.
function marcha(cat, p, { yo, rival, aliados, rivales, minuto }, memoria) {
  const oro = js => js.reduce((s, j) => s + M.valor(j, cat.objetos), 0), kda = j => `${j.k}/${j.d}/${j.a}`;
  const primero = js => js.filter(j => j.ventaja >= 1.1).sort((a, b) => b.ventaja - a.ventaja).map(j => ({ nombre: j.nombre, kda: kda(j), tu: j.clave === yo.clave }))[0] ?? null;
  const r = rivales.find(j => j.clave === rival);
  let duelo = null;
  if (r) {
    const antes = memoria.historia.findLast(x => minuto - x.minuto >= 5);
    duelo = {
      rival: campeon(cat, rival), yo: campeon(cat, yo.clave), ...p.duelo, mato: yo.mataron?.[rival] ?? 0,
      // La mitad es ir a la par. Se exagera la diferencia: una de 20 % ya se nota mucho en el juego.
      balanza: Math.max(0.08, Math.min(0.92, 0.5 + (p.duelo.parte - 0.5) * 4)),
      antes: antes && Math.abs(p.duelo.oro - antes.oro) >= 500 ? { oro: antes.oro, hace: Math.round(minuto - antes.minuto) } : null,
      niveles: yo.nivel - r.nivel, filas: [['Oro en objetos', oro([yo]), oro([r])], ['Nivel', yo.nivel, r.nivel], ['Súbditos', yo.cs, r.cs], ['Bajas, muertes y asistencias', kda(yo), kda(r)]],
    };
  }
  return { duelo, tuyo: primero([...p.aliados, { ...yo, ventaja: p.miVentaja }]), suyo: primero(p.rivales), equipo: oro([...aliados, yo]) - oro(rivales) };
}

// Una build completa. Sin partida en curso sale igual, sin lo que depende de los rivales y del oro.
// `memoria` conserva la sugerencia entre una lectura y la siguiente: el objeto puede cambiar con la partida, pero el estilo no se mueve solo.
export async function armar({ clave, linea, rival = null, aliados = [], rivales = [], inventario = [], oro = null, minuto = 0, estilo: elegido = null, receta = null, yo = null }, memoria = {}) {
  const cat = await D.catalogo(), { objetos } = cat, aram = linea === 'aram';
  const [g, propio, suyo, consejos, combos] = await Promise.all([
    aram ? D.guiaAram(clave) : D.guia(clave, linea, rival), cambio(cat, clave), rival && cambio(cat, rival), rival ? D.consejosContra(rival).catch(() => []) : [], D.combos(clave).catch(() => []),
  ]);
  const p = M.leerPartida(aliados, rivales, objetos, { yo, rival, antes: memoria }), estilos = M.ordenarEstilos(g, p, inventario, objetos);
  // El estilo se elige una vez. Solo se revisa al terminar un objeto, si nada de lo terminado es de ese estilo.
  const hechos = inventario.map(id => objetos.get(id)).filter(o => o?.completo), llave = [clave, ...hechos.map(o => o.id)].join();
  if (memoria.llave !== llave) {
    // Si la app se abre a mitad de partida, parte del estilo habitual y no de las piezas sueltas que lleves.
    const sigue = memoria.clave === clave, previo = estilos.find(e => e.id === (sigue ? memoria.sugerido : M.ordenarEstilos(g, p, [], objetos)[0]?.id));
    const sirve = previo && (!hechos.length || hechos.some(o => o.clase === previo.clase)), nuevo = sirve ? previo : estilos[0];
    Object.assign(memoria, { llave, clave, sugerido: nuevo?.id, cambioDe: sigue && previo && nuevo !== previo ? previo.nombre : null });
  }
  Object.assign(memoria, { amenaza: p.amenaza?.clave, duelo: p.duelo?.estado });
  // Una marca cada medio minuto: sirve para decir si tu duelo mejora y cuánto oro ganas por minuto.
  if (yo) {
    if (!memoria.historia || minuto < memoria.historia.at(-1).minuto) memoria.historia = [];
    const h = memoria.historia;
    if (!h.length || minuto - h.at(-1).minuto >= 0.5) h.push({ minuto, oro: p.duelo?.oro ?? 0, total: M.valor(yo, objetos) + oro });
  }
  const estilo = estilos.find(e => e.id === elegido) ?? estilos.find(e => e.id === memoria.sugerido) ?? null;
  const c = M.camino(g, estilo, p, inventario, objetos, { espacios: linea === 'support' ? 5 : 6, fijos: memoria.fijos, receta: receta?.ids });
  const sigue = c.sigue[0], inicio = agrupar(cat, g.inicio[0]?.ids);
  memoria.fijos = c.sigue.filter(o => o === sigue || o.botas).map(o => o.id);
  // Si la sugerencia cambió sin que compraras ni tocaras otro estilo, fue por la partida: se dice qué reemplaza.
  const bolsa = [elegido, receta?.ids, ...inventario].join();
  if (memoria.bolsa !== bolsa) memoria.reemplaza = null;
  else if (sigue && memoria.sigue && memoria.sigue.id !== sigue.id) memoria.reemplaza = memoria.sigue.nombre;
  Object.assign(memoria, { bolsa, sigue: sigue && { id: sigue.id, nombre: sigue.nombre } });

  let compra = null;
  if (sigue && oro !== null) {
    // Las botas básicas conviene llevarlas temprano, antes de juntar para algo grande.
    const descalzo = minuto >= 4 && g.botas.length && !inventario.some(id => id === BOTAS || objetos.get(id)?.botas);
    const x = M.comprar(c.sigue.map(o => o.id), inventario, oro, objetos, descalzo ? [BOTAS] : []);
    const empieza = minuto < 1.5 && !inventario.some(id => objetos.get(id)?.oro >= 300);
    const ritmo = yo && M.oroPorMinuto(memoria.historia);
    compra = { falta: x.falta, minutos: x.falta && ritmo ? Math.ceil(x.falta / ritmo) : null, avance: 1 - x.falta / sigue.oro, empieza, ahora: empieza ? inicio : x.ahora.map(o => ({ ...objeto(cat, o), costo: o.costo })) };
  }

  const orden = M.ordenCompleto(g.niveles[0]?.ids ?? [], g.orden[0]?.ids), combo = M.elegirCombos(combos);
  const claseDe = o => Object.values(M.ESTILOS).find(e => e.clase === o.clase)?.nombre.toLowerCase() ?? null;
  // Que ya tengas piezas de otro objeto no es algo que pida la partida.
  const pide = c.contraste?.porques.find(t => t !== M.TUS_PIEZAS);
  const igual = b => String(b.ids) === String(receta?.ids);
  const deOtros = rival && g.delRival ? M.buildsDeOtros(g.delRival, hechos.map(o => o.base ?? o.id)) : null;
  const vs = g.contra[rival], frente = Object.entries(g.contra).map(([k, x]) => ({ ...campeon(cat, +k), gana: M.suavizar(x.win, x.play, 0.5, 200), jugadas: x.play })).filter(x => x.clave && x.jugadas >= 200).sort((a, b) => a.gana - b.gana);
  const corta = g.duracion[0]?.gana, larga = g.duracion.at(-1)?.gana;
  return {
    ...campeon(cat, clave), linea, lineaNombre: aram ? 'ARAM' : M.LINEAS[linea].nombre, gana: g.gana, jugadas: g.jugadas, cambio: propio,
    estilos: estilos.map(e => ({ id: e.id, nombre: e.nombre, gana: g.deducidos ? null : e.gana, cuota: e.cuota, conLoTuyo: e.conLoTuyo, raro: e.raro, activo: e === estilo && !receta, sugerido: e.id === memoria.sugerido, cambioDe: e.id === memoria.sugerido ? memoria.cambioDe : null, porque: e.porques[0] ?? null })),
    proximo: sigue ? { ...objeto(cat, sigue), cuota: sigue.cuota, porques: sigue.porques, compra, deOtro: estilo && !receta && sigue.clase !== estilo.clase ? claseDe(sigue) : null, reemplaza: memoria.reemplaza ?? null } : null,
    // Un objeto de otro estilo que ya empezaste a pagar: se ofrece, no se impone.
    empezado: c.empezado && oro !== null ? { ...objeto(cat, c.empezado), deOtro: claseDe(c.empezado), falta: Math.max(0, c.empezado.oro - c.empezado.pagado - oro) } : null,
    receta: receta ? { contraste: pide ? { nombre: c.contraste.nombre, porque: pide } : null } : null,
    plan: [...c.hechos.map(o => ({ ...objeto(cat, o), hecho: true })), ...c.sigue.map(o => ({ ...objeto(cat, o), porque: o !== sigue && o.porques.find(t => t !== M.TUS_PIEZAS) || null }))],
    // La que se está siguiendo va siempre primera, aunque ya no esté entre las que mejor calzan.
    builds: deOtros ? { rival: campeon(cat, rival).nombre, lista: (receta ? [receta, ...deOtros.filter(b => !igual(b))].slice(0, 3) : deOtros).map(b => ({
      ids: b.ids, play: b.play, win: b.win, sigues: igual(b), contra: b.contra ?? campeon(cat, rival).nombre, objetos: b.ids.map(id => cat.objetos.get(id)).filter(Boolean).map(o => ({ ...objeto(cat, o), tienes: hechos.some(x => (x.base ?? x.id) === o.id) })),
    })) } : null,
    otras: c.alternativas.map(o => ({ ...objeto(cat, o), cuota: o.cuota, porque: o.porques[0] ?? null, estilo: estilos.find(e => e !== estilo && e.clase === o.clase)?.nombre.toLowerCase() ?? null })),
    inicio, hechizos: (g.hechizos[0]?.ids ?? []).map(id => cat.hechizos.get(id)).filter(Boolean),
    runas: (g.runas[0]?.ids ?? []).map(id => cat.runas.get(id)).filter(Boolean),
    habilidades: g.orden[0] || combo.corto || combo.completo ? { prioridad: g.orden[0]?.ids ?? null, orden, combo } : null,
    // En partida, solo lo que sirve en este momento: el combo con la R aparece cuando ya la tienes.
    sube: yo ? { ...M.subir(orden, clave, yo.nivel, yo.puntos), combo: ((yo.puntos ? yo.puntos.R > 0 : yo.nivel >= 6) ? combo.completo ?? combo.corto : combo.corto)?.pasos ?? null } : null,
    equipo: rivales.length ? { mag: p.mag, amenaza: p.amenaza && { ...campeon(cat, p.amenaza.clave), porque: p.amenaza.porque }, rivales: p.rivales.map(r => ({
      ...campeon(cat, r.clave), peso: r.peso, magico: r.magico, nivel: r.nivel, kda: `${r.k}/${r.d}/${r.a}`, va: r.ventaja >= 1.2 ? 'muy fuerte' : r.ventaja >= 1.1 ? 'fuerte' : r.ventaja <= 0.85 ? 'atrasado' : null,
      objetos: r.objetos.map(id => objetos.get(id)).filter(o => o?.completo).map(o => objeto(cat, o)),
    })) } : null,
    marcha: yo && rivales.length ? marcha(cat, p, { yo, rival, aliados, rivales, minuto }, memoria) : null,
    rival: rival ? { ...campeon(cat, rival), gana: vs ? M.suavizar(vs.win, vs.play, 0.5, 200) : null, jugadas: vs?.play ?? 0, ventaja: cat.porNombre.get(g.ventaja)?.nombre ?? null, consejos: consejos.slice(0, 2), cambio: suyo } : null,
    contras: { cuesta: frente.filter(x => x.gana < 0.5).slice(0, 5), facil: frente.filter(x => x.gana > 0.5).slice(-5).reverse() },
    ritmo: corta && Math.abs(corta - larga) >= 0.02 ? { mejor: corta > larga ? 'corta' : 'larga', corta, larga, desde: g.duracion.at(-1).desde, hasta: g.duracion[1].desde } : null,
  };
}

// ---------- En partida ----------

// mia: lo que eligió quien juega, { clave, estilo } o { clave, receta }. Vale solo para ese campeón.
const elegido = (mia, clave) => mia?.clave === clave ? { estilo: mia.estilo ?? null, receta: mia.receta ?? null } : {};

export async function enPartida(d, { mia, memoria } = {}) {
  const { mapNumber, gameTime } = d.gameData, aram = mapNumber === ABISMO;
  if (mapNumber !== GRIETA && !aram) return SIN_MODO;
  const cat = await D.catalogo();
  const claveDe = p => cat.porId.get(p.rawChampionName.split('_').pop().toLowerCase())?.clave;
  const yo = d.allPlayers.find(p => p.riotId === d.activePlayer?.riotId), clave = yo && claveDe(yo);
  if (!clave) return aviso('Estás mirando una partida. La build aparece cuando la juegas tú.');
  const jugador = async p => ({
    clave: claveDe(p), nombre: p.championName, ficha: await D.ficha(claveDe(p)).catch(() => null),
    objetos: p.items.flatMap(i => Array(i.count).fill(i.itemID)), nivel: p.level, k: p.scores.kills, d: p.scores.deaths, a: p.scores.assists, cs: p.scores.creepScore ?? 0,
  });
  const otros = d.allPlayers.filter(p => p !== yo && claveDe(p)), enfrente = otros.filter(p => p.team !== yo.team);
  const [aliados, rivales, mio] = await Promise.all([Promise.all(otros.filter(p => p.team === yo.team).map(jugador)), Promise.all(enfrente.map(jugador)), jugador(yo)]);
  const deLinea = !aram && yo.position && enfrente.find(p => p.position === yo.position);
  const oro = Math.floor(d.activePlayer.currentGold);
  const hab = d.activePlayer.abilities, puntos = hab ? Object.fromEntries([...'QWER'].map(k => [k, hab[k]?.abilityLevel ?? 0])) : null;
  // Quién te mató y cuántas veces. Los avisos del juego traen nombres de personas: aquí se cambian por campeones.
  const es = (p, nombre) => [p.riotIdGameName, p.riotId, p.summonerName].includes(nombre), mataron = {};
  for (const e of d.events?.Events ?? []) {
    const quien = e.EventName === 'ChampionKill' && es(yo, e.VictimName) && enfrente.find(p => es(p, e.KillerName));
    if (quien) mataron[claveDe(quien)] = (mataron[claveDe(quien)] ?? 0) + 1;
  }
  return {
    tipo: 'partida', oro,
    ...await armar({
      clave, linea: aram ? 'aram' : M.lineaDe('vivo', yo.position) ?? await D.lineaDeCampeon(clave), rival: deLinea ? claveDe(deLinea) : null,
      aliados, rivales, yo: { ...mio, oro, mataron, puntos }, inventario: mio.objetos, oro, minuto: gameTime / 60, ...elegido(mia, clave),
    }, memoria),
  };
}

// ---------- Selección de campeones ----------

// s: la sesión del cliente. mios: Map de campeón a puntos de maestría.
export async function enSeleccion(s, { mios = new Map(), mia, linea: habitual = 'mid' } = {}) {
  if (s.mapa !== GRIETA && s.mapa !== ABISMO) return SIN_MODO;
  const cat = await D.catalogo(), yo = s.myTeam.find(j => j.cellId === s.localPlayerCellId);
  const tiene = j => j.championId || j.championPickIntent || 0;
  const clave = yo && cat.porClave.has(tiene(yo)) ? tiene(yo) : null;
  if (s.mapa === ABISMO) return { tipo: 'seleccion', lineaNombre: 'ARAM', picks: null, build: clave && await armar({ clave, linea: 'aram', ...elegido(mia, clave) }) };

  const linea = M.lineaDe('lcu', yo?.assignedPosition) ?? (clave ? await D.lineaDeCampeon(clave) : habitual);
  const claves = js => js.filter(j => j !== yo).map(tiene).filter(k => cat.porClave.has(k));
  const aliados = claves(s.myTeam), rivales = claves(s.theirTeam ?? []), meta = await D.meta();
  const lugar = M.repartir(rivales, k => Object.fromEntries(LINEAS.map(l => [l, meta[l].find(c => c.clave === k)?.enLinea ?? 0])));
  const rival = lugar[linea] ?? null;
  const conFicha = async k => ({ clave: k, nombre: cat.porClave.get(k).nombre, ficha: await D.ficha(k).catch(() => null), objetos: [], nivel: 1, k: 0, d: 0, a: 0 });
  const [nuestros, suyos] = await Promise.all([Promise.all(aliados.map(conFicha)), Promise.all(rivales.map(conFicha))]);

  const hechas = (s.actions ?? []).flat().filter(a => a.completed); // los bloqueos salen aquí: s.bans viene vacío
  const bloqueado = hechas.some(a => a.actorCellId === s.localPlayerCellId && a.type === 'pick');
  let picks = null;
  if (!bloqueado) {
    const posibles = meta[linea].filter(c => !s.disponibles || s.disponibles.includes(c.clave));
    const fichas = Object.fromEntries(await Promise.all(posibles.filter(c => c.puesto <= 25 || mios.get(c.clave) >= M.LO_JUEGAS).map(async c => [c.clave, await D.ficha(c.clave).catch(() => null)])));
    const orden = M.elegir(posibles, {
      fuera: new Set([...hechas.filter(a => a.type === 'ban').map(a => a.championId), ...aliados, ...rivales]), mios, aliados: nuestros, fichas,
      rival: rival && cat.porClave.get(rival).nombre, contra: rival && await D.contraDe(rival, linea).catch(() => null),
    });
    const fila = c => ({ ...campeon(cat, c.clave), gana: c.ganaVs ?? c.win / c.play, contra: c.ganaVs !== null, puesto: c.puesto, porque: c.porques[0] ?? null });
    picks = { tuyos: orden.filter(c => c.loJuegas).slice(0, 3).map(fila), mejores: orden.filter(c => !c.loJuegas).slice(0, 3).map(fila) };
  }
  return {
    tipo: 'seleccion', linea, lineaNombre: M.LINEAS[linea].nombre, rival: rival && campeon(cat, rival), picks,
    build: clave && await armar({ clave, linea, rival, aliados: nuestros, rivales: suyos, ...elegido(mia, clave) }),
  };
}

// ---------- Meta ----------

export async function metaDe(linea, mios = new Map()) {
  const [cat, meta, pros] = await Promise.all([D.catalogo(), D.meta(), D.prosPorLinea().catch(() => null)]);
  const fila = c => ({ ...campeon(cat, c.clave), puesto: c.puesto, sube: c.antes ? c.antes - c.puesto : null, gana: c.win / c.play, elige: c.elige, banea: c.banea });
  const lista = meta[linea];
  return {
    linea, mejores: lista.slice(0, 8).map(fila), tuyos: lista.filter(c => mios.get(c.clave) >= M.LO_JUEGAS).slice(0, 4).map(fila), todos: lista.map(c => campeon(cat, c.clave)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    torneos: pros?.[linea].map(c => ({ ...campeon(cat, c.clave), jugadas: c.play, gana: c.win / c.play })) ?? null,
  };
}

// Las últimas partidas oficiales de un campeón y con qué objetos terminaron.
export async function pros(clave) {
  const cat = await D.catalogo();
  return (await D.pros(clave)).map(p => ({
    jugador: p.jugador, equipo: p.equipo, torneo: p.torneo, fecha: p.fecha.slice(0, 10), gano: p.gano,
    objetos: p.objetos.map(id => cat.objetos.get(id)).filter(o => o?.completo || o?.botas).map(o => objeto(cat, o)),
  })).filter(p => p.objetos.length >= 2); // las que terminaron antes de armar algo no enseñan nada
}

// ---------- Parche ----------

const numero = p => { const [a, b] = p.split('.'); return a * 100 + +b; };

// Lo que cambió desde la última partida: el parche vigente y, si pasó más tiempo, hasta dos anteriores.
export async function parche(mios = new Map(), desde = null) {
  const cat = await D.catalogo(), vigente = D.parche(cat.version), lista = [];
  const juego = c => mios.get(cat.porNombre.get(c.nombre)?.clave) >= M.LO_JUEGAS;
  for (let p = vigente, i = 0; i < 4 && lista.length < 3 && (!lista.length || numero(p) > numero(desde ?? vigente)); p = D.anterior(p), i++) {
    const n = await D.notas(p).catch(() => null);
    if (!n) continue; // Riot todavía no lo publica
    const fila = c => ({ ...campeon(cat, cat.porNombre.get(c.nombre)?.clave), nombre: c.nombre, sentido: c.sentido, porque: c.porque, detalles: c.detalles });
    const porNombre = new Map([...cat.objetos.values()].reverse().map(o => [o.nombre, o])); // si se repite, gana el de la Grieta
    lista.push({
      parche: p, url: n.url, tuyos: n.campeones.filter(juego).map(fila), otros: n.campeones.filter(c => !juego(c)).map(fila),
      objetos: n.objetos.map(o => ({ ...fila(o), ...(porNombre.has(o.nombre) ? objeto(cat, porNombre.get(o.nombre)) : {}) })),
    });
  }
  if (!lista.length) throw new Error('No se pudieron leer las notas del parche');
  return { vigente, desde, falta: lista[0].parche !== vigente, lista };
}

// ---------- Teamfight Tactics ----------

export async function tft() {
  const { composiciones, parche, cat, v, notas } = await D.tft(), { campeones: C, rasgos: R, objetos: O } = cat;
  const foto = (que, k) => `${D.DD}/cdn/${v}/img/tft-${que}/${k}.png`, pieza = k => ({ nombre: O[k].nombre, img: foto('item', k) });

  // Las notas nombran las cosas; aquí se les pone la imagen y se junta lo del parche con lo de su ajuste.
  const imagenes = new Map([['item', O], ['trait', R], ['champion', C]].flatMap(([que, x]) => Object.entries(x).map(([k, { nombre }]) => [nombre, { que, img: foto(que, k) }])));
  const cambios = new Map((notas?.cambios ?? []).map(({ nombre, sentido, porque, lineas }) => [nombre, { nombre, sentido, porque, detalles: [{ titulo: '', lineas }], ...imagenes.get(nombre) }]));
  for (const { nombre, sentido, lineas } of notas?.ajuste ?? []) {
    const antes = cambios.get(nombre), titulo = `Ajuste ${parche}${notas.traducido ? '' : ', en inglés'}`;
    cambios.set(nombre, { ...antes ?? { nombre, porque: '', detalles: [], ...imagenes.get(nombre) }, sentido: !antes || antes.sentido === sentido ? sentido : 'cambia', detalles: [{ titulo, lineas }, ...antes?.detalles ?? []] });
  }

  const lista = composiciones.map(d => T.composicion(d, cat)).sort((a, b) => a.puesto - b.puesto).map(c => {
    const cerrados = c.desbloqueos.map(([k]) => k), cara = k => ({ nombre: C[k].nombre, img: foto('champion', k), cerrado: cerrados.includes(k) });
    const paso = ([k, como]) => ({ ...cara(k), como }), conObjetos = c.unidades.filter(u => u.objetos.length);
    return {
      id: c.id, titulo: c.titulo, nombre: c.nombre, tier: c.tier, top4: c.top4, nivel: c.nivel, codigo: c.codigo, cara: cara(c.titulares[0]), pide: c.pide.map(pieza),
      rasgos: c.rasgos.map(([k, n]) => `${n} ${R[k].nombre}`),
      rondas: T.rondas(c, k => C[k].nombre).map(r => ({ ...r, caras: r.caras?.map(cara), piezas: r.piezas?.map(pieza), pasos: r.pasos?.map(paso) })),
      compra: [3, 2, 1].map(estrellas => ({ estrellas, lista: c.unidades.filter(u => u.estrellas === estrellas).map(u => cara(u.clave)) })).filter(g => g.lista.length),
      temprano: c.temprano.filter(k => !c.unidades.some(u => u.clave === k)).map(cara), desbloqueos: c.desbloqueos.map(paso),
      objetos: [...conObjetos].sort((a, b) => (b.clave === c.carga) - (a.clave === c.carga) || b.objetos.length - a.objetos.length).map(u => ({ ...cara(u.clave), objetos: u.objetos.map(o => ({ ...pieza(o), de: O[o].de.map(pieza) })) })),
      carga: C[c.carga].nombre, mientras: c.mientras.map(cara),
      cambios: [...c.unidades.map(u => C[u.clave].nombre), ...c.rasgos.map(([k]) => R[k].nombre)].map(n => cambios.get(n)).filter(Boolean),
    };
  });
  const fuertes = lista.filter(c => ['S', 'A'].includes(c.tier)), enUso = new Set((fuertes.length ? fuertes : lista).flatMap(c => c.cambios.map(x => x.nombre)));
  const ajuste = notas?.ajuste.map(c => c.nombre) ?? [], todos = [...cambios.values()].sort((a, b) => ajuste.includes(b.nombre) - ajuste.includes(a.nombre)); // lo último, primero
  return {
    parche, lista, ajuste,
    cambios: [
      ['En las composiciones que convienen', todos.filter(c => enUso.has(c.nombre))],
      ['Otros campeones y rasgos', todos.filter(c => ['champion', 'trait'].includes(c.que) && !enUso.has(c.nombre))],
      ['Objetos', todos.filter(c => c.que === 'item')], ['Aumentos', todos.filter(c => !c.que)],
    ].filter(([, l]) => l.length),
  };
}
