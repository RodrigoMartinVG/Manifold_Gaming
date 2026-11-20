---
title: 'Etapa F8 del bosque: el cierre'
description: 'Los tiempos de cuadro en los dos niveles de calidad en cinco lugares, los bytes y lo que guarda la GPU, la serie de la imagen de referencia (que encontró el nivel alto dibujando sin su imagen terminada), y una sola agua para todo el valle.'
sidebar:
  order: 87
---

> Informe de la etapa F8, el cierre del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de [la noche](../etapa-f7/). Los tres juegos del bosque se juegan en el sitio: [La copa](../../jugar/copa/), [El manantial](../../jugar/manantial/) y [La noche](../../jugar/noche/), con el prólogo, [El puente](../../jugar/prologo/).

## La serie de la imagen de referencia

![El caballero sobre el puente, mirando al norte, al atardecer, en el nivel de piso](../../../assets/bitacora/f8-el-puente-piso.jpg)

_La imagen de referencia en el nivel de piso (el del Iris Plus): sin muestras por píxel, suavizada en una pasada, con su brillo y su viñeta._

![La misma imagen en el nivel alto](../../../assets/bitacora/f8-el-puente-alto.jpg)

_La misma, en el nivel alto: cuatro muestras por píxel sobre la escena, con su brillo y su viñeta._

La serie empezó en la F3 con una imagen. Ahora son dos, una por nivel, en el mismo lugar: el caballero sobre el puente mirando al norte. Al sacarlas apareció un error.

- **El nivel alto se dibujaba sin su imagen terminada.** El borde del escudo no brillaba y no había viñeta.
- **La causa estaba en la vista** (`stage.ts`): al cambiar de nivel, la cadena de pasadas finales se descartaba para rehacerse «la próxima vez que se dibuje», pero el dibujo solo usaba una cadena que ya existiera. Después de `view.quality` nadie la rehacía, y la página dibujaba sin ella.
- **El arreglo:** la cadena se rehace en el propio dibujo. Ahora la página dice por dónde dibujó (`data-finish`: por las pasadas, o sin ellas, cuando no hay aspecto), y una prueba del navegador en el prólogo lo comprueba en el nivel alto. Esa prueba falla con la vista de antes.
- **Los números de antes del arreglo eran falsos:** el nivel alto parecía costar la mitad que el piso, porque no hacía su trabajo. Los de abajo son los de después.
- **Lo que queda:** comparar las imágenes en la integración continua, como pedía el mapa de la arquitectura, todavía no. En GPU distintas los píxeles no coinciden, y hace falta primero una medida de parecido que no se rompa por eso.

## Los tiempos de cuadro, en dos niveles y cinco lugares

Medidos en la máquina del autor, con su GPU (Chromium sin ventana pero con la GPU, como el barrido de la F0e), a 1440 × 900, con los cuadros sin atar a los 60 de la pantalla (`perf/frames.mjs`). Cada tiempo es el promedio de 240 cuadros: los pasos de la simulación y el dibujo, como los vive la página.

| Lugar                     | Nivel | Cuadro (ms) | Llamadas | Triángulos | Geometrías | Texturas | Bytes cargados |
| ------------------------- | ----- | ----------: | -------: | ---------: | ---------: | -------: | -------------: |
| El puente (el prólogo)    | piso  |        13,1 |       72 |    113.534 |         83 |       14 |         4,6 MB |
| El puente (el prólogo)    | alto  |        23,4 |       72 |    113.534 |         83 |       15 |         5,6 MB |
| Las primeras lianas       | piso  |        11,9 |       70 |    143.246 |         71 |       14 |         5,3 MB |
| Las primeras lianas       | alto  |        21,1 |       70 |    143.246 |         71 |       15 |         5,6 MB |
| Las ruinas (el manantial) | piso  |        12,3 |      113 |     93.685 |        118 |       18 |         5,5 MB |
| Las ruinas (el manantial) | alto  |        20,6 |      113 |     93.685 |        118 |       19 |         5,5 MB |
| El lago (el manantial)    | piso  |        12,7 |       69 |    103.359 |         69 |       14 |         5,6 MB |
| El lago (el manantial)    | alto  |        20,7 |       69 |    103.359 |         69 |       15 |         5,2 MB |
| El bosque viejo de noche  | piso  |        16,5 |      105 |    147.549 |         83 |       14 |         5,2 MB |
| El bosque viejo de noche  | alto  |        19,2 |      105 |    147.549 |         83 |       15 |         4,6 MB |

Lo que dicen:

- **En el piso**, los cinco lugares andan entre 12 y 16,5 ms por cuadro: debajo de los 16,7 de un cuadro a 60, con la simulación incluida. Las llamadas (69 a 113) y los triángulos (94.000 a 148.000) quedan lejos del presupuesto del piso (la F0e: unas 1.400 llamadas o 2 millones de triángulos cruzan los 12 ms). Lo que pesa es la imagen terminada, como midió la F0e.
- **El nivel alto** cuesta entre 19 y 23 ms en esta máquina: sus cuatro muestras por píxel son lo que la F0e midió como lo más caro del cuadro (18 ms). Este nivel no es para esta máquina; es para la que 0035 eligió.
- **Lo que guarda la GPU** es poco y no crece: entre 69 y 118 geometrías, y 14 a 19 texturas (las de las pasadas finales; un mundo nacido otra vez no deja más, como mide la prueba de la 5.5g).
- **Los bytes:** cada página carga unos 5 MB (el código, el motor de física en WebAssembly, los modelos y los niveles). La memoria de la GPU en bytes no se ve desde la página: three.js cuenta objetos, no bytes.

## Una sola agua

En la F6 el lago del manantial era el suyo, lleno, y el del prólogo y el del Dojo seguía siendo una zona de 1,2 m de hondo. Ahora hay una sola agua:

- la zona del agua del bosque es un medio, con su densidad (`FOREST_ZONES`), y el motor la lee;
- el lago tiene su superficie a 5,5 m en los tres;
- el prólogo, cuyo caballero no nada, sigue devolviéndolo al camino.

Las reglas del bosque subieron a la versión 3, a propósito, y se grabaron otra vez sus repeticiones de referencia. Solo cambiaron la huella final dos, las que tienen el lago en su mundo (el valle del Dojo y el prólogo): las mismas jugadas, los mismos pasos. Las demás cambiaron solo la versión en su encabezado.

## Pruebas

- **Nuevas:** la imagen terminada en el nivel alto (en el navegador, en el prólogo), que falla con la vista de antes; `perf/frames.mjs`, que se corre a mano con la máquina quieta, como el barrido de la F0e.
- **Cambiadas:** las repeticiones de referencia del bosque, con su versión 3.
- 1.091 pruebas, y las repeticiones de los ocho juegos en los tres navegadores.

## Lo que el bosque deja abierto

- **Niveles más largos.** Para el conductor duran entre 14 y 80 segundos y para una persona uno a tres minutos; la receta de 0031 pide de 2 a 5. Es la vuelta de diseño que les falta a los tres juegos.
- **Poses propias** para nadar y montar (hoy, la de planear y la de agachado quieto): son clips del maniquí, por guion.
- **Una sala del Dojo** para cada mecanismo nuevo (la luz, nadar, montar, los enjambres); hoy sus mundos son los de sus pruebas.
- **La imagen de referencia comparada en la integración continua.**
- **Los capítulos del libro que ahora tienen algo que señalar** son del tutorial, que lleva su propio plan.

## Lo que sigue

El bosque cumplió lo que 0032 le pedía hasta la F8: el prólogo y los tres juegos se juegan en el sitio, en el piso de la máquina del autor. Después, dos caminos: el hada que vuela (la F9 de 0032, la segunda versión, con una decisión propia antes) o la fase 6, red y niveles. Elegir cuál va primero le toca al autor.
