---
target: detalle de vacante (hub del proceso)
total_score: 24
p0_count: 1
p1_count: 4
timestamp: 2026-08-13T12-33-09Z
slug: app-app-vacantes-id-page-tsx
---
## Design Health Score

| # | Heurística | Puntaje | Hallazgo clave |
|---|---|---|---|
| 1 | Visibilidad del estado | 2 | Si la lista de postulaciones falla, la pantalla queda muda: ni tabla, ni vacío, ni error |
| 2 | Correspondencia con el mundo real | 3 | Español llano y "Señales" bien elegido; el código dice `terna` y la pantalla dice "Candidatos" |
| 3 | Control y libertad | 3 | Cerrar es reversible, pero va en rojo y sin confirmar; no hay vuelta a /vacantes |
| 4 | Consistencia y estándares | 3 | Vocabulario compartido sólido; "Candidatos" significa dos cosas distintas; skeleton de 4 columnas para una tabla de 5 |
| 5 | Prevención de errores | 2 | Nada impide inscribir ni reenviar en un proceso cerrado; el DPI sí valida |
| 6 | Reconocer antes que recordar | 2 | No se ve qué competencias evalúa la vacante, solo cuántas; "3 inconsistencias" no dice cuáles |
| 7 | Flexibilidad y eficiencia | 3 | La ruta al entregable es corta; sin filtro, sin orden, sin atajos |
| 8 | Estética y minimalismo | 3 | Limpia y sin adornos; la acción de más valor es la más callada de la pantalla |
| 9 | Recuperación ante errores | 1 | `toggleOpen`, `resend` y la lista fallan en silencio; solo `enrol` tiene `onError` |
| 10 | Ayuda y documentación | 2 | El estado vacío enseña de verdad; fuera de ahí, nada |
| **Total** | | **24/40** | Aceptable: hace bien el día normal y abandona a la reclutadora en cuanto algo falla |

## Anti-patrones

**LLM**: no hay slop. Ninguna prohibición presente: sin degradados, sin bordes laterales de color, sin
rejilla de tarjetas, sin glassmorphism, sin métrica gigante. Encabezado + tabla es la forma honesta
para esto. El problema es el contrario del habitual: la pantalla está *sub*-diseñada. La lámina
comparativa — lo que la propietaria pidió por nombre — vive como una pista de 13 px y un botón dentro
del encabezado de una sección.

**Escaneo determinista**: `detect.mjs` sobre `app/(app)/vacantes/[id]` y `components/ui` devolvió `[]`,
cero hallazgos, salida 0.

**Overlay**: NO disponible. La CSP del propio proyecto (`next.config.ts:54`, `script-src 'self'`)
bloquea inyectar el script del detector desde otro puerto; además la ruta exige sesión y una vacante
sembrada. Mismo bloqueo que en el critique de ingreso. La revisión visual fue por código y tokens.

## Impresión general

Esta pantalla se llama a sí misma "el centro de un proceso" en su propio comentario, y hoy no lo es:
abre, cierra e inscribe, pero **no configura nada**. Las competencias que se van a evaluar y las
preguntas de cultura de la vacante tienen API completa y ninguna interfaz. Y el camino al entregable
—elegir dos o tres y comparar— es lo más silencioso de la página.

Lo que sí hace, lo hace con criterio: la tabla es densa sin ser apretada, los estados no gritan, y el
vacío enseña en vez de anunciar una ausencia. La oportunidad más grande es de jerarquía, no de estilo:
decidir que esta pantalla es la mesa donde se arma la terna, y que todo lo demás es secundario.

## Lo que funciona

- **El estado vacío enseña.** "Al inscribir a una persona se le crea la cuenta y se le envían las
  credenciales para que llene su historial profesional" explica el modelo mental completo en una frase
  y ofrece la primera acción. Es el mejor texto de la pantalla.
- **La columna "Señales" respeta el principio 2 del PRODUCT.md.** Dice "3 inconsistencias", no marca al
  candidato, no colorea, no juzga. `StatusTag` hace lo mismo: gris deliberado para ocho estados, en vez
  de convertir cada lista en un semáforo.
- **El enlace "Comparar" deshabilitado se degrada a `<span>`.** Nadie tabula hacia un enlace que no
  lleva a ningún lado. Es una decisión que casi nadie toma y está bien tomada.

## Problemas prioritarios

### [P0] La vacante no se puede configurar desde su propia pantalla

**Qué**: `getVacancyCompetencies` se pide entera (29 filas en un perfil Ejecutivo) solo para mostrar un
número que ya viene en `data.competencyCount`. `getCultureQuestions` y `setCultureQuestions` existen en
`lib/api/vacancy.ts:77-81` y **no se invocan desde ninguna pantalla**: son código muerto. La spec §4.8
define hasta 3 preguntas de cultura por vacante.

**Por qué importa**: las competencias definen la hoja de evaluación entera, y el tipo `VacancyCompetency`
ya trae `scored` — el dato que existe precisamente para avisar "esta ya tiene calificación, quitarla
destruye trabajo". Ese cuidado está en el modelo y no llega al usuario. Hoy la reclutadora se entera de
qué evalúa la vacante recién al abrir la evaluación de alguien.

**Arreglo**: una sección plegada "Qué se evalúa" con la lista de competencias por categoría (marcando
las ya calificadas) y las hasta 3 preguntas de cultura editables. Mientras no exista, borrar la consulta
de competencias y usar `competencyCount`.

**Comando**: `/impeccable shape` (es una superficie nueva, no un retoque)

### [P1] Tres de las cuatro operaciones fallan sin decir nada

**Qué**:
- `applications` no tiene rama `isError` (líneas 147-161): si la lista falla, `isPending` es falso y
  `data` es `undefined`, así que no se dibuja ni la tabla, ni el estado vacío, ni un error. Encabezado,
  "Candidatos", y espacio en blanco.
- `toggleOpen` (línea 57) no tiene `onError`: el botón vuelve a su estado y la reclutadora cree que
  cerró el proceso.
- `ResendButton` (línea 239) no tiene `onError`. Y hay un límite de reenvío del lado del servidor, así
  que el caso que más va a ocurrir —"ya reenviaste demasiadas veces"— es exactamente el que se traga.

**Por qué importa**: en una base compartida por tres reclutadoras, "creí que lo había cerrado" y "creí
que le mandé el acceso" cuestan un candidato. Es el mismo agujero que el critique de ingreso marcó como
heurística 9.

**Arreglo**: `isError` → `<ErrorNote>` con reintento en la lista; `onError` en las dos mutaciones. El
patrón ya existe en `EnrolForm`, solo no se aplicó a lo demás.

**Comando**: `/impeccable harden`

### [P1] "Cerrar proceso" va en rojo, es reversible, y no confirma

**Qué**: `variant="danger"` en un botón que se deshace con el botón que ocupa su mismo lugar
("Reabrir proceso"). Un clic, sin confirmación.

**Por qué importa**: el rojo miente en las dos direcciones. Enseña a la reclutadora que el rojo no
significa nada aquí, y el día que aparezca un rojo de verdad no lo va a leer. Y a la vez, un clic
accidental en una vacante con gente a medio llenar el formulario cambia el estado de un proceso
compartido sin preguntar.

**Arreglo**: `secondary`, no `danger`. Si además cerrar bloquea algo (¿puede inscribirse alguien en un
proceso cerrado? ¿puede seguir llenando quien ya estaba?), decirlo en una confirmación inline de una
línea, no un modal.

**Comando**: `/impeccable clarify`

### [P1] El aviso de proceso cerrado contradice a los botones que tiene al lado

**Qué**: "Este proceso está cerrado. Los historiales siguen disponibles para consultar" — y debajo,
"Inscribir candidato", "Evaluar" y "Reenviar acceso" siguen activos.

**Por qué importa**: o el aviso miente, o la interfaz permite algo que la API va a rechazar. Si es lo
segundo, el error que aparece es el genérico "No se pudo inscribir. Revisá los datos e intentá de
nuevo" — que manda a corregir un DPI que estaba perfecto. Prevención de errores fallida, y encima con
diagnóstico equivocado.

**Arreglo**: decidir qué se puede hacer en un proceso cerrado y que la interfaz lo refleje. Si no se
puede inscribir, el botón no está.

**Comando**: `/impeccable harden`

### [P1] Los controles de la fila incumplen WCAG 2.2 AA en tamaño de objetivo

**Qué**: SC 2.5.8 pide 24×24 px mínimo. `.action` (page.module.css:101) es texto de 0.8125 rem sin
padding, ~19 px de alto, con `gap: 8px` entre "Evaluar" y "Ver historial", así que tampoco se salva por
la excepción de espaciado. La casilla de comparar es un `<input type="checkbox">` nativo, ~13 px — y es
la puerta de entrada al entregable de la propietaria.

**Por qué importa**: PRODUCT.md pone WCAG 2.2 AA como piso explícito, y el resto del sistema lo cumple
(botones de 2.25 rem, campos de 2.25 rem, 16 px para no disparar el zoom de iOS). Esta pantalla es la
excepción.

**Arreglo**: padding vertical en `.action` hasta 24 px de caja, y agrandar la casilla con
`inline-size/block-size: 1.125rem` más área de clic en la celda.

**Comando**: `/impeccable audit`

## Personas

**Marta, reclutadora (Alex, uso diario)**: hace el trabajo en pocos clics, y ahí termina lo bueno. No
puede ordenar ni filtrar la tabla; no puede ver qué competencias trae la vacante sin abrir la evaluación
de alguien; reenvía credenciales y no sabe si salieron. El día que la lista falle, va a ver una pantalla
en blanco y a recargar sin saber por qué.

**La propietaria (entregable)**: entra a sacar la lámina comparativa. Lo que busca son tres casillas de
13 px y un botón que aparece cuando marca la segunda. Nada en la pantalla dice que ese es el final del
camino; el aviso "Elegí 2 o 3 para armar la lámina comparativa" es el texto más pequeño de la sección.
Lo va a encontrar, pero por memoria, no porque la pantalla lo proponga.

**Jordan (reclutadora nueva)**: "Candidatos" en la barra lateral y "Candidatos" como título de esta
sección son cosas distintas y se llaman igual. "Señales: 3 inconsistencias" es información fuerte que no
lleva a ninguna parte: no puede averiguar cuáles sin salir a otra pantalla. Y no hay nada que le explique
qué pasa si cierra el proceso.

## Carga cognitiva

3 de 8 fallos (moderada, atender pronto):

- **Jerarquía visual**: dos botones del mismo peso en el encabezado, y la acción más valiosa en 13 px
  dentro de un `<h2>`.
- **Opciones mínimas**: cada fila ofrece 4 controles sin primario (casilla, Evaluar, Ver historial,
  Reenviar acceso). "Reenviar acceso" aparece incluso en quien ya envió su historial, donde no sirve
  para nada.
- **Memoria de trabajo**: quién puede compararse está repartido entre una casilla deshabilitada y una
  etiqueta gris de 12 px ("aún no envía") en otra columna.

## Observaciones menores

- `TableSkeleton columns={4}` en la línea 63 para una tabla que tiene 5 columnas; el propio componente
  dice existir "so the page does not jump".
- `vacancy.isError` responde "No se encontró la vacante" ante cualquier fallo, incluido un 500 o una
  caída de red. Y no ofrece vuelta a `/vacantes`.
- No hay migas ni enlace de regreso al listado. Se sale por la barra lateral.
- El subtítulo mete cuatro datos separados por `·`; "a cargo de {recruiterName}" queda al final de una
  línea gris. En una base compartida por tres personas, de quién es el proceso no es un pie de página.
- `<p className={styles.ok}>` con el resultado de la inscripción no tiene `role="status"`: no se anuncia.
  `ErrorNote` sí lo hace bien con `role="alert"`.
- Al abrir el formulario de inscripción no se mueve el foco al primer campo y el botón no lleva
  `aria-expanded`.
- La lista pide `pageSize=100` fijo (`lib/api/application.ts:26`), contra la regla "todo listado pagina"
  del CLAUDE.md. En una vacante rara vez importa; cuando importe, truncará en silencio.
- El texto de la sección es "Candidatos" pero el `id` del `aria-labelledby` es `terna`. El código sabe
  la palabra correcta y la pantalla no la usa.

## Preguntas

- ¿Dónde se configura una vacante, si no es aquí? Hoy en ningún lado, y hay dos endpoints esperando.
- ¿Qué significa exactamente "cerrado"? La respuesta cambia cuatro botones de esta pantalla.
- Si el entregable es la lámina comparativa, ¿por qué la tabla no está construida alrededor de elegirla?
  ¿Qué pasaría si las filas comparables se vieran distintas desde el principio, en vez de descubrirse
  al intentar marcarlas?
- "3 inconsistencias" es el dato más cargado de la fila y el único que no es clicable. ¿Debería abrir
  cuáles son?
