// Las composiciones y el catálogo son reales, del parche 19.2b. Los códigos de equipo esperados son los que publica OP.GG.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from './datos.js';
import * as T from './tft.js';
import * as V from './vista.js';

globalThis.fetch = () => { throw new Error('las pruebas no usan internet'); };
D.usarCarpeta('pruebas/datos');
const { composiciones, cat } = await D.tft(), nombre = k => cat.campeones[k].nombre;
const comp = (titulo, c = cat) => T.composicion(composiciones.find(d => d.name.en_US === titulo), c);

test('lee de cada composición el nivel, a quién buscar y quién lleva los objetos mientras tanto', () => {
  const resumen = t => { const c = comp(t); return [c.nombre, c.nivel, c.busca.map(nombre), c.mientras.map(nombre)]; };
  assert.deepEqual(resumen('Hyperpop Seraphine'), ['Seraphine con Hyperpop', 5, ['Ziggs', 'Kobuko'], ['Ziggs', 'Zoe', 'Karthus']]);
  assert.deepEqual(resumen('Bodyguard Jax'), ['Jax con Guardaespaldas', 6, ['Jax', 'Seraphine', 'Nasus'], []]); // cuesta 2 y no hay que desbloquearlo: los lleva él desde el principio
  assert.deepEqual(resumen("Illbeats Draven/Kai'Sa"), ["Draven y Kai'Sa con Illbeats", 7, ['Draven', "Kai'Sa", 'Braum'], ['Varus', 'Gnar', 'Camille']]);
  assert.deepEqual(resumen('Trickshot Vayne'), ['Vayne con Tirotruco', 8, ['Vayne', 'Zac', 'Yorick'], ['Gnar', 'Varus', 'Camille']]);
  assert.deepEqual(resumen('Pentakill Mordekaiser'), ['Mordekaiser con Pentakill', 9, ['Mordekaiser', 'Nidalee'], ['Karthus', 'Gnar', 'Ziggs']]);
});

test('arma los mismos códigos de equipo que publica OP.GG', () => {
  assert.equal(comp('Juggernaut Ashe').codigo, '024304443f23f041642e44243f000000TFTSet19');
  assert.equal(comp('Bodyguard Jax').codigo, '0241340f40742744a411412438000000TFTSet19');
});

test('la guía de rondas va en orden, desbloquea antes de rolear y pasa una vez por el carrusel', () => {
  for (const d of composiciones) {
    const c = T.composicion(d, cat), r = T.rondas(c, nombre), cuando = r.map(x => x.ronda.match(/\d-\d/)?.[0]).filter(Boolean);
    assert.deepEqual(cuando, [...cuando].sort(), c.nombre);
    assert.equal(r.filter(x => x.piezas).length, 1);
    assert.equal(r.at(-1).accion, 'Gasta todo');
    assert.ok(!/undefined|null|NaN/.test(JSON.stringify(r)), c.nombre);
    const antes = r.slice(0, r.findIndex(x => x.caras === c.busca && /olea/.test(x.accion))).flatMap(x => [...x.pasos?.map(([k]) => k) ?? [], ...x.accion === 'Rolea 4 veces' ? x.caras : []]);
    for (const [k] of c.desbloqueos) if (c.busca.includes(k) && nombre(k) !== 'Wukong') assert.ok(antes.includes(k), `${c.nombre}: ${nombre(k)}`);
  }
});

test('lo que pide a alguien que todavía no sale se desbloquea después de rolear', () => {
  const pasos = T.rondas(comp('Gu Feng Xayah'), nombre).filter(r => r.pasos || /rolea$/.test(r.accion)).map(r => [r.ronda, r.pasos?.map(([k]) => nombre(k)).join()]);
  assert.deepEqual(pasos, [['Antes de 4-2', 'Alune'], ['4-2 a 4-5', undefined], ['Luego', 'Wukong']]); // Wukong pide tener a Xayah en el tablero
});

test('en un set nuevo la guía sale igual, sin los candados ni el código, que son del 19', () => {
  const c = comp('Trickshot Vayne', { ...cat, set: 'TFTSet20' });
  assert.deepEqual([c.codigo, c.desbloqueos, c.nivel], [null, [], 8]);
  assert.ok(T.rondas(c, nombre).every(r => r.accion !== 'Desbloquea'));
});

test('del catálogo del juego deja lo que se usa, y los aumentos que van con un rasgo o un campeón', () => {
  const juego = {
    items: [{ apiName: 'E', name: 'Espadón' }, { apiName: 'F', name: 'Filo', composition: ['E', 'E'] }, { apiName: 'X', name: 'De otro set' }, { apiName: 'A1', name: 'Corona de Rock', associatedTraits: ['R'] }, { apiName: 'A2', name: 'Dúo', desc: 'Obtienes a Vi.' }, { apiName: 'A3', name: 'Oro', desc: 'Vives más.' }],
    setData: [{ mutator: 'S', champions: [{ apiName: 'V', name: 'Vi', cost: 4, role: 'ADTank', traits: ['Rock'] }], traits: [{ apiName: 'R', name: 'Rock', effects: [{ minUnits: 4 }, { minUnits: 2 }] }], items: ['E', 'F'], augments: ['A1', 'A2', 'A3'] }],
  };
  const c = T.leerCatalogo(juego, 'S', { R: { name: 'Rock!' } });
  assert.deepEqual(c.campeones, { V: { nombre: 'Vi', costo: 4, rol: 'ADTank', rasgos: ['R'] } });
  assert.deepEqual(c.rasgos, { R: { nombre: 'Rock', en: 'Rock!', desde: 2 } });
  assert.deepEqual(c.objetos, { E: { nombre: 'Espadón', de: [] }, F: { nombre: 'Filo', de: ['E', 'E'] } });
  assert.deepEqual(c.aumentos.map(a => a.nombre), ['Corona de Rock', 'Dúo']);
  assert.throws(() => T.leerCatalogo(juego, 'Otro', {}), /set nuevo/);
});

test('lee las notas de TFT aunque un objeto venga metido en otro, y deja aparte el ajuste', () => {
  const seccion = (id, html) => `<section data-testid="CharacterChanges" id="${id}" class="x"><div>${html}</div></section>`, li = (t, ...h) => `<li>${t}${h.length ? `<ul>${h.join('')}</ul>` : ''}</li>`;
  const html = seccion('SMALL CHANGES', `<p>Vi: Pega &amp; aguanta.</p><ul>${li('Campeones', li('Vi (Rock)', li('Maná total: 50&nbsp;→ 60')), li('Unidades de 4 de costo de 3 estrellas', li('Zac', li('Vida: 9 → 1'))))}</ul>`)
    + seccion('ITEMS', `<ul>${li('Yelmo', li('Vida: 1 → 2'), li('Garra', li('Vida: 6% → 9%')))}</ul>`)
    + seccion('AUGMENTS', `<ul>${li('Oro', li('Época', li('Rerroleos: 2 → 3')))}</ul>`)
    + seccion('MID-PATCH UPDATES', `<ul>${li('Zac Shield: 325 → 300')}</ul>`) + seccion('BUG FIXES', `<ul>${li('Vi', li('Vida: 1 → 9'))}</ul>`);
  const nombres = ['Vi', 'Zac', 'Yelmo', 'Garra'], corto = l => l.map(c => [c.nombre, c.sentido, ...c.lineas]);
  const cambios = T.leerNotas(html, nombres);
  assert.deepEqual(corto(cambios), [['Vi', 'empeora', 'Maná total: 50 ⇒ 60'], ['Yelmo', 'mejora', 'Vida: 1 ⇒ 2'], ['Garra', 'mejora', 'Vida: 6% ⇒ 9%'], ['Época', 'mejora', 'Rerroleos: 2 ⇒ 3']]);
  assert.equal(cambios[0].porque, 'Pega & aguanta.');
  assert.deepEqual(corto(T.leerNotas(html, nombres, true)), [['Zac', 'empeora', 'Zac Shield: 325 ⇒ 300']]);
});

test('muestra las composiciones por puesto, con lo que les cambió el parche y el ajuste primero', async () => {
  const v = await V.tft(), jax = v.lista[0], hyperpop = v.lista.find(c => c.titulo === 'Hyperpop Seraphine');
  assert.equal(jax.nombre, 'Jax con Guardaespaldas');
  assert.match(jax.cara.img, /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/[\d.]+\/img\/tft-champion\/DA_Jax19\.png$/);
  assert.deepEqual(jax.cambios[0].detalles.map(d => [d.titulo, d.lineas.length]), [['Ajuste 19.2b, en inglés', 1], ['', 1]]);
  assert.deepEqual(hyperpop.temprano.filter(c => hyperpop.compra.some(g => g.lista.some(x => x.nombre === c.nombre))), []); // «solo para empezar» no repite a quien se queda
  assert.ok(hyperpop.compra[0].lista.find(c => c.nombre === 'Kobuko').cerrado);
  assert.deepEqual(v.cambios[0][1].slice(0, 2).map(c => c.nombre).sort(), ['Annie', 'Jax']);
  assert.deepEqual(v.cambios.map(([t]) => t).slice(-2), ['Objetos', 'Aumentos']);
});
