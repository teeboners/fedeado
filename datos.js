// Todo lo que viene de internet. Cada respuesta queda en disco: si la red falla, se usa la última.
import fs from 'node:fs/promises';
import path from 'node:path';
import { LINEAS, leerObjeto, limpio, porEstilo, sentido } from './motor.js';
import * as T from './tft.js';

export const DD = 'https://ddragon.leagueoflegends.com';
const CD = 'https://raw.communitydragon.org/latest';
const NOTAS = 'https://www.leagueoflegends.com/es-mx/news/game-updates/league-of-legends-patch-';

// ---------- Red y copia en disco ----------

let carpeta = '.cache', enLinea = true;
export const usarCarpeta = c => { carpeta = c; };
const memoria = new Map(); // clave -> { p: la respuesta, hasta: cuándo volver a pedirla, t: de cuándo es }

// Devuelve lo guardado si tiene menos de `horas`; si no, lo pide. Con la red caída, lo guardado vale igual.
export function guardado(clave, horas, pedir) {
  const antes = memoria.get(clave);
  if (antes && Date.now() < antes.hasta) return antes.p;
  const x = { hasta: Infinity }, f = path.join(carpeta, clave.replace(/[^\w.-]+/g, '_') + '.json');
  const vale = t => { x.t = t; x.hasta = t + horas * 36e5; };
  x.p = (async () => {
    let viejo;
    try { viejo = JSON.parse(await fs.readFile(f, 'utf8')); } catch { /* todavía no hay copia, o quedó a medias */ }
    if (viejo && Date.now() < viejo.t + horas * 36e5) { vale(viejo.t); return viejo.v; }
    try {
      const v = await pedir();
      vale(Date.now());
      await fs.mkdir(carpeta, { recursive: true });
      await fs.writeFile(f, JSON.stringify({ t: x.t, v }));
      return v;
    } catch (e) {
      x.t = viejo?.t; x.hasta = Date.now() + 30e3; // se reintenta en medio minuto, no en cada vuelta
      if (viejo) return viejo.v;
      throw e;
    }
  })();
  memoria.set(clave, x);
  return x.p;
}

async function bajar(url, opciones = {}) {
  let r;
  try { r = await fetch(url, { signal: AbortSignal.timeout(20000), ...opciones }); } catch (e) {
    enLinea = false;
    throw new Error(`Sin respuesta de ${new URL(url).host}`, { cause: e });
  }
  enLinea = true;
  if (!r.ok) throw new Error(`${r.status} en ${new URL(url).host}`);
  return r;
}
const json = async (url, o) => (await bajar(url, o)).json();

// ---------- OP.GG ----------

// OP.GG responde en JSON o en un formato compacto: «class A: x,y», una línea en blanco y A(1,"b",[...]).
export function leerOpgg(texto) {
  if (!texto.startsWith('class ')) return JSON.parse(texto);
  const corte = texto.indexOf('\n\n'), s = texto.slice(corte + 2), clases = {};
  for (const [, nombre, campos] of texto.slice(0, corte).matchAll(/^class (\w+): (.*)$/gm)) clases[nombre] = campos.split(',');
  let i = 0;
  const lista = fin => { const r = []; while (s[i] !== fin) { r.push(valor()); if (s[i] === ',') i++; } i++; return r; };
  const valor = () => {
    if (s[i] === '"') { const ini = i++; while (s[i] !== '"') i += s[i] === '\\' ? 2 : 1; return JSON.parse(s.slice(ini, ++i)); }
    if (s[i] === '[') { i++; return lista(']'); }
    const palabra = s.slice(i, i + 80).match(/^[\w.+-]+/)?.[0];
    if (!palabra) throw new Error('OP.GG cambió su formato');
    i += palabra.length;
    if (s[i] !== '(') return JSON.parse(palabra);
    i++;
    const v = lista(')');
    return Object.fromEntries(clases[palabra].map((k, n) => [k, v[n]]));
  };
  return valor();
}

async function opgg(name, args) {
  const r = await json('https://mcp-api.op.gg/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { lang: 'es_MX', ...args } } }),
  });
  if (r.error || r.result.isError) throw new Error(`OP.GG: ${r.error?.message ?? r.result.content?.[0]?.text}`);
  return leerOpgg(r.result.content[0].text);
}

// ---------- Datos fijos del parche ----------

export const version = () => guardado('version', 1, async () => (await json(`${DD}/api/versions.json`))[0]);
// Riot numera los parches por año (26.24) y los archivos por temporada (16.24).
export const parche = v => { const [a, b] = v.split('.'); return `${+a + 10}.${b}`; };
export const anterior = p => { const [a, b] = p.split('.').map(Number); return b > 1 ? `${a}.${b - 1}` : `${a - 1}.24`; };

let catalogoListo;
export async function catalogo() {
  const v = await version();
  if (catalogoListo?.version === v) return catalogoListo;
  const dd = (idioma, que) => json(`${DD}/cdn/${v}/data/${idioma}/${que}.json`).then(x => x.data);
  const c = await guardado(`catalogo-${v}`, 24 * 30, async () => {
    const [objetos, champs, hechizos, objetosEn, champsEn, perks, juego] = await Promise.all([
      dd('es_MX', 'item'), dd('es_MX', 'champion'), dd('es_MX', 'summoner'), dd('en_US', 'item'), dd('en_US', 'champion'),
      json(`${CD}/plugins/rcp-be-lol-game-data/global/es_mx/v1/perks.json`),
      json(`${CD}/game/items.cdtb.bin.json`).catch(() => null), // sin esto se pierden las incompatibilidades, no el resto
    ]);
    const extra = {};
    if (juego) {
      const unicos = new Set(Object.entries(juego).filter(([, x]) => x.__type === 'ItemGroup' && x.mMaxGroupOwnable === 1).map(([k]) => k));
      for (const x of Object.values(juego)) if (x.__type === 'ItemData') extra[x.itemID] = { nivel: x.epicness, grupos: (x.mItemGroups ?? []).filter(g => unicos.has(g)) };
    }
    return {
      objetos: Object.entries(objetos).filter(([, x]) => x.maps[11] || x.maps[12]).map(([id, x]) => leerObjeto(id, x, juego && (extra[id] ?? { grupos: [] }))),
      campeones: Object.values(champs).map(x => ({ clave: +x.key, id: x.id, nombre: x.name, en: champsEn[x.id].name })),
      hechizos: Object.values(hechizos).map(x => [+x.key, { nombre: x.name, img: `${DD}/cdn/${v}/img/spell/${x.id}.png` }]),
      objetosEn: Object.entries(objetosEn).filter(([, x]) => x.maps[11]).map(([id, x]) => [x.name, +id]),
      runas: perks.map(p => [p.id, { nombre: p.name, img: CD + '/plugins/rcp-be-lol-game-data/global/default' + p.iconPath.replace('/lol-game-data/assets', '').toLowerCase(), texto: p.shortDesc?.replace(/<[^>]+>/g, '') ?? '' }]),
    };
  });
  catalogoListo = {
    version: v,
    objetos: new Map(c.objetos.map(o => [o.id, o])),
    porClave: new Map(c.campeones.map(x => [x.clave, x])),
    porId: new Map(c.campeones.map(x => [x.id.toLowerCase(), x])),
    porNombre: new Map(c.campeones.flatMap(x => [[x.nombre, x], [x.en, x]])),
    objetosEn: new Map(c.objetosEn.reverse()), // si un nombre se repite, gana el id más bajo: el de la Grieta
    runas: new Map(c.runas),
    hechizos: new Map(c.hechizos),
  };
  return catalogoListo;
}

// Cómo es un campeón, según Riot: qué daño hace, cuánto aguanta, si se cura.
export const ficha = clave => version().then(v => guardado(`ficha-${v}-${clave}`, 24 * 30, async () => {
  const c = await json(`${CD}/plugins/rcp-be-lol-game-data/global/es_mx/v1/champions/${clave}.json`);
  const etiquetas = Object.values(c.championTagInfo ?? {}), textos = [c.passive, ...c.spells].map(s => s.description ?? '');
  return {
    dano: c.tacticalInfo.damageType, golpe: c.playstyleInfo.damage, aguante: c.playstyleInfo.durability, control: c.playstyleInfo.crowdControl,
    autocura: etiquetas.includes('Autocuración'), ataques: etiquetas.includes('Autoataque') || etiquetas.includes('Hipercarry'),
    cura: textos.filter(t => /\bcura|curaci|restaura[^.]*vida|recupera[^.]*vida|roba[^.]*vida|robo de vida|omnivamp/i.test(t)).length,
    escudos: textos.some(t => /escudo/i.test(t)),
  };
}));

// Consejos de Riot para jugar contra un campeón. Los más nuevos no traen.
export const consejosContra = async clave => {
  const { version: v, porClave } = await catalogo(), { id } = porClave.get(clave);
  return guardado(`consejos-${v}-${clave}`, 24 * 30, async () => (await json(`${DD}/cdn/${v}/data/es_MX/champion/${id}.json`)).data[id].enemytips);
};

// ---------- Comunidad ----------

export const meta = async () => {
  const { porNombre, version: v } = await catalogo();
  return guardado(`meta-${v}`, 6, async () => {
    const campos = '{champion,win,play,pick_rate,ban_rate,role_rate,rank,rank_prev_patch,tier}';
    const r = await opgg('lol_list_lane_meta_champions', { position: 'all', desired_output_fields: Object.keys(LINEAS).map(l => `data.positions.${l}[].${campos}`) });
    return Object.fromEntries(Object.keys(LINEAS).map(l => [l, r.data.positions[l].map(c => ({
      clave: porNombre.get(c.champion)?.clave, nombre: c.champion, win: c.win, play: c.play, elige: c.pick_rate, banea: c.ban_rate,
      enLinea: c.role_rate, puesto: c.rank, antes: c.rank_prev_patch, nivel: c.tier,
    })).filter(c => c.clave).sort((a, b) => a.puesto - b.puesto)]));
  });
};

// La línea donde más se juega un campeón.
export const lineaDeCampeon = async clave => {
  const m = await meta(), cuota = l => m[l].find(c => c.clave === clave)?.enLinea ?? 0;
  return Object.keys(LINEAS).sort((a, b) => cuota(b) - cuota(a))[0];
};

export const frescura = async deTft => {
  if (deTft) return { parche: (await tft()).parche, t: memoria.get('tft').t ?? null, enLinea };
  const v = await version();
  return { parche: parche(v), t: memoria.get(`meta-${v}`)?.t ?? null, enLinea };
};

const cuenta = x => ({ play: x.play, win: x.win });
// OP.GG usa el nombre en inglés, en mayúsculas y con guion bajo: DR_MUNDO, KSANTE, NUNU_WILLUMP.
const nombreOpgg = c => c.en.toUpperCase().replace(/['.]/g, '').split(/[^A-Z]+/).join('_');

const uno = (x, y) => x ? [{ ...y, ...cuenta(x) }] : [];
// Muramaná y parecidos no se compran: se cuentan como el objeto del que salen.
const base = id => catalogoListo.objetos.get(id)?.base ?? id;
const sueltos = l => (l ?? []).map(x => ({ id: base(x.ids[0]), ...cuenta(x) }));

// Lo general de un campeón en una línea, sin mirar al rival: es lo que más partidas reúne.
const analisis = async (clave, linea, modo) => {
  const { porClave, version: v } = await catalogo();
  return guardado(`analisis-${v}-${clave}-${linea}-${modo}`, 12, async () => {
    const f = '{ids[],play,win}';
    const { data: d } = await opgg('lol_get_champion_analysis', { game_mode: modo, position: linea, champion: nombreOpgg(porClave.get(clave)), desired_output_fields: [
      ...['boots', 'starter_items', 'summoner_spells', 'skill_masteries', 'fourth_items[]', 'fifth_items[]', 'last_items[]'].map(k => `data.${k}.${f}`),
      'data.runes.{primary_page_name,primary_rune_ids[],secondary_page_name,secondary_rune_ids[],stat_mod_ids[],play,win}', 'data.skills.{order[],play,win}', 'data.summary.average_stats.{play,win_rate,tier}'] });
    const r = d.runes, media = d.summary.average_stats;
    return {
      gana: media.win_rate, jugadas: media.play, nivel: media.tier,
      inicio: uno(d.starter_items, { ids: d.starter_items?.ids }), hechizos: uno(d.summoner_spells, { ids: d.summoner_spells?.ids }),
      orden: uno(d.skill_masteries, { ids: d.skill_masteries?.ids }), niveles: uno(d.skills, { ids: d.skills?.order }),
      runas: uno(r, { ids: [...(r?.primary_rune_ids ?? []), ...(r?.secondary_rune_ids ?? []), ...(r?.stat_mod_ids ?? [])], ramas: [r?.primary_page_name, r?.secondary_page_name] }),
      botas: sueltos([d.boots].filter(Boolean)), puestos: [d.last_items, d.last_items, d.last_items, d.fourth_items, d.fifth_items].map(sueltos),
    };
  });
};

// Combos de cada campeón, cada uno con su video. Cambian poco: una vez por parche basta.
// El completo de Malphite viene sin las teclas; este es el que coinciden en dar Mobalytics y Tacter.
const COMBOS_PROPIOS = { 54: [{ nombre: 'R + E + Q + A + W', video: null }] };
export const combos = async clave => {
  const { porClave, version: v } = await catalogo();
  return [...await guardado(`combos-${v}-${clave}`, 24 * 14, async () => {
    const { data: d } = await opgg('lol_get_champion_analysis', { game_mode: 'ranked', position: await lineaDeCampeon(clave), champion: nombreOpgg(porClave.get(clave)), desired_output_fields: ['data.skill_combos[].{name,video_url}'] });
    return (d.skill_combos ?? []).map(c => ({ nombre: c.name, video: c.video_url }));
  }), ...COMBOS_PROPIOS[clave] ?? []];
};

// Tu campeón contra uno en particular.
const guiaContra = async (clave, linea, rival) => {
  const { porClave, version: v } = await catalogo(), id = c => nombreOpgg(porClave.get(c));
  return guardado(`guia-${v}-${clave}-${linea}-${rival}`, 12, async () => {
    const { data: d } = await opgg('lol_get_lane_matchup_guide', { position: linea, my_champion: id(clave), opponent_champion: id(rival) });
    const pos = d.summary.positions.find(p => p.name.toLowerCase() === linea);
    return {
      estilos: (pos?.roles ?? []).map(r => ({ nombre: r.name, cuota: r.stats.role_rate, ...cuenta(r.stats) })),
      puestos: d.single_items.map(p => sueltos(p.items)), finales: sueltos(d.last_items), botas: sueltos(d.boots),
      combos: d.combination_items.flatMap(p => p.items.map(x => ({ ids: x.ids.map(base), ...cuenta(x) }))),
      contra: Object.fromEntries(d.counters.map(c => [c.champion_id, cuenta(c)])),
      duracion: d.game_lengths.map(x => ({ desde: x.game_length, gana: x.rate })), ventaja: d.lane_advantage_champion ?? null,
    };
  });
};

// Junta varias guías sumando partidas. La primera (la del rival real) cuenta doble.
export function juntarGuias(guias) {
  const sumar = campo => {
    const m = new Map();
    guias.forEach((g, i) => (campo(g) ?? []).forEach(x => {
      const k = String(x.ids ?? x.id), y = m.get(k) ?? { ...x, play: 0, win: 0 }, peso = i ? 1 : 2;
      y.play += x.play * peso; y.win += x.win * peso; m.set(k, y);
    }));
    return [...m.values()].sort((a, b) => b.play - a.play);
  };
  const puestos = Math.max(...guias.map(g => g.puestos.length));
  return { ...guias[0], puestos: Array.from({ length: puestos }, (_, n) => sumar(g => g.puestos[n])), ...Object.fromEntries(['finales', 'combos', 'botas'].map(k => [k, sumar(g => g[k])])) };
}

// La guía que usa la app: el enfrentamiento real más los tres rivales más comunes de la línea,
// porque un solo cruce trae pocas partidas para comparar objetos.
export async function guia(clave, linea, rival) {
  const comunes = (await meta())[linea].filter(c => c.clave !== clave && c.clave !== rival).sort((a, b) => b.play - a.play).slice(0, rival ? 3 : 4).map(c => c.clave);
  const [general, ...r] = await Promise.allSettled([analisis(clave, linea, 'ranked'), ...[rival, ...comunes].filter(Boolean).map(x => guiaContra(clave, linea, x))]);
  const buenas = r.filter(x => x.status === 'fulfilled').map(x => x.value);
  if (general.status === 'rejected') throw general.reason;
  if (!buenas.length) throw r[0].reason;
  const { puestos, botas, ...resto } = general.value, junta = { ...juntarGuias(buenas), ...resto, ventaja: r[0].value?.ventaja ?? null, delRival: rival ? r[0].value?.combos ?? [] : null };
  return junta.estilos.length ? junta : { ...junta, ...deducirEstilos(junta.puestos.flat(), resto, catalogoListo.objetos) };
}

const suma = (l, k) => l.reduce((s, x) => s + x[k], 0);

// OP.GG no publica estilos en ARAM ni en líneas donde un campeón casi no se juega: salen de los objetos que más se compran.
// Sin su porcentaje de victorias: el de los objetos engaña, porque los que se compran al final los tiene quien va ganando.
export const deducirEstilos = (vistos, { jugadas, gana }, objetos) => ({
  deducidos: true, estilos: porEstilo(vistos, objetos).map(e => ({ ...e, play: e.cuota * jugadas, win: e.cuota * jugadas * gana })),
});

// Contra quién le va bien y mal a un campeón, visto desde el otro lado: { clave: { play, win } } de quien lo enfrenta.
export async function contraDe(rival, linea) {
  const otro = (await meta())[linea].find(c => c.clave !== rival).clave;
  const { contra } = await guiaContra(rival, linea, otro);
  return Object.fromEntries(Object.entries(contra).map(([c, x]) => [c, { play: x.play, win: x.play - x.win }]));
}

// ARAM: OP.GG publica solo los tres objetos más armados de cada puesto. Esos pesan tres cuartos;
// el resto es la guía de la Grieta, que trae la lista larga.
export function mezclarAram(grieta, aram, objetos) {
  const mezcla = (a, b) => {
    const ta = suma(a, 'play'), tb = suma(b, 'play');
    if (!ta || !tb) return ta ? a : b;
    const dif = suma(a, 'win') / ta - suma(b, 'win') / tb, m = new Map(a.map(x => [x.id, { ...x, play: x.play / 4, win: x.win / 4 }]));
    for (const x of b) {
      const y = m.get(x.id) ?? { play: 0, win: 0 }, play = x.play * ta / tb * 0.75;
      m.set(x.id, { id: x.id, play: y.play + play, win: y.win + play * (x.win / x.play + dif) });
    }
    return [...m.values()].sort((x, y) => y.play - x.play);
  };
  // Las combinaciones de la Grieta se dejan afuera: empujarían de vuelta hacia sus objetos.
  return { ...aram, ...deducirEstilos(aram.puestos.flat(), aram, objetos), finales: grieta.finales, combos: [], contra: {}, duracion: [], ventaja: null, puestos: grieta.puestos.map((p, n) => mezcla(p, aram.puestos[Math.min(n, 4)])), botas: mezcla(grieta.botas, aram.botas) };
}
export async function guiaAram(clave) {
  const { objetos } = await catalogo();
  return mezclarAram(...await Promise.all([lineaDeCampeon(clave).then(l => guia(clave, l)), analisis(clave, 'mid', 'aram')]), objetos);
}

// ---------- Profesionales (partidas oficiales, de Leaguepedia) ----------

// Leaguepedia corta el acceso con unas pocas consultas seguidas: por eso una por campeón y medio día de copia.
async function leaguepedia(consulta) {
  const u = new URL('https://lol.fandom.com/api.php');
  for (const [k, v] of Object.entries({ action: 'cargoquery', format: 'json', join_on: 'SP.OverviewPage=T.OverviewPage', ...consulta })) u.searchParams.set(k, v);
  const r = await json(u);
  if (r.error) throw new Error(`Leaguepedia: ${r.error.info ?? r.error.code}`);
  return r.cargoquery.map(x => x.title);
}
const hace = dias => new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);

// Las últimas partidas de un campeón en las ligas grandes. Los demás torneos mezclan copas de streamers y aficionados.
export const pros = async clave => {
  const { porClave, objetosEn } = await catalogo(), { en } = porClave.get(clave);
  return guardado(`pros-${clave}`, 12, async () => (await leaguepedia({
    tables: 'ScoreboardPlayers=SP,Tournaments=T', limit: 6,
    fields: 'SP.Name=jugador,SP.Team=equipo,SP.Items=objetos,SP.PlayerWin=gano,SP.IngameRole=linea,SP.DateTime_UTC=fecha,T.Name=torneo',
    where: `SP.Champion="${en}" AND SP.DateTime_UTC > "${hace(150)}" AND T.TournamentLevel="Primary"`, order_by: 'SP.DateTime_UTC DESC',
  })).map(p => ({ ...p, gano: p.gano === 'Yes', objetos: (p.objetos ?? '').split(';').map(n => objetosEn.get(n)).filter(Boolean) })).filter(p => p.objetos.length));
};

// Lo más jugado por línea en las ligas grandes durante los últimos dos meses y medio.
export const prosPorLinea = async () => {
  const { porNombre } = await catalogo();
  return guardado('pros-lineas', 12, async () => {
    const filas = await leaguepedia({
      tables: 'ScoreboardPlayers=SP,Tournaments=T', limit: 200, group_by: 'SP.Champion,SP.IngameRole', order_by: 'COUNT(*) DESC',
      fields: "SP.Champion=campeon,SP.IngameRole=linea,COUNT(*)=play,SUM(SP.PlayerWin='Yes')=win,MAX(SP.DateTime_UTC)=ultima",
      where: `SP.DateTime_UTC > "${hace(75)}" AND T.TournamentLevel="Primary"`,
    });
    return Object.fromEntries(Object.entries(LINEAS).map(([l, { pro }]) => [l, filas.filter(f => f.linea === pro).slice(0, 5).map(f => ({ clave: porNombre.get(f.campeon)?.clave, nombre: porNombre.get(f.campeon)?.nombre, play: +f.play, win: +f.win, ultima: f.ultima })).filter(f => f.clave)]));
  });
};

// ---------- Notas de parche de Riot ----------

export function leerNotas(html) {
  const secciones = [...html.matchAll(/<h2 id="patch-([\w-]+)"/g)].map(m => [m.index, m[1]]);
  const cambios = [...html.matchAll(/<h3 class="change-title"[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h3 class="change-title"|<h2 |$)/g)].map(m => {
    const detalles = m[2].split(/<h4[^>]*>/).map((t, i) => {
      const [titulo, resto] = i ? t.split('</h4>') : ['', t];
      return { titulo: limpio(titulo), lineas: [...(resto ?? '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => limpio(x[1])) };
    }).filter(d => d.lineas.length);
    return {
      seccion: secciones.filter(([i]) => i < m.index).at(-1)?.[1] ?? '', nombre: limpio(m[1]),
      porque: limpio(m[2].match(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/)?.[1] ?? ''), detalles, sentido: sentido(detalles.flatMap(d => d.lineas)),
    };
  });
  return {
    campeones: cambios.filter(c => c.seccion === 'champions'),
    objetos: cambios.filter(c => ['items', 'runes'].includes(c.seccion)),
  };
}

export const notas = async p => {
  const url = `${NOTAS}${p.replace('.', '-')}-notes`;
  return { parche: p, url, ...await guardado(`notas-${p}`, 24, async () => leerNotas(await (await bajar(url)).text())) };
};

// ---------- Teamfight Tactics ----------

// Un ajuste como el 19.2b va en la misma página que el 19.2.
export const paginaTft = (p, idioma = 'es-mx') => `https://teamfighttactics.leagueoflegends.com/${idioma}/news/game-updates/teamfight-tactics-patch-${p.replace(/[a-z]+$/, '').replace('.', '-')}/`;

export async function tft() {
  // Se piden en inglés: en español, OP.GG traduce los rasgos como en España.
  const { data, metadata: { patch: parche } } = await guardado('tft', 6, () => opgg('tft_list_meta_decks', { lang: 'en_US' }));
  const set = `TFTSet${parseInt(parche)}`, v = await version();
  const cat = await guardado(`tft-${set}`, 24 * 7, async () => {
    const [juego, rasgos] = await Promise.all([json(`${CD}/cdragon/tft/es_mx.json`), json(`${DD}/cdn/${v}/data/en_US/tft-trait.json`)]);
    return T.leerCatalogo(juego, set, rasgos.data);
  });
  // Sin las notas se pierde qué cambió, no la guía.
  const notas = await guardado(`notas-tft-${parche}`, 24, async () => {
    const [es, en] = await Promise.all(['es-mx', 'en-us'].map(async i => (await bajar(paginaTft(parche, i))).text()));
    const nombres = [cat.campeones, cat.rasgos, cat.objetos].flatMap(x => Object.values(x).map(y => y.nombre)), ajuste = T.leerNotas(es, nombres, true);
    // Los ajustes de mitad de parche salen primero en inglés, y a veces no se traducen.
    return { cambios: T.leerNotas(es, nombres), ajuste: ajuste.length ? ajuste : T.leerNotas(en, nombres, true), traducido: ajuste.length > 0 };
  }).catch(() => null);
  return { composiciones: data, parche, cat, v, notas };
}
