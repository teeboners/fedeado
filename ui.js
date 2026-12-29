// Dibuja lo que arma vista.js. Aquí no se decide nada.
const $ = s => document.querySelector(s);
const cuerpo = $('#cuerpo'), barra = $('#barra');

// Permite cortar al final de una sílaba las palabras que no caben bajo un icono, como «Desesperación».
const cortable = t => t.replace(/\S{11,}/g, p => p.replace(/([aeiouáéíóú])(?=[bcdfghjklmnñpqrstvyz][aeiouáéíóú])/gi, '$1\u00ad'));

// Crea un elemento. Los textos entran como texto, nunca como HTML: varios vienen de sitios que cualquiera puede editar.
function h(etiqueta, props = {}, ...hijos) {
  const [nombre, ...clases] = etiqueta.split('.'), e = document.createElement(nombre);
  if (clases.length) e.className = clases.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k.startsWith('--')) e.style.setProperty(k, v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
  return e;
}

// Cambia los hijos sin tocar los que siguen iguales: así no se pierden el desplazamiento ni las animaciones.
function poner(padre, nodos) {
  nodos = nodos.flat(Infinity).filter(Boolean);
  for (const c of [...padre.childNodes]) if (!nodos.includes(c)) c.remove();
  nodos.forEach((n, i) => { if (padre.childNodes[i] !== n) padre.insertBefore(n, padre.childNodes[i] ?? null); });
}

// Vuelve a dibujar una parte solo si cambiaron sus datos.
const partes = new Map();
function parte(id, datos, dibujar) {
  const llave = JSON.stringify(datos), antes = partes.get(id);
  if (antes?.llave === llave) return antes.nodo;
  const nodo = datos == null ? null : dibujar(datos, antes?.nodo);
  partes.set(id, { llave, nodo });
  return nodo;
}

const minuscula = t => t[0].toLowerCase() + t.slice(1);
const juntar = new Intl.ListFormat('es');
const entero = new Intl.NumberFormat('es-CL');
const pct = (n, dec = 0) => `${(n * 100).toLocaleString('es-CL', { minimumFractionDigits: dec, maximumFractionDigits: dec })}\u00a0%`;
const img = (x, clase, alt = '') => h(`img.${clase}`, { src: x.img, alt, title: x.nombre });
const seccion = (titulo, ...c) => h('section', {}, h('h2', {}, titulo), ...c);
const mensaje = (titulo, texto, boton) => h('div.mensaje', {}, h('h1', {}, titulo), h('p', {}, texto), boton);

// ---------- Piezas de una build ----------

const SENTIDO = { mejora: 'Mejoró', empeora: 'Empeoró', cambia: 'Cambió' };
const detalles = c => [c.porque && h('p', {}, c.porque), c.detalles.map(d => [d.titulo && h('h3', {}, d.titulo), h('ul', {}, d.lineas.map(l => h('li', {}, l)))])];
const cambios = lista => seccion(`Qué cambió en el parche ${lista[0].parche}`, lista.map(c => h('details.cambio', {}, h('summary', {}, `${c.nombre} ${SENTIDO[c.sentido].toLowerCase()}`), detalles(c))));
const losCambios = b => [b.cambio && { ...b.cambio, nombre: b.nombre }, b.rival?.cambio && { ...b.rival.cambio, nombre: b.rival.nombre }].filter(Boolean);

const cabeza = b => h('header.cabeza', {},
  img(b, 'retrato'),
  h('div', {}, h('h1', {}, b.nombre), h('p', {}, b.rival ? `${b.lineaNombre} contra ${b.rival.nombre}` : b.oro == null ? `${b.lineaNombre}, gana el ${pct(b.gana, 1)}` : b.lineaNombre)),
  b.oro != null && h('p.oro', {}, h('b', {}, entero.format(b.oro)), ' de oro'));

// En partida, breve: solo el porqué, si lo hay. Si sigues la build de otra persona, ningún estilo está activo.
function estilos(lista, elegir, breve) {
  if (!lista.length) return null;
  const a = lista.find(e => e.activo);
  const datos = !a ? '' : a.raro ? 'Casi nadie lo juega así: es una apuesta.' : a.gana ? `${a.conLoTuyo ? 'Con lo que ya tienes, gana' : 'Gana'} el ${pct(a.gana, 1)}. Lo eligen ${Math.round(a.cuota * 100)} de cada 100.` : 'Según los objetos que más se compran.';
  return h('div.estilos', {},
    h('div.fichas', { role: 'group', 'aria-label': 'Estilo de build' }, lista.map(e => h(`button${e.raro ? '.raro' : ''}`, { 'aria-pressed': String(e.activo), onclick: () => elegir(e.id) }, e.nombre))),
    a?.cambioDe && h('p.cambio-estilo', {}, `Cambió de ${a.cambioDe} a ${a.nombre}, porque lo que terminaste va por ahí. Si no lo quieres, toca otro estilo.`),
    a && (!breve || a.porque) && h('p', {}, a.sugerido && lista.length > 1 && h('b', {}, 'Sugerido. '), !breve && datos, a.porque && ` ${a.porque}.`));
}

const siguiendo = (r, dejar) => h('div.siguiendo', {}, h('p', {}, h('b', {}, 'Sigues la build de otras personas. '), r.contraste && `Por cómo va la partida convendría más ${r.contraste.nombre}: ${minuscula(r.contraste.porque)}.`), h('button.accion', { onclick: dejar }, 'Dejarla'));

const cantidad = o => o.veces > 1 ? `${o.nombre} (${o.veces})` : o.nombre;
const compra = o => h('li', {}, img(o, 'mini'), h('span', {}, cantidad(o)), o.costo && h('b', {}, entero.format(o.costo)));

const compran = o => `Lo compran ${Math.max(1, Math.round(o.cuota * 100))} de cada 100`;

// El próximo objeto se ilumina de abajo hacia arriba a medida que juntas su precio, en piezas y en oro.
function proximo(p, antes) {
  const { compra: c } = p, mismo = antes?.dataset.id === String(p.id);
  const e = mismo ? antes : h('section.proximo', { 'data-id': p.id }, h('div.luz', {}, img(p, 'apagada'), img(p, 'encendida')), h('div.texto'), h('div.ahora'));
  e.style.setProperty('--avance', c.avance);
  e.classList.toggle('alcanza', c.falta === 0);
  poner(e.querySelector('.texto'), [
    h('h1', {}, p.nombre), h('p.falta', {}, c.falta ? `Te faltan ${entero.format(c.falta)} de oro${c.minutos ? `, unos ${c.minutos} min` : ''}` : 'Ya te alcanza'),
    p.reemplaza && h('p', {}, h('b', {}, 'Cambio por cómo va la partida. '), `Antes convenía ${p.reemplaza}.`),
    p.deOtro && h('p', {}, h('b', {}, `Ojo: es un objeto de ${p.deOtro}.`)),
    p.porques.length || !p.cuota ? p.porques.slice(0, 2).map(t => h('p', {}, `${t}.`)) : h('p', {}, `${compran(p)} en este punto de la partida.`),
  ]);
  poner(e.querySelector('.ahora'), c.ahora.length ? [h('h2', {}, c.empieza ? 'Empieza con' : 'Compra ahora'), h('ul', {}, c.ahora.map(compra))] : []);
  return e;
}

// Lo que empezaste a pagar de otro estilo. Se ofrece aparte, para que cambiar de rumbo sea siempre una decisión tuya.
const empezado = o => h('div.empezado', {}, img(o, 'mini'), h('p', {}, h('b', {}, `O termina ${o.nombre}: `), `${o.falta ? `te faltan ${entero.format(o.falta)}` : 'ya te alcanza'}, es de ${o.deOtro}.`));

function plan(lista, enVivo) {
  const sigue = enVivo ? lista.findIndex(o => !o.hecho) : -1;
  return seccion(enVivo ? 'El plan completo' : 'La build', h('ol.plan', {}, lista.map((o, i) => h(`li${o.hecho ? '.hecho' : i === sigue ? '.sigue' : ''}`, {}, img(o, 'pieza'), h('span', {}, cortable(o.nombre))))));
}
const motivos = lista => lista.length ? seccion('Por qué estos en tu plan', h('ul.motivos', {}, lista.map(o => h('li', {}, h('b', {}, `${o.nombre}. `), `${o.porque}.`)))) : null;

// Lo que armaron otras personas contra tu mismo rival, en el orden en que lo compraron.
const builds = ({ rival, lista }, seguir) => seccion(`Builds de otras personas contra ${rival}`, lista.length ? [
  h('ul.builds', {}, lista.map(b => h('li', {},
    h('ol.plan', {}, b.objetos.map(o => h(`li${o.tienes ? '.tienes' : ''}`, {}, img(o, 'pieza'), h('span', {}, cortable(o.nombre))))),
    h('div.pie-build', {}, h('p', {}, b.contra !== rival && `La elegiste contra ${b.contra}. `, `Los tres primeros: ganaron ${b.win} de ${b.play} partidas (${pct(b.win / b.play)}).`),
      seguir && h('button.accion', { 'aria-pressed': String(b.sigues), onclick: () => seguir(b.sigues ? null : { ids: b.ids, play: b.play, win: b.win, contra: b.contra }) }, b.sigues ? 'Dejarla' : 'Seguir esta'))))),
  h('p.nota-builds', {}, 'Después del tercero hay pocas partidas: tómalo como ejemplo de cómo siguieron.')] : h('p', {}, 'Todavía hay muy pocas partidas de este enfrentamiento en el parche.'));

const otras = lista => lista.length ? seccion('También sirve', h('ul.filas', {}, lista.map(o => h('li', {}, img(o, 'pieza'), h('div', {}, h('strong', {}, o.nombre), h('p', {}, o.porque ? `${o.porque}.` : `${o.estilo ? `Es más de ${o.estilo}. ` : ''}${compran(o)}.`)))))) : null;

// ---------- Cómo va la partida ----------

const DUELO = { arriba: r => `Le vas ganando a ${r}`, parejo: r => `Tú y ${r} van a la par`, abajo: r => `${r} te va ganando` };
const dato = x => typeof x === 'number' ? entero.format(x) : x;
const saldo = n => n === 0 ? 'a la par' : `${entero.format(Math.abs(n))} ${n > 0 ? 'arriba' : 'abajo'}`;
const quien = j => h('b', {}, j.tu ? 'tú' : j.nombre);

const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const elEquipo = m => Math.abs(m.equipo) < 500 ? 'Los dos equipos llevan casi lo mismo.' : `Tu equipo va ${saldo(m.equipo)}${m.duelo ? '' : ' en objetos'}.`;

// Lo que se alcanza a leer entre una pelea y otra: tu duelo como una balanza, tu equipo y de quién cuidarse.
function pulso({ marcha: m, amenaza: a }) {
  const { duelo: d } = m;
  return seccion(d ? DUELO[d.estado](d.rival.nombre) : 'Cómo va la partida',
    d && h('div.balanza', {}, img(d.yo, 'cara', d.yo.nombre), h('div', { '--balanza': d.balanza }), img(d.rival, 'cara', d.rival.nombre)),
    d && h('p', {}, `En objetos vas ${saldo(d.oro)}`, d.niveles !== 0 && `, con ${cuantos(Math.abs(d.niveles), 'nivel', 'niveles')} ${d.niveles > 0 ? 'más' : 'menos'}`, d.antes && `; hace ${d.antes.hace} minutos ibas ${saldo(d.antes.oro)}`, '.',
      ' ', elEquipo(m)),
    !d && h('p', {}, elEquipo(m)),
    a && h('div.cuidado', {}, a.nombre !== d?.rival.nombre && img(a, 'cara'), h('p', {}, h('b', {}, `Cuidado con ${a.nombre}: `), `${a.porque}.`)));
}

// El detalle del duelo, para mirarlo con calma.
function marcha(m) {
  const { duelo: d, tuyo, suyo } = m;
  return seccion(d ? `Tú y ${d.rival.nombre}` : 'Quién va más fuerte',
    d && h('table.duelo', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, img(d.yo, 'cara', d.yo.nombre)), h('td'), h('th', { scope: 'col' }, img(d.rival, 'cara', d.rival.nombre)))),
      h('tbody', {}, d.filas.map(([n, a, b]) => h('tr', {}, h(`td${a > b && typeof a === 'number' ? '.mas' : ''}`, {}, dato(a)), h('th', { scope: 'row' }, n), h(`td${b > a && typeof b === 'number' ? '.mas' : ''}`, {}, dato(b)))))),
    d?.mato > 0 && h('p', {}, `${d.rival.nombre} te ha matado ${d.mato === 1 ? 'una vez' : `${d.mato} veces`}.`),
    !d && !tuyo && !suyo && h('p', {}, 'Por ahora nadie se despega del resto.'),
    (tuyo || suyo) && h('p', {}, 'Va más fuerte: ', suyo && [quien(suyo), ` en el otro equipo (${suyo.kda})`], suyo && tuyo && '; ', tuyo && [quien(tuyo), ` en el tuyo (${tuyo.kda})`], '.'));
}

// Cada rival ocupa tanto como el daño que se espera de él; el color dice de qué tipo es.
const equipo = q => seccion(`El otro equipo pega ${pct(q.mag)} mágico y ${pct(1 - q.mag)} físico`,
  h('ul.dano', {}, q.rivales.map(r => h('li', { '--peso': r.peso, '--mag': r.magico, title: `${r.nombre}: ${pct(r.peso)} del daño` }, img(r, 'cara', r.nombre)))),
  h('ul.rivales', {}, q.rivales.map(r => h('li', {}, img(r, 'cara'), h('div', {}, h('strong', {}, r.nombre), h('p', {}, `Nivel ${r.nivel}, ${r.kda}`, r.va && [', ', h('b', {}, r.va)])), h('div.terminados', {}, r.objetos.map(o => img(o, 'mini', o.nombre)))))));

const contra = (r, yo) => seccion(`Contra ${r.nombre}`,
  r.gana && h('p', {}, `${yo} le gana el ${pct(r.gana, 1)} de las veces, en ${entero.format(r.jugadas)} partidas.`),
  r.ventaja && h('p', {}, `Los primeros niveles favorecen a ${r.ventaja}.`),
  r.consejos.map(t => h('p.consejo', {}, t)));

const NOMBRES = { A: 'Golpe', P: 'Pasiva' };
const tecla = (k, clase = '') => h(`kbd${clase}`, {}, k);
const combo = pasos => h('span.teclas', {}, pasos.map(p => tecla(`${NOMBRES[p.tecla] ?? p.tecla}${p.veces > 1 ? ` ×${p.veces}` : ''}`)));

// En partida: la habilidad que toca subir y el combo que ya puedes hacer.
const sube = x => !x.luego && !x.combo ? null : h('div.subir', {},
  x.luego && [h('b', {}, x.ahora.length ? 'Sube ahora' : `Al nivel ${x.nivel}`), h('span.teclas', {}, x.ahora.length ? x.ahora.map(k => tecla(k, '.toca')) : tecla(x.luego[0]), h('span', {}, 'y después'), x.luego.slice(x.ahora.length ? 0 : 1).slice(0, 3).map(k => tecla(k)))],
  x.combo && [h('b', {}, 'Tu combo'), combo(x.combo)]);

const habilidades = x => seccion('Habilidades y combo',
  x.prioridad && h('p', {}, `Sube primero ${x.prioridad[0]}, después ${x.prioridad[1]} y al final ${x.prioridad[2]}. La R, siempre que puedas.`),
  x.orden.length ? h('ol.niveles', { 'aria-label': 'Qué subir en cada nivel' }, x.orden.map((k, i) => h(`li${k === 'R' ? '.erre' : ''}`, {}, h('b', {}, k), h('span', {}, i + 1)))) : null,
  [['Combo corto', x.combo.corto], ['Combo con la R', x.combo.completo]].map(([n, c]) => c && h('div.combo', {}, h('b', {}, n), combo(c.pasos), c.video && h('button.accion', { onclick: () => lol.pedir('video', c.video) }, 'Ver video'))));

const ritmo = r => seccion('Cuándo rinde más', h('p', {}, `En partidas ${r.mejor}s: gana el ${pct(r.corta, 1)} antes del minuto ${r.hasta} y el ${pct(r.larga, 1)} después del ${r.desde}.`));

const preparar = b => [
  b.runas.length ? seccion('Runas', h('ul.runas', {}, b.runas.map((r, i) => h(`li${i ? '' : '.clave'}`, {}, img(r, 'runa'), h('span', {}, r.nombre))))) : null,
  h('div.par', {},
    b.hechizos.length ? seccion('Hechizos', h('ul.lista', {}, b.hechizos.map(compra))) : null,
    b.inicio.length ? seccion('Primera compra', h('ul.lista', {}, b.inicio.map(compra))) : null),
];

const caras = (lista, alElegir) => h('ul.caras', {}, lista.map(c => h('li', {}, h('button', { onclick: () => alElegir(c), title: c.nombre, 'aria-label': c.nombre }, img(c, 'cara'), c.gana && h('span', {}, pct(c.gana, 1))))));

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dia = f => { const [, m, d] = f.split('-'); return `${+d} ${MESES[m - 1]}`; };
const pros = (lista, nombre) => seccion('Así lo arman los profesionales', lista.length
  ? h('ul.pros', {}, lista.map(p => h('li', {}, h('p', {}, h('strong', {}, p.jugador), ` de ${p.equipo}, ${p.gano ? 'ganó' : 'perdió'}`), h('p.donde', {}, `${p.torneo}, ${dia(p.fecha)}`), h('div', {}, p.objetos.map(o => img(o, 'mini', o.nombre))))))
  : h('p', {}, `Nadie jugó ${nombre} en las ligas grandes durante los últimos cinco meses.`));

// ---------- Pedidos a internet ----------

// Guarda cada respuesta mientras se mira esa pantalla, y vuelve a pintar cuando llega.
const pedidos = new Map();
function traer(que, dato) {
  const k = JSON.stringify([que, dato]);
  if (!pedidos.has(k)) {
    pedidos.set(k, {});
    lol.pedir(que, dato).then(valor => pedidos.set(k, { valor }), e => pedidos.set(k, { error: e.message })).then(() => { pintar(); pie(); });
  }
  return { ...pedidos.get(k), otra: () => { pedidos.delete(k); pintar(); } };
}
const espera = (r, texto) => r.error
  ? mensaje('No se pudo cargar', `${r.error}.`, h('button.accion', { onclick: r.otra }, 'Reintentar'))
  : h('p.espera', { role: 'status' }, texto);

function losPros(b) {
  const r = traer('pros', b.clave);
  return r.valor ? parte('pros', [r.valor, b.nombre], ([l, n]) => pros(l, n)) : r.error ? null : h('p.espera', {}, 'Buscando partidas de profesionales…');
}

// ---------- Pantallas ----------

const estado = { ver: 'meta', parte: 'ahora', vista: { tipo: 'reposo' }, linea: 'mid', mini: false, atajo: null, abierto: null, comp: null, guia: 'rondas', donde: {}, tft: 'jugar' };
const comunes = b => [parte('habilidades', b.habilidades, habilidades), parte('ritmo', b.ritmo, ritmo)];

function verPartida(v) {
  if (v.tipo === 'reposo') return [mensaje('Sin partida en curso', v.cliente ? 'Cuando entres a la selección de campeones, aquí verás a quién elegir y qué armar.' : 'Abre el cliente de League of Legends. Esta ventana se entera sola cuando empiezas una partida.')];
  if (v.tipo === 'cargando') return [h('p.espera', { role: 'status' }, 'Leyendo la partida…')];
  if (v.tipo === 'aviso') return [mensaje('Sin recomendaciones aquí', v.texto)];
  if (v.tipo === 'error') return [mensaje('No se pudo armar la build', `${v.texto}. Se reintenta solo.`)];
  // Las piezas ya dibujadas se reutilizan: lo que hacen al tocarlas mira el estado de ese momento, no el de cuando se dibujaron.
  const elegir = id => {
    const b = estado.vista.build ?? estado.vista;
    b.estilos.forEach(e => { e.activo = e.id === id; }); // se marca de inmediato; la build llega enseguida
    pintar(); lol.pedir('estilo', id);
  };
  const seguir = receta => { cuerpo.scrollTop = 0; estado.parte = 'ahora'; pintar(); lol.pedir('seguir', receta); };
  if (v.tipo === 'seleccion') return verSeleccion(v, elegir, r => lol.pedir('seguir', r));
  const cambiar = p => { estado.parte = p; cuerpo.scrollTop = 0; pintar(); };
  return [
    parte('cabeza', { nombre: v.nombre, img: v.img, lineaNombre: v.lineaNombre, rival: v.rival && { nombre: v.rival.nombre }, oro: v.oro }, cabeza),
    parte('partes', estado.parte, p => h('div.partes', { role: 'group', 'aria-label': 'Qué ver de la partida' }, Object.entries({ ahora: 'Ahora', builds: 'Builds', rivales: 'Rivales' }).map(([id, n]) => h('button', { 'aria-pressed': String(id === p), onclick: () => cambiar(id) }, n)))),
    ...{
      ahora: () => [
        v.receta && parte('siguiendo', v.receta, r => siguiendo(r, () => seguir(null))),
        parte('estilos', v.estilos, l => estilos(l, elegir, true)),
        v.proximo ? parte('proximo', v.proximo, proximo) : mensaje('Build completa', 'Ya tienes todos los objetos. Con el oro que sobra, compra un elixir.'),
        parte('empezado', v.empezado, empezado), parte('sube', v.sube, sube),
        parte('pulso', v.marcha && { marcha: v.marcha, amenaza: v.equipo?.amenaza }, pulso), parte('plan', v.plan, l => plan(l, true)),
      ],
      builds: () => [parte('builds', v.builds, b => builds(b, seguir)), parte('motivos', v.plan.filter(o => o.porque), motivos), parte('otras', v.otras, otras), parte('habilidades', v.habilidades, habilidades), losPros(v)],
      rivales: () => [
        parte('marcha', v.marcha, marcha), parte('equipo', v.equipo, equipo), parte('contra', v.rival && [v.rival, v.nombre], ([r, n]) => contra(r, n)),
        parte('cambios', losCambios(v), l => l.length ? cambios(l) : null), parte('ritmo', v.ritmo, ritmo),
      ],
    }[estado.parte](),
  ];
}

function verSeleccion(v, elegir, seguir) {
  const b = v.build, fila = c => h('li', {}, img(c, 'pieza'), h('div', {}, h('strong', {}, c.nombre), h('p', {}, `Puesto ${c.puesto}. `, c.porque ? `${c.porque}.` : `${c.contra ? `Contra ${v.rival.nombre} gana` : 'Gana'} el ${pct(c.gana, 1)}.`)));
  return [
    parte('turno', [v.lineaNombre, v.rival, !!b], ([l, r, hay]) => hay ? null : h('header.cabeza', {}, h('div', {}, h('h1', {}, v.picks ? `Te toca ${l}` : l), h('p', {}, r ? `Tu rival más probable es ${r.nombre}` : v.picks ? 'Todavía no se ve a tu rival' : 'Elige un campeón para ver su build')), r && img(r, 'retrato'))),
    b?.receta && parte('siguiendo', b.receta, r => siguiendo(r, () => seguir(null))),
    b && armada(b, elegir, 'sel', seguir),
    parte('picks', v.picks, p => h('div.grupo', {}, p.tuyos.length ? seccion('De los que ya juegas', h('ul.filas', {}, p.tuyos.map(fila))) : null, p.mejores.length ? seccion('Lo mejor para esta partida', h('ul.filas', {}, p.mejores.map(fila))) : null)),
  ];
}

// La build de un campeón fuera de la partida.
const armada = (b, elegir, id, seguir) => [
  parte(`${id}cabeza`, b, cabeza), parte(`${id}estilos`, b.estilos, l => estilos(l, elegir)), parte(`${id}plan`, b.plan, l => plan(l, false)), parte(`${id}builds`, b.builds, x => builds(x, seguir)),
  parte(`${id}preparar`, b, x => h('div.grupo', {}, preparar(x))), ...comunes(b),
  parte(`${id}contra`, b.rival && [b.rival, b.nombre], ([r, n]) => contra(r, n)), parte(`${id}cambios`, losCambios(b), l => l.length ? cambios(l) : null),
];

function verMeta() {
  if (estado.abierto) return verCampeon(estado.abierto);
  const r = traer('meta', estado.linea), m = r.valor;
  const abrir = c => { estado.abierto = { clave: c.clave, linea: estado.linea }; cuerpo.scrollTop = 0; pintar(); };
  const fila = c => h('li', {}, h('button.campeon', { onclick: () => abrir(c) }, h('span.puesto', {}, c.puesto), img(c, 'pieza'), h('strong', {}, c.nombre), h('span', {}, `gana ${pct(c.gana, 1)}`), h('span.sube', {}, c.sube == null ? 'nuevo' : c.sube > 0 ? `subió ${c.sube}` : c.sube < 0 ? `bajó ${-c.sube}` : 'igual')));
  return [
    parte('lineas', estado.linea, l => h('div.fichas', { role: 'group', 'aria-label': 'Línea' }, Object.entries({ top: 'Top', jungle: 'Jungla', mid: 'Mid', adc: 'ADC', support: 'Soporte' }).map(([id, n]) => h('button', { 'aria-pressed': String(id === l), onclick: () => { estado.linea = id; pintar(); } }, n)))),
    ...m ? [
      parte('mejores', m.mejores, l => seccion('Lo más fuerte del parche', h('ol.ranking', {}, l.map(fila)))),
      m.tuyos.length ? parte('tuyos', m.tuyos, l => seccion('De los que ya juegas', h('ol.ranking', {}, l.map(fila)))) : null,
      m.torneos?.length ? parte('torneos', m.torneos, l => seccion('Lo más jugado por los profesionales', caras(l, abrir), h('p', {}, 'En ligas grandes, desde hace dos meses y medio. El número es cuánto ganan.'))) : null,
      parte('todos', m.todos, l => seccion('Todos los de la línea', caras(l, abrir))),
    ] : [espera(r, 'Buscando lo más fuerte del parche…')],
  ];
}

function verCampeon(a) {
  const r = traer('build', a), b = r.valor;
  const volver = h('button.volver', { onclick: () => { estado.abierto = null; pintar(); } }, 'Volver al meta');
  if (!b) return [volver, espera(r, 'Buscando la build…')];
  const ajustar = x => { estado.abierto = { ...estado.abierto, ...x }; pintar(); }, contraA = c => ajustar({ rival: c.clave });
  const todos = traer('meta', a.linea).valor?.todos.filter(c => c.clave !== a.clave) ?? [];
  return [
    volver, armada(b, id => ajustar({ estilo: id }), 'meta'),
    parte('contras', b.contras, x => h('div.grupo', {}, x.cuesta.length ? seccion('Le cuesta contra', caras(x.cuesta, contraA)) : null, x.facil.length ? seccion('Le va bien contra', caras(x.facil, contraA)) : null)),
    losPros(b),
    parte('rivales', todos, l => l.length ? seccion('Elige un rival y la build se ajusta', caras(l, contraA)) : null),
  ];
}

const nota = c => h('details.nota', {}, h('summary', {}, c.img ? img(c, 'pieza') : null, h('strong', {}, c.nombre), h('span', {}, SENTIDO[c.sentido])), detalles(c));

function verParche() {
  const r = traer('parche'), p = r.valor;
  if (!p) return [espera(r, 'Leyendo las notas del parche…')];
  return [
    p.falta && h('p', {}, `Riot todavía no publica las notas del parche ${p.vigente}. Estas son las anteriores.`),
    ...p.lista.map(x => parte(`parche${x.parche}`, x, () => h('article', {},
      h('header.cabeza', {}, h('div', {}, h('h1', {}, `Parche ${x.parche}`)), h('button.accion', { onclick: () => lol.pedir('notas', x.parche) }, 'Leer las notas de Riot')),
      x.tuyos.length ? seccion('De los que ya juegas', x.tuyos.map(nota)) : h('p', {}, 'Nada cambió en los campeones que más juegas.'),
      x.otros.length ? seccion('Los demás', x.otros.map(nota)) : null, x.objetos.length ? seccion('Objetos y runas', x.objetos.map(nota)) : null))),
  ];
}

// ---------- Teamfight Tactics ----------

// Con su nombre debajo: quien vuelve al juego no reconoce las caras del set nuevo. El candado es el mismo que usa el juego.
const fichas = lista => h('ul.quienes', {}, lista.map(c => h(`li${c.cerrado ? '.cerrado' : ''}`, {}, img(c, 'cara'), h('span', {}, cortable(c.nombre)))));
const componentes = lista => h('ol.quienes.piezas', {}, lista.map(c => h('li', {}, img(c, 'pieza'), h('span', {}, cortable(c.nombre)))));
const pasos = lista => h('ul.lista', {}, lista.map(p => h('li', {}, img(p, 'mini'), h('p', {}, h('b', {}, `${p.nombre}: `), `${p.como}.`))));

const monedas = oro => h('span.monedas', { role: 'img', 'aria-label': `Que te queden ${oro} de oro`, title: `Que te queden ${oro} de oro` }, [10, 20, 30, 40, 50].map(n => h(`i${n <= oro ? '.llena' : ''}`)));
const ronda = r => h('li', { 'data-tono': r.tono }, h('strong', {}, r.ronda), h('div', {},
  h('p.accion-ronda', {}, h('b', {}, r.accion), r.oro != null && monedas(r.oro)), r.texto && h('p', {}, r.texto),
  r.caras?.length > 0 && fichas(r.caras), r.piezas && componentes(r.piezas), r.pasos && pasos(r.pasos),
  r.aumento && h('p', {}, h('b', {}, 'Aumento: '), r.aumento)));

const copiar = (e, codigo) => { lol.pedir('copiar', codigo); e.currentTarget.textContent = 'Copiado'; };
const lasRondas = c => h('div.grupo', {},
  c.codigo && h('div.siguiendo', {}, h('p', {}, h('b', {}, 'Antes de empezar: '), 'pega este equipo en el Planificador del juego y activa sus recordatorios. La tienda te marcará a quién comprar.'), h('button.accion', { onclick: e => copiar(e, c.codigo) }, 'Copiar equipo')),
  h('p', {}, 'Cada moneda son 10 de oro que te tienen que quedar. Guardadas, pagan 1 extra por ronda, hasta 5.'),
  h('ol.rondas', {}, c.rondas.map(ronda)));

const COPIAS = { 3: 'Hasta 3 estrellas, con 9 copias', 2: 'Hasta 2 estrellas, con 3 copias', 1: 'Con una copia basta' };
const aComprar = c => h('div.grupo', {},
  c.compra.map(g => seccion(COPIAS[g.estrellas], fichas(g.lista))),
  c.desbloqueos.length ? seccion('Los del candado se desbloquean así', pasos(c.desbloqueos), h('p', {}, 'Guarda al menos una copia de cada uno: sin ella, aparecen cada vez menos.')) : null,
  c.temprano.length ? seccion('Solo para empezar', fichas(c.temprano), h('p', {}, 'Véndelos cuando lleguen los de arriba.')) : null,
  seccion('No compres', h('p', {}, 'A nadie más. La excepción es la fase 2: ahí cualquier pareja te ayuda a perder menos vida.')),
  c.cambios.length ? seccion('Qué cambió en este parche', c.cambios.map(nota)) : null);

const losObjetos = c => h('div.grupo', {},
  seccion('Del carrusel, en este orden', componentes(c.pide)),
  seccion('Quién lleva cada objeto', h('ul.equipan', {}, c.objetos.map(u => h('li', {}, h('div', {}, img(u, 'pieza'), h('strong', {}, u.nombre)), h('ul', {}, u.objetos.map(o => h('li', {}, img(o, 'pieza'), h('div', {}, o.de.map(p => img(p, 'chica', p.nombre))), h('span', {}, cortable(o.nombre))))))))),
  c.mientras.length ? seccion(`Mientras no sale ${c.carga}`, fichas(c.mientras), h('p', {}, 'Dale sus objetos a uno de estos. Cuando lo vendas, vuelven a tu banca.')) : null);

function elegirComp(c) {
  estado.comp = c && { id: c.id, titulo: c.titulo }; estado.guia = 'rondas'; estado.donde = {}; cuerpo.scrollTop = 0;
  lol.pedir('comp', estado.comp); pintar();
}

function verTft() {
  const r = traer('tft'), t = r.valor;
  if (!t) return [espera(r, 'Buscando qué se juega en TFT…')];
  const c = estado.comp && (t.lista.find(x => x.id === estado.comp.id) ?? t.lista.find(x => x.titulo === estado.comp.titulo));
  if (c) return verComp(c);
  const cambiar = x => { estado.tft = x; cuerpo.scrollTop = 0; pintar(); };
  const fila = x => h('li', {}, h('button.campeon.comp', { onclick: () => elegirComp(x) }, img(x.cara, 'pieza'), h('span', {}, h('strong', {}, x.nombre), h('span', {}, `Rolea en nivel ${x.nivel}${x.desbloqueos.length ? `, ${cuantos(x.desbloqueos.length, 'candado', 'candados')}` : ''}`)), h('span.piden', {}, x.pide.slice(0, 2).map(p => img(p, 'chica', p.nombre))), h('span.puesto', {}, pct(x.top4))));
  const hay = t.lista.filter(x => ['S', 'A'].includes(x.tier)), grupos = hay.length ? [[`Las más fuertes del ${t.parche}`, hay.filter(x => x.tier === 'S')], ['También convienen', hay.filter(x => x.tier === 'A')]] : [[`Las más fuertes del ${t.parche}`, t.lista.slice(0, 12)]];
  return [
    estado.comp && h('p', {}, 'La composición que seguías ya casi no se juega. Elige otra.'),
    parte('tftque', estado.tft, q => h('div.fichas', { role: 'group', 'aria-label': 'Qué ver de TFT' }, Object.entries({ jugar: 'Qué jugar', cambios: 'Qué cambió' }).map(([id, n]) => h('button', { 'aria-pressed': String(id === q), onclick: () => cambiar(id) }, n)))),
    ...estado.tft === 'jugar' ? [
      parte('tftlista', [t.parche, grupos], () => h('div.grupo', {},
        h('p', {}, 'Elige una y repítela varias partidas. Si dudas, la que use los componentes que ya te salieron (los iconos) y tenga menos candados, que son campeones por desbloquear. El porcentaje es cuántas veces termina entre los 4 primeros.'),
        grupos.map(([n, l]) => l.length ? seccion(n, h('ol.ranking', {}, l.map(fila))) : null))),
    ] : [
      parte('tftcambios', [t.parche, t.ajuste, t.cambios], ([p, ajuste, l]) => h('article', {},
        h('header.cabeza', {}, h('div', {}, h('h1', {}, `TFT ${p}`)), h('button.accion', { onclick: () => lol.pedir('notasTft', p) }, 'Leer las notas de Riot')),
        ajuste.length ? h('p', {}, `Lo último: Riot ajustó a ${juntar.format(ajuste)} a mitad de parche.`) : null,
        l.length ? l.map(([n, x]) => seccion(n, x.map(nota))) : h('p', {}, 'No se pudieron leer los cambios de este parche.'))),
    ],
  ];
}

// En plena partida se va y se vuelve entre las tres partes: cada una recuerda por dónde ibas.
function verGuia(id) { estado.donde[estado.guia] = cuerpo.scrollTop; estado.guia = id; pintar(); cuerpo.scrollTop = estado.donde[id] ?? 0; }

const verComp = c => [
  h('button.volver', { onclick: () => elegirComp(null) }, 'Elegir otra'),
  parte('compcabeza', [c.cara, c.nombre, c.rasgos], ([x, n, r]) => h('header.cabeza', {}, img(x, 'retrato'), h('div', {}, h('h1', {}, n), h('p', {}, r.join(', '))))),
  parte('compguia', estado.guia, g => h('div.partes.fija', { role: 'group', 'aria-label': 'Qué ver de la composición' }, Object.entries({ rondas: 'Rondas', comprar: 'Comprar', objetos: 'Objetos' }).map(([id, n]) => h('button', { 'aria-pressed': String(id === g), onclick: () => verGuia(id) }, n)))),
  parte('compparte', [estado.guia, c], () => ({ rondas: lasRondas, comprar: aComprar, objetos: losObjetos })[estado.guia](c)),
];

// ---------- Ventana ----------

function pintar() {
  const v = estado.vista, reducida = estado.mini;
  document.body.classList.toggle('reducida', reducida);
  document.body.classList.toggle('enpartida', estado.ver === 'partida' && v.tipo === 'partida');
  $('#mini').ariaLabel = $('#mini').title = reducida ? 'Ampliar' : 'Reducir';
  document.querySelectorAll('[data-ver]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ver === estado.ver)));
  poner(cuerpo, reducida ? [v.proximo && parte('proximo', v.proximo, proximo)] : { partida: () => verPartida(v), meta: verMeta, parche: verParche, tft: verTft }[estado.ver]());
  if (reducida) lol.pedir('alto', barra.offsetHeight + cuerpo.scrollHeight);
}

let altura = 0; // por dónde ibas al reducir la ventana

function ver(cual) {
  const misma = estado.ver === cual;
  if (misma && !estado.mini) { estado.abierto = null; if (cual === 'tft') elegirComp(null); } // tocar «Meta» o «TFT» de nuevo vuelve a la lista
  if (!misma || !estado.mini) altura = cuerpo.scrollTop = 0;
  estado.ver = cual; lol.pedir('enTft', cual === 'tft');
  if (estado.mini) reducir(false); else pintar();
  pie();
}

function reducir(si) {
  if (si) altura = cuerpo.scrollTop;
  estado.mini = si; lol.pedir('mini', si);
  if (!si) lol.pedir('alto', 0);
  pintar();
  if (!si) cuerpo.scrollTop = altura;
}

async function pie() {
  const tft = estado.ver === 'tft', f = await lol.pedir('frescura', tft).catch(() => null), min = f?.t && Math.round((Date.now() - f.t) / 6e4);
  const hace = min == null ? '' : min < 2 ? 'recién actualizado' : min < 90 ? `actualizado hace ${min} min` : min < 2880 ? `actualizado hace ${Math.round(min / 60)} h` : `actualizado hace ${Math.round(min / 1440)} días`;
  $('#pie').replaceChildren(f ? `${f.enLinea ? '' : 'Sin conexión. '}${tft ? 'TFT' : 'Parche'} ${f.parche}${hace && `, ${hace}`}` : 'Sin conexión y sin datos guardados todavía', h('span', {}, tft ? 'OP.GG y Riot' : 'OP.GG, Leaguepedia y Riot'));
}

const enJuego = v => v.tipo !== 'reposo';
function recibir(v) {
  const cambia = enJuego(v) !== enJuego(estado.vista);
  estado.vista = v;
  if (cambia) { estado.ver = enJuego(v) ? 'partida' : 'meta'; estado.abierto = null; estado.parte = 'ahora'; cuerpo.scrollTop = 0; }
  if (estado.ver === 'partida' || cambia || estado.mini) pintar();
  pie();
}

document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => ver(b.dataset.ver)));
$('#mini').addEventListener('click', () => reducir(!estado.mini));
$('#ocultar').addEventListener('click', () => lol.pedir('ocultar'));

let desde = null;
barra.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; desde = [e.screenX, e.screenY]; barra.setPointerCapture(e.pointerId); lol.pedir('agarrar'); });
// Se suelta con cualquiera de los tres avisos: si se perdiera el único, la ventana quedaría pegada al mouse.
const soltar = () => { if (desde) { desde = null; lol.pedir('soltar'); } };
barra.addEventListener('pointermove', e => { if (!e.buttons) soltar(); else if (desde) lol.pedir('mover', [e.screenX - desde[0], e.screenY - desde[1]]); });
barra.addEventListener('pointerup', soltar);
barra.addEventListener('lostpointercapture', soltar);

lol.alCambiar(recibir);
lol.pedir('inicio').then(i => {
  Object.assign(estado, { linea: i.linea, atajo: i.atajo, mini: i.mini, comp: i.comp, ver: i.tft ? 'tft' : estado.ver });
  $('#ocultar').title = i.atajo ? `Ocultar. Vuelve con ${i.atajo}` : 'Ocultar. Vuelve desde el icono junto al reloj';
  recibir(i.vista); pintar(); pie();
});
// Lo que ya se pidió vale media hora: la app puede quedar abierta días y el meta se mueve. Lo que se está siguiendo no cambia a mitad de una partida.
setInterval(() => { if (!estado.abierto && !(estado.ver === 'tft' && estado.comp)) pedidos.clear(); if (estado.ver !== 'partida') pintar(); }, 30 * 6e4);
setInterval(pie, 6e4);
