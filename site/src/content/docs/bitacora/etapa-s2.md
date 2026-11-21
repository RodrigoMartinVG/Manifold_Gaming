---
title: 'Etapa S2 de la forja: el aspecto'
description: 'Las superficies de la arquitectura hechas por guion (su color, su relieve, su rugosidad, su brillo), mapeadas por las coordenadas del mundo; la luz que se queda, calculada en las caras al cargar el nivel como los mapas de luz de Quake (las sombras de las lámparas, el sol, el cielo que entra solo por donde hay cielo, los rincones), en un worker; los zócalos y las molduras; y la imagen de referencia de la forja.'
sidebar:
  order: 91
---

> Informe de la etapa S2 de [la forja](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0038-the-forge.md), después del [arquitecto](../etapa-s1/). El autor pidió "mejores gráficos y cuidar cada detalle". En la S1 cada superficie era un color; en esta etapa las superficies tienen imagen, y las caras reciben la luz que se queda.

## Las superficies

`art/surfaces.py`, un guion de Blender sin pantalla, hace quince superficies: piedra en hiladas, losas, revoque, ladrillo, madera, chapa con remaches, óxido, rejilla, puerta, chapa antideslizante, hormigón, azulejos, roca, escoria con vetas que brillan, y la moldura.

![Las quince superficies de la forja, en tres filas: piedra, losas, revoque, ladrillo, madera; chapa, óxido, rejilla, puerta, chapa antideslizante; hormigón, azulejos, roca, escoria con sus vetas encendidas, y la moldura](../../../assets/bitacora/s2-las-superficies.jpg)

- **Cómo se hacen:** cada superficie es una altura (su relieve) y un color, calculados con numpy. Son periódicas por construcción, así que se repiten sin costura, y salen de una semilla fija: el mismo guion da los mismos bytes en cada corrida.
- **De la altura sale su mapa de normales:** la pendiente del relieve, que la luz lee como volumen (las juntas de la piedra hundidas, los remaches de la chapa salientes).
- **Cada una cubre un tamaño en el mundo:** la piedra, 2 m; la rejilla, 1 m; la roca y el hormigón, 4 m. Las caras se mapean por las coordenadas del mundo (desde la S1), así que una imagen sigue de una cara a la otra y de una sala a la siguiente.
- **Su peso:** son 1 MB en un GLB, con imágenes de 512 px, y `npm run art:check` comprueba que Blender las rehace byte por byte.

## La luz que se queda

Las lámparas reales son caras: el grupo de luces del piso de calidad permite seis a la vez, y un nivel tiene docenas de lámparas. Quake resolvió esto con los mapas de luz: la luz quieta se calcula una vez sobre las caras, y dibujarla después no cuesta nada. La forja hace lo mismo.

**Cómo se calcula** (`light.ts`):

- **Un atlas de luz:** cada cara tiene su parche en una imagen, con un texel cada 25 cm y uno de borde para que el filtrado no mezcle caras vecinas.
- **Para cada texel**, la luz que cae ahí:
  - **la de cada lámpara**, como three la dibuja (su color por su intensidad, su caída con la distancia, el ángulo con que llega), si un rayo hasta ella no choca con nada. De ahí salen las sombras;
  - **la del sol**, si un rayo hacia él sale del nivel: el piso de un patio sí, el de una sala no;
  - **la del cielo**, en la medida en que el texel ve el cielo: se tiran rayos sobre su medio cielo, y cuentan los que salen del nivel;
  - **el brillo propio de su sala** (su `light`) y una parte de lo que iluminan sus lámparas, devuelta por sus caras (un rebote, como promedio), menos donde un rincón lo tapa: los rayos que chocan con algo a menos de un paso dan la sombra de los rincones.
- **Los rayos** atraviesan un árbol de cajas (un BVH) alrededor de los triángulos de la malla.

**Cómo se dibuja:**

- **El material** es el estándar de three: sus imágenes, su relieve, su rugosidad, su niebla, su tono. Su luz quieta sale del atlas.
- **De las luces reales de la escena** solo toma las que se mueven. Cada cuadro, una máscara le dice qué luces del grupo son lámparas que el atlas ya tiene, y esas no las suma. Tampoco suma el sol, el relleno del cielo ni el ambiente, que ya están en el atlas. Si no, las lámparas se contarían dos veces.
- **Una prueba** verifica que el código de three tiene las cinco líneas donde se ponen las máscaras: un three distinto lo dice enseguida, y no como un nivel dibujado con el doble de luz.

![El salón de la sala del arquitecto con su luz: losas en el piso, piedra en las paredes, zócalos oscuros al pie, el balcón y la puerta de la bóveda con sus paneles bajo su lámpara, la escalera a la derecha](../../../assets/bitacora/s2-el-salon.jpg)

**Medido, y lo que eso cambió:**

- **El primer cálculo** tardó 2,6 s en el hilo de la página, con 1,8 millones de rayos: la página se congelaba al cargar, y un nivel entero tendría varias veces eso.
- **Más rápido:** el cielo y los rincones, que cambian despacio, se calculan cada dos texels en cada sentido, y el recorrido del árbol no crea ningún objeto por rayo. Quedaron cuatro veces menos rayos, y 0,9 s.
- **Aparte:** el cálculo corre en un worker. La sala se dibuja enseguida con las luces de siempre, y la luz horneada se cambia cuando llega. La página dice cuándo con `data-baked`.
- **Los adornos** no tiran sombra: son finos y sus sombras no se notarían. Sin ellos en los rayos, la sala tarda 1,5 s en el worker.
- **Dibujar** la sala cuesta 25 llamadas y unos 9.000 triángulos por cuadro, contra los 300 y 50.000 del piso.

**Encontrado midiendo, uno:** los rincones salían tan claros como el medio del piso. El punto de un texel caía justo en el plano de la pared vecina, y un rayo desde ahí hacia la pared la encuentra a distancia cero, que no cuenta, y pasa. Ahora el punto de cada texel se mete 4 cm hacia adentro de su cara.

**Encontrado midiendo, dos:** el patio quedó oscuro. Con paredes de 10 m, el piso ve poco cielo, y three iluminaba antes todo como si viera el cielo entero. Es lo correcto, pero un patio tiene que sentirse afuera. El relleno del cielo horneado se multiplica por 1,8 (lo que el cielo ilumina alrededor y devuelve), y las paredes del patio de la sala bajaron a 6 m.

![El patio de la sala al sol de la tarde: la sombra nítida de la pared corta el piso en dos, frío a la sombra y cálido al sol; arriba a la derecha, el puente sobre el foso](../../../assets/bitacora/s2-el-patio-al-sol.jpg)

## Los adornos

Un zócalo al pie de cada pared que se apoya en el piso de su sala, y una moldura bajo cada techo. Cada uno es una tira a lo largo de su pared, con frente, tapa y extremos, de la superficie `trim`.

- **No chocan:** la malla que choca sigue siendo la de las salas y los sólidos.
- **Reciben la luz horneada,** como cualquier cara.
- **No van en todas partes:** ni en la contrahuella de un escalón, ni en una pared de menos de 1,2 m, ni como moldura bajo el cielo.

## La imagen de referencia de la forja

Una prueba de navegador carga la sala del arquitecto, espera a que llegue su luz y compara la imagen desde su entrada con la grabada (`e2e/architect-picture.json`), con la misma regla que la imagen del puente del bosque. El código que compara imágenes pasó a un módulo común de las pruebas de navegador.

La repetición de la sala se volvió a grabar, porque su estructura cambió (las paredes del patio). Da la misma huella en Node y en los tres navegadores.

## Para lo que sigue

- **Las calcomanías** (los agujeros de bala, el hollín de una explosión) pasan a la S3, donde están las armas que las hacen.
- **Las lámparas de color:** hoy toda lámpara es del cálido de siempre. Los niveles de la forja las van a querer de colores (el fuego, el metal fundido, los cristales).
- **Si un nivel entero tarda demasiado en el worker,** su luz se puede calcular al guardarlo y guardar el atlas con él, como hacía Quake. Se va a medir con el primer nivel.

## Lecciones para el tutorial

- **Un mapa de luz:** la luz que no cambia, calculada una vez y guardada en una imagen que cubre todas las caras.
- **Un árbol de cajas para los rayos:** cómo una caja que no toca el rayo descarta todos sus triángulos de una vez.
- **La oclusión ambiental:** los rincones más oscuros salen de contar cuántos rayos cortos chocan con algo.
- **Un mapa de normales desde una altura:** la pendiente del relieve, en dos direcciones, es la inclinación de la normal.
