---
title: 'Etapa F2 del bosque: el valle en gris'
description: 'El valle de 500 × 500 m, entero, en el Dojo: sus alturas por referencia (R3), su generador en la aritmética del motor, la línea terrain, su navegación por regiones, el suelo dibujado por parches cerca de la cámara, y una repetición de referencia que lo cruza con la misma huella en Node y en los tres navegadores.'
sidebar:
  order: 81
---

> Informe de la etapa F2 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), con las decisiones de la [F1](../etapa-f1/) ([0034, el terreno](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0034-the-forest-terrain.md)). Se puede ver en [la sala del valle del Dojo](../../jugar/dojo/valley/).

## Lo que hay ahora, de abajo hacia arriba

### F2a: lo grande, por referencia (R3), y el generador

Lo que es grande y nunca cambia se guarda **una sola vez** en el mundo, nombrado por su hash (`world.resource`). Cada recurso se hace con una **receta**: su clase y sus parámetros. Un campo de alturas guarda el nombre de su recurso; el núcleo, en su frontera, le da los números a la física, y la entidad, la huella y las instantáneas se quedan con el nombre. La instantánea lleva la receta, y un mundo restaurado vuelve a hacer el recurso y comprueba que salga con el mismo nombre.

- La huella de un mundo con el valle cuesta 0,6 ms; con las alturas adentro, 27.
- Lo hecho se comparte entre mundos (los últimos ocho, por su receta). Así, restaurar un mundo no vuelve a generar el valle, que tarda unos 100 ms.

**El generador** (decisión 0034) hace las alturas con:

- octavas de ruido hecho con enteros;
- lugares aplanados;
- arroyos tallados a lo largo de una curva;
- un borde de colinas.

Todo con sumas, productos, cocientes y raíces cuadradas, redondeado a 32 bits como lo guarda la física. Entre esquinas, las alturas se leen por interpolación bilineal.

### F2b: la línea `terrain` y la biblioteca del bosque

- **El formato de niveles 11:** `terrain valley  0 0 0  name ground`. Nombra uno de los terrenos que da el juego (como el kit, desde su cartucho). Se construye **antes** que todo lo demás, así que un nivel sin terreno conserva sus ids, y se escribe de vuelta como la misma línea, nunca como sus alturas.
- **`@manifold/forest`**, la biblioteca del bosque: el trazado del valle, sus lugares, la zona del agua y su versión. El norte es −Z:
  - en el corazón, el claro y el puente;
  - el arroyo, del manantial (al norte) al lago (al suroeste), con orillas de unos 22° que se bajan y se suben;
  - las ruinas, al este;
  - el borde de colinas, cortado al sur por la entrada.

  El 77 % del valle se camina a 30°; el resto son los acantilados del borde.

### F2c: la navegación sobre el terreno

`terrainNavOf` (en `packages/bots`) navega el valle con las celdas calculadas por el propio terreno:

- una celda es caminable si su pendiente es de 30° como mucho y no está en el agua;
- a la física solo se le pregunta cerca de lo que no se mueve, con el terreno afuera de la pregunta;
- las celdas se guardan por regiones de 32 m, construidas cuando un camino las necesita;
- hay portales donde dos regiones se tocan, y las distancias entre los portales de cada región quedan guardadas;
- el camino se planea primero sobre los portales, después se recorre celda por celda dentro de cada región, y al final se estira.

De la entrada al manantial: 376 ms la primera vez (43 de las 256 regiones construidas) y 11 ms después. Hay una navegación por mundo y tamaño de cuerpo.

### F2d: la sala del valle y lo que se carga por zonas

**La sala del valle** (`jugar/dojo/valley`): el valle entero en gris, desde la entrada, con el lago como agua, el puente y unos troncos.

**Lo que se carga por zonas es de la vista** (pieza 11 de 0032): el suelo se dibuja en parches de 32 celdas. Cada parche se construye a menos de 150 m de la cámara y se suelta pasados los 190, con normales calculadas del campo entero para que no se vean las costuras. Toda la superficie del valle eran 500.000 triángulos; dibujada así, son menos de 250.000. La simulación, en cambio, guarda el valle entero.

**La cámara en pendientes:** barre contra el mundo con las consultas de la física, así que el terreno la frena sin código nuevo. Una prueba del navegador lo comprueba mientras el personaje corre cuesta arriba saliendo de la entrada.

### F2e: el valle recorrido, y vuelto a simular

- **Una repetición de referencia del Dojo**, `forest-valley`:
  - el valle recorrido corriendo de la entrada al manantial, por el camino que encuentra la navegación;
  - nunca un salto de lugar;
  - un segundo jugador que se une y corre al lado;
  - 53 segundos.

  Da **la misma huella en Node, Chromium, Firefox y WebKit**. El generador, los recursos y la línea `terrain` son deterministas en todos lados.

- **Volver a simular al propio personaje** (la tabla de 0032): en ventanas de 30 pasos sobre esa repetición, el personaje termina cada paso como en la grabación. Es el primer caso de terreno.
- **Lo que 0032 pedía medir:** si hace falta simular al personaje solo, sin el resto del mundo. Con todo el mundo simulado, una ventana de 30 pasos cuesta 5,5 ms (0,18 ms por paso) desde que los recursos se comparten. Alcanza, y separar al personaje no hace falta por ahora.

## Lo que queda, y para cuándo

- **Encima de las cosas:** la navegación del terreno no camina por encima de lo que está sobre el suelo (el puente, una roca); debajo de eso no camina. Juntar las dos cuadrículas le toca a la etapa que primero lo necesite (F4: las ramas como caminos).
- **Las vistas de la consola** para la navegación del terreno (sus regiones, sus portales), el viento y los parches cargados: F3 y F4, cuando haya algo que mirar con ellas.
- **El último lugar seguro** (adonde vuelve quien cae al agua o a un pozo): F4, con los puntos de control de la copa.
- **El agua del arroyo**, como zonas: F6, con el nado.
- **Una cuadrícula para otro tamaño de cuerpo:** la estructura ya la permite; el primero que la use será F5, con las criaturas.

## Pruebas

- **Nuevas:**
  - los recursos y el generador (el mismo nombre por receta, la física recibe números, la instantánea lleva la receta, una receta alterada se rechaza);
  - la línea `terrain` (leída, escrita de vuelta, construida primero, rechazada antes del formato 11);
  - el trazado del valle (su nombre de recurso fijado, sus lugares, su paso, el 77 % caminable, las orillas del arroyo);
  - la navegación del terreno (una cresta que se rodea, el agua y una caja que se evitan, regiones construidas solo cuando hacen falta, el camino del valle);
  - la sala del valle en el navegador;
  - la referencia del valle y su caso de volver a simular.
- **Cambiadas:**
  - el nivel "de todas las clases" (ahora con un terreno, como pide su guardia);
  - los niveles del Dojo, leídos con los terrenos y las zonas del bosque;
  - las referencias del Dojo, que nombran `forest 1` en su línea de reglas, sin que cambie ningún hash;
  - en `perf/terrain`, la cota del paso pasa a ser la meta de 0032, porque el paso sobre la caja bajó de 0,25 a 0,12 ms y una razón contra ella ya no sirve.
- 992 pruebas, y las repeticiones de todos los juegos en los tres navegadores.

## Lo que sigue

F3, dibujar a escala:

- los niveles de calidad;
- el aspecto del piso primero;
- la instancia;
- la cobertura del suelo;
- los niveles de detalle del terreno;
- los árboles de Blender con su colisión;
- la atmósfera.

Y al final, el prólogo en el puente.
