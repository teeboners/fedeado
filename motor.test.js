// Con datos reales del parche 26.24 guardados en pruebas/. No usan internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from './datos.js';
import * as M from './motor.js';

globalThis.fetch = () => { throw new Error('las pruebas no usan internet'); };
D.usarCarpeta('pruebas/datos');
const cat = await D.catalogo(), { objetos } = cat;
const clave = nombre => cat.porNombre.get(nombre).clave;
const id = nombre => [...objetos.values()].find(o => o.nombre === nombre).id;
const jugador = async (nombre, llevaba = [], [k, d, a] = [2, 2, 2]) => ({ nombre, ficha: await D.ficha(clave(nombre)), objetos: llevaba.map(id), nivel: 9, k, d, a });
const equipo = (...nombres) => Promise.all(nombres.map(n => jugador(n)));
const partida = async (aliados, rivales) => M.leerPartida(await equipo(...aliados), await equipo(...rivales), objetos);
const nadie = M.leerPartida([], [], objetos);

const malphite = await D.guia(clave('Malphite'), 'top', clave('Darius')), briar = await D.guia(clave('Briar'), 'jungle', clave('Wukong'));
const FISICO = ['Darius', 'Vi', 'Zed', 'Jhin', 'Nautilus'], MAGICO = ['Teemo', 'Lillia', 'Ahri', 'Ziggs', 'Soraka'];
const plan = (guia, estilo, p, inventario = []) => M.camino(guia, M.ordenarEstilos(guia, p, inventario, objetos).find(e => e.id === estilo), p, inventario, objetos).sigue;

test('compra lo que alcanza y con lo que sobra sigue el plan', () => {
  const bolsa = ['Tiamat', 'Botas', 'Cristal de Rubí', 'Espada Larga'].map(id), sigue = ['Hidra Titánica', 'Botas de Mercurio', 'Cuchilla Oscura'].map(id);
  const { costo, falta, ahora } = M.comprar(sigue, bolsa, 2392, objetos);
  assert.equal(costo, 1350); // 3300 menos Tiamat, el rubí y la espada larga, que son piezas suyas
  assert.equal(falta, 0);
  assert.deepEqual(ahora.map(o => [o.nombre, o.costo]), [['Hidra Titánica', 1350], ['Botas de Mercurio', 950]]);
});

test('si no alcanza, compra piezas del objeto sin pasarse del oro', () => {
  const { falta, ahora } = M.comprar([id('Hidra Titánica')], [], 985, objetos, [id('Botas')]);
  assert.equal(falta, 3300 - 985);
  assert.equal(ahora[0].nombre, 'Botas');
  assert.ok(ahora.reduce((s, o) => s + o.costo, 0) <= 985);
  assert.deepEqual(M.comprar([id('Hidra Titánica')], [], 100, objetos).ahora, []);
});

test('la defensa sigue al tipo de daño del otro equipo', async () => {
  const fisico = plan(malphite, 'TANK', await partida(['Lee Sin', 'Ahri', 'Jhin', 'Thresh'], FISICO)), magico = plan(malphite, 'TANK', await partida(['Lee Sin', 'Ahri', 'Jhin', 'Thresh'], MAGICO));
  const cuantos = (lista, k) => lista.filter(o => o[k] > 0).length;
  assert.ok(cuantos(fisico, 'arm') >= 4, fisico.map(o => o.nombre).join(', '));
  assert.ok(cuantos(magico, 'rm') >= 4, magico.map(o => o.nombre).join(', '));
  assert.ok(fisico.some(o => o.nombre === 'Punteras de Acero Revestidas') && magico.some(o => o.nombre === 'Botas de Mercurio'));
  assert.match(magico[0].porques.join(), /\d+ % de daño mágico/);
});

test('con más daño mágico enfrente no pone armadura, aunque sea lo más popular', async () => {
  const tipo = o => o.arm && !o.rm ? 'armadura' : o.rm && !o.arm ? 'mágica' : null, primeros = (guia, estilo, p) => plan(guia, estilo, p).slice(0, 2).map(tipo);
  const tres = await partida([], ['Gwen', 'Ahri', 'Ziggs', 'Vi', 'Jhin']), dos = await partida([], ['Darius', 'Ahri', 'Ziggs', 'Vi', 'Jhin']);
  assert.ok(tres.mag > 0.55 && tres.mag < 0.7);
  assert.deepEqual([primeros(malphite, 'TANK', tres), primeros(malphite, 'TANK', dos)], [['mágica', 'mágica'], ['armadura', 'armadura']]);
  assert.ok(!plan(briar, 'FIGHTER', await partida([], MAGICO)).slice(0, 3).some(o => tipo(o) === 'armadura'));
  // El mismo equipo de dos magos, pero uno va muy fuerte: cambia la defensa.
  const fuerte = [...await equipo('Darius', 'Ziggs', 'Vi', 'Jhin'), { ...await jugador('Ahri', ['Eco de Luden', 'Lumbría', 'Sombrero Mortífero de Rabadon'], [10, 1, 3]), nivel: 13 }];
  assert.equal(tipo(plan(malphite, 'TANK', M.leerPartida([], fuerte, objetos))[0]), 'mágica');
  // Con bastante resistencia mágica, la armadura vuelve a valer.
  assert.ok(plan(malphite, 'TANK', tres, ['Rukerno Kaénico', 'Botas de Mercurio', 'Fuerza de la Naturaleza'].map(id)).some(o => tipo(o) === 'armadura'));
});

test('un campeón físico armado de magia cuenta como daño mágico', async () => {
  const mag = async (...llevaba) => M.leerPartida([], [await jugador('Zed', llevaba)], objetos).mag;
  assert.ok(await mag() < 0.2 && await mag('Eco de Luden', 'Sombrero Mortífero de Rabadon') > 0.7);
});

test('cada estilo arma lo suyo, también los que casi nadie juega', async () => {
  assert.equal(plan(malphite, 'TANK', nadie)[0].clase, 'tanque');
  assert.equal(plan(malphite, 'MAGE', nadie)[0].clase, 'mago');
  const tanque = M.ordenarEstilos(briar, nadie, [], objetos).find(e => e.id === 'TANK');
  assert.ok(tanque.raro);
  assert.equal(plan(briar, 'TANK', nadie)[0].clase, 'tanque');
  // Y no se deja llevar por lo que usa el resto: ni objetos de otra clase ni botas de mago.
  assert.ok(plan({ ...briar, puestos: briar.puestos.map((p, n) => n ? p : p.filter(d => objetos.get(d.id).clase !== 'tanque')) }, 'TANK', nadie)[0].clase === 'tanque');
  const botas = [['Botas del Hechicero', 900], ['Punteras de Acero Revestidas', 40], ['Botas de Mercurio', 60]].map(([n, play]) => ({ id: id(n), play, win: play / 2 }));
  assert.equal(plan({ ...briar, botas }, 'TANK', await partida([], FISICO)).find(o => o.botas).nombre, 'Punteras de Acero Revestidas');
});

test('el plan llena seis espacios sin objetos incompatibles', async () => {
  const p = await partida(['Sett', 'Xerath', 'Ashe', 'Thresh'], ['Gwen', 'Wukong', 'Hwei', "Kai'Sa", 'Blitzcrank']);
  for (const e of M.ordenarEstilos(briar, p, [], objetos)) {
    const { sigue } = M.camino(briar, e, p, [], objetos);
    assert.equal(sigue.length, 6);
    assert.equal(sigue.filter(o => o.botas).length, 1);
    sigue.forEach((a, i) => sigue.slice(i + 1).forEach(b => assert.ok(!a.grupos.some(g => b.grupos.includes(g)), `${a.nombre} y ${b.nombre} no se pueden llevar juntos`)));
  }
});

test('lo que ya compraste cambia lo que sigue', () => {
  const con = (...nombres) => M.camino(briar, null, nadie, nombres.map(id), objetos);
  const { hechos, sigue } = con('Hidra Titánica', 'Botas de Mercurio');
  assert.deepEqual(hechos.map(o => o.nombre), ['Hidra Titánica', 'Botas de Mercurio']);
  assert.ok(sigue.length === 4 && !sigue.some(o => o.botas || o.nombre === 'Hidra Profana'));
});

test('lo que ya pagaste de otro estilo se ofrece, pero no te cambia el rumbo', () => {
  const o = (id, nombre, oro, clase, de = []) => [id, { id, nombre, oro, clase, de, grupos: [], completo: oro > 2000 }];
  const obj = new Map([o(1, 'Popular', 3333, 'luchador', [4]), o(2, 'Parejo', 3000, 'asesino', [3]), o(3, 'Pieza cara', 1337, 'asesino'), o(4, 'Pieza barata', 350, 'luchador')]);
  const guia = { puestos: [[{ id: 1, play: 740, win: 370 }, { id: 2, play: 110, win: 55 }]], finales: [], combos: [], botas: [] }, luchador = { clase: 'luchador', ajenas: [], castigo: 0 };
  const con = (bolsa, estilo = luchador) => { const c = M.camino(guia, estilo, nadie, bolsa, obj); return [c.sigue[0].nombre, c.empezado?.nombre]; };
  assert.deepEqual([con([]), con([4]), con([3]), con([3], null)], [['Popular', undefined], ['Popular', undefined], ['Popular', 'Parejo'], ['Parejo', undefined]]);
});

test('seguir la build de otra persona respeta su orden, salta lo que ya tienes y avisa si la partida pide otra cosa', async () => {
  const receta = ['Cuchilla Oscura', 'Hidra Titánica', 'Danza de la Muerte', 'Guantelete de Sterak', 'Ángel Guardián'].map(id), estilo = M.ordenarEstilos(briar, nadie, [], objetos)[0];
  const con = (llevo, p = nadie) => M.camino(briar, estilo, p, llevo.map(id), objetos, { receta }), nombres = c => c.sigue.filter(o => !o.botas).map(o => o.nombre);
  assert.deepEqual(nombres(con([])), ['Cuchilla Oscura', 'Hidra Titánica', 'Danza de la Muerte', 'Guantelete de Sterak', 'Ángel Guardián']);
  assert.deepEqual(nombres(con(['Hidra Titánica'])), ['Cuchilla Oscura', 'Danza de la Muerte', 'Guantelete de Sterak', 'Ángel Guardián']);
  assert.equal(M.camino(briar, estilo, nadie, [], objetos, { receta: [id('Cuchilla Oscura')] }).sigue.length, 6); // una receta corta se completa
  const primera = M.camino(briar, estilo, nadie, [], objetos, { receta: [id('Ángel Guardián')] });
  assert.equal(primera.contraste.id, M.camino(briar, estilo, nadie, [], objetos).sigue[0].id);
});

test('estima el oro por minuto sin contar pociones ni ventas', () => {
  const h = (...t) => t.map(([minuto, total]) => ({ minuto, total }));
  assert.equal(M.oroPorMinuto([]), null);
  assert.equal(M.oroPorMinuto(h([5, 1000], [6, 1400])), null); // muy poco tiempo para saberlo
  assert.equal(M.oroPorMinuto(h([0, 0], [5, 1000], [6, 1400], [7, 1350], [9, 2150])), 300);
});

test('con algo terminado, el estilo sale de lo que siguió armando la comunidad', () => {
  const clases = { 1: 'asesino', 2: 'tirador', 3: 'luchador', 4: 'tirador' }, obj = new Map(Object.entries(clases).map(([id, clase]) => [+id, { id: +id, clase, oro: 3000, de: id === '3' ? [6] : [], completo: true }]));
  obj.set(6, { id: 6, oro: 1100, de: [] });
  const guia = {
    estilos: [{ nombre: 'FIGHTER', play: 8000, win: 4000, cuota: 0.8 }, { nombre: 'MARKSMAN', play: 2000, win: 956, cuota: 0.2 }], puestos: [[{ id: 2 }, { id: 3 }]], finales: [],
    combos: [{ ids: [1, 2], play: 1964, win: 1041 }, { ids: [1, 3], play: 178, win: 85 }, { ids: [1, 2, 4], play: 1138, win: 649 }],
  };
  const primero = (...llevo) => M.ordenarEstilos(guia, nadie, llevo, obj)[0].id;
  assert.deepEqual([primero(), primero(1), primero(1, 2), primero(1, 2, 4)], ['FIGHTER', 'MARKSMAN', 'MARKSMAN', 'MARKSMAN']);
  assert.equal(primero(1, 6), 'FIGHTER'); // compró una pieza cara de luchador: se fue por otro lado
  // Si casi nadie armó algo parecido, manda lo que ya se terminó.
  const deMago = plan(malphite, 'MAGE', nadie)[0].id;
  assert.equal(M.ordenarEstilos({ ...malphite, combos: [] }, nadie, [], objetos)[0].id, 'TANK');
  assert.equal(M.ordenarEstilos({ ...malphite, combos: [] }, nadie, [deMago], objetos)[0].id, 'MAGE');
  const deTanque = plan(briar, 'TANK', nadie)[0].id; // en Briar es un estilo poco común
  assert.equal(M.ordenarEstilos({ ...briar, combos: [] }, nadie, [deTanque], objetos)[0].id, 'TANK');
});

test('corta la curación solo cuando el otro equipo se cura', async () => {
  const cota = objetos.get(id('Cota de Espinas')), dato = { play: 100, win: 50 }, puesto = { total: 1000, gana: 0.5 }, yo = { objetos: [] };
  const conCura = M.puntuar(cota, dato, puesto, await partida([], ['Darius', 'Soraka', 'Zed', 'Jhin', 'Vi']), yo), sinCura = M.puntuar(cota, dato, puesto, await partida([], ['Sett', 'Zed', 'Jhin', 'Vi', 'Ashe']), yo);
  assert.ok(conCura.porques.some(t => /Corta la curación de/.test(t)));
  assert.ok(!sinCura.porques.some(t => /Corta/.test(t)));
});

const lee = async ({ yo = {}, xin = {}, ahri = {}, antes } = {}) => {
  const base = async (n, cambios) => ({ ...await jugador(n), clave: clave(n), ...cambios });
  const rivales = [await base('Wukong', xin), await base('Ahri', ahri), await base('Jhin', {}), await base('Darius', {}), await base('Soraka', {})];
  return M.leerPartida(await equipo('Sett', 'Ashe', 'Thresh', 'Xerath'), rivales, objetos, { yo: await base('Briar', { oro: 0, ...yo }), rival: clave('Wukong'), antes });
};
const HIDRA = [id('Hidra Titánica')];

test('compara tu fuerza con la de tu rival y no salta por poco', async () => {
  const estado = async x => (await lee(x)).duelo.estado;
  assert.deepEqual([await estado(), await estado({ yo: { objetos: HIDRA } }), await estado({ xin: { objetos: HIDRA } })], ['parejo', 'arriba', 'abajo']);
  assert.equal(await estado({ xin: { objetos: HIDRA }, yo: { oro: 4000 } }), 'parejo'); // con lo que tiene sin gastar lo alcanza
  const poco = { yo: { nivel: 10 } }; // un nivel más: 8 %
  assert.deepEqual([await estado(poco), await estado({ ...poco, antes: { duelo: 'arriba' } })], ['parejo', 'arriba']);
});

test('reconoce de quién cuidarse y lo dice en el objeto', async () => {
  assert.equal((await lee()).amenaza, null);
  const fuerte = await lee({ ahri: { objetos: [id('Eco de Luden'), id('Lumbría')], k: 8, d: 1 } }), mata = await lee({ yo: { d: 3, mataron: { [clave('Jhin')]: 3 } } }), pierde = await lee({ xin: { objetos: HIDRA } });
  assert.deepEqual([fuerte, mata, pierde].map(p => `${p.amenaza.nombre} ${p.amenaza.porque}`), ['Ahri va muy fuerte', 'Jhin ya te mató 3 veces', 'Wukong te va ganando']);
  const de = (nombre, p) => M.puntuar(objetos.get(id(nombre)), { play: 100, win: 50 }, { total: 1000, gana: 0.5 }, p, { objetos: [] });
  assert.ok(de('Presagio de Randuin', mata).porques.includes('Te protege de Jhin, que ya te mató 3 veces'));
  assert.ok(!de('Rukerno Kaénico', mata).porques.some(t => /Jhin/.test(t))); // Jhin pega físico
  assert.ok(de('Rukerno Kaénico', fuerte).puntos > de('Rukerno Kaénico', await lee()).puntos + 2);
});

test('si le ganas a tu rival y nadie te amenaza, premia el daño', async () => {
  const p = await lee({ yo: { objetos: HIDRA } }), daño = M.puntuar(objetos.get(id('El Coleccionista')), { play: 100, win: 50 }, { total: 1000, gana: 0.5 }, p, { objetos: [] });
  assert.ok(daño.porques.some(t => /Vas ganando tu duelo/.test(t)));
});

test('builds de otros: siguen el orden real, sin repetir, y primero las que calzan con lo tuyo', () => {
  const c = (ids, play, win = play / 2) => ({ ids, play, win });
  const combos = [c([1, 2, 3], 90), c([2, 1, 3], 80), c([4, 5, 6], 40), c([7, 8, 9], 4), c([6, 7, 8], 30, 8), c([5, 7, 9], 60), c([1, 2, 3, 4], 9), c([1, 2, 3, 4, 5], 1), c([4, 5, 6, 1, 2, 3], 1)];
  assert.deepEqual(M.buildsDeOtros(combos, []).map(b => [b.ids.join(''), b.play]), [['12345', 90], ['456123', 40]]);
  assert.equal(M.buildsDeOtros(combos, [4])[0].ids[0], 4);
});

test('dice qué habilidad subir según los puntos que ya pusiste', () => {
  const orden = M.ordenCompleto([...'QEWQQRQEQEREEWW'], ['Q', 'E', 'W']), con = (nivel, Q, W, E, R, quien = 54) => M.subir(orden, quien, nivel, { Q, W, E, R });
  assert.equal(orden.join(''), 'QEWQQRQEQEREEWWRWW');
  assert.deepEqual(con(1, 0, 0, 0, 0), { ahora: ['Q'], luego: ['E', 'W', 'Q', 'Q'], nivel: 2 });
  assert.deepEqual(con(6, 3, 1, 1, 0).ahora, ['R']);
  assert.deepEqual([con(6, 3, 1, 1, 1).ahora, con(6, 3, 1, 1, 1).luego[0]], [[], 'Q']);
  assert.deepEqual(con(5, 1, 2, 1, 0).ahora, ['Q']); // subió la W de más: retoma lo que falta
  assert.deepEqual(con(6, 3, 1, 1, 1, 60).ahora, ['R']); // Elise parte con la R puesta
  assert.equal(con(18, 5, 5, 5, 3), null);
  assert.deepEqual(M.subir(orden, 54, 3, null).luego.slice(0, 3), ['Q', 'Q', 'R']); // sin datos de los puntos, supone el orden
});

test('lee los combos escritos a mano y descarta los que no se entienden', () => {
  const t = x => M.leerCombo(x)?.map(p => p.tecla + (p.veces > 1 ? p.veces : '')).join(' ') ?? null;
  assert.deepEqual(['QWAQ', 'Q + E + AA', 'W+AAAA+W+AA', 'E + Q.+ R', 'E Flash 2', 'Q+W+Q2+E+Tiamet+Q3'].map(t), ['Q W A Q', 'Q E A', 'W A4 W A', 'E Q R', 'E Flash', 'Q W Q E Q']);
  assert.deepEqual(['Flash Ult Full Combo', 'WE + BELT + EQFAR', 'Wall Jump', 'qfa', 'EE(E-A)Q'].map(t), [null, null, null, null, null]);
  const { corto, completo } = M.elegirCombos(['Q + Flash', 'A + W + A', 'E + Q + W + A', 'Flash + R + Q + W + E', 'R+A+W+Q+E+A'].map(nombre => ({ nombre, video: nombre })));
  assert.deepEqual([corto.video, completo.video], ['E + Q + W + A', 'R+A+W+Q+E+A']);
  assert.deepEqual(M.elegirCombos([{ nombre: 'Q + Flash' }]), { corto: null, completo: null });
});

test('selección: respeta bloqueos, premia ganarle al rival y lo que ya sabes jugar por sobre el meta', () => {
  const meta = [{ clave: 1, nombre: 'A', win: 5200, play: 10000, nivel: 0 }, { clave: 2, nombre: 'B', win: 5000, play: 10000, nivel: 2 }, { clave: 3, nombre: 'C', win: 5000, play: 10000, nivel: 2 }, { clave: 4, nombre: 'D', win: 5600, play: 10000, nivel: 1 }];
  const r = M.elegir(meta, { fuera: new Set([4]), mios: new Map([[3, 90000]]), rival: 'Wukong', contra: { 2: { play: 1000, win: 600 } }, aliados: [], fichas: {} });
  assert.deepEqual(r.map(c => c.nombre), ['B', 'C', 'A']);
  assert.match(r[0].porques[0], /Le gana a Wukong el 58 %/);
  assert.equal(r.find(c => c.nombre === 'C').loJuegas, true);
});

test('reparte a los rivales por línea', () => {
  const juega = { 1: { jungle: 0.9 }, 2: { top: 0.6, support: 0.4 }, 3: { top: 0.9 } };
  assert.deepEqual(M.repartir([1, 2, 3], k => juega[k]), { jungle: 1, support: 2, top: 3 });
});

test('entiende si un cambio de parche mejora o empeora', () => {
  assert.equal(M.sentido(['Daño: 60 / 85 ⇒ 70 / 95']), 'mejora');
  assert.equal(M.sentido(['Enfriamiento: 12 ⇒ 10']), 'mejora');
  assert.equal(M.sentido(['Costo de maná: 50 ⇒ 60', 'Vida base: 600 ⇒ 580']), 'empeora');
  assert.equal(M.sentido(['Daño: 60 ⇒ 70', 'Vida base: 600 ⇒ 580']), 'cambia');
});
