---
title: 'Etapa F9 del bosque: el hada que vuela'
description: 'La decisión del hada (0037) y su juego, el cuarto del bosque: volar como una forma de moverse del motor, con peso y viento, cada aleteo gastando su luz; un segundo cuerpo que maneja el jugador, chico en el valle del caballero; la cámara que encuadra a un cuerpo por su altura; y El hada: tres niveles de linterna en linterna, cada uno volado hasta su fin sin volver atrás.'
sidebar:
  order: 88
---

> Informe de la etapa F9 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después del [cierre](../etapa-f8/), con su decisión propia, la [0037](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0037-the-fairy.md). El autor eligió el hada antes que la fase 6. Se juega en [El hada](../../jugar/hada/).

## La decisión (0037)

0032 ya decía casi todo del vuelo, y 0037 lo fija leyendo lo que los tres juegos del caballero le dejaron:

- **Volar es una forma de moverse del motor** (`fly`), elegida donde se eligen las demás, para quien puede volar y no está parado. Su movimiento es la ecuación de 0032: v ← v + Δt·(g + L + dirección) − Δt·k·|v − w|·(v − w).
  - w es el aire en su lugar (el viento del relieve de la F4): el viento la lleva y una corriente que sube la levanta, sin una regla propia para eso.
  - Con las alas abiertas, la sustentación de su velocidad por el aire a lo largo del suelo es L = min(|g|, c·|v<sub>h</sub> − w<sub>h</sub>|²) hacia arriba: rápido, planea a nivel; lento, se hunde.
  - Agachada, pliega las alas: sin sustentación y con menos arrastre, cae en picada.
  - Un salto es un aleteo: un empujón hacia arriba y hacia donde se pide, si tiene la luz para darlo.

  Son vectores y una raíz cuadrada, sin trigonometría.

- **La luz es su combustible, y la guarda el motor**, porque el modo tiene que saber si puede aletear. Se llena con la luz que la simulación calcula en ella, e ← e + (αL − β)·Δt, y se vacía en lo oscuro. Sin luz no aletea: planea hacia abajo.
- **Su dirección es adónde mira y lo que pide a lo largo del suelo.** La altura la dan los aleteos y las picadas. La idea de 0032 de leer `face` y `pitch` como una sola dirección no hace falta para ella, y queda abierta para un juego que apunte en el aire.
- **Un segundo cuerpo que maneja el jugador:** su propio tamaño (una cápsula de 0,6 m), el paso de su propio controlador, su propia masa. La dibuja una pieza de la vista, no el esqueleto del maniquí.
- **La cámara encuadra a un cuerpo por su altura.** Era lo que quedaba de la auditoría de la F1, y la F6 no lo había hecho porque su jinete es el caballero:
  - la altura de la cabeza sobre el medio y las distancias detrás y arriba escalan con la altura del cuerpo contra los 1,6 m del maniquí;
  - nunca bajan de 0,6 de las del maniquí, porque si no ella se perdería entre el pasto;
  - las del maniquí son los mismos números.

## F9a: el vuelo, medido primero; su diseño

Con los números del motor, en el aire quieto:

- lanzada a 8 m/s desde 20 m con las alas abiertas, vuela 3,8 s y 10 m: el aire le saca la velocidad en uno o dos segundos;
- unos tres aleteos por segundo la sostienen a nivel;
- un viento de 6 m/s la lleva 16 m en cuatro segundos;
- en lo oscuro, cuatro aleteos por segundo le vacían la luz en menos de 12 s.

Los primeros números (un arrastre de 0,06/m) la hacían volar como algo pesado: el mismo viento la llevaba 3 m en dos segundos. Un hada es liviana, así que el arrastre subió a 0,12/m, y para que lo oscuro fuera un desafío y no una pared, el gasto bajó (0,05 por segundo sin luz, 0,02 por aleteo).

**El diseño**, de lo que midió el vuelo:

- en lo oscuro (ambiente 0,05), una luz llena le da unos 12 s de vuelo aleteando, unos 80 m;
- una linterna encendida la llena en un par de segundos;
- así que sus niveles son linternas para encender a través de lo oscuro, separadas según ese alcance. Están hechos de lo que el vuelo no deshace (0032): lo oscuro, el viento en contra y la luz que hay que alcanzar.

Los tres niveles:

- **Las linternas:** del manantial hacia el puente, siguiendo el arroyo, cinco linternas.
- **Contra el viento:** del borde del bosque viejo, en lo alto del oeste del valle, hacia el este y el puente, contra la brisa, otras cinco.
- **Las polillas:** en el claro, tres linternas junto a dos nidos de polillas que cazan la luz. Una picadura le saca algo de luz.

La brisa del este es una sola para los tres niveles, porque el viento es del juego (`Cartridge.wind`) y no de un nivel. En las linternas es viento cruzado, en el segundo nivel en contra y entre las polillas leve.

## F9b y F9c: el vuelo, su cuerpo, la cámara

- **El motor:** el modo `fly`, su combustible (que se llena y se vacía cualquiera sea el modo, como el aliento de la F6) y el aire en sus sentidos. Ninguna huella vieja cambió: en ningún mundo anterior hay quien vuele. La guardia que lista las formas de moverse ahora incluye `fly`.
- **Su cuerpo** (`makeFairy`, en la biblioteca del bosque): 0,6 m, un paso de 12 cm y 3 kg.
- **Su modelo, por guion** (`art/fairy.py`): un vestido de hojas pálidas, la cabeza y el pelo, y cuatro alas como hijas de su cuerpo, cada una con el origen en su hombro. Las alas izquierdas primero salieron con una escala negativa (el espejo de Blender se vuelve un giro y un −1 en glTF), y batirlas alrededor de su propio eje habría ido al revés; ahora su geometría está espejada.
- **La vista** (`fairy-view.ts`):
  - las alas baten mientras sube o se sostiene, se abren mientras planea y se pliegan en el suelo;
  - ella se inclina hacia adelante con la velocidad;
  - brilla con su luz: las alas, más llenas cuanto más luz tiene, y una luz del conjunto del escenario a su alrededor, pedida en cada cuadro, así que el número de luces de la escena no cambia.

  En la primera imagen, el brillo del piso la convertía en un resplandor blanco: su luz y el de las alas bajaron. Ahora se lee como lo que es, una chispa con alas.

## F9d: el juego

- **El hada** (`games/fairy`, [jugar/hada](../../jugar/hada/)): una linterna es una lámpara apagada hasta que ella la alcanza. Encendida, le llena la luz y es donde vuelve. Si queda en el suelo sin luz para volar, o cae al agua, vuelve a la última linterna. El nivel termina cuando todas están encendidas.
- **Volada como una persona** (`play.ts`):
  - aletea, una pulsación por vez como quien toca la tecla, cuando está por debajo de la altura que mantiene: un poco sobre el suelo y sobre la linterna;
  - va hacia la linterna, pliega las alas para caer dentro cuando está encima y rodea lo que le cierra el paso;
  - debajo de cada linterna espera a que se le llene la luz.

  Cada vuelta mostró algo:
  - aletear cada vez que caía un poco la subía cada vez más, porque la sustentación de un viento en contra la sostenía, y pasaba 8 m por encima de la linterna;
  - un tronco del bosque viejo en su línea recta la frenaba;
  - las linternas medían 2,4 m de ancho y la brisa y su impulso le hacían errarlas una y otra vez. Ahora miden 3,6 m: tocar el resplandor de una linterna cuenta desde un poco más lejos;
  - en el nivel de las polillas, una picadura le sacaba 0,12 de luz, demasiado cuando cinco polillas la alcanzan. Ahora le saca 0,08.

  Cada nivel llega a su fin sin volver atrás: las linternas en 80 s, contra el viento en 65 y las polillas en 23.

- **Sus referencias** dan la misma huella en Node y en los tres navegadores. El caso de volver a simular de 0032 («el vuelo: su modo, su velocidad y su luz; el viento es una función») pasa contra el viento. Tiene su página, su tarjeta y su prueba del navegador: su HUD y los aleteos que la sacan del suelo.

## Pruebas

- **Nuevas:**
  - **el vuelo:** el planeo desde un lanzamiento, medido; los aleteos que la sostienen y lo que gastan; sin luz, un aleteo no hace nada; el viento que la lleva; las alas plegadas y la dirección; parada camina y un salto la lleva al aire; quien no vuela cae como siempre; la luz que la llena y lo oscuro que la vacía; dos corridas iguales;
  - **la cámara:** el encuadre por la altura del cuerpo;
  - **el juego:** la linterna que se enciende, la llena y es su punto de control; la vuelta sin luz; el nivel terminado; sus tres niveles volados y sus referencias; volver a simular su vuelo; su página en el navegador.
- **Cambiada:** la guardia de las formas de moverse.
- 1.113 pruebas, y las repeticiones de los nueve juegos en los tres navegadores.

## Lo que sigue

El bosque tiene sus cuatro juegos y su prólogo. Quedan sus pendientes (niveles más largos, poses propias para nadar y montar, salas del Dojo para los mecanismos nuevos, la imagen de referencia comparada en la integración continua) y, después, la fase 6: red y niveles, donde el caballero y el hada juntos, uno en el suelo y otra en el aire, esperan su turno.
