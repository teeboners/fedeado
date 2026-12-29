// La ventana flotante: queda siempre encima sin quitarle el foco al juego, y mira el cliente de LoL cada pocos segundos.
import { app, BrowserWindow, clipboard, globalShortcut, ipcMain, Menu, screen, shell, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import * as D from './datos.js';
import * as R from './riot.js';
import * as V from './vista.js';

const ANCHO = 380, ALTO = 880, BARRA = 40, MARGEN = 16, CADA = 2500;
const aqui = nombre => path.join(import.meta.dirname, nombre), ICONO = aqui('icono.ico');
const limitar = (n, min, max) => Math.max(min, Math.min(max, n));

const archivo = path.join(app.getPath('userData'), 'ajustes.json');
const ajustes = { linea: 'mid', mini: false, tft: false, comp: null }; // tft: si se cerró en esa pestaña; comp: la composición elegida
try { Object.assign(ajustes, JSON.parse(fs.readFileSync(archivo, 'utf8'))); } catch { /* primera vez */ }
const guardar = cambios => { Object.assign(ajustes, cambios); fs.writeFileSync(archivo, JSON.stringify(ajustes)); };

let win, tray, reloj, atajo = null, ocupado = false;
let vista = { tipo: 'reposo', cliente: false }, enviada = '', mia = null, memoria = {}; // mia: el estilo o la build que eligió quien juega

// ---------- Ventana ----------

// La primera vez abre en el otro monitor, para no tapar el juego. Después, donde se dejó.
function lugar() {
  const principal = screen.getPrimaryDisplay(), otra = screen.getAllDisplays().find(d => d.id !== principal.id), w = (otra ?? principal).workArea;
  const { x = otra ? w.x + MARGEN : w.x + w.width - ANCHO - MARGEN, y = w.y + MARGEN } = ajustes;
  const a = screen.getDisplayMatching({ x, y, width: ANCHO, height: BARRA }).workArea; // si ese monitor ya no está, el más cercano
  return { x: limitar(x, a.x, a.x + a.width - ANCHO), y: limitar(y, a.y, a.y + a.height - BARRA), width: ANCHO, height: Math.min(ALTO, a.height - MARGEN * 2) };
}

const mostrar = () => { win.showInactive(); win.moveTop(); };
const alternar = () => win.isVisible() ? win.hide() : mostrar();

function abrir() {
  win = new BrowserWindow({
    ...lugar(), title: 'Fedeado', icon: ICONO, show: false, frame: false, resizable: false, maximizable: false, fullscreenable: false,
    focusable: false, skipTaskbar: true, backgroundColor: '#17302E', webPreferences: { preload: aqui('preload.cjs') },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.once('ready-to-show', mostrar);
  win.loadFile(aqui('index.html'));

  tray = new Tray(ICONO);
  tray.setToolTip('Fedeado');
  tray.on('click', alternar);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Mostrar u ocultar', click: alternar }, { label: 'Cerrar Fedeado', click: () => app.quit() }]));
  if (globalShortcut.register('Control+Alt+L', alternar)) atajo = 'Ctrl+Alt+L';
}

// ---------- Lo que pide la pantalla ----------

const mios = async () => new Map(await D.guardado('maestria', 1, R.maestria).catch(() => []));
const ultimoParche = () => D.guardado('ultima-version', 1, R.ultimaVersion).then(v => v && D.parche(v)).catch(() => null);

const elegir = que => { mia = { clave: vista.clave ?? vista.build?.clave, ...que }; mirar(); };

let agarre = null;
const acciones = {
  inicio: () => ({ vista, linea: ajustes.linea, mini: ajustes.mini, tft: ajustes.tft, comp: ajustes.comp, atajo }),
  frescura: D.frescura,
  meta: async linea => { guardar({ linea }); return V.metaDe(linea, await mios()); },
  build: V.armar,
  pros: V.pros,
  parche: async () => V.parche(await mios(), await ultimoParche()),
  notas: async p => shell.openExternal((await D.notas(p)).url),
  tft: V.tft,
  notasTft: p => shell.openExternal(D.paginaTft(String(p))),
  comp: comp => guardar({ comp }),
  enTft: si => { if (si !== ajustes.tft) guardar({ tft: si }); },
  // Desde aquí, porque una ventana que no toma el foco no puede usar el portapapeles del navegador.
  copiar: codigo => /^02[\da-f]{30}TFTSet\d+$/.test(codigo) && clipboard.writeText(codigo),
  video: url => /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]+$/.test(url) && shell.openExternal(url),
  estilo: estilo => elegir({ estilo }),
  seguir: receta => elegir({ receta }), // la build de otra persona; sin nada, vuelve a la sugerida
  mini: mini => guardar({ mini }),
  // En modo reducido la ventana mide lo que mide su contenido; sin número, vuelve a su alto normal.
  alto: px => { const b = win.getBounds(); win.setBounds({ ...b, width: ANCHO, height: px ? limitar(Math.ceil(px), BARRA, ALTO) : lugar().height }); },
  ocultar: () => win.hide(),
  // Se arrastra a mano: con el arrastre del sistema, una ventana que no toma el foco no sigue bien al mouse.
  agarrar: () => { agarre = win.getBounds(); },
  mover: ([dx, dy]) => agarre && win.setBounds({ ...agarre, x: agarre.x + dx, y: agarre.y + dy }),
  soltar: () => { agarre = null; const { x, y } = win.getBounds(); guardar({ x, y }); },
};
ipcMain.handle('pedir', (_, que, dato) => acciones[que](dato));

// ---------- Mirar la partida ----------

function enviar(v) {
  const texto = JSON.stringify(v);
  if (texto === enviada) return;
  enviada = texto; vista = v;
  if (!win.isDestroyed()) win.webContents.send('vista', v);
}

async function mirar() {
  if (ocupado) return;
  ocupado = true; clearTimeout(reloj);
  const elegido = mia, fase = await R.fase(), cargando = () => { if (vista.tipo === 'reposo') enviar({ tipo: 'cargando' }); };
  let v = null;
  try {
    if (fase === 'ChampSelect') {
      cargando();
      const s = await R.seleccion().catch(() => null); // se cierra un instante antes de cambiar de fase
      v = s ? await V.enSeleccion(s, { mios: await mios(), mia, linea: ajustes.linea }) : vista;
    } else {
      const d = await R.partida();
      if (d) { cargando(); v = await V.enPartida(d, { mia, memoria }); }
      else if (['GameStart', 'InProgress', 'Reconnect'].includes(fase)) v = vista; // cargando: se queda lo de la selección
    }
  } catch (e) {
    console.error(e);
    v = { tipo: 'error', texto: e.message };
  }
  const cambio = mia !== elegido; // se eligió otra cosa mientras se calculaba: esto ya no vale y se rehace enseguida
  if (!cambio) {
    if (!v || v.tipo === 'reposo') { mia = null; memoria = {}; v = { tipo: 'reposo', cliente: fase !== null }; }
    enviar(v);
  }
  ocupado = false; reloj = setTimeout(mirar, cambio ? 0 : CADA);
}

// ---------- Arranque ----------

if (!app.requestSingleInstanceLock()) app.quit(); // ya está abierta: la otra se muestra
else {
  app.on('second-instance', mostrar);
  app.whenReady().then(async () => {
    const carpeta = path.join(app.getPath('userData'), 'datos');
    D.usarCarpeta(carpeta);
    abrir();
    mirar();
    // La copia de los parches viejos no se vuelve a usar.
    for (const f of await fs.promises.readdir(carpeta).catch(() => [])) {
      const ruta = path.join(carpeta, f);
      if (Date.now() - fs.statSync(ruta).mtimeMs > 40 * 864e5) fs.rmSync(ruta);
    }
  });
}
