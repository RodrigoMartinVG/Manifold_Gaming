---
title: 'Etapa F4 del bosque: la copa, el plataformas de la liana'
description: 'La liana como un péndulo que calcula la simulación, con el agarre en el estado del propio personaje; trepar por material; el viento que levanta el relieve; las piezas de la copa por script; y el juego, La copa: tres niveles de corona en corona sobre el bosque viejo, cada uno jugado hasta su meta sin una caída.'
sidebar:
  order: 83
---

> Informe de la etapa F4 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después del [prólogo](../etapa-f3/). Se juega en [La copa](../../jugar/copa/).

## El diseño (F4a)

Lo que 0032 ya decía del juego: el corazón es **balancearse** de corona en corona en las lianas, soltando a tiempo; una caída aterriza en el suelo de verdad, 20 m más abajo, así que el diseño dice cómo se vuelve al juego. Con la receta de 0031:

- **El verbo, medido antes de diseñar.** En el Dojo de la cabeza (pruebas en `scratch`), con el salto del plataformas y la liana como péndulo: una liana a mitad de camino entre dos coronas no sirve, porque el salto no la alcanza a la altura de las manos. La regla que salió de medir es:
  - coronas a 22 m de centro a centro;
  - la liana a 5 m del borde de salida, 9,6 m por encima de la pasarela y con 13 m de largo, así que su punta queda 3,4 m por debajo;
  - el caballero salta, la agarra bajo, bombea de una a tres veces empujando hacia donde va, y suelta cuando está más alto que la corona siguiente y yendo hacia ella.
- **Volver al juego en menos de un segundo:** una caída al suelo lo devuelve a la última corona en el acto, contada como caída. Antes de la primera corona, el suelo es donde empieza.
- **Niveles con un arco:**
  - **Las primeras lianas:** trepar el pilar de corteza, una liana, y otra.
  - **La corriente:** una liana; después un hueco que ninguna liana cruza, planeado hacia abajo hasta una corona más baja; y una liana otra vez.
  - **El árbol del búho:** un pilar más alto, dos lianas, y la jaula del búho, que abre el final de la historia de la mañana. Desde arriba se ve la sombra que sale de las cuevas.
- **Lo que falta del diseño:** los niveles son cortos (20 a 35 segundos para el conductor; un minuto o dos para una persona). La receta de 0031 pide de 2 a 5 minutos: la vuelta que los alargue, con más lianas que cambian de dirección y ramas como caminos, le toca al cierre del bosque (F8), cuando se jueguen.

## F4b: la liana

0032 pedía la liana como un péndulo calculado por la simulación, no como una cadena de articulaciones de Rapier (F0d midió las dos).

- **Un ancla** (`anchor`, un componente del motor): de ahí cuelga algo, tan largo.
- **El agarre:** un personaje que puede balancearse agarra la línea donde sus manos la cruzan en el aire.
- **El estado, del personaje:** qué ancla, el punto, el largo y su velocidad.
- **Una forma de moverse nueva,** `swing`, en cada paso:
  - la gravedad y el empuje pedido mueven sus manos;
  - si se pasan del largo, vuelven a la esfera, p ← a + L·n;
  - la velocidad pierde la parte que lo alejaba, v ← v − max(0, v·n)·n;
  - el controlador sigue llevándolo, así que un balanceo se frena contra un tronco, y lo que de verdad se movió pasa a ser su velocidad.
- **Soltarse:** saltando, con lo que traía del balanceo y un poco de salto hacia arriba; agachándose, sin ese salto.
- **La cuenta:** una raíz cuadrada y nada de trigonometría.
- **Ninguna huella vieja cambia:** la capacidad y el agarre no existen si el juego no los da.
- **Volver a simular al propio personaje** a lo largo de un balanceo termina cada paso como en la grabación: es el caso de la liana en la tabla de 0032.
- **La vista** dibuja la línea de cada ancla, combada hasta las manos que la sostienen.

## F4c: trepar por material, y el viento del relieve

- **Trepar por material:** un material puede ser trepable (la corteza), y un personaje que trepa solo lo trepable no encuentra pared en lo demás. Sin esa capacidad trepa cualquier pared, como antes.
- **El viento del relieve** (pieza 10 de 0032):
  - el viento dominante lo da el juego (no es estado del mundo);
  - en un lugar, el aire sube w·∇h a ras del suelo, y la subida se apaga hasta 40 m de altura;
  - el que planea cae más lento en esa corriente, y sigue planeando mientras sube donde la corriente es más fuerte que su caída.

  Son productos escalares y diferencias de alturas. Ningún mundo sin viento ni material trepable cambia su huella.

## F4d: las piezas y el juego

- **Por script** (`art/canopy.py`): la corona del árbol viejo (una pasarela de tablones a 24 m alrededor de su tronco, sus hojas y la rama de donde cuelga una liana) y un pilar de corteza. Sus cajas salen al lado del modelo, como las del kit, y la biblioteca las da como un kit.
- **El juego** (`games/canopy`): tres niveles en la ladera oeste, con el viento del este que la sube. Cada nivel se juega hasta su meta como lo hace una persona (`play.ts`), sin una caída y sin un salto de lugar. Sus referencias dan la misma huella en Node y en los tres navegadores; tiene su página, su tarjeta y su prueba del navegador.

## Pruebas

- **Nuevas:**
  - **la liana:** la agarra al pasar; bombeada, se balancea amplio sin pasarse del largo; soltarse la deja con lo que traía; sin la capacidad no hay balanceo; contra una pared se frena; dos corridas dan el mismo mundo, y volver a simular a lo largo del balanceo da lo grabado;
  - **trepar por material:** con la capacidad, sí la corteza y no la piedra; sin ella, las dos;
  - **el viento:** cuánto sube, cómo se apaga, nada a favor de la pendiente ni sin viento, y el planeo más lento o hacia arriba;
  - **la copa:** sus tres niveles jugados y sus referencias, y su página en el navegador.
- **Cambiada:** la guardia que lista las formas de moverse, que ahora incluye `swing`.
- 1.020 pruebas, y las repeticiones de los seis juegos en los tres navegadores.

## Lo que sigue

La decisión del refactor R5 (las funciones del núcleo como módulos), antes de la F5. Después, la aventura: el manantial al atardecer, con la luz del escudo en el corazón.
