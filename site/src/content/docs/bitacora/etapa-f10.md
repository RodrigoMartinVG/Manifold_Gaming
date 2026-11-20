---
title: 'Etapa F10 del bosque: lo que quedó abierto'
description: 'Los pendientes del bosque, uno por uno: una sala del Dojo para cada mecanismo nuevo (la pileta, el corral, los espejos y el vuelo), cada una abierta por su medida; poses propias para nadar y montar; la imagen de referencia comparada en cada corrida; niveles más largos (el manantial en sus dos mitades, la copa y las polillas con cadenas más largas, el oro de todos con una regla); y lo que encontraron al medirse.'
sidebar:
  order: 89
---

> Informe de la etapa F10 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después del [hada](../etapa-f9/). El autor eligió cerrar los pendientes del bosque antes de la fase 6. Eran cuatro: una sala del Dojo para cada mecanismo nuevo, poses propias para nadar y montar, la imagen de referencia comparada en la integración continua, y niveles más largos.

## F10a: las salas del Dojo

0032 lo pedía así: una sala en el Dojo para cada mecanismo que se mide, que tiene que dar lo mismo en todos los navegadores, que comparten varios juegos o que falla mejor solo, abierta por su medida, con el gimnasio de métricas como modelo. El bosque trajo cuatro: el agua (la F6), el montar (la F6), la luz del escudo (la F5, compartida por el manantial y la noche) y el vuelo (la F9). Cada sala es un nivel y una receta, como las demás. Sus cosas están nombradas por lo que miden (`inspect fence_250`) y su receta dice los números.

**Cómo entran en el Dojo:**

- Sus tres sistemas se agregaron al Dojo: la luz del escudo, de la biblioteca del bosque, y el montar y el agua que sostiene, que son módulos del motor (0036). Ninguno hace nada en una sala sin sus cosas (un escudo, una montura, un medio), y las ocho repeticiones del Dojo lo prueban: dan la misma huella. Lo único que cambió en ellas es la línea de las versiones de sus reglas, que ahora nombra la de la luz del bosque.
- Tres interruptores nuevos, como `dojo.glide`: `dojo.swim` (nadar), `dojo.fly` (volar) y `dojo.shield` (el escudo, con la Q). La luz de este escudo nunca se gasta: lo que cuesta, y lo que la llena, es de cada juego.
- Una zona `mount`, donde se para un cervatillo para montar, y el agua del bosque, ahora zona del Dojo.
- El HUD muestra el aliento bajo el agua y la luz al volar, con diez marcas. Quien se queda sin aliento vuelve a su punto de control, como en una caída.
- Dos reglas que hicieron falta:
  - una montura montada que entra en una zona trae a su jinete (un punto de control es del jinete; del vacío, el jinete se baja y vuelve a su punto de control, y la montura a donde estaba);
  - lo que el Dojo deja hacer a sus personajes no es de las monturas: un cervatillo se mueve con su propio cuerpo, aunque se prenda `dojo.fly`.

**Las cuatro salas, medidas:**

- **La pileta** (`load pool`): 10 × 20 m de agua de 1000 kg/m³, con tres hondos (0,6 m para caminar, 1,2 para nadar, 4 para zambullirse).
  - Se nada con un quinto del cuerpo afuera (800 kg/m³ contra 1000).
  - El aliento dura 20 s bajo la superficie.
  - Tres cajas del mismo tamaño flotan como su material: el corcho con un cuarto abajo, la madera con siete décimos y la piedra en el fondo.
  - Un salto nadando sale por medio metro (el borde), no por 0,8 m.
- **El corral** (`load paddock`): con E junto al cervatillo uno se sube, y con E de nuevo se baja. Montado corre a 11 m/s.
  - De las vallas, a pie se pasa la de 2 m y no la de 2,5; montado se pasa la de 2,5 y no la de 3,5.
  - De los huecos entre plataformas de 2 m, a pie no se cruza ninguno; montado se cruzan los de 12 y 16 m, no el de 20.
- **Los espejos** (`load mirrors`): parado en una marca, con la Q.
  - De los cristales a 10, 13 y 16 m, los dos primeros encienden su lámpara y el tercero no. A 13 m solo llega el rayo de arriba del cono, porque el del medio, inclinado 5°, toca el piso a los 12,8 m.
  - Un espejo girado 45° manda la luz a un cristal del costado, y dos espejos la llevan por dos esquinas.
  - Una piedra de la podredumbre a 6 m queda purificada en 2 s.
- **El vuelo** (`load flight`): una torre de 20 m con su lámpara, en lo oscuro, y postes cada tanto hasta los 160 m.
  - Sin aletear, desde la torre se cae a 13 m en 4,3 s.
  - Para sostenerse quieto en el aire hacen falta entre tres y cuatro aleteos por segundo.
  - Junto a la lámpara, la luz vacía se llena en 1,9 s.

**Cada sala jugada como una persona** (sin poner al personaje en ningún lado) es una repetición de referencia: dan la misma huella en Node y en los tres navegadores. Una prueba del navegador las juega con sus teclas: caminar hasta nadar, E para montar, Q para encender el cristal de 13 m, Espacio para aletear.

**Lo que encontró medirlas:**

- **Volar hacia adelante cuesta mucho menos que sostenerse quieto.** Arriba de unos 6 m/s, la velocidad por el aire da toda la sustentación: un aleteo cada 1,3 s sube despacio, uno cada segundo y medio mantiene la altura, y una luz llena dura unos 27 s, hasta cerca del poste de 160 m. Es lo que decía la 0037 («rápido, planea a nivel»). La medida de la F9 (tres aleteos por segundo) era la de sostenerse quieta.
- **El borde de un espejo también refleja**, porque refleja cada cara de su caja: el periscopio mandaba luz al cristal del otro carril. Una mampara entre los carriles lo resolvió en la sala. En el manantial el espejo está acostado, así que no se nota.
- **El fondo redondo de una cápsula se para en un borde** (es así desde la etapa 3a), y un salto apretado justo antes sale de ahí de nuevo:
  - apretando el salto en lo alto contra un borde, el caballero se sube a un bloque de 2,5 m (el gimnasio dice 2,2), y nadando sale por bancos de un metro;
  - el cervatillo, con su fondo de 0,55 m de radio, pasa por arriba de una valla de 3 m saltando pegado a ella.

  La primera mitad de la causa es clara: el controlador dice que toca el piso cuando sube al personaje por un borde mientras todavía sube. Se probó arreglarla en el motor, pero la segunda mitad es la regla de la etapa 3a (el fondo redondo se para en un borde, en lo alto del salto). Cambiarla es una decisión de sensación que cambia las huellas de todos los juegos, así que no se tomó acá: queda abierta para el autor. Las salas miden lo que da un salto solo, y lo dicen.

## F10b: poses para nadar y montar

En la F6, quien nadaba hacía los brazos del planeo y quien montaba hacía las rodillas de agacharse, mientras los clips no tuvieran los suyos. Ahora el maniquí tiene tres clips más, hechos por su guion (`art/mannequin.py`), y el caballero los recibe porque está hecho sobre el maniquí:

- **Pedalear en el agua** (`swim_idle`), quieto en la superficie: derecho (un quinto afuera: la cabeza y los hombros sobre el agua), las manos remando hacia los costados y las piernas pedaleando despacio.
- **Nadar** (`swim`), un crol: el cuerpo a lo largo del agua, girado 80° hacia adelante desde la cadera y subido 0,4 m. El medio de la cápsula está 0,48 m bajo la superficie, así que la espalda queda en ella y no debajo. Cada brazo da una vuelta entera por ciclo, medio ciclo después del otro, con el codo doblado al volver sobre el agua, y las piernas patean dos veces por brazada.
- **Montar** (`ride`), a horcajadas: la cadera baja 0,15 m hasta el lomo del cervatillo (a 1,46 m del suelo y de 0,64 m de ancho), los muslos hacia adelante y abiertos 45° alrededor de su cuerpo, las piernas colgando por sus costados, la espalda derecha y las manos adelante, en las riendas. La primera versión bajaba la cadera 0,3 m y abría los muslos 28°: se hundía en el lomo y las piernas quedaban adentro del cuerpo. Se vio en la imagen.

![El maniquí nadando un crol en la pileta del Dojo, de costado, con la caja de madera flotando atrás](../../../assets/bitacora/f10-la-pileta.jpg)

![El maniquí montado a horcajadas en el cervatillo, en el corral del Dojo, con las vallas y las plataformas atrás](../../../assets/bitacora/f10-el-corral.jpg)

Nadando, la mezcla va de pedalear al crol según la velocidad a lo largo del agua, entre 0,3 y 1,5 m/s. Y el maniquí que vuela en el Dojo hace los brazos abiertos del planeo, porque antes volaba parado: el vuelo caía en la rama del suelo.

La prueba del modelo cuida que la cadera solo baje, porque así rebota un paso. Ahora dice sus dos excepciones con nombre, como ya decía las de agacharse y rodar: el crol la sube 0,4 m y montar la baja 0,15 m.

**Lo que encontró:** `npm run art:check`, que vuelve a hacer cada recurso con Blender y lo compara byte a byte, no andaba desde la etapa 5.5d. Tomaba también a `art:hashes`, que no es un guion de Blender, y fallaba antes de hacer nada. Ahora toma solo los que corren Blender. Corrido de nuevo, cada modelo da los mismos bytes. Tres archivos JSON de los guiones (los árboles, la copa y el ciervo) diferían solo en el formato, porque los había reescrito prettier: quedan fuera de él, como ya estaban los del kit, el manantial y el hada.

## F10c: la imagen de referencia, comparada

La 0032 pedía una prueba del navegador que guardara la imagen de referencia en cada etapa (el caballero en el centro del puente, mirando al norte). La F8 la hizo y miraba solo que su medio no fuera negro. Ahora la compara con su referencia, `e2e/reference-picture.json`.

**Qué compara.** Una imagen entera dibujada en otra máquina no da los mismos píxeles, así que la comparación no es píxel por píxel. Se compara el color medio de la imagen en una grilla de 32 × 18 celdas. Lee solo lo que dibujó el juego en su lienzo, no las palabras de la página encima (el HUD, el aviso de las teclas).

**Por qué alcanza.** Las pruebas del navegador dibujan con SwiftShader, en la CPU, tanto acá como en la integración continua (`playwright.config.ts` lo fuerza), así que las dos dibujan con el mismo dibujante. Se midió primero:

- la misma imagen de un cuadro a otro y de una corrida a otra varía 0,03 de 255 en promedio y 2,5 en su peor celda;
- el caballero un metro más adelante en el puente la mueve 5,9 en promedio, con 141 celdas a más de 16;
- el caballero girado 10° con la cámara quieta apenas la mueve: 0,11, sin celdas a más de 16.

Así que pasa con una diferencia media menor que 1,5 y a lo sumo 6 celdas (el 1 %) a más de 16. Es 50 veces la variación natural, y muy por debajo de un cambio de verdad. Antes de comparar, espera a que la imagen se asiente (dos imágenes con medio segundo entre ellas, iguales), porque en una máquina ocupada lo que carga despacio puede no haber cargado a los tres segundos. Con una referencia alterada en diez celdas falla, y sin referencia también, diciendo cómo grabarla.

**Un cambio del aspecto a propósito** (un modelo, una luz, la cámara) la graba otra vez: la prueba del prólogo con `--update-snapshots`. CLAUDE.md lo dice junto a cómo correr las pruebas del navegador. La integración continua guarda la imagen de cada corrida, para seguir el aspecto de una a otra, y el informe de una falla la trae adjunta con la diferencia.

**Lo que no se verificó:** la referencia se grabó acá, con el SwiftShader de esta máquina. La integración continua compara con el suyo, en la imagen de Playwright para Linux, y no corrió porque no se subió nada. Si los dos difieren más que la tolerancia, la primera corrida dirá por cuánto, y la referencia se graba en esa imagen.

## F10d: niveles más largos

**Con qué vara.** La 0031 pide niveles de 2 a 5 minutos, y la fase 5 dejó con qué medirlos. Sus niveles de la fortaleza le llevaban al conductor de 21 a 46 s y los pisos de la torre de 13 a 45, y sus informes calcularon que a quien los jugaba por primera vez le llevaban varios minutos. Con esa vara, los cortos del bosque eran los seis del manantial (de 11 a 21 s), los dos primeros de la copa (19 y 20) y las polillas del hada (23).

**El manantial, en sus dos mitades.** La F5 lo diseñó como la primera mitad del juego y la F6 como la segunda, y en eso se convirtieron: dos niveles, cada uno con sus tres encuentros en orden y el valle entre ellos.

- **La luz** (90 s para el conductor): el manantial apagado y sus piedras, el camino al este hasta las ruinas (el espejo, el zorro en la placa) y, al caer la noche, la cueva (el velo, los lobos, la primera astilla).
- **La vuelta** (83 s): el lago y su piedra en el fondo, el valle arriba hasta el claro y el cervatillo, el salto al bosquecillo y la cabalgata de vuelta al manantial. Los lobos de la vuelta se pasaron al camino nuevo, el que sale del bosquecillo.

Entre los encuentros hay fuentes: el manantial mismo es ahora una fuente en el medio de la primera mitad. Su regla de antes (una meta que contaba solo con toda la podredumbre del nivel purificada) ya no la usaba ningún nivel, y se fue. El conductor se armó de partes, una por encuentro, y cruza el valle entre ellas por el camino de la navegación sobre el suelo. La navegación no conoce las paredes, así que rodea las de las ruinas y del bosquecillo por puntos dados.

**La copa, con cadenas más largas.** Su conductor ya era general (una columna si empieza en el suelo, y de copa en copa, por una liana si cuelga una adelante y si no planeando), así que alargarla fue alargar sus cadenas. Cada copa va donde su pasarela queda a lo sumo 24 m sobre el suelo, porque su tronco es parte de la pieza.

- **Las primeras lianas**: siete lianas (antes dos), girando dos veces, en 37 s.
- **La corriente**: dos lianas, un planeo, una liana, otro planeo y una última liana girando al sur, en 24 s. Antes eran tres saltos en 35 s: el planeo se pasaba de la copa y volvía.
- **El árbol del búho**: seis lianas alrededor de la colina (antes dos), en 35 s.

Cada vuelta mostró algo:

- un planeo girado al sur, de costado al viento del este, se iba de su copa: los giros quedaron en las lianas;
- donde el aire sostiene al que planea, el planeo pasaba 7 m por encima de la copa y seguía de largo. El conductor ahora lo suelta sobre ella, como haría una persona;
- una liana al sur, al final de la corriente, se encontraba con algo en el suelo: el nivel termina antes.

**Las polillas del hada**: seis linternas (antes tres) y un tercer nido, arroyo arriba hacia el manantial, en 54 s, sin volver nunca atrás. La noche (33, 49 y 77 s) queda como estaba.

**Los tiempos de oro**, para todos los juegos del bosque, son la regla de la fase 5: 1,3 veces la corrida de referencia, redondeado hacia arriba de a 5 s. Una prueba lo cuida (`goldOf`, en el kit de las referencias). Antes cada juego los había puesto a su manera, y el oro de las linternas del hada era de 50 s, menos de lo que tarda su propia corrida (80).

**Lo que encontró:**

- **Uno mismo apretado contra otro que se mueve en el mismo paso.** En la cueva, en el paso 5267, el caballero camina contra un lobo que también se mueve. En la grabación el lobo, que fue creado antes, se mueve primero, y el caballero lo encuentra donde llegó. Al volver a simular, los demás no piden nada y quedan donde empezó el paso: el caballero lo encuentra 5 cm más atrás, y su velocidad da 21 m/s en vez de 3,09. La 0016 predice al personaje propio contra los demás donde se confirmaron por última vez, así que el desacuerdo es real: es el caso que la fase 6 ya nombra (lo que uno empuja y lo que lo empuja). Una prueba lo fija como falla esperada, y se va a poner en rojo el día que la fase 6 lo resuelva. Los seis niveles de antes no tenían ninguna ventana en ese contacto.
- **La prueba del navegador del hada** medía sus aleteos con el reloj (uno cada 180 ms). Junto a otras cinco páginas de juegos, los diez aleteos pasaban en dos décimas de su partida. Ahora espera los pasos de la partida.

## Pruebas

- **Nuevas:**
  - las cuatro salas del Dojo (sus medidas, sus reglas, su HUD) y sus cuatro repeticiones de referencia;
  - la prueba del navegador de las salas;
  - los clips nuevos y su mezcla;
  - la imagen de referencia comparada;
  - el manantial como fuente;
  - los tiempos de oro de cada juego del bosque;
  - la falla esperada del contacto, para la fase 6.
- **Cambiadas:**
  - las pruebas del manantial, de sus seis niveles a sus dos mitades;
  - las referencias del manantial, de la copa y de las polillas, grabadas otra vez;
  - las del Dojo, solo en la línea de sus versiones;
  - las ventanas de volver a simular del manantial, más espaciadas;
  - la prueba del modelo, con sus dos excepciones nuevas;
  - la del hada en el navegador.
- 1.156 pruebas y una falla esperada, las repeticiones de los nueve juegos en los tres navegadores y `npm run art:check` con todos los recursos iguales.

## Lo que queda

Los pendientes del bosque están cerrados. Quedan dos cosas para el autor:

- **El salto desde un borde** (F10a): si se queda, como algo propio de la cápsula, o se va, con una regla que diga que solo aterriza una cara sobre la que se para. Cambia las huellas de todos los juegos.
- **Si el bosque se cierra y empieza la fase 6** (red y niveles). En la fase 6 espera, además, el contacto con otro que se mueve en el mismo paso.
