---
title: 'Etapa S3a de la forja: el juego nace, y sus armas desde tablas'
description: 'La forja ya se juega en el sitio: su polígono de tiro, hecho con el arquitecto y su luz que se queda, en primera persona. Sus armas salen de un módulo nuevo de la biblioteca de armas, guiado por tablas: el mecanismo en la biblioteca, los números en el juego; cada arma con su disparo alternativo. El martillo, la remachadora y la escopeta.'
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

## Para la S3b

- **Los modelos propios de las armas, con manos** (`art/firearms.py`): hoy el martillo usa el palo de la fase 5, la remachadora la saeta y la escopeta la escopeta vieja.
- **Las animaciones de cada arma:** alzarla, el reposo, el disparo, la recarga de la escopeta cartucho por cartucho, la carga del martillo.
- **El detalle del disparo:** los casquillos que caen, el humo, el fogonazo con su luz, los impactos por superficie (chispas en el metal, polvo en la piedra) y las marcas que quedan.
- **El golpe y la respuesta:** de dónde vino cada golpe, la pausa de impacto (en la vista, nunca en el paso), y guardar y cargar rápido.
