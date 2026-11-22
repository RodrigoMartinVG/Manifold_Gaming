---
title: 'Etapa S6 de la forja: la cisterna'
description: 'El tercer nivel de la forja, bóvedas medio inundadas cuyo truco es el nivel del agua: dos bombas lo bajan por etapas, y cada etapa abre caminos que estaban bajo el agua y cierra otros. Para eso el motor aprende a mover una zona con un mecanismo que se detiene en etapas, y proyectiles que rebotan. La escoria llega con tres monstruos (el escupidor, la escoria que se levanta, el nido), el lanzador con su cohete y su granada, las paredes agrietadas que solo abre una explosión, y los siete potenciadores.'
sidebar:
  order: 95
---

> Informe de la etapa S6 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después de [los talleres](../etapa-s5/). La S6 es la cisterna, el tercer nivel. Su primera mitad, la S6a, hizo sus piezas: el agua que baja, los monstruos de la escoria, el lanzador, las paredes agrietadas y los potenciadores. La segunda, la S6b, el nivel jugado hasta su salida.

## El motor: un mecanismo que se detiene en etapas, y que mueve zonas

El truco de la cisterna es el nivel del agua. Dos bombas lo bajan, cada una una etapa, en cualquier orden. El motor ya tenía casi todo:

- **El agua** es una zona con densidad (desde el bosque): quien entra nada, lo que flota flota, y su tapa es la superficie.
- **Un mecanismo** (desde la etapa 3c) lleva un cuerpo entre cerrado y abierto mientras su señal lo pide: así se mueven puertas y ascensores.

Le faltaban dos cosas, y las dos son mecanismo, no política:

- **Etapas.** Un mecanismo con `stages` va tan lejos como dice el valor de su señal: con dos etapas, el valor 1 lo lleva a la mitad de su camino y ahí se detiene, el 2 al final. Sirve para el agua y también para un ascensor que para en cada piso. Sin etapas, todo sigue como antes. La cuenta de dónde está a cada paso es la misma que antes para 0 y 1, operación por operación: ninguna repetición vieja cambia.
- **Mover una zona.** Un mecanismo sobre una zona sin cuerpo (el agua no tiene cuerpo: la física no la mueve) pone la zona donde tiene que estar al final de cada paso, con su caja. Las zonas del motor se evalúan por su posición y su tamaño en cada paso, así que el agua que baja ya hace todo lo demás: quien queda fuera deja de nadar, y la superficie se mide donde está la tapa nueva. Moverse no hace ruido por sí solo: cómo suena es cosa del juego.

Y una señal nueva, **`count`**: cuántas de las señales que lee están encendidas. Las dos bombas son dos interruptores que quedan prendidos; el agua sigue a `signal cistern count pump_a_on pump_b_on`. Los bots también saben qué pide una señal así: prender la primera de las apagadas que puedan.

## El motor: proyectiles que rebotan

La granada del lanzador rebota y estalla a los dos segundos. Un proyectil del motor ahora puede:

- **rebotar** contra lo que no tiene salud: de su velocidad hacia la superficie se queda con una parte, dada vuelta; de su velocidad a lo largo de ella, con otra parte. El rebote se oye como un golpe contra lo que tocó;
- **estallar al terminar sus pasos** (`burst`): en vez de desaparecer en silencio, deja un impacto donde está, que no tocó nada. Es la mecha.

Lo que tiene salud lo golpea como cualquier proyectil: una granada estalla en cuanto toca a un monstruo. Todo es sumas, productos y un producto escalar, los mismos bits en todos los navegadores.

## Las armas: explosiones, rebotes, mechas y granadas que se arrojan

El módulo de armas desde tablas suma cuatro cosas a un proyectil:

- **una explosión donde golpea** (`blast`): todo lo que está en su radio sale despedido y se lastima por su parte, salvo que algo fijo lo proteja; también quien disparó. Un cohete a los propios pies tira hacia arriba: el salto con cohete;
- **rebote y mecha**, los del motor;
- **un poco hacia arriba** (`lift`), para arrojar una granada en arco;
- **un modelo propio** que vuela con la punta hacia donde va: el cohete ya no es una esfera.

## El lanzador

![El lanzador como lo hace su guion: un tubo de acero gastado con anillos de bronce, la boca ensanchada adelante con la punta roja del cohete asomando, la empuñadura y el apoyo, la mira de dos postes](../../../assets/bitacora/s6-el-lanzador.jpg)

**El lanzador**, el arma del nivel:

- **Su disparo:** un cohete de 40 que estalla donde golpea (100 en el centro, menos hasta los 3,5 m), a 20 m/s, menos de uno por segundo.
- **Su alternativo:** una granada que se arroja, rebota contra lo que no vive, estalla en cuanto toca algo que vive o a los dos segundos.
- **Gasta cohetes** de lo que se lleva, sin cargador.
- **El salto con cohete:** el cohete propio lastima la mitad de su parte (la regla de la forja).
- **Su modelo** en la mano con los guantes, y la punta roja del cohete en la boca: vuelve adentro del tubo al disparar y sale de nuevo cuando el siguiente está cargado.

**Encontrado al darle sonido:** la doble y la rotativa no tenían cómo sentirse desde la S5. Disparaban con un silbido, sin fogonazo y sin retroceso, porque la tabla que dice cómo se siente cada arma no las nombraba. Ahora la doble retumba y patea, la rotativa chasquea, y el lanzador ruge.

## La escoria

Tres monstruos nuevos, de la familia de la escoria, cada uno con su papel:

![Escupidores en la cornisa este, sobre el agua: cuerpos de babosa de escoria fría con placas de costra, el saco de escoria fundida brillando en el lomo y la estela encendida que dejan al deslizarse](../../../assets/bitacora/s6-el-escupidor.jpg)

- **El escupidor** guarda su distancia (entre 8 y 14 m: si se le acerca, retrocede) y se desliza de costado de vez en cuando. Cuando puede, se echa hacia atrás (el aviso, que se ve y se oye: su cuello sube, se le abre la mandíbula, se le hincha el saco) y arroja su bola en el arco justo para que caiga donde estaba su blanco un quinto de segundo antes. Donde cae deja **un charco de escoria ardiendo** durante cuatro segundos: quien se para encima (la escoria no) pierde 5 cada medio segundo.
- **La escoria**, del tamaño de una persona, arrastra los pies y golpea después de levantar los brazos. **Derribada, se derrite en un charco y se levanta cinco segundos después,** entera, salvo que la remate una explosión o el martillo: el golpe que la derriba, si es uno de esos, o uno que le llegue mientras está derretida. Solo cuenta como caída cuando está rematada. Su modelo está vestido sobre el esqueleto de los personajes, como el centinela: anda, cae y se levanta con sus animaciones. Derretida, la vista la esconde en un charco que hierve, más fuerte cuando está por levantarse.
- **El nido** crece en una pared. Despierto (si ve a su blanco cerca, o si lo lastiman), saca un rastrero cada pocos segundos, ya despierto, mientras haya menos de tres suyos en pie y hasta ocho en total. Es un personaje que flota quieto, como la torreta, y tan pesado que una explosión no lo mueve. Su boca se abre cuando sale un rastrero.

**Encontrado probando:** la escoria dependía de los eventos del paso para saber con qué la habían derribado, y un golpe dado entre pasos se perdía. Ahora el filtro de daño de la forja anota en cada escoria el último golpe y de quién vino, y la escoria decide por lo que tiene anotado.

## Las paredes agrietadas

Una pared agrietada es un trozo de pared fijo, con sus grietas a la vista, que **solo abre una explosión**: cada explosión le saca su parte de 120, según qué tan cerca esté su centro de la cara de la pared. Un disparo o un golpe no le hacen nada. Rota, queda en escombros y lo que escondía queda abierto. Las grietas tienen un poco de fuego adentro: el aviso.

## Los potenciadores

Siete reliquias del gremio, cada una con su modelo:

| Reliquia    | Qué hace                                                                       |
| ----------- | ------------------------------------------------------------------------------ |
| **Ardor**   | El triple de daño, 20 s                                                        |
| **Égida**   | Nada lastima, 20 s                                                             |
| **Puño**    | El martillo cinco veces más fuerte por el resto del nivel, y la salud completa |
| **Velo**    | Los monstruos ven la mitad de lejos y apuntan peor, 20 s                       |
| **Traje**   | Ni metal fundido, ni vapor, ni escoria, ni ahogarse, 30 s                      |
| **Alma**    | 100 de salud más, hasta 200, que baja de a uno por segundo hasta 100           |
| **Mochila** | El doble de munición por el resto del nivel, y un poco de cada una             |

Lo que tiene el explorador vive en un componente propio que aparece cuando toma la primera reliquia. Un nivel sin reliquias no lo tiene, y sus repeticiones no cambian ni un bit. En la pantalla, una reliquia flota girando en un halo de su color. Mientras dura un potenciador, los bordes de la pantalla se tiñen de ese color y laten en los últimos tres segundos, y el HUD dice cuántos segundos quedan.

## Nadar en la forja

El explorador nada donde hay agua, con lo que el motor ya sabía del bosque: se mantiene a flote con la cabeza afuera, agachado bucea, y saltando en la superficie (con el salto apretado hasta salir) sube a un borde de hasta medio metro sobre el agua. Bajo el agua el aliento dura 20 segundos; sin aliento, se ahoga, 10 por segundo.

**Encontrado jugando:** el explorador no podía salir del agua a ningún borde. El salto para salir calculaba su velocidad con la gravedad del mundo (9,8 m/s²), pero en el aire el explorador cae con la de su propio salto, el de los shooters (17 m/s²). Subía un metro en vez de 1,8, y los pies no pasaban el borde. Ahora el salto usa la gravedad con la que el personaje sube en el aire. Ninguna repetición vieja cambia: ningún personaje con ese salto nadaba hasta ahora. La prueba fallaba antes del arreglo.

**La escoria bajo el agua está enfriada:** no hace nada mientras tiene los ojos bajo la superficie, y se despierta (si ve o si la lastiman) cuando el agua la deja. Encaja con el nivel, donde las escorias esperan en el fondo y se levantan cuando se drena, y evita que persigan al nadador caminando por el fondo sin poder alcanzarlo nunca. En la pantalla:

- **La superficie** es una lámina de agua oscura y verdosa que sigue a la zona cuando baja, con brillos que derivan y los reflejos de las lámparas, y se ve también desde abajo.
- **Bajo el agua** la pantalla se tiñe de verde.
- **Mientras baja,** sube espuma a lo largo de la superficie.

Un nivel sin agua deja al explorador sin nadar, y las repeticiones viejas no cambian.

## Medido (S6a)

- **Pruebas nuevas,** cada una fallaba antes de su arreglo: el mecanismo con etapas, la zona que se mueve, la señal que cuenta, el rebote, la mecha (`stages.test.ts`, 9); el cohete, el salto con cohete, la granada (en las de las armas); el escupidor, la escoria que se derrite y se levanta, la que remata el martillo, la que remata una explosión, el nido (en las del bestiario); los siete potenciadores (`powers.test.ts`, 8); el agua que baja con cada bomba, nadar, ahogarse, el traje (`water.test.ts`, 4); el lanzador y las paredes agrietadas (en las de lo que se rompe).
- **Las repeticiones de los niveles anteriores** dan las mismas huellas: solo cambió su línea de versiones (la de la forja sube a 4).

## S6b: la cisterna

![La gran cisterna desde la galería sur: el agua oscura y verdosa con los brillos de las lámparas, las cajas que flotan, los pilares de ladrillo, y al fondo la alcoba iluminada en la pared norte](../../../assets/bitacora/s6-la-sala.jpg)

### El nivel

El tercer nivel de la bajada, bóvedas medio inundadas. Su truco es el nivel del agua.

- **La galería sur:** se baja en la jaula desde los talleres a una galería 6 m sobre el agua de la gran sala (la superficie a 4,6 m). Ahí están la escopeta y, en su punta oeste, el Traje.
- **El agua alta:** hay que tirarse y nadar hasta la cornisa este, bajo las bolas de los escupidores, y salir de un salto. Detrás está la casa de bombas, con sus centinelas, su nido y la doble.
- **La primera bomba** baja el agua a 2,6 m. Sale del agua el anillo de pasarelas que rodea la sala, y el acueducto oeste (cuyo techo estaba bajo el agua) queda seco.
- **Las bóvedas oeste:** al final del acueducto está el lanzador sobre su pedestal. Tomarlo abre un cuarto con escorias y rastreros. Hay una pared agrietada y la segunda bomba.
- **La segunda bomba** baja el agua a 0,6 m. Se camina el piso de la sala, sus escorias se levantan, y la compuerta del norte, que se abre cuando todo está drenado, deja pasar a la cripta.
- **La cripta:** sus nidos, sus escorias, sus escupidores, y la llave roja sobre su losa.
- **La salida:** de vuelta a la sala, por la rampa al anillo, la puerta roja y la jaula hacia abajo.

Las bombas cuentan en cualquier orden: quien atraviese el acueducto buceando con el agua alta llega primero a la segunda, y la casa de bombas este sigue alcanzable por sus escaleras desde el anillo. No hay forma de trabarse.

**Cuatro secretos**, dos de ellos ligados al agua:

![Bajo el agua: la pantalla verde, el piso de baldosas en el fondo, la plataforma del centro con su armadura y sus cartuchos, la superficie vista desde abajo](../../../assets/bitacora/s6-bajo-el-agua.jpg)

- **Una sala bajo el agua** en la esquina suroeste. Se llega buceando por un pasaje al ras del piso, y su plataforma (con el Alma) queda fuera de alcance cuando el agua baja.
- **Una alcoba en la pared norte**, a la que se entra de un salto desde el agua alta (con la Mochila). Después queda cinco metros arriba.
- **Un escondite** detrás de la pared agrietada de las bóvedas (con el Ardor).
- **Un nicho** detrás de la pared agrietada de la cripta. Los cohetes para abrirla están al lado.

![El nido en la pared de la casa de bombas: un montón de bultos de escoria con sus vainas encendidas y sus venas de fuego; abajo, un rastrero que acaba de salir, con sus ojos encendidos](../../../assets/bitacora/s6-el-nido.jpg)

En la habilidad media hay 35 monstruos al empezar, y los nidos suman sus crías.

### Encontrado jugando

- **Los charcos mataban:** los primeros charcos de escoria sacaban 20 de salud por segundo, y en las bóvedas el explorador caía en tres segundos. Ahora sacan 10 por segundo, son más chicos, y el escupidor escupe cada dos segundos y medio. Los charcos pasaron de discos naranjas planos a una costra oscura con el borde y las grietas encendidos.
- **Los botones de las bombas** estaban dentro de sus máquinas: nadie podía pararse donde se apretaban. Ahora están delante.
- **Salir del agua,** el arreglo del motor de más arriba.
- **El piloto** (el que juega los niveles hasta su salida) aprendió a nadar: rápido, buceando cuando hace falta, saliendo de un salto con la tecla apretada. También a rematar a martillazos las escorias derretidas y a usar el lanzador contra la escoria a buena distancia, y a dejar en paz la escoria enfriada bajo el agua.

### Medido

- **La partida de referencia:** el piloto juega La cisterna hasta la jaula en 310 s (18 626 pasos; tiempo de oro, 405 s). Derriba a los 40 enemigos (con las crías de los nidos), encuentra los cuatro secretos y nunca cae. La repetición pesa 145 KB y da la misma huella en Node, Chromium, Firefox y WebKit.
- **El primer cuadro:** 278 dibujos y 44 920 triángulos, dentro del presupuesto del piso (300 y 50 000). La primera vez dio 53 380: los escupidores y los nidos, que no tienen versión lejana, tenían bultos de 320 triángulos cada uno. Ahora tienen un nivel menos de subdivisión, que a su escala no se nota.
- **La luz que queda** del nivel se calcula en unos 4 segundos al cargarlo.
- **Pruebas nuevas:** el nivel construido en cada habilidad, las bombas en los dos órdenes con la compuerta, los caminos de los bots (`cistern.test.ts`, 3); la escoria enfriada bajo el agua (en las del agua); su página en el navegador (el primer cuadro dentro del presupuesto, el tinte bajo el agua, el Traje con su borde y sus segundos); su partida de referencia.

## Lo que queda

- **S7, la catedral de hornos:** los brutos, el arco, el metal fundido, el puente que cae, la arena, el mapa.
- **Para quien juega,** salir del agua pide mantener apretado el salto: soltarlo mientras sube lo acorta (el salto corto de los shooters), y entonces no alcanza el borde. Si en la prueba del autor resulta difícil, el arreglo es que salir del agua no se acorte al soltar.
