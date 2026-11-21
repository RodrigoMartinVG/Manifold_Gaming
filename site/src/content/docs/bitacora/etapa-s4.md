---
title: 'Etapa S4a de la forja: los primeros monstruos'
description: 'Los dos primeros del bestiario de la forja: el centinela, una máquina del gremio que dispara ráfagas de remaches, y el rastrero, de la escoria, que caza en manada, salta y muerde. Atacan con el mismo mecanismo de armas que el jugador; son justos (reacción, aviso antes de disparar, dos a la vez como mucho, dolor); se pelean entre ellos; la dificultad cambia quién aparece y cuánto duele. Y la navegación de los bots aprende a caminar sobre las mallas del arquitecto.'
sidebar:
  order: 93
---

> Informe de la primera mitad de la etapa S4 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después de [sus armas](../etapa-s3/). La S4 es la boca de la mina, el primer nivel de verdad. Esta mitad, la S4a, hace sus dos monstruos; la otra, la S4b, el nivel con sus modelos, sus barriles y sus cajas.

## Los monstruos atacan como el jugador

Cada monstruo es un personaje de su tamaño, manejado por un cerebro (decisión 0023: piensa donde se aloja la partida, y lo que pide se graba como lo de cualquiera). Sus ataques son armas del mismo módulo de tablas que las del jugador: la ráfaga del centinela y el mordisco del rastrero están en el arsenal del bestiario. Un disparo de monstruo es un disparo: el mismo mecanismo, determinista, en las mismas repeticiones.

**El centinela**, una máquina del gremio, carne de cañón con disparo instantáneo:

- **Ve en un cono** de 110°, hasta 32 m, y necesita un momento para reaccionar (0,4 s).
- **Apunta antes de disparar:** durante su preparación (0,43 s) se queda quieto, con el ojo encendido, y se oye (`forge.aim`). Después tira su ráfaga de tres remaches de 7, en 2,2°.
- **Mantiene la distancia** entre 7 y 15 m: si el jugador se acerca, retrocede; si se aleja, lo sigue por el camino de la navegación; y mientras tanto se mueve de costado.
- **Si no ve al jugador,** va a donde lo vio por última vez.

**El rastrero**, de la escoria: bajo y rápido (corre a 8 m/s), en manadas.

- **Se acerca abriéndose** hacia su lado (cada uno el suyo, por su número, así la manada se reparte).
- **Salta los últimos metros,** entre 3,5 y 5,5 m, cada dos segundos como mucho.
- **Muerde** a su alcance, apuntando al pecho desde sus ojos bajos.

**Lo justo, con los números de la investigación:**

- **Las fichas de ataque:** dos apuntan a la vez como mucho. Al principio los tres centinelas de la prueba apuntaban juntos: sus cerebros piensan en la misma pasada, antes de que el mundo marque a ninguno. Ahora el mundo concede el apuntado: los que ya apuntaban primero, después por número, dos como mucho. El que no lo recibe espera su turno.
- **El dolor:** cada tipo tiene su probabilidad de estremecerse con cada golpe (el centinela 0,55, el rastrero 0,8). Si se estremece, pierde la puntería por un momento. El dado es determinista: sale del número del monstruo y del paso.
- **Sordos:** un monstruo puede ser sordo y despertar solo al ver, para emboscar. Uno que no es sordo despierta con un disparo o una explosión a menos de 22 m.

**Se pelean entre ellos.** Un monstruo lastimado por otro se da vuelta contra él por cinco segundos: la ráfaga de un centinela que le pega a otro que estaba en el medio lo pone en su contra. Es la pelea que propone la investigación, donde la posición del jugador importa.

**La dificultad** (`forge.skill`): 1 aprendiz, 2 oficial, 3 maestro.

- Cada zona de monstruo dice la dificultad mínima en la que aparece.
- Un golpe al jugador pesa 0,6, 1 o 1,35 veces.
- La dificultad va en la receta, y por eso en la repetición.

**Las reglas de la forja suben a la versión 2,** a propósito: la dificultad en el estado del jugador, el botón de apuntar de los monstruos. La referencia del polígono se volvió a grabar; las de los otros juegos no cambian.

## La navegación camina sobre las mallas

La navegación de los bots (la de la fase 4) toma como lugares para pararse las tapas de las cajas que nunca se mueven, y la malla del arquitecto no tiene cajas. Ahora también toma los triángulos de una malla que miran hacia arriba lo suficiente.

- Los triángulos van en un índice por las columnas que cubren: una malla tiene miles, y cada columna mira solo los suyos.
- Un borde compartido por dos triángulos cuenta una sola vez.
- **Las cajas se recorren como antes,** así que los caminos de los niveles viejos no cambian.

Medido en la sala del arquitecto: hay celdas sobre el piso del salón y sobre el balcón, y un camino del salón al balcón que sube por la escalera.

## Medido

Seis pruebas del bestiario, en una arena del arquitecto armada dentro de la prueba:

- **El centinela** despierta al ver al jugador, apunta (se lo ve y se lo oye) y recién después dispara; con el tiempo, lastima.
- **Tres centinelas:** nunca apuntan más de dos a la vez.
- **Un sordo** que mira hacia otro lado no se da vuelta con un disparo; uno que no es sordo, sí.
- **Una manada de rastreros** se acerca, salta y muerde.
- **Un centinela** al que le pega la ráfaga de otro se da vuelta y le dispara.
- **La dificultad:** un monstruo de maestro aparece solo en maestro, y ahí un golpe de 20 le saca 27 al jugador.

**Encontrado midiendo:** los rastreros saltaban demasiado y caían parados sobre la cabeza del jugador, mordiendo al aire. Saltan más bajo y desde un poco más lejos, y muerden apuntando hacia abajo, al pecho.

## Para la S4b

- **Sus modelos:** hoy el centinela es el maniquí gris y el rastrero una cápsula oscura. El bestiario quiere siluetas que se distingan de lejos.
- **El nivel de la boca de la mina,** con sus barriles que explotan, sus cajas que se rompen, sus puertas y su encierro que se abre al tomar el arma.
- **La pausa de impacto,** el recuento al final del nivel, y los sonidos de cada monstruo.
