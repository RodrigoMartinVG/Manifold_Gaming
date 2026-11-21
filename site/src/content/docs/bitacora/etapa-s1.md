---
title: 'Etapas S0 y S1 de la forja: el plan, y el arquitecto'
description: 'El comienzo de la forja, un shooter clásico hecho con cuidado antes de la red: su plan (la decisión 0038, sobre una investigación de cómo se hacen los niveles de Doom, Quake y Unreal y de lo que tienen los shooters que nosotros no), y su primera pieza: el arquitecto, que dibuja los niveles como salas de aire y sólidos, y los vuelve una sola malla que choca y se dibuja.'
sidebar:
  order: 90
---

> Informe de las etapas S0 y S1 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después del [bosque](../etapa-f10/). El autor pidió, antes de la red, "un shooter clásico 2.0 incorporando todo lo que hemos aprendido": mejores gráficos, cada detalle cuidado, niveles mucho más complejos "del estilo del Doom 2, o del Quake o incluso del Unreal", armas con detalle, bots de varios tipos y formas, monstruos, cosas que se rompan. Y, a mitad de camino, que se investigara también qué tienen los shooters que nosotros no.

## S0: el plan

**La investigación** ([escrita, con sus fuentes](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/research/classic-shooters.md)) tuvo dos pasadas.

- **Cómo se hacen los niveles de los clásicos:** las reglas de Romero y de Petersen, la de Quake (un cuarto que se podía hacer con la técnica de Doom es un fracaso), la de Unreal (el jugador siempre sabe adónde ir y por qué), y las estructuras que se repiten:
  - el centro con alas que vuelven a él;
  - los atajos que se abren;
  - las llaves y sus puertas;
  - las ventanas sobre lo que viene después;
  - la altura;
  - las emboscadas anunciadas;
  - los secretos que pagan;
  - el arma puesta antes de la pelea que la pide.
- **Los números de los clásicos, traducidos:** un pasillo de Doom mide 2 a 4 m y una sala de Quake 8, 16 o 33. Pero nuestro personaje corre a 7,5 m/s, un tercio que el de Doom. Las alturas y los anchos se traducen por la escala del cuerpo; los **largos**, por los segundos que se tarda en cruzarlos. Copiarlos no sirve.
- **Lo que tienen los shooters y nosotros no:** diez cosas esenciales, entre ellas:
  - la probabilidad de dolor por tipo de monstruo, y que los monstruos se peleen entre ellos;
  - un bestiario de cuerpos distintos, con un jefe;
  - los potenciadores;
  - niveles de dificultad que cambian el nivel mismo;
  - un mapa automático;
  - de dónde vino cada golpe;
  - cuerpos que se rompen y marcas que quedan;
  - guardar y cargar rápido.

**La decisión 0038** arma con eso un juego: _La forja_.

- **El mundo:** una ciudad-fragua de un gremio que ya no está, bajo una montaña. Sus máquinas todavía la cuidan, y una escoria viva sube desde su primer horno.
- **Seis niveles de bajada**, cada uno un lugar y un truco que se usa y se deja: la boca de la mina, los talleres, la cisterna, la catedral de hornos, las galerías y el corazón.
- **Nueve monstruos y un jefe**, en dos familias que no se parecen en nada: las máquinas del gremio y la escoria.
- **Ocho armas**, cada una con su disparo alternativo, y los potenciadores.
- **Las diez esenciales**, cada una asignada a la etapa que primero la necesita.

Todo es propio: de los clásicos se toman los principios, no sus niveles, sus monstruos ni sus nombres. Y con eso el bosque se cierra, con la palabra del autor sobre lo que dejó: el salto desde el borde queda como está, por ahora, y la fase 6 espera a la forja.

## S1: el arquitecto

El muro, el shooter de la fase 5, tenía su techo en sus niveles. Estaban hechos con el kit: paredes de 3 o 6 m sobre una grilla de un metro, dibujadas como planos de caracteres. Ninguna sala podía tener su propia altura, ninguna pared un ángulo, ninguna ventana un alféizar.

**El arquitecto** (`@manifold/architect`, una biblioteca) dibuja los niveles como los dibujaban los clásicos.

- **Salas de aire** (los sectores de Doom): cada una es un polígono sobre el suelo, con su piso y su techo a cualquier altura.
- **Sólidos dentro de ellas** (los pinceles de Quake y Unreal): un puente, un pilar, una rampa, una pasarela.
- **Las paredes no se escriben.** Donde dos salas se tocan por un borde, lo que el aire de una tiene y el de la otra no es pared: la contrahuella de un escalón, el dintel sobre una puerta, el alféizar de una ventana. Donde una sala no toca nada, es pared de su piso a su techo.

Una línea por cosa, dentro de un nivel:

```
rect hall  0 8  -8 -16 8 0                  una sala de 16 × 16 m, de 8 de alto
stairs stairs  0 3 +3.5  8 -16 11 -4  11 -z once escalones de 0 a 3, cada uno con 3,5 m encima
door vault_door  0 2.4  -1.5 -20.4 1.5 -20  signal vault_open
lift cage  0 3 7  4 -28 7 -24  signal lift_called
rect court_east  0 10  -12 -16 -8.4 0  sky  un patio al cielo
block bridge  -0.3 0  -20 -12.5 -12 -11.5   un puente
ramp ramp  -23.5 -7 -21.5 -2  0 1.5 +z      una rampa
```

**Una sola malla, que choca y se dibuja.**

- Las caras que salen de esas líneas se vuelven triángulos. Son a la vez lo que choca y lo que se dibuja, así que lo que se ve y lo que detiene no se pueden separar.
- El motor gana una forma nueva, `mesh`: la malla de triángulos de Rapier, orientada y con sus costuras arregladas. Sus números van por referencia, como las alturas del terreno del bosque.
- El formato de niveles gana una línea, `structure`, cuyas líneas lee una biblioteca (el formato 12).
- El motor no sabe nada de salas: guarda las líneas, y el arquitecto hace la malla.
- Las puertas y los ascensores son cajas que mueve el mecanismo del motor cuando su señal se prende. El juego las hace al armar el nivel, desde las mismas líneas.

**Lo que hizo falta para que la malla sea una superficie limpia:**

- **Sin uniones en T.** Cada borde se parte donde cae la esquina de otra sala, y cada lado vertical de una pared se parte en cada altura donde cambia una pared ahí. Así las caras se encuentran borde con borde: una T es donde un cuerpo que se desliza se engancha.
- **Una prueba que lo verifica:** en una estructura cerrada, cada borde de la malla tiene exactamente dos triángulos, uno en cada sentido. Pasa para una sala sola, para dos con un escalón, para una ventana entre dos salas, para la escalera, para un octógono al que le llega un pasillo por el medio de un lado, y para cada sólido.
- **Encontrado midiendo, uno:** una sala justo encima de otra, con el piso de arriba en el techo de abajo, era una losa de espesor cero, con cada borde compartido por cuatro triángulos. La física no la toma como superficie. Ahora se rechaza, con su línea: entre un piso y un techo tiene que haber materia, como en un edificio.
- **Encontrado midiendo, dos:** un pilar parado sobre un piso no es parte del piso, lo toca. Cada sólido es su propia malla cerrada, y no comparte esquinas con las salas.

## La sala del Dojo

`load architect`: un nivel hecho todo con el arquitecto, de 20 líneas. Son 26 salas y 3 sólidos, que dan 179 caras y 492 triángulos; la malla se hace en 4,3 ms.

![El salón de la sala del arquitecto en el Dojo: al fondo el balcón sobre el sótano, con la puerta de la bóveda iluminada; a la derecha, la escalera abierta subiendo por el costado](../../../assets/bitacora/s1-el-salon.jpg)

- **El salón**, de 16 m de lado y 8 de alto. Al norte, bajo un balcón a 3 m, un sótano de 2,6 m de alto; entre los dos hay 0,4 m de materia, y la pared del salón muestra su borde.
- **La escalera** sube por el costado este del salón, abierta hacia él: once escalones de 0,25 m hasta un descanso y el balcón. De su costado, uno cae al salón.
- **La bóveda**, al norte del sótano: su puerta sube sus 2,4 m cuando se aprieta el botón de al lado, y vuelve a bajar con otro apretón. Cerrada, detiene a quien camina hacia ella.
- **El ascensor**, en la bóveda: una placa delante lo llama. Uno se para en la placa y la plataforma baja; pasa de la placa a la plataforma, y sube hasta el altillo, a 3 m, que vuelve al descanso.
- **El patio**, al oeste, al cielo: se entra por una puerta y se ve por una ventana. El alféizar, a 1,2 m, no se camina ni se salta; un rayo pasa por la ventana hasta la pared del fondo del patio.
- **En el patio**, un foso de 3 m con un puente que lo cruza, y una rampa hasta una tarima de 1,5 m.

![El patio al cielo: la rampa sube a la tarima de baldosas; a la derecha, el puente de madera sobre el foso](../../../assets/bitacora/s1-el-patio.jpg)

Siete pruebas miden la sala, y un conductor la recorre entera como una persona: sube la escalera, salta del balcón, abre la bóveda, sube en el ascensor, vuelve al patio, cruza el puente y sube a la tarima. Ese recorrido es una repetición de referencia, y da la misma huella en Node y en los tres navegadores. Las otras doce repeticiones del Dojo no cambiaron su huella: solo su línea de versiones, que ahora nombra al arquitecto.

## Para lo que sigue

- **Los colores.** Por ahora cada superficie es un color. Sus imágenes hechas por guion, los adornos (un zócalo, la nariz de un escalón, el marco de una puerta) y la luz que se queda en las caras son la S2.
- **Las puertas como ascensores.** Hoy una puerta del arquitecto es un ascensor que sube. La navegación de los bots puede tomarla por una plataforma: se verá en la S4, cuando los primeros monstruos la crucen.
- **Las puertas del tipo de Doom**, que se abren al usarlas y se cierran solas, necesitan una señal con tiempo, que el motor no tiene: también es de la S4.

## Lecciones para el tutorial

- **Un polígono y su orientación:** el área con signo dice si un polígono gira a la izquierda o a la derecha; de ahí sale la normal de cada pared, sin trigonometría.
- **El recorte de orejas:** cómo un polígono simple se vuelve triángulos, y por qué una esquina en línea recta con sus vecinas nunca es una oreja.
- **Una superficie cerrada:** cada borde con exactamente dos triángulos, uno en cada sentido, es la prueba de que una malla no tiene agujeros, ni T, ni caras dadas vuelta.
- **Restar intervalos:** la pared entre dos salas es la altura de una menos el aire que comparte con la otra.
