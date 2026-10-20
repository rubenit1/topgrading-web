# Product

## Register

product

## Users

**Las reclutadoras de Assertive (hasta tres, base compartida).** Es su herramienta de trabajo diaria,
en escritorio. Manejan varios procesos a la vez para varias empresas cliente, y su trabajo real no es
llenar campos: es leer historiales y decidir a quién presentar. Comparten una sola base de datos a
propósito, así que cualquiera puede retomar el proceso de otra sin preguntar.

**La propietaria de Assertive.** Usa lo mismo que sus reclutadoras, pero lo que le importa es el
entregable: la lámina que le manda al cliente. Pidió el comparativo de dos o tres candidatos por
nombre.

**El candidato.** Entra una vez, desde el teléfono, invitado por correo. Llena hasta cinco empleos
con datos incómodos: cuánto ganaba, por qué se fue de verdad, cómo lo calificaba su jefe, y el
nombre y teléfono de ese jefe para que lo llamen. No conoce la plataforma, no la volverá a usar, y
si abandona a la mitad no hay proceso. Cada postulación arranca de cero aunque ya haya aplicado antes.

**La empresa cliente no entra al sistema.** Solo recibe el Snapshot exportado. Es un lector, no un
usuario: nunca ve una pantalla, solo una hoja.

## Product Purpose

Topgrading es un método de selección que se apoya en una gráfica: el historial completo de una
persona en una sola página — salario por puesto, calificación de cada jefe, motivo de salida y
tiempo en cada empleo — de modo que un patrón se lee de un vistazo. Un ascenso salarial consistente
con buenas calificaciones y sin huecos se distingue en segundos de una trayectoria errática llena de
desvinculaciones.

Hoy eso vive en un Excel que se arma a mano. Esta plataforma lo convierte en proceso: el candidato
llena su historial, la reclutadora registra la entrevista y las competencias, y el Snapshot se dibuja
solo.

Éxito es que la reclutadora deje de armar gráficas en Excel y que la propietaria mande una lámina
comparativa sin pedirle nada a nadie.

## Brand Personality

Serena, precisa, profesional sin rigidez. La herramienta se comporta como Notion: espaciosa, sin
entrenamiento previo, sin intimidar — pero lo que se decide aquí son contrataciones y sueldos, así
que el tono nunca es informal.

La plataforma **no emite veredictos**. Calcula un promedio y marca inconsistencias, pero no etiqueta
a nadie A/B/C: eso lo decide la reclutadora, y el sistema le exige escribir por qué. Esa contención
es parte de la personalidad, no un detalle técnico — la interfaz presenta evidencia, no dictámenes.

Con el candidato el registro cambia de temperatura, no de identidad: le estamos pidiendo su sueldo y
el teléfono de su exjefe. Ahí la interfaz explica antes de pedir.

## Anti-references

Las cuatro fueron rechazadas explícitamente:

- **Sistema interno viejo.** Tablas grises apretadas, controles de sistema operativo, densidad sin
  jerarquía. Es lo que la gente asocia con "software de recursos humanos" y es de lo que se está
  saliendo.
- **SaaS genérico con IA.** Degradados morados, rejilla de tarjetas idénticas con ícono y título,
  métrica gigante con etiqueta pequeña arriba de todo. Se ve hecho con plantilla.
- **Startup juguetona.** Ilustraciones, emojis, microcopy simpático. Aquí se decide si alguien
  entra a trabajar o no.
- **Portal bancario.** Azul marino corporativo, frío, rígido, con avisos legales por todas partes.

Reflejo de categoría a evitar: reclutamiento/RRHH tiende por defecto a blanco con azul o turquesa,
avatares circulares y tarjetas de candidato. Esa es la primera respuesta de entrenamiento y no se
toma. La segunda tampoco: "RRHH que no es azul corporativo" no se resuelve con el gris editorial de
siempre.

## Design Principles

1. **La evidencia manda, no el juicio.** Números, fechas y señales se muestran; las conclusiones las
   escribe la persona. Nada en la interfaz debe sonar a que el sistema ya decidió.
2. **Una señal no es una acusación.** Las banderas automáticas (brechas) son preguntas para la
   entrevista. Se presentan como algo que conviene revisar, nunca como una marca sobre el
   candidato. Los traslapes de fechas ya no son bandera: por pedido de la propietaria, el wizard y
   la API no dejan guardar dos empleos en las mismas fechas. La bandera de traslape sólo aparece
   en formularios enviados antes de esa regla.
3. **Densidad donde se trabaja, aire donde se decide.** El tablero y las listas son para escanear
   rápido; el Snapshot y la decisión final necesitan espacio para leerse con calma. No es la misma
   textura en toda la aplicación.
4. **Al candidato se le explica antes de pedirle.** Cada dato incómodo — salario, motivo real de
   salida, datos de su exjefe — lleva antes la razón por la que se pide y qué se hará con él.
5. **El entregable es una hoja, no una pantalla.** El Snapshot se diseña para imprimirse y enviarse
   por correo a alguien que nunca entrará al sistema. Lo que sirve en pantalla y no sobrevive al PDF,
   no sirve.

## Accessibility & Inclusion

- **Móvil real en el wizard del candidato** (requisito explícito): llenado con una mano, objetivos
  táctiles amplios, sin zoom involuntario al enfocar un campo, y progreso que sobreviva a que se
  cierre el navegador.
- **WCAG 2.2 AA como piso** en contraste de texto y controles. Es el estándar profesional; se aplica
  salvo instrucción contraria.
- **El Snapshot no puede depender solo del color.** Las bandas de desempeño son colores del catálogo,
  y con daltonismo se pierden. La escala ya trae los números 5–1 e "I": van impresos sobre la banda,
  no solo en la leyenda. Esto no se pidió; se aplica porque el entregable se manda por correo y nadie
  estará ahí para explicarlo.
- Se respeta `prefers-reduced-motion`.

## Identidad visual

Entregada por el usuario el 2026-08-12: `public/assertive-logo.png` (logo completo) y
`public/assertive-mark.png` (la marca sola, recortada del mismo archivo).

Los dos colores están medidos del archivo, no elegidos a ojo:

| | Hex | OKLCH | Uso |
|---|---|---|---|
| Marino | `#0C2B6B` | `oklch(30% 0.118 262)` | Acento: todo lo interactivo, texto de énfasis |
| Cian | `#40C8F8` | `oklch(78% 0.132 226)` | Relleno: barra de progreso, extremo claro de la escalera |

**El cian no se usa como texto**: da 1.94:1 sobre blanco. Es relleno o nada.

Sobre el azul: en la primera pasada lo descarté por ser el reflejo por defecto de la categoría
(reclutamiento tiende a blanco con azul). Ahora no es un reflejo, es la marca de la empresa, y esa
razón manda sobre la anterior. Lo que sigue vigente del análisis original es el resto: nada de
avatares circulares, tarjetas de candidato ni las cuatro anti-referencias.

El arco verde→rojo sigue reservado a la escala de desempeño, que viene de la base de datos y
significa algo; el acento de marca no lo invade.
