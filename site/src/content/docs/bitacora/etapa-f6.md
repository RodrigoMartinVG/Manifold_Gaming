---
title: 'Etapa F6 del bosque: el lago y el ciervo joven'
description: 'Nadar, bucear y flotar como mecanismos del motor (el agua es una zona con densidad); montar, con las entradas del jinete llevadas a la montura y la predicción movida con ellas; el ciervo joven, el primer cuerpo que maneja el jugador y que no es el maniquí; y la segunda mitad de El manantial: el lago, el ciervo y la vuelta, cada nivel jugado hasta su meta.'
sidebar:
  order: 85
---

> Informe de la etapa F6 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de [la primera mitad del manantial](../etapa-f5/). Se juega en [El manantial](../../jugar/manantial/), desde su cuarto nivel.

## El diseño (F6a)

La segunda mitad de la aventura. Tres niveles más, al caer la noche:

- **El lago:** la segunda astilla está en el fondo, bajo una piedra de podredumbre. Se nada hasta encima de ella, se bucea y se la alumbra bajo el agua, con el aire contado.
- **El ciervo joven:** en el claro espera un ciervo joven. Con `E` se lo monta, y desde ahí las manos del caballero lo manejan. Al norte hay una arboleda cerrada por roca, cuya única entrada es un escalón de 1,8 m que ningún caballero salta y un ciervo sí.
- **La vuelta:** desde la boca de la cueva, de vuelta al manantial al galope, con las astillas, mientras la podredumbre sube de las cuevas. Los lobos del camino se dejan atrás, o se los alumbra desde el lomo. En el manantial, el final de la aventura.

Las decisiones de diseño, por recomendación propia (la consigna del autor: «en caso de duda considera tus recomendaciones»):

- **El aire es vida, como la luz.** Debajo del agua se acaba a un segundo por segundo (20 en total), y afuera vuelve al doble. Sin aire, el caballero se apaga como con una mordida: vuelve a la última fuente. El HUD muestra el aire solo bajo el agua.
- **Montado, nadie muerde al jinete:** muerden a la montura, y la mordida le cuesta luz al jinete igual. Montado, se lo nota tan lejos como corre el ciervo («Te notan a» sube con el galope).
- **El lago, lleno:** el nivel le da su superficie a 5,5 m, 3,5 m sobre el fondo de la cuenca, porque con 1,2 m no se puede bucear. La zona del lago del prólogo, más baja, quedó como estaba (marca el agua que no se pisa). Juntarlas le toca al cierre.

### Lo que se midió primero: el nadador en la superficie

0032 pedía medir al nadador antes que nada. En una pileta de 3 m, un personaje de 1,6 m que cae al agua queda en su línea de flotación, con una quinta parte afuera (su cuerpo pesa 800 kg/m³ contra los 1000 del agua):

- pasa la línea por 8 mm como mucho;
- a los 27 pasos (0,45 s) ya está a menos de un centímetro de ella;
- el arrastre del agua (2,5 por segundo) casi no lo deja hamacarse.

La primera prueba de salir del agua falló. Flotando con cuatro quintas partes abajo, el salto de siempre (0,8 de uno) no le subía los pies sobre una orilla. Ahora el salto en la superficie sube exactamente lo que los pies necesitan para pasar una orilla de medio metro: v = √(2g(hondura + 0,5)), una raíz cuadrada.

## F6b: nadar, bucear y flotar, del motor

El agua es lo que 0032 decía: una zona con la densidad de su medio. El motor lee cualquier zona que tenga `density`, como ya leía el `flow` de una corriente.

- **Nadar es una forma de moverse más** (`swim`), como la liana de la F4: es un registro del personaje y no una función aparte. Un personaje que puede nadar, en agua más honda que la mitad de su altura:
  - va hacia donde se le pide, más lento que en tierra (2,4 m/s, 3,6 con fuerza);
  - hacia arriba y abajo manda el agua: la gravedad menos lo que el agua sostiene, la parte sumergida por la densidad del agua sobre la suya, g(fρ<sub>a</sub>/ρ<sub>c</sub> − 1), y el arrastre, v ← v(1 − kΔt);
  - agachado bucea, y saltando bajo el agua sube.
- **El aire** lo mide el motor; qué pasa cuando se acaba lo decide el juego.
- **Las cosas que flotan** son un sistema del motor nacido como módulo (0036), que el juego pone antes de la física: el agua sostiene cada cuerpo que se mueve según lo que tiene bajo la superficie (Arquímedes) y lo frena. La madera (700 kg/m³) flota con siete décimos abajo, y la piedra se hunde.
- **Ninguna huella vieja cambia:** sin zonas con densidad y sin la capacidad de nadar, todo es como antes, y las 27 repeticiones de referencia lo probaron. Cambió una sola guardia, la que lista las formas de moverse, que ahora incluye `swim` y `ride`.

## F6c: montar, y el ciervo joven

Montar (`RIDE_SYSTEM`) es otro módulo del motor, y es lo que 0032 decía: un personaje que monta a otro, con las entradas llevadas a la montura.

- **Subir:** con `use` al lado de una montura libre, el jinete deja su cuerpo (guarda su forma para recuperarlo) y monta. Desde ese paso, los sentidos de la montura leen las entradas del jugador del jinete.
- **Montado:** después de que la física devuelve los lugares, el jinete va al asiento de su montura, mirando adonde ella mira. La primera versión lo ponía antes de esa lectura y quedaba un pelo atrás, y la prueba lo vio.
- **Bajar:** `use` otra vez, o si la montura ya no está. Recupera su cuerpo al costado que esté libre.
- **La predicción movida a la montura:** todo queda en el estado (el `riding` del jinete, el `mount.rider` de la montura, el `rider` de su personaje). Al volver a simular lo propio, la montura cuenta como propia mientras se la monta.
- **El ciervo joven** (`makeYoungStag`, en la biblioteca del bosque) es el primer cuerpo que maneja el jugador y que no es el maniquí:
  - 1,5 m a la cruz, una cápsula de 1,7 m de alto y 1,1 m de ancho (su cuerpo largo es de la vista);
  - 5 m/s al paso, 11 al galope, un salto de 2,9 m;
  - el mismo guion que hace los lobos le hace las patas y las astas nuevas.
- **Dos cosas que vieron las pruebas:**
  - la regla de los juegos que saca los personajes de los jugadores que se fueron sacaba al ciervo, porque no tiene cerebro y parecía de un jugador. Los personajes de los jugadores ya no incluyen las monturas;
  - con el asiento 0,1 m detrás del medio, un giro brusco hamacaba al jinete 0,3 m en un paso. Ahora va sobre el medio, y se mueve exactamente como su montura.
- **La vista:** el nadador abre los brazos (la pose de planear) y el jinete dobla las rodillas (la de agachado quieto), hasta que haya poses propias. La cobertura del suelo ya no crece debajo del agua: se veía en el fondo del lago como si flotara.

## F6d: el juego, su segunda mitad

- **Tres niveles más** en `games/spring`: el lago, el ciervo joven y la vuelta.
- **Las zonas:** las cruza la montura, y cuenta por su jinete.
- **Jugado como una persona** (`play.ts`):
  - en el lago, nada con fuerza hasta encima de la piedra, bucea hasta ella, la alumbra agachado bajo el agua y toma la astilla;
  - en el ciervo, lo monta, lo lleva al escalón al paso y salta;
  - en la vuelta, sigue al galope el camino que da la navegación sobre el terreno, para el cuerpo del ciervo, hasta el manantial.

  Cada nivel llega a su meta sin un apagón. El único salto de lugar es el de subir al asiento, que es de montar y no se cuenta. La cota de lo más que se mueve en un paso es ahora el galope del ciervo.

- **Sus seis referencias** se grabaron otra vez con la versión 2 de sus reglas (el caballero nada) y dan la misma huella en Node y en los tres navegadores.
- **Los casos de volver a simular** que pedía 0032: entre las criaturas (el de la F5, que había quedado pendiente), en el agua y montado.

## Pruebas

- **Nuevas:**
  - **nadar:** el nadador en la superficie, medido; la velocidad de nado; bucear y volver a subir; el aire; salir a una orilla; quien no nada camina por el fondo; dos corridas iguales;
  - **flotar:** la madera y la piedra;
  - **montar:** subir, manejar la montura con las entradas del jinete y no con las propias, bajar, fuera de alcance, la montura que desaparece, dos corridas iguales;
  - **volver a simular:** entre las criaturas, en el agua y montado;
  - **el juego:** sus tres niveles nuevos jugados y sus referencias.
- **Cambiadas:** la guardia de las formas de moverse, y la cota de lo más que se mueve en un paso en las referencias del manantial.
- 1.069 pruebas, y las repeticiones de los siete juegos en los tres navegadores.

## Lo que queda para el cierre (F8)

- Una sala del Dojo para cada mecanismo nuevo (la luz, nadar, montar): hoy sus mundos son los de sus pruebas.
- Poses propias para nadar y montar.
- El lago del prólogo y el del manantial, como una sola agua.
- Niveles de 2 a 5 minutos.

## Lo que sigue

El juego de disparos (F7), la noche de la podredumbre: niveles para avanzar, el valle recuperado región por región, un faro encendido en cada una como punto de control y llave, los nidos de la podredumbre como objetivos, y la luz como daño contra lo que vuela.
