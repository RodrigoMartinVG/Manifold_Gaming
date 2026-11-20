---
title: 'Etapa F7 del bosque: la noche de la podredumbre'
description: 'El juego de disparos del bosque: enjambres de polillas que vuelan en tres dimensiones, nidos que las sueltan, lobos en manada que rodean, la luz del escudo apuntada como daño y un destello para cuando rodean; faros encendidos como puntos de control y llaves; y el juego, La noche: el valle recuperado en tres regiones, cada una jugada hasta su fin sin un apagón.'
sidebar:
  order: 86
---

> Informe de la etapa F7 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de [el lago y el ciervo joven](../etapa-f6/). Se juega en [La noche](../../jugar/noche/).

## El diseño (F7a)

Lo que 0032 ya decía: niveles para avanzar y nunca oleadas en un campo abierto. El valle se recupera región por región, con un faro encendido en cada una como punto de control y llave, y los nidos de la podredumbre como objetivos. El corazón es la luz contra lo que vuela. Lo demás, por recomendación propia:

- **Tres regiones:**
  - **el puente:** un nido junto al puente, un lobo y el faro del claro;
  - **el bosque viejo:** una manada de tres que rodea, un nido entre los árboles viejos y su faro;
  - **las cuevas:** un nido al aire libre, otro en la sala de roca de la cueva, una manada entre los dos y el último faro, junto a las ruinas.

  Una región se recupera cuando todos sus nidos están limpios y todos sus faros encendidos.

- **La luz es el arma, y apunta:** el cono sigue adónde mira el caballero y qué tan alto apunta. La noche usa la cámara de apuntar: el ratón decide las dos cosas.
- **Un destello** (`Q`): limpia todo lo que tiene podredumbre a 6 m, de una vez. Cuesta 25 de luz y descansa un segundo y medio. Es la respuesta a lo que rodea.
- **Una picadura** cuesta 4 de luz y una mordida 25. Con menos encima, el caballero se apaga y vuelve al último faro.

### Lo que se midió

- **Un enjambre de sesenta** en el bosque viejo (`perf/beam.perf.ts`): 0,74 ms por paso.
  - Son 12 µs por polilla, la mayor parte en su rayo; las de la F0d, sin rayos, costaban 7.
  - El primer intento costaba 15 µs: la cuadrícula de vecinos usaba claves de texto, la altura del valle se recalculaba desde su ruido para cada polilla y la distancia de cada caballero se recalculaba también por polilla. Ahora la cuadrícula usa números enteros, la altura se lee del campo de alturas del mundo y lo de los caballeros se calcula una vez por paso.
  - Un nivel tiene doce polillas a lo sumo.
- **La dificultad, medida jugando.** El conductor no pasaba las cuevas y cada vuelta mostró una causa:
  - seis polillas en una sala cerrada picando a 6 cada 40 pasos sacaban 54 de luz por segundo;
  - las polillas atravesaban la roca, porque no tienen cuerpo;
  - después de picar se quedaban junto al pecho del caballero, donde el cono es demasiado angosto para alcanzarlas;
  - el caballero entraba a la cueva con la luz que le había quedado del nido anterior.

  Cada cosa se arregló donde vive (abajo).

## F7b: los enjambres, la luz apuntada, el destello

- **Las polillas de la podredumbre** (`forest.moth`) son un sistema de la biblioteca nacido como módulo (0036). No tienen cuerpo: su lugar y su velocidad son suyos. Vuelan como bandada:
  - se apartan de las que están demasiado cerca, siguen a las cercanas y van hacia el medio de ellas;
  - van hacia el caballero que ven (lo ven más lejos que un lobo: la luz se ve de lejos) o dan vueltas alrededor de su nido;
  - se quedan entre 1,2 y 4 m sobre el suelo y nunca bajan de 0,4;
  - nunca atraviesan lo sólido: un rayo en su camino, por paso, y lo que tienen adelante las devuelve, v − 2(v·n)n;
  - pican y se van: mientras descansan después de picar, vuelan hacia afuera y hacia arriba, donde la luz las alcanza.
- **Un nido** (`forest.nest`): lo que tiene podredumbre encima y suelta una polilla cada tanto, mientras vuelen menos de seis de las suyas, hasta que lo purifican.
- **El haz y lo que vuela:** cada rayo cuenta toda polilla que pasa a menos de su radio hasta donde el rayo choca, así que un haz pasado por un enjambre lo ilumina entero. El haz además se inclina con la puntería del personaje. En el manantial, donde no hay puntería, nada cambió: sus seis repeticiones siguen dando la misma huella.
- **Tres cosas que vieron las pruebas:**
  - las polillas nacían justo arriba de su nido, y su vuelta alrededor de él no tenía dirección (el vector desde el nido era cero), así que se quedaban flotando. Ahora salen hacia una de ocho direcciones fijas, según su número;
  - un nido soltaba su primera polilla en el acto: ahora espera su tiempo;
  - la prueba del espaciado chocaba con el borde de su propio piso.
- **Las manadas** (`forest.pack`): los lobos de una manada, una vez que notan al caballero, lo rodean a 6 m y cada uno se lanza a su turno. Hubo dos medidas:
  - corriendo hacia un punto de su propio círculo, el lobo se asentaba a R cos 0,7 (4,6 m en vez de 6), así que el punto ahora está a R / cos 0,7;
  - un lobo que rodeaba fuera de la distancia a la que se nota a un caballero quieto lo olvidaba y se volvía a su lugar, así que una manada ahora conserva al que rodea.

  Los lobos de una manada tienen menos podredumbre (0,6), porque vienen de a tres y un destello debe limpiar uno de una vez.

- **La vista:** las polillas son un solo dibujo para todo el enjambre (dos alas oscuras con un brillo violeta que baten).

## F7c: el juego

- **La noche** (`games/night`, [jugar/noche](../../jugar/noche/)): las tres regiones.
- **Los faros:** cada faro es un cristal unido a una lámpara por una señal que se traba encendida. El caballero alumbra el cristal, la lámpara queda encendida y el faro pasa a ser donde vuelve.
- **Jugada como una persona** (`play.ts`):
  - va por el camino que da la navegación;
  - apunta la luz a lo primero que viene (una polilla arriba o un lobo que rodea) y usa el destello cuando las polillas se juntan o un lobo se lanza;
  - deja que la luz vuelva entre un objetivo y el siguiente, y a mitad de una pelea cuando le queda poca;
  - va a un lugar desde donde se ve lo que tiene que alumbrar (el primero que elegía, a 9 m del nido de la cueva, quedaba del otro lado de un muro).

  Cada región llega a su fin sin un apagón: el puente en 49 s, el bosque viejo en 33, las cuevas en 77. Sus referencias guardan las entradas de los lobos como las de cualquiera y dan la misma huella en Node y en los tres navegadores. Tiene su página, su tarjeta y su prueba del navegador.

## Pruebas

- **Nuevas:**
  - **los enjambres:** el nido y su ritmo; las alturas y el espacio entre ellas; que ven más lejos al que alumbra y pican cada tanto; el haz pasado por ellas; el destello y su descanso; la luz apuntada hacia arriba a una polilla que de nivel no se alcanza; dos corridas iguales;
  - **las manadas:** el lobo que rodea a su distancia y se lanza;
  - **el juego:** el nido que dice el nivel, la picadura y el apagón, el faro como punto de control, la región recuperada; sus tres regiones jugadas y sus referencias, y su página en el navegador;
  - **el costo:** el enjambre de sesenta (`perf/beam.perf.ts`).
- 1.089 pruebas, y las repeticiones de los ocho juegos en los tres navegadores.

## Lo que sigue

El cierre del bosque (F8): tiempos de cuadro en los dos niveles de calidad, bytes y memoria de la GPU, la serie de la imagen de referencia, la tabla de la hoja de ruta, y lo que cada etapa dejó para el cierre: salas del Dojo para los mecanismos nuevos, poses propias para nadar y montar, una sola agua para el lago, y niveles más largos.
