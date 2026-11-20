---
title: 'Etapas R1 y R2: los componentes por índice y el calendario del paso'
description: 'Los dos primeros refactores del bosque, antes de sus medidas: el mundo sabe qué entidades tienen cada componente, y un componente se da o se quita solo a través de él; y el paso es un calendario donde un sistema nuevo se pone en un lugar con nombre. Ningún bit cambió.'
sidebar:
  order: 78
---

> Informe de los refactores R1 y R2, los dos primeros de la [lista del bosque](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/ROADMAP.md#the-forest-) (2026-11-20), que salió del [mapa de la arquitectura del motor](https://github.com/RodrigoMartinVG/Manifold_Gaming/blob/main/docs/architecture.md). Van antes de las medidas del F0 porque no cambian un solo bit y todo lo que sigue se apoya en ellos.

## Por qué estos dos, y por qué ahora

El autor preguntó si, sin migrar el motor a Rust, había refactores más chicos que lo volvieran más modular. Había varios, y quedaron en el roadmap en el orden en que el bosque los pide (R1 a R5). Estos dos son los únicos que no esperan a ninguna etapa:

- **R1**: hasta ahora, cuando un sistema quería "todos los personajes" o "todas las zonas", recorría el mundo entero y le preguntaba a cada entidad. Había 88 recorridos así en unos 40 archivos. La vista ya tenía un índice propio desde la 5.5g, pero el núcleo no.
- **R2**: el paso eran doce fases escritas a mano dentro del mundo. Agregar una (la cuerda, el agua, las patas de una criatura) obligaba a editar el núcleo.

Los dos se prueban solos: las 21 repeticiones de referencia tienen que dar el mismo hash, y todos los niveles se tienen que poder jugar hasta el final como antes.

## R1: los componentes por índice, una sola puerta

### `world.with`

El mundo guarda, para cada componente, las entidades que lo tienen, en el orden en que nacieron, que es el orden en que el paso las visita:

```ts
for (const lamp of world.with('lamp')) …
```

Se recorre en vivo, igual que `entities`: una entidad quitada antes de que el recorrido llegue a ella no se visita, y una creada durante el recorrido (un proyectil disparado) sí. Esa igualdad es la que mantiene los bits: cada sistema visita las mismas entidades, en el mismo orden, que cuando recorría todo el mundo.

### Un componente se da o se quita a través del mundo

Para que el índice no se equivoque, el mundo tiene que enterarse de cada componente que aparece o desaparece. Por eso los componentes de una entidad pasaron a ser **de solo lectura en el tipo**: `zone.spin = …` ya no compila. Lo que se agrega después de nacer pasa por `world.give(e, 'spin', …)`, y lo que se saca, por `world.take(e, 'body')`. El compilador vigila que no haya otra puerta.

Esto destapó algo que estaba mal: un componente agregado después de nacer **no pasaba por los controles de su creador**. Una lámpara nacida con radio 0 se rechazaba, pero la misma lámpara agregada más tarde no. Ahora `give` usa el mismo creador que `createEntity`, con los mismos controles y los mismos valores iniciales (una lámpara encendida si no sigue ninguna señal, la salud llena). Un cuerpo dado de nuevo es otro cuerpo, y el anterior sale de la física.

Los lugares que escribían componentes a mano eran pocos: las estrellas y los objetos que giran en cada juego, la llama de la fortaleza, la rotura de algo (que se lleva su cuerpo) y un componente de `arms` que se saltaba el control de su nombre.

### Quién lo usa

- Los sistemas del núcleo (los doce del paso, los golpes, los bots, lo que está alrededor de un personaje), las reglas de `arms` (sigilo, cerebros, armas, guardias) y las piezas de la vista.
- El índice propio de la vista ahora es el del mundo: la página ya no tiene que avisarle qué entidades nacieron o se fueron.
- Los componentes propios de un juego (`game`, como `wall.wave`) siguen fuera del índice: cada juego busca los suyos, y son pocos.

### Lo que no cambió

**La velocidad.** Con los niveles de hoy, el paso cuesta lo mismo dentro del ruido: en el escenario del nivel, el motor sigue en unas 9,5 veces el paso de Rapier (1,28 ms antes, 1,38 ms ahora, con Rapier también un poco más lento en esa vuelta). R1 se hizo por la forma, no por la velocidad: con unos cientos de entidades, recorrerlas todas no cuesta casi nada. La diferencia se va a notar con los enjambres y las criaturas del bosque.

## R2: el calendario del paso

### Un sistema, en un lugar con nombre

Un **sistema** es una parte del paso: una función del mundo que corre en cada paso, en su lugar. Los del motor son las doce fases de siempre, en el mismo orden (`ENGINE_SYSTEMS`). Un mecanismo que necesita uno propio se pone justo después o justo antes de uno con nombre:

```ts
{ name: 'forest.rope', after: 'physics', run: (world) => … }
```

Y el juego que lo usa lo declara (`Cartridge.systems`): el motor da el mecanismo y el juego elige usarlo, como pide la decisión 0000. La versión del paquete del sistema va en las `versions` del juego, como la de cualquier regla de la biblioteca.

### El orden, sin ambigüedades

Un calendario tiene que dar siempre el mismo orden, porque el orden es parte del determinismo:

- Varios después del mismo lugar corren en el orden en que se declararon, y después de lo que ya cuelga de ese lugar (un sistema puesto después de otro sistema agregado).
- Varios antes del mismo lugar, también en el orden declarado.
- Se rechaza, al armarlo: un nombre que no es una palabra o que ya está, un lugar dado de las dos maneras o de ninguna, y un lugar que ningún sistema tiene.

### Dónde entra

El calendario lo arma `attach`, el único lugar donde un juego le da al mundo lo suyo (su filtro de daño y su kit, desde la 5.5a). Así lo tiene cualquier mundo del juego: el que nace con la sesión, el que se carga de una partida guardada, el de una partida a la que uno se une y el que nace de nuevo para comparar (`level.diff`). No va en las instantáneas, igual que el kit: es del juego, no del estado.

## Pruebas

- **Nuevas, R1** (cada una falla sin el cambio, porque `with`, `give` y `take` no existían):
  - el orden por id, con un componente que nace con la entidad, otro dado después a una entidad más vieja, otro quitado, una entidad borrada y un mundo restaurado de una instantánea;
  - `give` rechaza lo mismo que `createEntity` (una lámpara sin lugar, radio 0, salud sin puntos), da los mismos valores iniciales, guarda tal cual un componente sin creador y rechaza una entidad de otro mundo;
  - un cuerpo dado después de nacer está en la física y en sus consultas; dado de nuevo, el anterior se va; quitado, ya no está;
  - un recorrido es en vivo, como el de `entities`;
  - en un mundo donde las cosas se rompen, caen y nacen, el índice coincide en cada uno de 400 pasos con un recorrido de todas las entidades, para cada componente.
- **Nuevas, R2**: los sistemas del motor son las doce fases en su orden; los de un juego quedan en su lugar (varios después del mismo, uno después de otro agregado, varios antes); lo que se rechaza; y el sistema de un juego corre en cada paso en su lugar, en el mundo de la sesión y en el que se carga de una partida.
- **Cambiadas**: la prueba del índice de la vista (ahora sigue al mundo sin que le digan nada) y una prueba del Dojo que daba salud con una asignación.
- Las 21 repeticiones dan el mismo hash, y todos los niveles se juegan hasta el final como antes: 961 pruebas en total.

## Lo que sigue

Las medidas del F0: primero la **F0b**, el personaje en pendientes de 5°, 10°, 20° y 28° sobre el terreno.
