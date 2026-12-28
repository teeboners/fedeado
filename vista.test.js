// La partida es real (minuto 13), con los nombres de los jugadores cambiados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from './datos.js';
import * as V from './vista.js';

globalThis.fetch = () => { throw new Error('las pruebas no usan internet'); };
D.usarCarpeta('pruebas/datos');
const partida = cambios => Object.assign(JSON.parse(fs.readFileSync('pruebas/partida.json', 'utf8')), cambios);
const cat = await D.catalogo(), clave = n => cat.porNombre.get(n).clave;

test('en partida arma la build con el rival, el oro y lo que ya se compró', async () => {
  const v = await V.enPartida(partida(), { memoria: {} });
  assert.deepEqual([v.tipo, v.nombre, v.lineaNombre, v.rival.nombre], ['partida', 'Briar', 'Jungla', 'Wukong']);
  assert.equal(v.proximo.nombre, 'Hidra Titánica');
  assert.deepEqual(v.proximo.compra.ahora.map(o => o.nombre), ['Hidra Titánica', 'Botas de Mercurio']);
  assert.equal(v.proximo.compra.avance, 1);
  assert.equal(v.equipo.rivales.length, 5);
  assert.equal(v.cambio.sentido, 'empeora');
  assert.ok(!JSON.stringify(v).includes('Jugador')); // solo campeones, nunca nombres de personas
});

test('en partida dice qué subir con los puntos reales, y sin combos publicados sigue funcionando', async () => {
  const d = partida(), nivel = d.allPlayers.find(p => p.riotId === d.activePlayer.riotId).level;
  d.activePlayer.abilities = Object.fromEntries([...'QWER'].map(k => [k, { abilityLevel: 0 }]));
  const v = await V.enPartida(d, { memoria: {} });
  assert.equal(v.sube.ahora.length, nivel);
  assert.equal(v.sube.combo, null);
  assert.equal(v.habilidades.orden.length, 18);
});

test('dice quién parte mejor solo cuando alguien parte mejor', async () => {
  const ventaja = (yo, linea, rival) => V.armar({ clave: clave(yo), linea, rival: clave(rival) }).then(b => b.rival.ventaja);
  assert.equal(await ventaja('Briar', 'jungle', 'Wukong'), 'Briar');
  assert.equal(await ventaja('Malphite', 'top', 'Darius'), null); // OP.GG responde «EVEN»
});

test('respeta el estilo elegido, y solo para ese campeón', async () => {
  const con = mia => V.enPartida(partida(), { mia, memoria: {} }).then(v => v.estilos.find(e => e.activo).id);
  assert.equal(await con({ clave: clave('Briar'), estilo: 'TANK' }), 'TANK');
  assert.equal(await con({ clave: clave('Vi'), estilo: 'TANK' }), 'FIGHTER');
});

test('la sugerencia no salta por una compra chica del otro equipo, y si cambia por la partida lo dice', async () => {
  const memoria = {}, d = partida();
  await V.enPartida(d, { memoria });
  const { sugerido, fijos } = memoria;
  d.allPlayers.forEach(p => { if (p.team === 'CHAOS') p.items.push({ itemID: 1028, count: 1, slot: 5 }); });
  assert.equal((await V.enPartida(d, { memoria })).proximo.reemplaza, null);
  assert.deepEqual([memoria.sugerido, memoria.fijos], [sugerido, fijos]);
  memoria.sigue = { id: 1, nombre: 'Otra cosa' }; // como si la lectura anterior hubiera sugerido otra cosa
  assert.equal((await V.enPartida(d, { memoria })).proximo.reemplaza, 'Otra cosa');
  d.allPlayers.find(p => p.championName === 'Briar').items.push({ itemID: 1036, count: 1, slot: 5 });
  assert.equal((await V.enPartida(d, { memoria })).proximo.reemplaza, null); // al comprar, el aviso se va
});

test('el estilo no cambia por comprar una pieza de otro, y si cambia lo avisa', async () => {
  const memoria = {}, d = partida(), yo = d.allPlayers.find(p => p.championName === 'Briar'), id = n => [...cat.objetos.values()].find(o => o.nombre === n).id;
  const con = async (...n) => { yo.items = n.map(x => ({ itemID: id(x), count: 1 })); return (await V.enPartida(d, { memoria })).estilos.find(e => e.activo); };
  assert.equal((await con('Tiamat')).nombre, 'Luchador');
  assert.equal((await con('Hidra Titánica', 'Puñal Serrado', 'Picacha')).nombre, 'Luchador');
  assert.equal((await V.enPartida(d, { memoria: {} })).estilos.find(e => e.activo).nombre, 'Luchador'); // también si la app se abre recién ahora
  assert.equal((await con('Hidra Titánica', 'El Coleccionista')).cambioDe, null);
  const otro = await con('El Coleccionista');
  assert.notEqual(otro.nombre, 'Luchador');
  assert.equal(otro.cambioDe, 'Luchador');
});

test('muestra builds completas contra el rival de verdad', async () => {
  const { builds } = await V.enPartida(partida(), { memoria: {} });
  assert.equal(builds.rival, 'Wukong');
  assert.ok(builds.lista.length && builds.lista.every(b => b.objetos.length >= 5 && b.play >= 10 && b.win <= b.play));
});

test('al seguir una build, el plan es esa build y queda marcada', async () => {
  const { builds: { lista } } = await V.enPartida(partida(), { memoria: {} }), { ids, play, win } = lista.at(-1);
  const v = await V.enPartida(partida(), { mia: { clave: clave('Briar'), receta: { ids, play, win } }, memoria: {} });
  assert.deepEqual(v.plan.filter(o => ids.includes(o.id)).map(o => o.id), ids.slice(0, 5)); // el sexto espacio es de las botas
  assert.deepEqual(v.builds.lista.map(b => b.sigues), [true, false, false].slice(0, v.builds.lista.length));
  assert.ok(v.receta && !v.estilos.some(e => e.activo));
  const otro = await V.enPartida(partida(), { mia: { clave: clave('Briar'), receta: { ids, play, win, contra: 'Xin Zhao' } }, memoria: {} });
  assert.equal(otro.builds.lista[0].contra, 'Xin Zhao'); // se eligió contra otro rival: se dice
});

test('con un estilo fijo, el próximo objeto es de ese estilo aunque lleves piezas de otro', async () => {
  const d = partida(), yo = d.allPlayers.find(p => p.championName === 'Briar'), id = n => [...cat.objetos.values()].find(o => o.nombre === n).id;
  yo.items = ['Hidra Titánica', 'Puñal Serrado', 'Picacha'].map(n => ({ itemID: id(n), count: 1 }));
  const v = await V.enPartida(d, { memoria: {} });
  assert.equal(cat.objetos.get(v.plan.find(o => !o.hecho && !cat.objetos.get(o.id).botas).id).clase, 'luchador');
  assert.notEqual(v.empezado, null);
  assert.notEqual(v.empezado.deOtro, 'luchador');
});

test('analiza tu duelo, quién te mata y cómo cambia con los minutos', async () => {
  const memoria = {}, d = partida(), [yo, wukong] = ['Briar', 'Wukong'].map(n => d.allPlayers.find(p => p.championName === n));
  const mata = { EventName: 'ChampionKill', VictimName: 'Yo', KillerName: 'Otro' };
  yo.riotIdGameName = 'Yo'; wukong.riotIdGameName = 'Otro'; yo.scores.deaths = 2; d.events = { Events: [mata, mata, { ...mata, VictimName: 'Otro', KillerName: 'Yo' }] };
  const v = await V.enPartida(d, { memoria });
  assert.equal(v.marcha.duelo.mato, 2);
  assert.equal(v.equipo.amenaza.nombre, 'Wukong');
  assert.equal(v.marcha.duelo.antes, null);
  d.gameData.gameTime += 330; wukong.items.push({ itemID: 3068, count: 1, slot: 5 });
  const { duelo } = (await V.enPartida(d, { memoria })).marcha;
  assert.ok(duelo.oro < duelo.antes.oro - 500 && duelo.antes.hace === 6 && duelo.estado === 'abajo');
});

test('avisa cuando el modo no tiene guía o no eres tú quien juega', async () => {
  const arena = partida(); arena.gameData.mapNumber = 30;
  assert.equal((await V.enPartida(arena)).tipo, 'aviso');
  assert.equal((await V.enPartida(partida({ activePlayer: { error: 'espectador' } }))).tipo, 'aviso');
});

const seleccion = (yo, hechas = []) => ({
  mapa: 11, localPlayerCellId: 1, theirTeam: [{ championId: clave('Wukong') }, { championId: 0 }], disponibles: null,
  myTeam: [{ cellId: 0, championId: clave('Ahri'), assignedPosition: 'middle' }, { cellId: 1, championId: 0, championPickIntent: yo, assignedPosition: 'jungle' }], actions: [hechas],
});

test('en la selección propone campeones y descarta los bloqueados', async () => {
  const mios = new Map([[clave('Vi'), 200000], [clave('Lee Sin'), 90000]]), ban = { type: 'ban', completed: true, actorCellId: 5, championId: clave('Sion') };
  const v = await V.enSeleccion(seleccion(0, [ban]), { mios });
  assert.deepEqual([v.lineaNombre, v.rival.nombre, v.build], ['Jungla', 'Wukong', null]);
  assert.deepEqual(v.picks.tuyos.map(c => c.nombre).sort(), ['Lee Sin', 'Vi']);
  assert.ok(v.picks.mejores.length && !v.picks.mejores.some(c => c.nombre === 'Sion'));
});

test('al confirmar el campeón deja de proponer y muestra su build', async () => {
  const v = await V.enSeleccion(seleccion(clave('Briar'), [{ type: 'pick', completed: true, actorCellId: 1, championId: clave('Briar') }]));
  assert.equal(v.picks, null);
  assert.ok(v.build.plan.length === 6 && v.build.runas.length && v.build.hechizos.length === 2 && v.build.inicio.length);
});
