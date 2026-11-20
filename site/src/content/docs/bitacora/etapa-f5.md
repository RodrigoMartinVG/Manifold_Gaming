---
title: 'Etapa F5 del bosque: el manantial, la luz del escudo'
description: 'La luz del escudo como un sistema de la biblioteca del bosque, el primero que nace como módulo: un cono de rayos que limpia la podredumbre, se refleja en espejos y enciende cristales; los lobos de la podredumbre y el zorro que obedece, cada uno un cuerpo de su tamaño con un cerebro; y el juego, El manantial: tres niveles al atardecer, cada uno jugado hasta su meta sin un apagón.'
sidebar:
  order: 84
---

> Informe de la etapa F5 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de [la copa](../etapa-f4/) y de la decisión del refactor R5 ([0036](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0036-features-as-modules.md)). Se juega en [El manantial](../../jugar/manantial/).

## El diseño (F5a)

Lo que 0032 ya decía del juego: la luz es vida, arma y llave, así que cuánta queda, y cuán iluminado y ruidoso está el caballero, se ve siempre en pantalla (a la fortaleza le faltaban las dos cosas, 0031). Con la receta de 0031:

- **La luz, en números.** El escudo guarda 100 de luz:
  - levantado gasta 8 por segundo (12,5 segundos de haz seguido) y, bajo, recupera 4;
  - una mordida le saca 25, y una mordida con menos de 25 encima lo apaga: vuelve a la última fuente con la luz llena, contado como apagón;
  - una fuente (las del comienzo y las de adentro de la cueva) lo llena y es donde se vuelve.

  Gastar la luz entera solo apaga el haz: no es una caída.

- **Cuán iluminado y ruidoso.** La distancia a la que una criatura nota al caballero es 5 m quieto, más 12 con el escudo levantado, más hasta 6 según cuán rápido va (la mitad agachado). El HUD la muestra en metros, al lado de la luz: «Te notan a 17 m» mientras alumbra.
- **Nada muere** (0032): lo que la luz alcanza queda limpio, la sombra se va, y el lobo vuelve a ser un lobo y se aleja.
- **Niveles con un arco:**
  - **El manantial apagado:** tres piedras con podredumbre alrededor del manantial, y un lobo que sube desde el norte cuando la luz se ve. Con toda la sombra ida, el manantial recibe al caballero.
  - **Las ruinas:** un patio con el portón cerrado. El cristal está sobre el muro, donde ninguna luz desde el suelo llega (el haz baja 5°, y sus rayos de arriba suben a lo sumo 4°). Un espejo tendido al pie del muro manda la luz hacia arriba. Adentro, la puerta del cuarto de la astilla se abre con una placa, y la placa la sostiene el zorro.
  - **La cueva:** una sala de roca al pie del borde este, con un lobo en la boca, un velo de podredumbre que cierra el paso al fondo, y dos lobos más detrás con la primera astilla.
- **Lo que falta del diseño:** los niveles son cortos (14 a 20 segundos para el conductor; uno o dos minutos para una persona que mira). La vuelta que los alargue hasta los 2 a 5 minutos de 0031 le toca al cierre del bosque (F8), como a los de la copa.

### Las dos medidas antes de construir

- **Los rayos de un paso** (`perf/beam.perf.ts`). En el bosque viejo, con el campo de alturas y sus seiscientos árboles, cuatro caballeros con el escudo levantado:
  - cada escudo cuesta 0,057 ms por paso (9 rayos, cada uno reflejado hasta 2 veces: hasta 27 consultas);
  - los cuatro suman el 39 % del paso sin ellos (0,59 ms);
  - Rapier solo, ahí, es casi nada (0,016 ms: todo lo demás está quieto), así que la cota se mide contra el paso entero.
- **Las patas de una criatura contra el personaje.** Un lobo que corre hacia el caballero se para a 0,72 m (la suma de sus radios más la piel del controlador): ni lo atraviesa ni lo empuja, y el caballero que camina hacia un lobo quieto tampoco lo mueve. Los controladores se ven entre sí como obstáculos, así que no hace falta nada nuevo: quedó como prueba.

## F5b: la luz del escudo, el primer módulo

Es lo primero que nace con la regla de [0036](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0036-features-as-modules.md): un sistema de la biblioteca del bosque (`forest.beam`), que el juego pone después de la luz del motor (`Cartridge.systems`), con sus componentes en el estado del juego. Nada se agregó a las fases del motor.

- **El haz.** Mientras un personaje levanta el escudo, sale un cono de rayos hacia donde mira:
  - el rayo del medio, inclinado 5° hacia abajo;
  - ocho más en un anillo a 9° del medio;
  - las direcciones salen de la trigonometría del motor (`sinCosDegrees`), así que son las mismas en todos los navegadores.
- **Un espejo** (`forest.mirror`): el rayo sigue reflejado, d ← d − 2(d·n)n, hasta dos veces, y lo que le queda de alcance es lo que no recorrió.
- **Un cristal** (`forest.crystal`): encendido mientras el haz está encima, prende la señal de su nombre, una señal de entrada que el nivel declara. El resto lo hacen las señales de la etapa 3c (en las ruinas, un `latch`: el portón queda abierto).
- **La podredumbre** (`forest.rot`): bajo dos rayos o más se limpia a 1 por segundo, bajo uno a la mitad, y en 0 queda purificada. Las dos velocidades salen de medir: un lobo, de 0,8 m de ancho, recibe un rayo a 10 m y dos a 5. Con «todo el cono encima» como velocidad entera, purificar un lobo que se acerca tardaba casi 4 segundos.
- **Lo que dice el nivel:** las cosas del nivel dicen para qué son con las palabras de la biblioteca (`affords forest.mirror`, `affords forest.crystal`, `affords forest.rot`), y la biblioteca les da sus componentes (`beamPieces`).
- **Su versión:** `forest.light 1` es una parte propia de las versiones (0033). Los juegos que la usan la nombran, y los que no (el prólogo, la copa) no cambian ni un bit.
- **La vista** (`beam-view.ts`):
  - el cono, una bruma que se apaga a lo largo del haz;
  - un foco que lo sigue, uno solo, siempre en la escena y apagado con el escudo bajo, porque una luz que entra o sale hace que three.js arme sus shaders otra vez;
  - una sombra alrededor de lo que tiene podredumbre, tan gruesa como lo que le queda;
  - el resplandor de un cristal encendido.

  En la primera pasada, visto desde atrás a lo largo de su eje, el cono parecía un disco brillante. Ahora es una bruma, y lo que se lee como luz es la mancha del foco.

## F5c: las criaturas y el zorro

- **Un lobo de la podredumbre** (`makeWolf`): un cuerpo de su tamaño (una cápsula de 0,4 m de radio y 1,1 m de alto), más rápido que el caballero, con la podredumbre encima. Su cerebro (decisión 0023: piensa donde se aloja la partida, y lo que pide queda grabado como cualquier entrada):
  - nota al caballero más cercano que **ve** (un rayo de sus ojos al caballero) dentro de su distancia;
  - va hacia él, y lo deja tras tres segundos sin verlo o a más de 26 m;
  - purificado, se aleja cuatro segundos y se queda quieto.
- **Las mordidas** son de la biblioteca (`bites`): un lobo con podredumbre a menos de 1,15 m de un caballero muerde, como mucho una vez por segundo. Lo que cuesta una mordida lo decide el juego.
- **El zorro** (`makeFox`): sigue al caballero a 2,5 m. A la orden (`forest.order`, la tecla Z) va a 4 m de donde mira el caballero y se queda; con otra orden, vuelve a seguirlo. Es más rápido que el caballero caminando: con la velocidad de antes se quedaba atrás.
- **Sus patas, cinemáticas desde su estado** (0032). Las dos criaturas las hace un guion (`art/spring.py`): cada una es un nodo con cuatro patas y una cola como hijos, y cada pata tiene el origen en su cadera. La vista (`creatures-view.ts`) las mueve al trote (la delantera izquierda con la trasera derecha), según la distancia que de verdad recorrieron, con un paso cada 2,6 largos de pata y más abiertas cuanto más rápido van. Un lobo con podredumbre es oscuro, de ojos violeta, y vuelve a su gris a medida que se limpia.
- **El mismo guion** hace el espejo en su marco de piedra, el cristal sobre su pedestal, la piedra y la astilla.

## F5d: el juego

- **El manantial** (`games/spring`, [jugar/manantial](../../jugar/manantial/)): los tres niveles del diseño, con los muros del kit para las ruinas y piezas de roca sobre el campo para la cueva. La cueva es la de 0034: su piso es el suelo del valle, que sube hacia el fondo, y la roca la cubre.
- **El velo:** una pieza que dice `spring.veil`, purificada, desaparece y abre el paso.
- **El manantial** recibe al caballero solo cuando toda la podredumbre del nivel está purificada.
- **Jugado como una persona** (`play.ts`), con sus bots pensando como en una página que aloja la partida:
  - camina sin correr (correr hace ruido);
  - levanta la luz sobre la podredumbre desde unos metros, y sobre cada lobo que viene, apuntándole hasta purificarlo;
  - espera a que la luz vuelva cuando le queda poca.

  Cada nivel llega a su meta sin un apagón ni un salto de lugar. Sus referencias guardan las entradas de los lobos y del zorro como las de cualquiera, y dan la misma huella en Node y en los tres navegadores. Tiene su página, su tarjeta y su prueba del navegador: su HUD, la luz levantada (te notan a 17 m), y el manantial que no recibe al caballero mientras queda sombra.

## Pruebas

- **Nuevas:**
  - **la luz:** limpia lo que alumbra, a la mitad bajo un rayo, no más allá de su alcance ni detrás de una pared; el espejo lleva la luz a un cristal a la vuelta de la esquina, y su señal se prende y se apaga; sin luz no alumbra; la distancia a la que notan al caballero, quieto, alumbrando y corriendo; dos corridas dan el mismo mundo;
  - **las criaturas:** el lobo se para contra el caballero; nota más lejos al que alumbra, y no ve a través de una pared; muerde una vez por segundo y, purificado, nunca más, y se va; el zorro sigue, obedece y vuelve a seguir;
  - **el juego:** la luz vuelve y se gasta; la mordida y el apagón; la fuente; el manantial solo cuando todo está limpio; el velo que desaparece; sus tres niveles jugados y sus referencias, y su página en el navegador;
  - **el costo:** los rayos de cuatro escudos en el bosque viejo (`perf/beam.perf.ts`).
- Las repeticiones de los siete juegos en los tres navegadores, y el arte hecho de nuevo, byte a byte.

## Lo que sigue

La aventura, II (F6): nadar, bucear y flotar en el lago (primero se mide al nadador en la superficie) y la montura, un ciervo joven, el primer cuerpo que maneja el jugador y que no es el maniquí; la segunda mitad del juego.
