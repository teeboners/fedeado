import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as D from './datos.js';

test('lee el formato compacto de OP.GG', () => {
  const texto = 'class R: data\nclass D: ids,win,nota,gano\n\nR([D([3748,3071],0.51,"Hidra \\"Titánica\\", con coma",true),D([],-2,null,false)])';
  assert.deepEqual(D.leerOpgg(texto), { data: [{ ids: [3748, 3071], win: 0.51, nota: 'Hidra "Titánica", con coma', gano: true }, { ids: [], win: -2, nota: null, gano: false }] });
  assert.deepEqual(D.leerOpgg('{"a":1}'), { a: 1 });
  assert.throws(() => D.leerOpgg('class R: data\n\nR(<html>)'), /cambió su formato/);
});

test('numera los parches como Riot', () => {
  assert.equal(D.parche('16.24.1'), '26.24');
  assert.equal(D.anterior('26.24'), '26.23');
  assert.equal(D.anterior('27.1'), '26.24');
});

test('lee las notas del parche y las separa por sección', () => {
  const cambio = (n, li) => `<h3 class="change-title" id="x"><a href="#">${n}</a></h3><blockquote class="blockquote context">Porque sí &amp; ya</blockquote><h4 class="change-detail-title">Q: Golpe</h4><ul><li><strong>Da&#241;o:</strong> ${li}</li></ul>`;
  const n = D.leerNotas(`<h2 id="patch-champions">C</h2>${cambio('Briar', '60 ⇒ 50')}${cambio('Vayne', '10 ⇒ 20')}<h2 id="patch-items">O</h2>${cambio('Guantelete', '1 ⇒ 2')}<h2 id="patch-bugfixes">B</h2>${cambio('Error', '1 ⇒ 2')}`);
  assert.deepEqual(n.campeones.map(c => [c.nombre, c.sentido]), [['Briar', 'empeora'], ['Vayne', 'mejora']]);
  assert.equal(n.campeones[0].porque, 'Porque sí & ya');
  assert.deepEqual(n.campeones[0].detalles, [{ titulo: 'Q: Golpe', lineas: ['Daño: 60 ⇒ 50'] }]);
  assert.deepEqual(n.objetos.map(o => o.nombre), ['Guantelete']);
});

test('junta guías dándole doble peso al rival real', () => {
  const guia = (play, win) => ({ puestos: [[{ id: 1, play, win }]], finales: [], combos: [{ ids: [1, 2], play, win }], botas: [] });
  const j = D.juntarGuias([guia(10, 6), guia(100, 50)]);
  assert.deepEqual(j.puestos[0], [{ id: 1, play: 120, win: 62 }]);
  assert.deepEqual(j.combos, [{ ids: [1, 2], play: 120, win: 62 }]);
});

test('en ARAM manda lo que se arma en ARAM', () => {
  const objetos = new Map([[1, { clase: 'apoyo' }], [2, { clase: 'tanque' }]]), l = (id, play) => [{ id, play, win: play / 2 }];
  const m = D.mezclarAram({ puestos: [l(1, 1000)], finales: [], botas: l(5, 10) }, { puestos: Array(5).fill(l(2, 50)), botas: [], jugadas: 100, gana: 0.5 }, objetos);
  assert.deepEqual(m.puestos[0].map(x => [x.id, x.play]), [[2, 750], [1, 250]]);
  assert.equal(m.estilos.sort((a, b) => b.cuota - a.cuota)[0].nombre, 'TANK');
});

test('sin estilos publicados, los saca de los objetos que se compran', () => {
  const objetos = new Map([[1, { clase: 'tirador' }], [2, { clase: 'tanque' }]]);
  const { deducidos, estilos } = D.deducirEstilos([{ id: 1, play: 90 }, { id: 2, play: 10 }], { jugadas: 200, gana: 0.5 }, objetos);
  assert.ok(deducidos);
  assert.deepEqual(estilos.filter(e => e.cuota).map(e => [e.nombre, e.cuota, e.play]), [['TANK', 0.1, 20], ['MARKSMAN', 0.9, 180]]);
});

test('sin red usa la última copia, y si no hay ninguna lo dice', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fedeado-'));
  D.usarCarpeta(dir);
  const falla = async () => { throw new Error('sin red'); };
  assert.equal(await D.guardado('a', 1, async () => 'nuevo'), 'nuevo');
  assert.equal(await D.guardado('a', 1, falla), 'nuevo'); // todavía vale: no la vuelve a pedir
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ t: 0, v: 'viejo' }));
  assert.equal(await D.guardado('b', 1, falla), 'viejo');
  fs.writeFileSync(path.join(dir, 'c.json'), '{"t":1,"v'); // se cortó la luz a mitad de la escritura
  assert.equal(await D.guardado('c', 1, async () => 'sana'), 'sana');
  await assert.rejects(D.guardado('d', 1, falla), /sin red/);
  fs.rmSync(dir, { recursive: true });
});

test('sin las notas de TFT, la guía sale igual', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fedeado-')), red = globalThis.fetch;
  for (const f of ['version.json', 'tft.json', 'tft-TFTSet19.json']) fs.copyFileSync(path.join('pruebas/datos', f), path.join(dir, f));
  D.usarCarpeta(dir);
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  const t = await D.tft();
  assert.deepEqual([t.notas, t.parche, t.composiciones.length], [null, '19.2b', 6]);
  assert.equal(D.paginaTft('19.2b'), 'https://teamfighttactics.leagueoflegends.com/es-mx/news/game-updates/teamfight-tactics-patch-19-2/');
  globalThis.fetch = red;
  fs.rmSync(dir, { recursive: true });
});
