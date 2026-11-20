---
title: 'Etapa F3 del bosque: dibujar a escala, y el prólogo'
description: 'Los sombreadores en un módulo (R4) y el nivel alto; los árboles, el caballero y los ciervos hechos por script; los árboles como un recurso; la cobertura del suelo y los niveles de detalle del terreno; el aspecto del bosque; y el prólogo, El puente, lo primero que se juega del bosque, con su imagen de referencia.'
sidebar:
  order: 82
---

> Informe de la etapa F3 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después del [valle en gris](../etapa-f2/). Se juega en [El puente](../../jugar/prologo/).

![El caballero sobre el puente, mirando al norte, al atardecer: el claro, el bosque viejo a la izquierda y la bruma dorada al fondo](../../../assets/bitacora/f3-el-puente.jpg)

_La primera imagen de la serie de referencia (0032), tomada con el Iris Plus: el caballero sobre el puente, mirando al norte. 71 llamadas de dibujo y 113.000 triángulos._

## F3a: los sombreadores en un módulo (R4), y el nivel alto

- **R4:** todas las líneas de GLSL que escribe el motor están en un solo módulo (`shaders.ts`): el cielo, las partículas y las pasadas de la imagen terminada. El día que el dibujo pase a WebGPU, se toca ese módulo.
- **Una pasada menos:** la viñeta y la salida (el tono y el espacio de color) son ahora una sola pasada sobre la pantalla. En el Iris Plus, la imagen del piso cuesta unos 10 ms sin nada dibujado, y la línea de 12 ms se cruza recién pasadas las 1.000 llamadas.
- **El nivel alto** (decisión 0035) y `view.quality`, que declara toda página. La escena cambia en vivo su resolución y las pasadas de su imagen.

## F3b: los árboles

- **Por script** (`art/trees.py`): tres variantes de árboles viejos, de 28 a 36 m, cada una con su modelo cercano (650 a 810 triángulos) y su modelo lejano (76), y al lado la caja de su tronco.
- **Plantados** por la aritmética del motor desde el trazado: 596 en el valle, la mayoría en el bosque viejo, ninguno en un lugar aplanado, cerca del arroyo ni en pendientes fuertes.
- **Un recurso, no 596 entidades.** Como entidades, los árboles costaban 9,4 ms de cada huella. Ahora un cuerpo compuesto puede nombrar sus partes por un recurso (once números por parte, con una etiqueta que lee el juego), y una biblioteca puede agregar su propia clase de recurso (`forest.trees`). Con los árboles, la huella cuesta 0,7 ms y el paso 0,05 ms.
- **Dibujados en tandas:** la pieza de vista del bosque los dibuja en doce llamadas (cerca y lejos, según la distancia a la cámara), con el servicio de recursos que la página les da ahora a sus piezas.
- **Lo que destapó:** la física de lo que solo se ve (escombros, muñecos de trapo) no tomaba el terreno, y le pasaba a la física el nombre de un recurso. Ahora resuelve los recursos como el núcleo. La navegación del terreno toma un compuesto parte por parte.

## F3c: la cobertura del suelo y los niveles de detalle del terreno

- **La cobertura** es solo de la vista: matas de pasto, helechos y los hongos que brillan bajo los árboles viejos (los de la imagen de referencia del concepto). Va en celdas de 16 m hasta 64 m de la cámara; cada celda sale de un hash de su lugar, así vuelve igual cada vez. Son tres llamadas para todo.
- **Los niveles de detalle del terreno:** cada parche toma todas sus esquinas, una de cada dos o una de cada cuatro según su distancia (60 y 110 m, con un margen de 8 m para no ir y volver), y cuelga un faldón de sus bordes para que no se vea una grieta entre parches de detalle distinto.

## F3d: el caballero, el ciervo y el aspecto del bosque

- **El caballero** (`art/knight.py`) se arma sobre el maniquí: el mismo esqueleto, las mismas piezas y todas sus animaciones. La exportación del maniquí es ahora una función, y el maniquí sale con los mismos bytes. Lo viste: un yelmo con dos cuernos, hombreras, cuero, y en el antebrazo izquierdo el escudo viejo, con su borde y su emblema brillando. La túnica conserva el material que se tiñe con el color de cada jugador.
- **El ciervo guardián** (`art/stag.py`): 4,5 m a la cruz, quieto (su andar es de las criaturas, F5). Su colisión son sus patas, así que se pasa por debajo de su panza.
- **El aspecto del bosque**, pensado para el piso: niebla más cercana y más brillo. En el piso hay seis luces, y así es como se ve la luz.
- Los dos modelos salen con los mismos bytes en cada corrida.

## F3e: El puente, el prólogo

Lo primero que se juega del bosque (0032): el valle al atardecer, de la entrada al manantial.

- **La luz que guía** flota adelante y espera al caballero: solo avanza si él está a menos de 11 m.
- **En el claro** espera también a que junte tres motas de luz. Es la vuelta del nivel.
- **El camino:** el puente, la orilla oeste del arroyo y el manantial, donde están los dos ciervos guardianes, que dicen las últimas líneas.
- **Puntos de control** en el camino; el lago devuelve al caballero al camino.
- **Su recorrido**, caminable entero (lo comprobó la navegación del terreno).

Se juega hasta el final sin pantalla, en unos tres minutos caminando. Su repetición de referencia da la misma huella en Node y en los tres navegadores. Tiene su página, su tarjeta y su prueba del navegador; en el Iris Plus se dibuja con 64 a 71 llamadas y 56.000 a 113.000 triángulos.

**La imagen de referencia** (0032): una receta pone al caballero sobre el puente mirando al norte. Una prueba del navegador guarda la captura de cada corrida y comprueba que el centro de la imagen no sea negro (un NaN, esparcido por el brillo, apagaba la pantalla de la demo).

## Lo que falta, y para cuándo

- **Las sombras** del piso: sin medir todavía (el piso no tiene). F8 las mide con un mapa chico que sigue al personaje.
- **La colisión de las raíces y las ramas**, y los árboles por Geometry Nodes como pedía 0032. Por ahora son mallas hechas con `bmesh`, que dan los mismos bytes. F4, con la copa, cuando haya algo que trepar.
- **KTX2 y meshopt** para los modelos del bosque: todavía no tienen texturas; llegan con ellas.
- **La niebla más densa abajo, los rayos de luz y el agua dibujada con su profundidad:** F8, con la serie de imágenes.

## Pruebas

- **Nuevas:**
  - la cadena de la imagen (la pasada final con la viñeta antes del tono) y los niveles de calidad;
  - el detalle de los parches y su margen;
  - los árboles (su presupuesto, dónde se plantan, una sola entidad que nombra su recurso);
  - la física cosmética con un terreno por recurso (antes no lo tomaba);
  - las reglas del prólogo (su recorrido caminable, la luz que espera), su recorrido sin pantalla y su referencia;
  - en el navegador, el prólogo y su imagen de referencia, y `view.quality`.
- **Cambiadas:** las de la cadena de la imagen y de los niveles de calidad, y las referencias del Dojo (`forest 2`, con el valle y sus árboles).
- 1.004 pruebas, y las repeticiones de los cinco juegos en los tres navegadores.

## Lo que sigue

F4, el plataformas: la copa, a la mañana, con la liana en el corazón.
