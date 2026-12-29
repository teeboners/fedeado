# Fedeado

Ventana flotante para League of Legends y Teamfight Tactics, pensada para quien juega de vez en cuando: qué está fuerte en el parche, a quién elegir, qué armar según lo que pasa en la partida y, en TFT, qué hacer en cada ronda.

**Es gratis, sin publicidad y de código abierto.** No pide cuenta ni vende nada. Más abajo está [todo lo que usa en tu PC](#permisos).

<p align="center">
  <img src="imagenes/partida.gif" width="380" alt="Fedeado durante una partida de LoL con Briar. El próximo objeto se ilumina a medida que junta oro y en el minuto 13 avisa que ya alcanza. En el minuto 21 recomienda un objeto de defensa, porque Twitch va muy fuerte. Después muestra builds de otras personas y cuánto daño hace cada rival.">
  <img src="imagenes/tft.gif" width="380" alt="Fedeado en TFT. Se elige una composición de la lista y aparecen sus rondas, a quién comprar, qué sacar del carrusel, quién lleva cada objeto y qué cambió en el parche.">
</p>

Es la app real, con datos del parche 26.24 de LoL y del 19.2b de TFT. La partida está grabada, acelerada y sin nombres de jugadores. Solo se agregaron el rótulo claro de arriba y el mouse.

## Instalar

1. Descarga [Fedeado-Setup.exe](https://github.com/teeboners/fedeado/releases/latest/download/Fedeado-Setup.exe), para Windows 10 u 11 de 64 bits.
2. Ábrelo. Windows avisa que no reconoce la app, porque el instalador no está firmado: «Más información» y después «Ejecutar de todas formas».
3. Acepta la licencia. Se instala solo para tu usuario, sin permiso de administrador, y se abre al terminar.

### Sin el aviso de Windows

Ese aviso sale con los programas poco conocidos que llegan por el navegador. Para que no aparezca, abre la terminal (clic derecho en Inicio, «Terminal» o «Windows PowerShell») y pega esto, que baja el mismo instalador y lo abre:

```powershell
$f = "$env:TEMP\Fedeado-Setup.exe"; curl.exe -fL -o $f https://github.com/teeboners/fedeado/releases/latest/download/Fedeado-Setup.exe; if ($?) { & $f }
```

### Actualizar o quitar

Para actualizar, instala la versión nueva encima: tus ajustes se conservan. Se quita desde la configuración de Windows, en Aplicaciones.

## Permisos

No pide permiso de administrador. Esto es todo lo que usa:

| Qué usa | Para qué |
| --- | --- |
| Lo que el cliente de LoL y el juego publican dentro de tu PC | Leer la selección de campeones, tu partida, tus maestrías y la versión de tu última partida. Solo consulta: no elige, no compra y no cambia nada. Para entrar busca la carpeta donde Riot lo instaló y usa la clave temporal que hay ahí, que no se guarda ni sale de tu PC |
| Internet | Bajar los datos de OP.GG, Leaguepedia, CommunityDragon y Riot. Solo salen nombres de campeones y objetos, la línea y la versión del juego. Nunca tu oro, tus resultados ni nombres de jugadores |
| La carpeta `%APPDATA%\Fedeado` | Guardar tus ajustes y la última copia de esos datos |
| El portapapeles | Dejar ahí el código de un equipo de TFT, solo cuando pulsas «Copiar equipo». Nunca lo lee |
| Ctrl+Alt+L y quedar encima de otras ventanas | Que la muestres u ocultes sin salir del juego |

No tiene publicidad, compras ni estadísticas de uso, y no hay un servidor de Fedeado que reciba algo. No se abre sola con Windows, no mira tu pantalla ni lo que escribes, y no toca la memoria del juego. Con TFT no se conecta: solo muestra la guía.

Los sitios que consulta ven tu dirección IP, como cualquier página que visitas. Las notas de Riot y los videos de los combos, que son de YouTube, se abren en tu navegador cuando los pulsas.

## Uso

Se abre con el acceso directo «Fedeado» del escritorio.

- **Mover:** arrastrar la barra de arriba. La posición queda guardada.
- **Ocultar o mostrar:** Ctrl+Alt+L, o un clic en el icono junto al reloj.
- **En partida:** «Ahora» trae lo urgente en una pantalla (próximo objeto, tu duelo, de quién cuidarse y el plan); «Builds», lo que armaron otras personas; «Rivales», el detalle.
- **TFT:** eliges una composición y su guía queda a la vista toda la partida.
- **Reducir:** el botón de las dos líneas deja solo el próximo objeto o, fuera de una partida de LoL, solo la barra.
- **Cerrar:** clic derecho en el icono junto al reloj.
- **Encima del juego:** solo se ve si el juego está en modo «Sin bordes» o «Ventana». En pantalla completa hay que dejarla en otro monitor.

## Qué mira durante la partida

Cada 2,5 segundos compara, con lo mismo que muestra el marcador del juego:

- **Tu duelo:** objetos, nivel, súbditos y bajas contra tu rival de línea, y cómo estaba hace cinco minutos.
- **De quién cuidarse:** quien va muy fuerte, quien ya te mató varias veces o el rival que te va ganando. Suben los objetos que frenan su tipo de daño.
- **Defensa:** resistencia mágica o armadura según el daño que te entra: el de todo el equipo rival, contando más a quien va fuerte y lo que compró cada uno. Pesa más que la popularidad. Cuando ya tienes bastante de una, la otra empieza a valer.
- **Qué subir:** la habilidad que toca ahora, según los puntos que ya pusiste, y las tres que siguen.
- **Tu combo:** uno corto al empezar y otro con la R cuando ya la tienes. En «Builds» están los dos, con su video.
- **Quién pesa más:** curación, armadura o críticos de quien va fuerte cuentan más que los de quien va quedando atrás.

El próximo objeto puede cambiar con la partida, y si cambia sin que compres dice cuál reemplaza. El estilo no: queda fijo salvo que toques otro o termines un objeto que no es de ese estilo, y entonces lo avisa. Si llevas piezas caras de otro estilo, ese objeto se ofrece aparte y decides tú.

En «Builds» están las builds completas de otras personas contra tu mismo rival. Con «Seguir esta» el plan pasa a ser esa build, en su orden, y avisa si la partida pide claramente otra cosa.

Los minutos que faltan para un objeto salen del oro que ganaste en los últimos cuatro; en una partida real de prueba el error típico fue de un minuto o menos. El oro sin gastar de los demás no se conoce ni se estima.

## Teamfight Tactics

La pestaña «TFT» muestra las composiciones más fuertes del parche, con los componentes que más usan y cuántos campeones hay que desbloquear. Al elegir una:

- **Rondas:** cuándo comprar, guardar, subir de nivel o rolear, cuánto oro te tiene que quedar, qué sacar del carrusel y qué aumento elegir.
- **Comprar:** a quién y hasta cuántas estrellas, a quién no, y cómo se desbloquean los campeones con candado.
- **Objetos:** qué componentes juntar, quién lleva cada objeto y quién los sostiene mientras no sale tu campeón principal.
- **Copiar equipo:** el código se pega en el Planificador de equipo del juego y, con sus recordatorios activos, la tienda marca a quién comprar.

En «Qué cambió» están los cambios del parche, primero los de esas composiciones.

La guía es la misma toda la partida: no lee tu tablero ni tu oro. Riot [no permite en TFT](https://developer.riotgames.com/docs/tft) las apps que dicen qué hacer según lo que va pasando, y sí las recomendaciones fijas que se eligen antes de jugar.

## De dónde salen los datos

| Qué | Fuente | Se renueva |
| --- | --- | --- |
| Meta, builds y enfrentamientos | OP.GG (servidor MCP público) | 6 a 12 horas |
| Partidas de profesionales | Leaguepedia, solo ligas grandes y Mundial | 12 horas |
| Objetos, campeones y versión | Data Dragon y CommunityDragon | versión: cada hora |
| Combos y sus videos | OP.GG (el de Malphite con R: Mobalytics y Tacter) | 14 días |
| Cambios del parche | Notas oficiales de Riot | 24 horas |
| Composiciones de TFT | OP.GG (servidor MCP público): Platino o más, últimos tres días | 6 horas |
| Campeones, rasgos y objetos de TFT | CommunityDragon y Data Dragon | 7 días |
| Niveles y oro por ronda en TFT | Guías de [BunnyMuffins](https://bunnymuffins.lol/tft-leveling-guide/), [MetaBot](https://metabot.gg/en/TFT/guides/tft-when-to-roll-vs-level-up-shop-odds) y [TFT Ninja](https://tft.ninja/guides/game-mechanics/economy) | escrito a mano |
| Tu partida: oro, objetos, rivales | API local del juego, en este PC | 2,5 segundos |

Cada respuesta queda guardada en `%APPDATA%\Fedeado\datos`: sin internet se usa la última.

## Código

- `motor.js`: decide qué recomendar en LoL. Solo cálculo.
- `tft.js`: lee las composiciones de TFT y arma la guía de rondas. Solo cálculo.
- `datos.js`: internet y copia en disco.
- `riot.js`: lee el cliente y la partida, solo con consultas GET.
- `vista.js`: arma lo que muestra cada pantalla.
- `main.js`, `preload.cjs`, `ui.js`, `index.html`, `estilo.css`: la ventana.

`npm install` baja lo necesario, `npm start` abre la app y `npm run dist` arma el instalador en `dist/`.

`npm test` usa datos reales del parche 26.24 de LoL y del 19.2b de TFT, recortados y sin nombres de jugadores (`pruebas/`). No necesita internet.

## Límites

- En LoL funciona en la Grieta del Invocador y en ARAM. No da recomendaciones de Arena ni de aumentos: Riot no permite publicar sus porcentajes de victoria.
- En TFT, cómo se desbloquea cada campeón y los códigos de equipo están escritos a mano para el set 19, Tour Prismático. En un set nuevo la guía sigue saliendo, pero sin candados ni «Copiar equipo» hasta actualizarla.
- Riot no revisó ni aprobó esta app, y pide registrar en su portal las que usan otras personas: esta no está registrada. Solo lee las API locales que publica el propio juego: no toca la memoria, no hace clic ni compra. Aun así, sus normas dejan en zona gris a las apps que sugieren cosas durante la partida. Usarla es decisión tuya.
- La API del cliente (selección de campeones y maestría) no tiene soporte oficial y puede cambiar con cualquier parche.

## Licencia

Fedeado es software libre: puedes usarlo, estudiarlo, cambiarlo y compartirlo bajo la [GPL](LICENSE), versión 3 o posterior. Si compartes una versión cambiada, tienes que compartir también su código, con esta misma licencia. Viene sin ninguna garantía.

Eso cubre el código propio. Lo demás conserva su licencia: las letras Grenze y Fira Sans Condensed usan la SIL Open Font License (textos en `letras/`), los números de campeón de los códigos de equipo salen de [tft-double-up](https://github.com/cosminpm/tft-double-up) (Apache 2.0), los datos de Leaguepedia son CC BY-SA 3.0, los recortes de `pruebas/` son de OP.GG, CommunityDragon y Riot Games, y las ilustraciones del juego que se ven en `imagenes/` son de Riot Games.

Fedeado isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
