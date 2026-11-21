---
title: 'Etapa S5 de la forja: los talleres'
description: 'El segundo nivel de la forja y sus máquinas. La torreta, que espera cerrada en su pared y solo se puede lastimar cuando se abre para disparar, y el zángano, que flota y dispara proyectiles lentos; para ellas, el motor aprende a flotar. Dos armas nuevas: la doble y la rotativa. Y los talleres: una nave de grúas con sus pasarelas y su oficina iluminada, una línea de prensas sobre una cinta, calderas con vapor, un foso de metal fundido, puentes que bajan cuando se termina un ala.'
sidebar:
  order: 94
---

> Informe de la etapa S5 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después de [la boca de la mina](../etapa-s4/). La S5 son los talleres, el segundo nivel. Su primera mitad, la S5a, hizo sus máquinas y sus armas; la segunda, la S5b, el nivel con sus prensas, su cinta, su vidrio, su vapor y su metal fundido.

## El motor aprende a flotar

La torreta y el zángano no caminan. El vuelo que ya tenía el motor era el del hada: aletazos que gastan su luz, planear, el viento. No sirve para una máquina.

Ahora hay una manera de moverse más, **flotar** (`hover`), para el personaje cuyo juego se la da:

- **No tiene gravedad,** esté donde esté.
- **Va hacia donde se le pide,** a lo largo del piso y también hacia arriba (lo que pide su entrada hacia arriba, que caminar deja afuera), hasta su velocidad y con su aceleración.
- **Un salto no le hace nada.** El empujón de una explosión sí lo toma, y se recupera a su aceleración.
- **Una torreta es un personaje que flota a velocidad 0:** se queda donde la pusieron, en una pared o en un techo, y gira hacia lo que mira.

Así, la torreta y el zángano son personajes como los demás monstruos: los mueve un cerebro, disparan con el módulo de armas, les tocan las fichas de apuntar, se pelean entre ellos. Seguí lo que se hizo con nadar y volar en el bosque: una manera de moverse nueva, que solo usa quien la pide, sin subir la versión del motor. Ninguna repetición vieja cambia.

**Encontrado midiendo:** la primera torreta de prueba se iba 4,6 metros hacia un costado. Al armar un personaje, el motor copiaba solo los números de movimiento que conocía, y dejaba afuera los de flotar. También dejaba afuera los de nadar y volar: ningún juego los pasaba, y por eso nunca se notó. Ahora se copian los tres. La prueba de la torreta fallaba antes del arreglo.

## Las armas aprenden dos cosas

El módulo de armas desde tablas (el de la S3) suma dos mecanismos:

- **Un proyectil:** el arma lanza uno que vuela el motor (la fase de proyectiles que ya tenía), desde los ojos, a su velocidad, con su radio y su daño, por sus pasos. Si es lento, se puede esquivar.
- **Girar y calentarse:** un arma puede tener que girar antes de disparar. Tarda sus pasos en llegar a girar del todo, y solo dispara así; su botón alternativo la hace girar sin disparar, lista. Un arma también puede calentarse: cada disparo suma calor y cada paso enfría un poco. Si llega a su máximo, se recalienta y no dispara hasta que se enfría hasta su nivel de vuelta.

Lo nuevo de la carga de un personaje (cuánto giró, el calor) no aparece hasta que se usa un arma que lo tiene. Por eso las repeticiones de antes siguen dando lo mismo.

## Las máquinas

![La torreta cerrada: su soporte contra la pared, su cabeza con el sensor rojo encendido arriba, y sus dos placas de blindaje juntas, con su banda y sus remaches de bronce](../../../assets/bitacora/s5-la-torreta.jpg)

**La torreta**, la guardia fija:

- **Cerrada, su blindaje se lo come todo.** Un disparo solo rebota (se oye un golpe de metal donde pegó).
- **Al ver al jugador,** pasado su momento de reacción, se abre: sus dos placas se apartan como puertas mientras se prepara, y esa es la señal. Abierta, tira un chorro de remaches por un rato, y después se cierra y descansa.
- **Solo mientras está abierta se la puede lastimar.** Hay que esperar a que se abra.
- **Rota, revienta en pedazos.**
- Cuenta como alguien que apunta: entra en las dos fichas, igual que los centinelas.

![Dos zánganos flotando en una sala de prueba, con sus lentes y sus cargas azules encendidas y sus cuatro rotores; a la derecha, contra la pared del fondo, la torreta abierta dispara](../../../assets/bitacora/s5-los-zanganos.jpg)

**El zángano**, el que vuela:

- Se queda 1,6 m por encima de los ojos de su blanco, meciéndose cada uno a su modo, y a 6–13 m a lo largo del piso. Si está más cerca, retrocede; si está más lejos, se acerca; en el medio, se mueve de costado.
- Si no ve a su blanco, vuela derecho a donde lo vio por última vez.
- Se prepara (su carga brilla más) y tira **un proyectil lento**: 11 m/s, que se puede esquivar.
- **Roto, cae ardiendo,** con los rotores frenando y dando vueltas, y revienta donde aterriza, lastimando un poco alrededor.

Sus modelos están en el archivo de la fundición (`art/foundry.py`), cada uno con sus partes como hijos para que la vista de la forja las mueva:

- la torreta: su soporte girado hacia la pared donde la pusieron, su cabeza hacia donde mira, su arma hacia donde apunta, sus placas que se abren;
- el zángano: sus rotores que giran, el cuerpo que se inclina hacia donde se mueve.

## La doble y la rotativa

![En la sala de prueba, la doble y la rotativa girando sobre sus soportes a los costados; al fondo, la torreta abierta dispara](../../../assets/bitacora/s5-las-armas.jpg)

- **La doble:** los dos caños a la vez, veinte perdigones de 8 en 11° (160 de cerca: la respuesta para lo que es duro). Después se quiebra y se cargan los dos cartuchos juntos, en cinco sextos de segundo. Su disparo alternativo usa un solo caño: diez perdigones.
- **La rotativa:** quince remaches de 7 por segundo en 3°, después de girar medio segundo; su alternativo la hace girar sin disparar. Se calienta: unos cuatro segundos seguidos la recalientan, y vuelve a disparar dos segundos y medio después.

Sus modelos (`art/firearms.py`) tienen sus guantes y sus piezas que se mueven:

- en la doble, los caños se abren hacia abajo sobre la bisagra mientras se carga, y los cartuchos entran al final;
- en la rotativa, los seis caños giran con su velocidad.

Para eso, una pieza sostenida ahora también puede **rodar** sobre su largo, además de deslizarse y girar.

## Medido

- **Flotar:** quieto, no cae (uno que no flota sí); sube y avanza como se le pide, a su velocidad, y una pared lo para; una torreta (velocidad 0) no se mueve pida lo que pida, y gira hacia donde se le dice.
- **Las armas:** la rotativa no dispara hasta girar, su alternativo la deja lista, y recalentada se para hasta enfriarse; un proyectil sale de los ojos, tarda casi un segundo en cruzar 6 m, pega y desaparece.
- **La torreta:** cerrada, un remache solo rebota; al ver al jugador se abre y dispara; abierta, se la lastima; se vuelve a cerrar; rota, revienta.
- **El zángano:** flota entre 2,5 y 4,5 m sobre el piso a su distancia, y sus proyectiles le pegan al jugador; roto, deja de flotar, cae, revienta y su explosión se ve.

**Encontrado midiendo:** en la sala de prueba, la torreta le sacaba al jugador 43 puntos en menos de dos segundos. Bajé sus remaches (4 cada uno, 7,5 por segundo en 4°) y el disparo del zángano (12, cada segundo y medio).

Las reglas de la forja suben a la versión 3. Las repeticiones del polígono y de la boca solo cambiaron su línea de versiones: sus números siguen iguales, en Node y en los tres navegadores.

## S5b: los talleres

![La nave de grúas vista desde la pasarela oeste: abajo, el piso con sus máquinas y un centinela; arriba, la pasarela norte con la ventana iluminada de la oficina, el puente este levantado contra su pasarela, un zángano con su luz azul y, en la pared del este, la entrada a las calderas](../../../assets/bitacora/s5-la-nave.jpg)

### El nivel

Los talleres son un nivel con centro: una nave y tres alas, y el camino se abre a medida que se termina cada una.

- **La llegada:** la jaula baja de la boca, y un pasillo lleva a la nave. En el pasillo hay una escopeta, porque cada nivel empieza con el martillo y la remachadora.
- **La nave de grúas,** el centro: 18 m de alto, con pasarelas a 5 m en el oeste y el norte, y una rampa para subir. La pasarela del este queda cortada. Sobre la pasarela norte está la oficina del capataz, iluminada detrás de su vidrio: se ve desde el primer minuto y se alcanza al final.
- **Al oeste, la línea de prensas:** una cinta pasa por tres pórticos, y cada pórtico solo se cruza por debajo de su prensa. Al fondo están la doble y una palanca. La palanca baja los dos puentes de la nave, que unen la pasarela oeste con la este, y abre el pasillo de atrás para volver.
- **Al este, a la altura de las pasarelas, las calderas,** a las que se llega por el puente: vapor entre las calderas, la rotativa en su pasarela, una rampa al piso y otra palanca. Esa palanca abre la puerta de la fundición y la de las calderas a la nave: el circuito crece.
- **Al norte, la fundición:** un foso de metal fundido cruzado por dos pasarelas. En la punta está la llave roja, que abre la oficina, y la jaula de la oficina es la salida.
- **Tres secretos:** un nicho al lado de la pasarela este, un conducto sobre las cajas de las prensas (se sube por las cajas) y un escondite arriba, junto a los caños de las calderas.

En la dificultad de oficial hay treinta monstruos de los cuatro tipos; en la de aprendiz, menos; en la de maestro, un zángano y una torreta más en las calderas.

**Jugado hasta el final** por el conductor: 190 segundos, 28 de 30 monstruos caídos, un secreto, sin caer nunca. Su oro es 250 s. Su repetición da el mismo número en los tres navegadores.

### Los mecanismos

![La línea de prensas a lo largo de la cinta: sus tablillas se mueven hacia el fondo, entre los pórticos, hasta la prensa](../../../assets/bitacora/s5-la-linea-de-prensas.jpg)

Cada mecanismo es una zona del nivel, y su tiempo es el paso del mundo: el mismo en cada copia y en las repeticiones.

- **La prensa:** su cabeza, un bloque que el mundo mueve, sube, espera arriba, sisea (esa es la señal), cae en un quinto de segundo, se queda abajo y vuelve a subir. Lo que esté debajo cuando baja queda aplastado. Su modelo es un bloque de hierro con su banda de aviso y sus dos pistones.
- **La cinta** lleva a quien está parado en ella. En la línea de prensas lleva hacia las prensas: quien espera quieto delante de una termina debajo.
- **El vapor** sisea y después sopla un rato de cada período, y quema mientras sopla. Se ven bocanadas blancas, y un hilo mientras sisea.
- **El vidrio** frena lo que lo atraviesa, se ve a través de él y se rompe de un tiro, en astillas.
- **El metal fundido** quema rápido. Se ve una superficie encendida que fluye despacio, con chispas que suben.
- **Un puente levadizo** espera parado sobre su bisagra y baja cuando se enciende la señal con su nombre. Lo mueve el mecanismo de puertas que ya tenía el motor: un cuarto de vuelta sobre la bisagra.

![Entre las calderas, una bocanada de vapor](../../../assets/bitacora/s5-las-calderas.jpg)

![El foso de la fundición: el metal fundido brilla a los dos lados de la pasarela, las paredes de escoria con sus grietas encendidas, y al fondo la torreta disparando](../../../assets/bitacora/s5-el-foso.jpg)

### Encontrado jugando

El conductor encontró lo que habría encontrado un jugador:

- **La cinta lleva a quien espera.** Esperando a que subiera una prensa, el conductor se quedaba quieto sobre la cinta, y la cinta lo metía debajo. Peleando sobre ella, lo mismo. Es parte del nivel, así que el conductor aprendió a sostenerse en su lugar, como haría una persona.
- **Dos puertas una sobre otra:** la puerta de la fundición estaba justo debajo de la de la oficina. Abierta, su hoja subía hasta la puerta de arriba y la tapaba. La oficina tiene ahora su puerta y su ventana al costado.
- **La torreta no contaba como caída:** reventaba en el mismo paso en que caía, y desaparecía antes de que se contara. Ahora revienta en el paso siguiente.
- **Sin remaches,** el conductor peleaba de lejos con el martillo aunque tuviera cartuchos. Ahora usa la bala de la escopeta. También le faltaba munición al nivel: hay más remaches y salud repartidos.
- **El fondo de la línea de prensas casi lo mata:** la torreta de la pared del fondo disparaba mientras el conductor se trababa contra el pedestal de la doble. Ahora primero se ocupa de la torreta y llega al pedestal por su lado abierto.
- **Las calderas eran demasiado:** tres zánganos, dos torretas y dos centinelas a la vez, con la mitad de la salud. En oficial hay un zángano y una torreta menos, más salud en el rellano y un punto de regreso.

**Las repeticiones, más chicas:** la de los talleres medía 178 KB. Cada monstruo grababa su mirada al grado, y su dirección de marcha saltaba entre dos valores vecinos cuando quedaba en el borde. Ahora miran en pasos de 2° y caminan en pasos de 6°, y mantienen el último paso mientras la dirección pedida no se aleje un paso entero. Quedó en 130 KB, y la de la boca bajó de 85 a 58.

### Lo que cuesta

El primer cuadro de los talleres son 180 llamadas y 33 mil triángulos. Mirando toda la nave desde la pasarela oeste son 288 llamadas y 46 mil triángulos: cerca del presupuesto del piso, pero adentro.

### Medido

- **Los mecanismos:** la prensa sigue su ciclo y aplasta lo que está debajo pero no lo que está al lado; el vapor quema solo mientras sopla, después de sisear; la cinta lleva a 2 m por segundo hacia donde mira; el vidrio frena un remache y se rompe; el metal fundido tumba al jugador en un segundo y medio; el puente baja con su señal, queda en su lugar y se puede caminar encima.
- **El nivel:** en cada dificultad, más monstruos cuanto más alta, de los cuatro tipos; tres secretos; sus prensas, sus puentes, su cinta, su vidrio y sus puertas. La palanca de las prensas baja los puentes y abre el pasillo; la de las calderas abre la fundición y la puerta de vuelta. Los caminos de los bots suben por la rampa, siguen el costado de la línea de prensas y dan la vuelta al foso.
- **En el navegador:** los talleres desde el título, el mundo esperando su luz y el primer cuadro dentro del presupuesto.

Las reglas de la forja siguen en la versión 3, igual que en la S5a. El polígono no cambió.

## Después de la primera prueba del autor

La primera vez que el autor entró a la forja encontró poco para hacer: «los bots no hacen nada y hay solo dos salas… el botón que abre la puerta no se ve». Lo verifiqué entrando como un jugador nuevo, y tenía razón:

- **«Jugar» empezaba en el polígono,** que es de práctica: sus figuras son blancos que caen y se vuelven a parar, no monstruos. Los monstruos estaban en los niveles siguientes, y nada decía que existían.
- **El botón que abre la salida no se veía:** era solo una zona en la pared, y nada avisaba qué tecla apretar.

Lo que cambió:

- **La carcasa de los juegos** puede marcar niveles de práctica. «Jugar» empieza en el primero que no lo es, y cada nivel de práctica tiene su propio botón en el título («Práctica: El polígono»). Terminar uno vuelve al título y no abre nada. En la forja, «Jugar» empieza ahora en la boca de la mina, y la capataz lo dice.
- **Lo que se usa con E se ve:** cada zona que lee una señal de uso (el botón de la salida del polígono, el del escondite de la boca, las palancas de los talleres) tiene un tablero en la pared más cercana, con una perilla encendida. Mientras el jugador está en la zona, abajo aparece «E: usar», y al apretarlo la perilla destella.

Una prueba en el navegador lo mide: «Jugar» lleva a la boca, el polígono está en su botón de práctica y, parado junto al botón de salida, se ve la tecla.

## Lo que queda

- **Los otros dos secretos** del recorrido de referencia: el conducto de las prensas y el escondite de las calderas se suben saltando, y el conductor todavía no salta.
- **La nave mirada entera** se acerca al presupuesto del piso: el próximo nivel grande tendrá que cuidarlo desde el principio.
- **La S6, la cisterna:** escupidores, nidos, escorias; el lanzador; el agua que cambia de nivel; paredes que se agrietan; los potenciadores.
