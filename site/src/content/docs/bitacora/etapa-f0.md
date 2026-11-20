---
title: 'Etapa F0 del bosque: las medidas antes de decidir'
description: 'Cinco medidas sin código de juego: el terreno de alturas en los cuatro entornos, el personaje en pendientes, el valle a escala sin pantalla, el péndulo junto a una cadena de articulaciones y un enjambre que vuela, y el barrido de la GPU en el Iris Plus. Lo que cada número le pide a F1, y el hallazgo que más pesa: la imagen terminada de los juegos cuesta 27,5 ms por cuadro en el Iris Plus antes de dibujar nada.'
sidebar:
  order: 79
---

> Informe de la etapa F0 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de los refactores [R1 y R2](../etapa-r1-r2/). La decisión 0032 pide medir antes de decidir: F0 mide, y F1 decide con estos números.

## Lo que mide F0, y dónde vive cada medida

Ninguna de estas medidas es código de juego. Cada una es una prueba, un escenario de `perf/` o una parte de la página [La misma huella](../../jugar/la-misma-huella/):

| Parte | Qué mide                                                                                                                                         | Dónde                                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| F0a   | El terreno de alturas detrás de la frontera de la física: su huella en Node y en tres navegadores, el costo de su paso, los bordes de las celdas | `heightfield` en el núcleo; `@manifold/dojo/terrain`; `perf/terrain.perf.ts`; "El mismo terreno" |
| F0b   | El personaje en pendientes de 5°, 10°, 20° y 28°                                                                                                 | `games/dojo/src/terrain.test.ts`                                                                 |
| F0c   | El valle de 500 × 500 m sin pantalla: su navegación y el peso de su instantánea                                                                  | `perf/valley.perf.ts`                                                                            |
| F0d   | El péndulo de la liana junto a una cadena de articulaciones, y un enjambre de 50 voladores                                                       | `site/src/probes/joints.ts`, "La misma cadena"; `perf/flyers.perf.ts`                            |
| F0e   | El presupuesto de la GPU en el Iris Plus                                                                                                         | la página `laboratorio/presupuesto` y `perf/gpu-sweep.mjs`                                       |

## F0a: el terreno de alturas

Un **terreno de alturas** es una cuadrícula con una altura en cada esquina. Rapier lo tiene, y desde F0a es una forma más del motor (`heightfield`, una entrada de la tabla de formas), sin que el núcleo sepa que existe Rapier.

- **La misma huella en todos lados.** Un mundo de 64 m de colinas, con diez cosas soltadas encima y un personaje caminando diez segundos, termina con la misma huella en Node, Chromium, Firefox y WebKit: `e5b01604` con los bordes como vienen y `18487a87` con los bordes arreglados. Las colinas salen de un ruido hecho solo con enteros, sumas y productos.
- **Los bordes de las celdas.** Con los bordes como vienen, una pelota que rueda a 8 m/s salta hasta 22 cm al cruzar de una celda a otra, y una caja que se desliza hasta 55 cm en una pendiente. Con el arreglo de Rapier (`FIX_INTERNAL_EDGES`), menos de un centímetro, como sobre una caja.
- **El costo del paso.** Sobre un campo de 501 × 501 alturas, con cincuenta cosas y un personaje: 0,66 a 0,75 ms con los bordes arreglados (3,8 veces el mismo mundo sobre una caja) y 0,76 a 1,1 ms sin arreglar (lo que salta hace más contactos).
- **El hash.** Con las alturas dentro de la entidad, como cualquier forma hasta hoy, calcular la huella del mundo tarda 27 a 30 ms (0,8 ms sobre una caja). Por eso el refactor R3: lo grande se guarda una vez y se nombra por su hash.

## F0b: el personaje en pendientes

Las tres medidas del gimnasio de la 5a, sobre planos de 5°, 10°, 20° y 28° (casi los 30° en los que el personaje se queda parado), hacia arriba, hacia abajo y de costado, caminando y corriendo:

- **Igual que sobre una caja.** Sobre el terreno, el personaje se mueve igual que sobre una caja inclinada lo mismo, con centésimas de m/s de diferencia.
- **Nunca se despega.** En ninguna pendiente ni dirección deja el suelo, ni corriendo cuesta abajo. Sus pies quedan a menos de 2,5 cm de la superficie (su separación es de 2 cm).
- **Los bordes de las celdas no le hacen nada,** arreglados o no: el controlador barre su cápsula y la mantiene pegada al suelo. A las pelotas y las cajas sí les hacían algo (F0a), así que el arreglo se queda por ellas. Sobre las colinas de la sonda, sale del suelo como mucho un paso por vez.
- **La velocidad sigue una ley.** De costado y cuesta abajo, la velocidad pedida en planta, exacta; sobre la superficie eso es más (bajando 28° corriendo, 7,5 m/s en planta y 8,49 sobre la superficie: 1/cos θ). Cuesta arriba, la velocidad pedida se desliza sobre la superficie: queda cos θ de ella sobre la superficie y cos² θ en planta (subiendo 28° caminando, 3,51 m/s: el 78 %).

## F0c: el valle a escala, sin pantalla

Un campo de 501 × 501 alturas sobre 500 m, con 2.000 árboles encima. Cada árbol es un cuerpo compuesto: un tronco de 30 m y cuatro raíces.

- **La navegación de hoy no puede.** Solo ve las tapas de las cajas (un terreno no lo es) y rechaza los niveles de más de 90.000 celdas; el valle tiene un millón. Aunque pudiera, cada celda le pregunta a la física, y un barrido de cápsula contra un terreno de alturas cuesta 20 a 30 µs, diez veces más que contra una caja. Serían unos 155 s para el valle.
- **Con el terreno respondiendo por sus celdas,** la altura y la pendiente de cada celda salen de la función de alturas, sin preguntarle nada a la física. Solo se pregunta cerca de los árboles, y con el terreno afuera de la pregunta (7 µs en lugar de 31). Así, el valle entero se construye en 3,6 s, y una región de 32 m en 13 ms, que entra en lo que se le da por paso.
- **La instantánea pesa.** Los bytes de Rapier son 1,26 MB con el campo solo, 10,8 MB con 500 árboles y 39 MB con 2.000. Un cuerpo compuesto de cinco cajas pesa 19 KB en la instantánea de Rapier, contra unos 700 bytes una caja suelta. Las entidades, como texto, 4,7 MB con las alturas adentro.

## F0d: la liana y el enjambre

- **La cadena y el péndulo.** Una cadena de diez eslabones con articulaciones de impulso, otra hecha multicuerpo, y el péndulo calculado que va a ser la liana (0032): las tres dan la misma huella en Node, Chromium, Firefox y WebKit. Eso nadie lo había medido. Pero un paso de la cadena cuesta 40 µs con impulso y 610 µs como multicuerpo, y estira sus eslabones 2,4 mm y 0,7 mm. El péndulo cuesta 0,06 µs, y es parte del estado del personaje, que se puede volver a simular. La liana se queda péndulo.
- **El enjambre.** Cincuenta voladores, cada uno una pelota que mueve la física, guiados en cada paso por un sistema propio del paso (R2, después de los personajes y antes de la física), como se guían las bandadas: se separan de los muy cercanos, se alinean con los vecinos, van hacia su centro y siguen un anillo a 8 m sobre las colinas, todo con sumas y raíces cuadradas. Vuelan de verdad (a 5 a 11 m del suelo), dan la misma huella dos veces, y cuestan 0,35 ms por paso. Doscientos cuestan 3,8 ms, porque cada uno le pregunta a todos los demás: más allá de unos cien, los vecinos van a necesitar una cuadrícula (F7).

## F0e: el presupuesto de la GPU en el Iris Plus

Hacía falta la GPU de verdad. Chromium sin ventana la alcanza en una Mac (ANGLE sobre Metal), así que el barrido corrió en la máquina del autor sin abrirle una ventana. La página del laboratorio usa el escenario del propio motor, con el nivel de calidad del piso y seis luces reales. Mide cada cuadro dibujado y esperado (se lee un píxel de vuelta), a 1440 × 900.

| Con nada en la escena                                              | ms por cuadro |
| ------------------------------------------------------------------ | ------------- |
| La imagen de los juegos (atmósfera y brillo, 4 muestras por píxel) | 27,9          |
| La misma, sin el brillo                                            | 20,4          |
| La misma, sin las 4 muestras                                       | 9,4           |
| Sin atmósfera                                                      | 3,4           |
| La imagen de los juegos al 75 % de resolución                      | 15,8          |
| Sin las 4 muestras, al 75 %                                        | 7,0           |

Encima de eso, la escena es barata: unos 3 µs por llamada de dibujo (1.449 llamadas, 7,5 ms en total sin atmósfera) y unos 1,5 ns por triángulo instanciado (2 millones, 6,3 ms).

**El hallazgo:** la imagen terminada de los juegos (la atmósfera de la 5j) cuesta 27,5 ms por cuadro en el Iris Plus antes de dibujar nada. De eso, unos 18 ms son el antialiasing de 4 muestras sobre una imagen de media precisión, y 3,5 ms el brillo. Así, ningún cuadro con esa imagen entra en 16 ms: a esa resolución, los juegos de hoy rondarían los 30 cuadros por segundo en la máquina del autor (una inferencia del barrido, no una medida de los juegos). El presupuesto de la escena no es el problema: la línea de 12 ms no se cruza en ningún barrido sin atmósfera, y con la imagen de hoy está cruzada desde el escenario vacío.

## Los números al lado de las metas de 0032

|                    | Meta del piso (0032)                       | Lo que mide F0                                                                        |
| ------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------- |
| Llamadas de dibujo | ≤ 300                                      | 300 llamadas cuestan alrededor de 1 ms: entran                                        |
| Triángulos         | 150.000 a 250.000 si el barrido lo permite | 250.000 instanciados, alrededor de 0,4 ms: el barrido lo permite                      |
| Luces por píxel    | 6                                          | Medido con 6                                                                          |
| Sombras            | 2048, ± 30 m                               | Sin medir (el piso de hoy no tiene): F3                                               |
| Cuadro             | ≤ 16 ms                                    | 27,5 ms con la imagen de hoy, vacío; 9,4 sin sus 4 muestras: F1 elige                 |
| Paso               | ≤ 1,5 ms de promedio                       | Terreno, 50 cosas y un personaje: 0,66 a 0,75 ms; 50 voladores: 0,35 ms más (en Node) |

## Lo que F1 tiene que decidir con esto

- **El piso sin las 4 muestras por píxel.** Hay que reemplazarlas por un antialiasing de una pasada (cuál, lo mide F3) y conservar el brillo. Eso deja unos 6 ms para la escena dentro de 16, y 300 llamadas con 250.000 triángulos cuestan alrededor de 1,5 ms. Mejora también los juegos de hoy, que no cambian ni un bit de su simulación.
- **El terreno:** un campo de alturas con los bordes arreglados; sus alturas por referencia (R3); su navegación, calculada por el terreno, por regiones de 32 m, con preguntas a la física solo cerca de lo demás y con el terreno afuera.
- **Los árboles y la instantánea:** 19 KB por cuerpo compuesto. Para unirse a una partida empezada (fase 6), la colisión quieta no puede viajar así. Es la decisión de la instantánea de física que quedó para antes de la fase 6; F1 la anota con este número.
- **La ley de la velocidad en pendientes:** queda como mecanismo del motor, y un juego que pida otra cosa (la copa, quizás) la pedirá como un parámetro, sin bifurcar el controlador.
- **La máquina del nivel alto:** 0032 la iba a elegir en F0, entre las que hubiera a mano. A mano solo está el Iris Plus.

## Pruebas

- **Nuevas:**
  - el personaje en las pendientes, contra una caja y con los bordes sin arreglar, y la ley de su velocidad;
  - el personaje sobre las colinas;
  - el valle y el enjambre (en `perf/`, con sus números registrados);
  - la cadena y el péndulo en Node y en Chromium, Firefox y WebKit.
- **Corridas otra vez:** las repeticiones de todos los juegos en los tres navegadores, con R1 y R2 adentro: las mismas huellas.

## Lo que sigue

F1: las decisiones que llenan estos números (el terreno y los niveles de calidad), y la confirmación de la auditoría de lo que supone el maniquí.
