// Lee el cliente de LoL y la partida en curso en este PC, por las API locales de Riot.
// Solo consultas GET: no hace clic, no compra, no elige y no toca la memoria del juego.
import fs from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';

const pedir = (port, ruta, headers = {}) => new Promise((ok, no) => {
  // El juego y el cliente usan un certificado propio, y esto nunca sale de 127.0.0.1.
  const q = https.get({ host: '127.0.0.1', port, path: ruta, headers, rejectUnauthorized: false, timeout: 3000 }, r => {
    let texto = '';
    r.setEncoding('utf8').on('data', t => { texto += t; }).on('end', () => {
      if (r.statusCode !== 200) return no(new Error(`${r.statusCode} en ${ruta}`));
      try { ok(JSON.parse(texto)); } catch (e) { no(e); }
    });
  });
  q.on('timeout', () => q.destroy(new Error(`Sin respuesta en ${ruta}`))).on('error', no);
});

// El cliente escribe su puerto y su clave en «lockfile» mientras está abierto; cambian cada vez que se abre.
async function llave() {
  const lugares = ['C:/Riot Games/League of Legends'];
  try {
    const f = path.join(process.env.ProgramData ?? 'C:/ProgramData', 'Riot Games/RiotClientInstalls.json');
    lugares.unshift(...Object.keys(JSON.parse(await fs.readFile(f, 'utf8')).associated_client ?? {}));
  } catch { /* sin ese archivo queda la carpeta de siempre */ }
  for (const l of lugares) {
    try {
      const [, , port, clave] = (await fs.readFile(path.join(l, 'lockfile'), 'utf8')).split(':');
      return { port, headers: { Authorization: 'Basic ' + Buffer.from(`riot:${clave}`).toString('base64') } };
    } catch { /* cerrado, o no está instalado ahí */ }
  }
  return null;
}
const cliente = async ruta => {
  const k = await llave();
  if (!k) throw new Error('El cliente de LoL está cerrado');
  return pedir(k.port, ruta, k.headers);
};

// 'ChampSelect', 'InProgress', 'Lobby', 'None'… o null con el cliente cerrado.
export const fase = () => cliente('/lol-gameflow/v1/gameflow-phase').catch(() => null);

export const partida = () => pedir(2999, '/liveclientdata/allgamedata').catch(() => null); // null mientras carga

export async function seleccion() {
  const [s, flujo, disponibles] = await Promise.all([
    cliente('/lol-champ-select/v1/session'), cliente('/lol-gameflow/v1/session').catch(() => null), cliente('/lol-champ-select/v1/pickable-champion-ids').catch(() => null),
  ]);
  return { ...s, mapa: flujo?.map?.id ?? 11, disponibles };
}

// Tus campeones: [[clave, puntos de maestría], ...]
export const maestria = async () => (await cliente('/lol-champion-mastery/v1/local-player/champion-mastery')).map(c => [c.championId, c.championPoints]);

// Versión del juego en tu última partida terminada, por ejemplo «16.24».
export const ultimaVersion = async () => {
  const { games } = await cliente('/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=1');
  return games.games[0]?.gameVersion.split('.').slice(0, 2).join('.') ?? null;
};
