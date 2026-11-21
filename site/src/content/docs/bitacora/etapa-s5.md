---
title: 'Etapa S5a de la forja: las máquinas y sus armas'
description: 'Las máquinas del gremio: la torreta, que espera cerrada en su pared y solo se puede lastimar cuando se abre para disparar, y el zángano, que flota sobre el jugador y dispara proyectiles lentos que se pueden esquivar. Para ellas, el motor aprende a flotar. Y dos armas nuevas: la doble, con sus dos caños, y la rotativa, que tiene que girar antes de disparar y se calienta.'
sidebar:
  order: 94
---

> Informe de la primera mitad de la etapa S5 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después de [la boca de la mina](../etapa-s4/). La S5 son los talleres, el segundo nivel. Esta mitad, la S5a, hace sus máquinas y sus armas; la otra, la S5b, el nivel con sus prensas, sus cintas, su vidrio y su vapor.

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

## Para la S5b

- **Los talleres:** el nivel. Una nave de grúas con tres pisos de pasarelas y tres alas (las calderas y su vapor, la línea de prensas, el foso de la fundición), la oficina del capataz arriba, con su vidrio visible desde el primer minuto y alcanzada al final.
- **Sus mecanismos:** prensas que aplastan, cintas que llevan, vidrio que se rompe, vapor que quema.
