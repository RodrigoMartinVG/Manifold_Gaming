---
title: 'Etapa F1 del bosque: las decisiones que llenan las medidas'
description: 'Con los números de F0: el terreno (un campo de alturas por referencia, generado desde un trazado, con su propia navegación por regiones) y los niveles de calidad (el piso suavizado en una pasada). Y un arreglo que mejora ya los juegos de hoy: la escena es lo único que se dibuja con muestras, y la imagen de los juegos baja de 27,9 a unos 10,4 ms en el Iris Plus.'
sidebar:
  order: 80
---

> Informe de la etapa F1 del [bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0032-the-forest.md), después de las medidas de la [F0](../etapa-f0/).

## Dos decisiones y una auditoría

F1 decide con los números de F0, sin código de juego. Quedaron escritas:

- [**La decisión 0034, el terreno del bosque**](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0034-the-forest-terrain.md):
  - un campo de alturas con los bordes arreglados;
  - sus alturas **por referencia**: se guardan una vez, nombradas por su hash, y la huella del mundo y sus instantáneas llevan el nombre, no el millón de números;
  - una línea `terrain` en el nivel, que nombra al generador y sus parámetros;
  - el generador, dentro de la simulación, con la aritmética del motor: ruido de enteros, lugares aplanados, el cauce de un arroyo a lo largo de una curva y un borde de colinas;
  - la navegación, calculada por el propio terreno, por regiones de 32 m unidas por portales, una cuadrícula por tamaño de cuerpo;
  - las cuevas, piezas de roca sobre cortes en el campo;
  - la ley de la velocidad en pendientes, que queda como está.
- [**La decisión 0035, los niveles de calidad**](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/decisions/0035-the-quality-tiers.md):
  - el piso (el Iris Plus) sin muestras por píxel, suavizado por FXAA en una pasada, con el brillo y seis luces;
  - 300 llamadas de dibujo y 250.000 triángulos por cuadro, que pasan a ser el presupuesto cuando la F3 traiga la instancia y los niveles de detalle;
  - la máquina del nivel alto, todavía por elegir: en F0 no había una con GPU dedicada a mano.
- [**La auditoría de lo que supone el maniquí**](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/audits/the-mannequin.md):
  - lo hondo, el tamaño del cuerpo escrito en el núcleo, ya lo había arreglado la 5.5e, y queda confirmado;
  - lo que falta (el esqueleto que mueve la vista, la navegación con un solo cuerpo, las distancias de la cámara) tiene anotada la etapa que lo cambia.

## El arreglo que mejora ya los juegos

F0 encontró que la imagen terminada de los juegos costaba 27,9 ms por cuadro en el Iris Plus antes de dibujar nada. Al decidir el piso, apareció la causa: el compositor de three hace su segunda memoria como copia de la primera, así que, desde la 5.5a, **todas** las pasadas después de la escena leían y escribían imágenes con 4 muestras por píxel y pagaban su resolución. Solo la escena necesita las muestras.

El arreglo va en la capa donde vivía el problema (`post.ts`): la pasada de la escena tiene su propia memoria con muestras y copia el resultado a la cadena, cuyas memorias no tienen ninguna. Con 4 muestras, la imagen vacía baja a unos 15 ms. Con el piso de la 0035 (sin muestras, con FXAA), a unos 10,4. Las corridas varían alrededor de 1,5 ms.

| La imagen de los juegos, sin nada en la escena (1440 × 900) | ms por cuadro |
| ----------------------------------------------------------- | ------------- |
| Antes (4 muestras en toda la cadena)                        | 27,9          |
| 4 muestras solo en la escena                                | 15,0          |
| Sin muestras, con FXAA (el piso)                            | 10,4          |
| Sin la atmósfera                                            | 3,4           |

Es solo vista: no cambia un bit de ninguna simulación, y lo reciben ya los cinco juegos.

## Pruebas

- **Nuevas:** la cadena de la imagen deja sin muestras a sus dos memorias, y solo la pasada de la escena tiene las suyas (hasta F1, las dos memorias las tenían: la prueba falla con la cadena de antes); con FXAA, la imagen se suaviza en una pasada al final, después del tono.
- **Cambiada:** la del piso, que ahora tiene 0 muestras y FXAA.
- **En el navegador:** las del Dojo y la torre en Chromium, con la cadena nueva.

## Lo que sigue

F2, el valle en gris: las alturas por referencia (R3), el generador, la línea `terrain`, el agua como zonas, la navegación sobre el terreno, la vista cargada por zonas, la cámara en pendientes, la sala del valle en el Dojo y la prueba que vuelve a simular al propio personaje.
