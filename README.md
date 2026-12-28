# Fedeado

Ventana flotante para League of Legends, pensada para quien juega de vez en cuando: qué está fuerte en el parche, a quién elegir y qué armar según lo que pasa en la partida.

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

## Uso

Se abre con el acceso directo «Fedeado» del escritorio.

- **Mover:** arrastrar la barra de arriba. La posición queda guardada.
- **Ocultar o mostrar:** Ctrl+Alt+L, o un clic en el icono junto al reloj.
- **En partida:** «Ahora» trae lo urgente en una pantalla (próximo objeto, tu duelo, de quién cuidarse y el plan); «Builds», lo que armaron otras personas; «Rivales», el detalle.
- **Reducir:** el botón de las dos líneas deja solo el próximo objeto.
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

## De dónde salen los datos

| Qué | Fuente | Se renueva |
| --- | --- | --- |
| Meta, builds y enfrentamientos | OP.GG (servidor MCP público) | 6 a 12 horas |
| Partidas de profesionales | Leaguepedia, solo ligas grandes y Mundial | 12 horas |
| Objetos, campeones y versión | Data Dragon y CommunityDragon | versión: cada hora |
| Combos y sus videos | OP.GG (el de Malphite con R: Mobalytics y Tacter) | 14 días |
| Cambios del parche | Notas oficiales de Riot | 24 horas |
| Tu partida: oro, objetos, rivales | API local del juego, en este PC | 2,5 segundos |

Cada respuesta queda guardada en `%APPDATA%\Fedeado\datos`: sin internet se usa la última.

No pide cuenta ni contraseña, y no tiene un servidor propio. Lo que lee de tu partida se queda en tu PC: a internet solo salen nombres de campeones, líneas y versiones del juego, para pedir los datos de la tabla.

## Código

- `motor.js`: decide qué recomendar. Solo cálculo.
- `datos.js`: internet y copia en disco.
- `riot.js`: lee el cliente y la partida, solo con consultas GET.
- `vista.js`: arma lo que muestra cada pantalla.
- `main.js`, `preload.cjs`, `ui.js`, `index.html`, `estilo.css`: la ventana.

`npm install` baja lo necesario, `npm start` abre la app y `npm run dist` arma el instalador en `dist/`.

`npm test` usa datos reales del parche 26.24, recortados y sin nombres de jugadores (`pruebas/`). No necesita internet.

## Límites

- Funciona en la Grieta del Invocador y en ARAM. No da recomendaciones de Arena ni de aumentos: Riot no permite publicar sus porcentajes de victoria.
- Riot no revisó ni aprobó esta app, y pide registrar en su portal las que usan otras personas: esta no está registrada. Solo lee las API locales que publica el propio juego: no toca la memoria, no hace clic ni compra. Aun así, sus normas dejan en zona gris a las apps que sugieren cosas durante la partida. Usarla es decisión tuya.
- La API del cliente (selección de campeones y maestría) no tiene soporte oficial y puede cambiar con cualquier parche.

## Licencia

Fedeado es software libre: puedes usarlo, estudiarlo, cambiarlo y compartirlo bajo la [GPL](LICENSE), versión 3 o posterior. Si compartes una versión cambiada, tienes que compartir también su código, con esta misma licencia. Viene sin ninguna garantía.

Eso cubre el código propio. Lo demás conserva su licencia: las letras Grenze y Fira Sans Condensed usan la SIL Open Font License (textos en `letras/`), los datos de Leaguepedia son CC BY-SA 3.0, y los recortes de `pruebas/` son de OP.GG, CommunityDragon y Riot Games.

Fedeado isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
