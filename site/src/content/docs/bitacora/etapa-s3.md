---
title: 'Etapa S3 de la forja: el juego nace, y sus armas con detalle'
description: 'La forja ya se juega en el sitio: su polígono de tiro, hecho con el arquitecto y su luz que se queda, en primera persona. Sus armas salen de tablas (el mecanismo en la biblioteca, los números en el juego), cada una con su disparo alternativo; y tienen sus modelos con guantes y piezas que se mueven según su estado, casquillos que quedan, marcas en las paredes, la marca de dónde vino un golpe, y guardar y cargar rápido.'
sidebar:
  order: 92
---

> Informe de la primera mitad de la etapa S3 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después del [aspecto](../etapa-s2/). La S3 hace nacer el juego y sus armas con todo su detalle. Esta mitad, la S3a, hace el juego y el mecanismo de sus armas. La otra, la S3b, hará sus modelos con manos, sus animaciones, los casquillos, los impactos por superficie y las marcas que quedan.

## Las armas desde tablas

Las armas de la fase 5 (`weapons.ts`, las del muro y la fortaleza) se deciden en un solo sistema arma por arma, por su nombre. Agregarles las de la forja ahí habría sido sumar casos a ese sistema, y cada caso nuevo arriesga las repeticiones de los otros dos juegos.

La forja trae un módulo nuevo de la biblioteca, `firearms.ts`, al lado del viejo, que no se tocó: las repeticiones del muro y la fortaleza no cambian ni un bit.

- **Los mecanismos son de la biblioteca:** el disparo instantáneo (rayos desde los ojos, con perdigones o en ráfaga), el golpe cuerpo a cuerpo (una bola barrida hasta su alcance) y el golpe cargado (se mantiene apretado, carga, y al soltar golpea y empuja todo lo que tiene adelante).
- **Los números son del juego:** una tabla por nombre, el arsenal de la forja (`armory.ts`).
- **Cada arma lleva** su munición, su cargador (o la carga cartucho por cartucho, como una escopeta, que un disparo interrumpe), el tiempo para alzarla y, si quiere, **su disparo alternativo**: la lección de Unreal, un segundo trabajo o el mismo a otro costo.
- **Lo que se ve y se oye** son los eventos del mundo: `fired`, con el nombre del arma y `:alt` para el alternativo, y `shot` por cada rayo.
- **Un cambio en el motor:** una explosión puede ahora perdonar a alguien (`spare`). El golpe del martillo no tira por el aire a quien lo da. No cambia ninguna repetición anterior.

**El arsenal de la forja, por ahora.** La salud de los monstruos va a medirse en múltiplos del escopetazo de cerca, unos 80, así que los números de cada arma dicen para qué sirve.

| Arma                   | Disparo                                           | Alternativo                                                                                                           | Lleva                                                      |
| ---------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **Martillo neumático** | un golpe a un brazo de distancia, 45              | mantenido y soltado: un golpe que empuja alrededor, hasta 90 en su centro (un segundo de carga, un tercio sin cargar) | nada                                                       |
| **Remachadora**        | un remache, certero a 0,6°, 20, cinco por segundo | tres de una vez, en ráfaga, más abiertos                                                                              | un cargador de 12, recargado en un segundo y un sexto      |
| **Escopeta**           | ocho perdigones de 10 en 6°, uno por segundo      | una posta: uno de 60, certero a 0,3°, hasta 70 m                                                                      | seis cartuchos, cargados de a uno (medio segundo cada uno) |

**Medido.** Seis pruebas de la biblioteca, con un arsenal de prueba:

- los slots y el arma anterior;
- la escopeta: sus ocho perdigones dan todos a 2 m, y su posta es una sola;
- la carga cartucho por cartucho, que un disparo corta con lo que ya entró;
- la ráfaga de la remachadora, y su cargador recargado entero, solo, al vaciarse;
- el golpe cargado del martillo, que lastima más del doble que uno sin cargar y no tira a quien lo da.

## El juego

`games/forge`, en `jugar/forja/`, sobre el armazón de los juegos (como el muro): en primera persona, con su HUD (tiempo, salud, armadura, el arma y lo que tiene cargado, las llaves, los blancos acertados), sus palabras en español e inglés, y su música: el aliento de la forja, en re menor.

**Los controles:**

- el clic dispara y el clic derecho es el alternativo;
- `R` recarga;
- `1` a `3` cambian de arma y `Q` vuelve a la anterior;
- `E` aprieta un botón.

**Su primer nivel, el polígono** (`El polígono`), hecho todo con el arquitecto:

- **La entrada y el pasillo** de ladrillo hacia el norte.
- **La armería,** al oeste: la escopeta sobre un pedestal iluminado, y sus cartuchos al lado.
- **El salón de tiro,** de 12 × 30 m y 7 de alto: blancos en tres carriles a 6, 12, 20 y 28 m. Un blanco que cae vuelve a pararse entero un segundo y medio después.
- **El foso,** al este, cinco escalones abajo: blancos juntos, para el golpe cargado.
- **La salida,** al norte, tras una puerta que abre el botón de al lado.
- **Un secreto:** en la armería, unas cajas suben hasta un conducto alto en la pared oeste, que lleva a un escondite con armadura.

![La entrada del polígono en primera persona: el piso de losas, el pasillo de ladrillo, al fondo el salón con sus blancos; el martillo en la mano y el HUD arriba](../../../assets/bitacora/s3-la-entrada.jpg)

![El salón de tiro: paredes de hormigón, blancos en los carriles, la puerta de salida al fondo y el paso al foso a la derecha; la remachadora en la mano, 12 de 36](../../../assets/bitacora/s3-el-salon-de-tiro.jpg)

**Medido:**

- **Cinco pruebas del nivel:** se arma con su puerta; se toma la escopeta; un blanco cae y vuelve a pararse; el golpe cargado en el foso alcanza a tres blancos o más; la salida se abre con su botón.
- **Un conductor lo recorre entero, como una persona:** la escopeta, un blanco con cada arma, el golpe en el foso, la salida. Son 25 s, así que el oro es de 35 s (1,3 veces, redondeado a 5). Es una repetición de referencia, y da la misma huella en Node y en los tres navegadores.
- **Una prueba de navegador** carga el juego: espera la luz horneada, mide el cuadro dentro del presupuesto del piso (200 llamadas a la entrada, por los once blancos; 26.000 triángulos) y cambia de arma con su tecla.

**Encontrado midiendo:** las primeras pruebas fallaban por cómo se acercaban a las cosas.

- La zona del arma sobre el pedestal era más chica que el pedestal mismo: nadie la alcanzaba. Ahora es más grande.
- La salida se probaba caminando en diagonal contra el marco de la puerta.
- Un personaje puesto de golpe dentro de la zona de un botón (teletransportado) no queda adentro: las zonas se enteran de quién entra al moverse, y en el juego nadie entra de otra forma. Las pruebas ahora caminan hasta el botón.

## S3b: las armas con detalle

**Sus modelos** (`art/firearms.py`), hechos por guion como todo el arte:

- **El martillo neumático:** su cabeza con la cara de golpe y un pincho atrás, la carcasa del pistón con bandas de bronce, un manómetro que brilla, una manguera, el mango forrado en cuero.
- **La remachadora:** su cuerpo, el cañón con su protector, un peine de remaches de bronce arriba, la empuñadura de goma y un tanque atrás.
- **La escopeta:** el cañón y el tubo del cargador, la corredera de madera estriada, el cajón, la culata con su tope, y cinco cartuchos rojos en un portacartuchos al costado.

Cada arma va dos veces: como está en su soporte, y como se sostiene en primera persona, con los guantes del que baja. Los bordes van biselados, que es lo que agarra la luz en una pieza mecanizada.

![Las tres armas, cada una sola y sostenida con sus guantes: el martillo con su cabeza y su manómetro, la remachadora con su peine de remaches, la escopeta con su corredera y sus cartuchos](../../../assets/bitacora/s3-las-armas.jpg)

**Sus piezas se mueven según el estado del mundo.** Una herramienta puede ahora decir cómo va cada pieza con nombre de su modelo (la presentación gana `ToolPart`), y la forja lo calcula del estado del arma, no de eventos:

- la corredera de la escopeta va atrás y adelante en el medio de su ritmo después de cada disparo;
- un cartucho entra por la ventana de carga durante cada vuelta de una recarga;
- el pistón del martillo se recoge mientras carga, y la cabeza baja en un golpe;
- el cerrojo de la remachadora retrocede con cada remache.

Como sale del paso del mundo, una repetición o un fantasma muestran el arma igual.

![El martillo en las manos, en primera persona: la cabeza, la carcasa del pistón con sus bandas de bronce, el mango forrado, los guantes](../../../assets/bitacora/s3-el-martillo.jpg)

![La remachadora en la mano, con su peine de remaches de bronce arriba, y el HUD: remachadora 12/36](../../../assets/bitacora/s3-la-remachadora.jpg)

**Lo que deja un disparo** (la "permanencia" de la investigación: lo que queda hace visibles las peleas pasadas):

- **Las marcas** (en la vista del arquitecto, que sabe de qué está hecha cada cara): donde un disparo pega en una estructura queda un agujero con su borde claro y su hollín, más chico para los perdigones. Donde explota algo, una mancha de hollín en el piso. Hay hasta 240, y se va primero la más vieja; se dibujan todas en una sola llamada.
- **Según la superficie:** la piedra (y el ladrillo, el hormigón, el revoque, la roca, los azulejos) suelta polvo y esquirlas; la madera, astillas; el metal, chispas.
- **Los casquillos:** cada remache tira el suyo a la derecha de los ojos, y la escopeta saca el cartucho cuando la corredera va atrás. Son de bronce: dan vueltas, rebotan dos veces en lo que tienen abajo y se quedan ahí.
- **De dónde vino un golpe:** una marca roja en el borde de la pantalla, girada hacia quien lastimó al que baja (adelante, arriba; atrás, abajo), más fuerte cuanto más duro el golpe, y se apaga en un segundo.
- **Guardar y cargar rápido:** F5 guarda este momento (el `snapshot` de la consola: el mundo entero, su física incluida) y F9 vuelve a él.

**Encontrado midiendo, uno:** la física de lo que solo se ve (los escombros, los cuerpos que caen) copiaba del nivel sus cajas y sus terrenos, no sus mallas: en un nivel del arquitecto, un pedazo habría caído a través del piso. Ahora también copia las mallas.

**Encontrado midiendo, dos:** el GLB de las armas no salía igual byte por byte en dos corridas. El biselado deja coordenadas de textura que cambian, y las armas no usan texturas: ahora se exportan sin ellas. Además, el orden de los triángulos de las piezas unidas variaba; ahora vértices y caras se ordenan por su lugar.

**Encontrado midiendo, tres:** las marcas se contaban pero no se veían. Pintadas de rojo y opacas tampoco, porque sin escribir profundidad la pared se dibujaba después, encima. Transparentes sí se ven (se dibujan después de lo opaco), así que el agujero de verdad funcionaba, pero tenía poco contraste. Ahora tiene un fondo negro y un borde claro, como el material roto bajo la cara.

**Medido:** una prueba de navegador dispara tres remaches contra la pared del fondo del salón. El HUD baja a 9 de 36, quedan tres marcas o más, y tres casquillos o más.

## Lo que queda

- **La pausa de impacto** (unas centésimas congeladas en un golpe fuerte, en la vista): queda para cuando haya monstruos que la merezcan, en la S4.
- **Los sonidos propios de cada arma, en capas:** hoy usan los del sintetizador por su tipo (crack, boom, whoosh).
