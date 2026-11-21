---
title: 'Etapa S4 de la forja: la boca de la mina'
description: 'El primer nivel de verdad de la forja y sus dos primeros monstruos. El centinela, una máquina del gremio que dispara ráfagas de remaches, y el rastrero, de la escoria, que caza en manada, salta y muerde: atacan con el mismo mecanismo de armas que el jugador, son justos, se pelean entre ellos. La boca de la mina: un patio amurallado, la casa de guardia, el adarve, el galpón, la puerta amarilla y la jaula; barriles que explotan, cajas que se rompen; los modelos de los monstruos, con las patas del rastrero caminando de a tres; la pausa de impacto; y un nivel que espera a su luz.'
sidebar:
  order: 93
---

> Informe de la etapa S4 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después de [sus armas](../etapa-s3/). La S4 es la boca de la mina, el primer nivel de verdad. Su primera mitad, la S4a, hizo sus dos monstruos; la segunda, la S4b, el nivel, sus modelos, sus barriles y sus cajas.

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

## S4b: la boca de la mina

![El patio de la boca al atardecer: piso de losas, los muros de piedra, al fondo el portón y el adarve con dos centinelas; cajas a los costados y dos barriles rojos con su banda de aviso a la derecha; el martillo en la mano](../../../assets/bitacora/s4-el-patio.jpg)

### El nivel

La boca es el primer nivel de la bajada. Lo dibujé con el arquitecto, como se dibujaban los clásicos: salas de aire y sólidos dentro.

- **El corte:** desde el camino, un corte en la roca. Es tranquilo: la torre del pozo ya se ve por encima de los muros, y es hacia donde se va.
- **El patio:** amurallado y abierto al cielo. Barriles junto al portón roto, cajas para cubrirse, una manada de rastreros que sale de un nicho al oeste y centinelas sobre el adarve del norte.
- **La casa de guardia,** al oeste: su sala, su armería con la escopeta sobre un pedestal iluminado. Al tomarla se abren los cuartitos de los costados, con rastreros detrás de rejas que lo anunciaban. Arriba, por su escalera, la llave amarilla, que se ve desde el patio por una ventana alta.
- **Una vuelta:** desde el cuarto de arriba, el adarve cruza el patio hasta la galería del galpón, al este, y su escalera baja de nuevo al patio.
- **La puerta amarilla,** bajo el adarve: el patio de la torre, con centinelas en su plataforma y rastreros desde sus rincones. La jaula, al pie de la torre, es la salida.
- **Tres secretos:** un escondite detrás de un botón en el cuarto de arriba, un conducto sobre las cajas del galpón y un hueco en el acantilado del norte.

En la dificultad de oficial hay veinte monstruos; en la de aprendiz, menos; en la de maestro, una tercera manada y un centinela más en el portón.

**Jugado hasta el final** por un conductor que lo conoce, como en los niveles del bosque: 96 segundos, 18 de 20 monstruos caídos, 2 de 3 secretos, sin caer nunca. Su oro es 130 s, 1,3 veces esa vuelta. Su repetición de referencia da el mismo número en Chromium, Firefox y WebKit.

### Lo que se rompe

![La manada de rastreros que llega por el patio, abriéndose; al fondo, en la puerta de la casa de guardia, un centinela dispara y su ojo brilla](../../../assets/bitacora/s4-la-manada.jpg)

- **Los barriles** del combustible de la forja: derribados, explotan una décima de segundo después y empujan y lastiman alrededor (80 en el centro, menos hasta 4,5 m). Un barril al lado de otro lo hace explotar, y una fila explota uno tras otro. La explosión es de quien derribó el primero: un monstruo que cae en ella cuenta para el jugador.
- **Las cajas:** rotas, se van en astillas y dejan lo que tenían donde estaban: remaches, cartuchos, salud o armadura.

Los dos son cuerpos que mueve la física: se empujan, y una explosión los tira.

### Los modelos del bestiario

![El centinela en la puerta de la casa de guardia, a contraluz: la capucha con su ojo encendido, el manómetro del pecho, las chimeneas de la caldera y la remachadora sobre el hombro](../../../assets/bitacora/s4-el-centinela.jpg)

Los dos monstruos tienen su modelo, hecho por script como todo el arte (decisión 0015), con siluetas que se distinguen de lejos:

- **El centinela** (`art/sentry.py`) es el esqueleto del maniquí, con todas sus animaciones, vestido de autómata. Tiene una capucha de hierro remachado con un solo ojo de vidrio, una caldera de cobre en la espalda con sus dos chimeneas, hombreras con pistones, una remachadora de tres caños sobre el hombro derecho (su ráfaga de tres) y una pinza por mano izquierda.
- **El rastrero** (`art/foundry.py`) es una cosa de la escoria: placas de costra con el fuego todavía en las grietas, una cabeza baja con tres ojos y dos mandíbulas, un lomo hinchado que brilla por sus respiraderos y seis patas. La vista de la forja lo dibuja: sus patas se mueven según lo que caminó de verdad, de a tres (la de adelante y la de atrás de un lado con la del medio del otro), y cada una se levanta al ir hacia adelante. En el aire las estira; golpeado, su fuego se aviva; caído, se da vuelta, encoge las patas y su fuego se apaga.
- **El barril y la caja**, en el mismo archivo.

![Un rastrero a los pies del jugador, mordiendo: su lomo de costra con las grietas encendidas, sus ojos y sus patas](../../../assets/bitacora/s4-el-rastrero.jpg)

**Mientras apunta, el centinela muestra un destello en el ojo,** que crece durante su preparación y titila. Es lo que se ve antes de la ráfaga, igual que se oye. La S4a lo prometía; ahora está.

### Lo que cuesta un monstruo

La primera versión de los modelos rompía el presupuesto del piso (300 llamadas de dibujo y 50 mil triángulos por cuadro, estés donde estés). Cada pieza del centinela colgaba de su hueso, como las del maniquí, y cada pieza era una llamada de dibujo: 32 por centinela. El primer cuadro de la boca pedía 349 llamadas y 72 mil triángulos. Lo arreglé en los modelos y en la presentación:

- **El centinela es una sola malla, pegada al esqueleto** (cada pieza toda de su hueso, con peso 1: se mueve igual que cuando colgaba). Son seis llamadas, una por material, y 4.800 triángulos en vez de 8.000. El rastrero, igual, sobre siete huesos: cuatro llamadas en vez de 28.
- **El aspecto de lejos:** la presentación aprendió que un modelo puede tener dos aspectos. Las mallas bajo un nodo llamado `…_far` se muestran más allá de una distancia que pone el nivel de calidad (18 m en el piso), en lugar del resto. El centinela de lejos son cajas lisas sobre el mismo esqueleto: 250 triángulos donde 4.800 serían unos pocos píxeles. Es un mecanismo del motor: la distancia la pone el nivel de calidad, y qué mostrar de lejos, cada modelo.

Ahora el primer cuadro de la boca son 141 llamadas y 36 mil triángulos. Una prueba en el navegador lo mide contra el presupuesto de la página.

### La pausa de impacto

La investigación pedía «10 a 20 ms en los golpes fuertes, en la vista, nunca en el paso». La página ahora puede sostener la imagen (`hitStop`): mientras dura, la pantalla queda en el último cuadro, y la simulación sigue. El juego dice qué golpe pesa y cuánto:

- un golpe fuerte del jugador (30 o más en un paso: el martillo, la escopeta de cerca) la sostiene 20 ms;
- un monstruo que cae por su mano, 35.

### El nivel espera a su luz

Midiendo encontré que **el reloj de la boca corría mientras se calculaba su luz.** Son entre 3 y 9 segundos según la máquina, y en ese tiempo los monstruos ya se movían. El oro de un nivel sale de una vuelta sin esa espera, así que al jugador le contaban segundos que no había jugado.

Ahora la página puede esperar lo que necesita (`prepare`): mientras alguien la sostiene, el mundo no da pasos, la imagen se sigue dibujando y aparece un aviso («Preparando el nivel…»). La vista del arquitecto la sostiene desde que llega un nivel con estructuras hasta que vuelve su luz, y no la sostiene si el nivel empieza de nuevo con la luz que ya tenía. El reloj y los monstruos arrancan cuando el nivel está listo.

### Dos cosas más, encontradas en el camino

- **El orden de los niveles:** el juego tomaba sus niveles por nombre, y «pithead» va antes que «range». Al llegar la boca, ella pasó a ser el nivel por omisión, y el `place` de cada nivel cambió. Con eso, la repetición del polígono cambió de número sin que cambiara nada de su juego. Ahora los niveles van en el orden en que se juegan (la lista del cartucho), y la repetición del polígono vuelve a dar el número que tenía.
- **La repetición de la boca medía 256 KB,** tres veces la más grande del muro. Cada cerebro de monstruo grababa su mirada cada vez que cambiaba, y seguir al jugador la cambia una décima de grado en cada paso. Ahora miran en grados enteros, y apuntan en pasos de un cincuentavo: lo que la dispersión de un disparo ya se traga. La repetición quedó en 85 KB.

### Medido

- **La boca** jugada hasta el final, con su repetición en los tres navegadores; su construcción en cada dificultad (más monstruos cuanto más alta, tres secretos, sus puertas y su puerta amarilla hechas desde sus líneas); los caminos de los bots, del patio al cuarto de arriba por la escalera y por el adarve hasta la galería del galpón.
- **Un barril derribado** explota una décima de segundo después, el de al lado explota después, y un centinela que estaba ahí cae. **Una caja rota por el martillo** deja sus cartuchos donde estaba, y se toman.
- **El orden de los niveles:** el polígono es el nivel por omisión y su `place` es 0. Esta prueba fallaba antes del arreglo: daba «La boca».
- **En el navegador:** el golpe del martillo sobre un blanco sostiene la imagen; la boca desde el título, el mundo esperando mientras se calcula la luz y el reloj en menos de dos segundos cuando termina, su primer cuadro dentro del presupuesto.
- **Las dos imágenes de referencia** (el caballero en el puente, la sala del arquitecto) siguen iguales. Todos los modelos salen con los mismos bytes cada vez (`art:check`).

Las reglas de la forja siguen en la versión 2. Los barriles, las cajas y los modelos cambian lo que da una partida de la boca, que es nueva. La del polígono da lo mismo que antes, y una repetición suya grabada en la versión 2 se sigue reproduciendo.

## Lo que queda

- **El aspecto de lejos** para los demás monstruos que vengan, y para el rastrero si una manada grande lo pide.
- **La roca** del corte todavía parece un mapa de curvas de nivel: su textura pide otro patrón.
- **Los sonidos propios** de cada monstruo (el centinela ya se oye al apuntar).
- **La S5, los talleres:** torretas y drones, la escopeta doble y la rotativa, prensas, cintas, vidrio, vapor.
