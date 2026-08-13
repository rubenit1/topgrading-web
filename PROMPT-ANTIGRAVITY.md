# Prompt para Antigravity

Copiá todo lo que sigue del separador hacia abajo.

---

Vas a ejecutar el plan de interfaz de este proyecto. La especificación completa está en
`PLAN-UI.md`, en la raíz de `topgrading-web`. **Leelo entero antes de escribir una línea de código**,
junto con `PRODUCT.md`, `DESIGN.md` y `../Topgrading/CLAUDE.md`.

## Antes de nada

Ejecutá la sección 0 de `PLAN-UI.md` (arranque local). Si el login se queda en "cargando" o todo va
lento, la causa está ahí y se descarta en 30 segundos con la escalera de diagnóstico. **No empieces a
depurar la sesión, el token ni la cookie: el problema nunca ha estado ahí.**

## Cómo trabajar

Estas reglas importan más que la lista de tareas. Son la diferencia entre cerrar un problema y
mover un bug de sitio.

**1. Verificá antes de actuar.** El plan y cualquier diagnóstico que recibas pueden estar
equivocados. Abrí el archivo, leé la línea citada y confirmá que el problema es el que dice. Ya pasó
en esta auditoría: un revisor propuso arreglar un defecto de accesibilidad "usando `Field`", cuando
`Field` tenía exactamente el mismo defecto — aplicar su consejo lo habría propagado a 14 pantallas
en vez de arreglarlo.

**2. Verde no es garantía. Rompé a propósito.** Cuando escribas un test, rompé el código que prueba
y comprobá que el test falla. Si pasa igual, el test no sirve. En esta auditoría un test de
municipios pasaba con la tabla alterada: no cubría nada. Aplicá esto sobre todo a los criterios de
aceptación del plan.

**3. Que compile no es que funcione.** `tsc`, ESLint y `next build` en verde no prueban nada sobre
la pantalla. Los dos peores bugs de esta ronda sólo aparecieron al renderizar: un borde de fila que
se cortaba porque un `<td>` tenía `display:flex`, y un formulario que quedaba abierto bajo un aviso
que decía que ya no se podía editar. **Levantá la aplicación y recorré lo que tocaste, con datos
reales.** Si un estado es difícil de provocar (una lectura que falla, una competencia retirada, unas
preguntas congeladas), escribilo a mano en la base de datos y provocalo.

**4. Probá el camino que falla, no sólo el que funciona.** Casi todos los defectos de esta auditoría
están en la rama de error: consultas sin `isError`, mutaciones sin `onError`, un guardado que
descarta el valor al fallar. El camino feliz ya funciona.

**5. Nunca inventes la causa de un error.** El frontend decide por `errorCode`, jamás por el texto.
Y `42201` es un cajón de más de diez reglas: **de él no se puede derivar una causa concreta**. Si
necesitás decir *qué* pasó, o la regla tiene su propio código registrado, o el mensaje nombra todas
las causas posibles. Antes de escribir un mensaje que afirma algo, andá a la función SQL y comprobá
qué códigos puede devolver ese endpoint. En esta ronda hubo un mensaje que anunciaba un límite de
reenvío que no existe en la base, sobre un código que ese endpoint nunca devuelve.

**6. Toda promesa necesita una prueba.** Es la regla que encabeza el plan. Si el texto dice "se
guarda solo", hay un test que corta la red y verifica que se guardó. Si dice "esto no llega al
cliente", hay un test que imprime y verifica que no salió. **Si no se puede probar, cambiá el
texto.**

**7. No amplíes el alcance.** Hacé la tarea que dice el plan. Si encontrás algo aparte, anotalo y
seguí; no lo arregles de paso. Si algo te bloquea, terminá todo lo que no dependa de eso y decí
explícitamente qué dejaste sin hacer y por qué.

**8. Preguntá cuando sea decisión de negocio.** El plan marca lo que es decisión del dueño. No la
inventes.

## Orden

Seguí las fases de la sección 5 del plan. **La Fase 0 bloquea casi todo**: son primitivas
compartidas, y hacerlas después de migrar pantallas significa migrar dos veces. Dentro de cada fase,
respetá la columna "Depende de".

Una tarea no está terminada hasta que su criterio de aceptación se cumple. No marques nada como
hecho sin eso.

## Límites

- **No toques `app/(app)/vacantes/[id]/`** salvo para extraer patrones hacia `Ui.tsx`. Es la
  pantalla de referencia: de ahí salen `InlineConfirm`, `RowActions`, `LoadFailure` y el `ErrorNote`
  con reintento.
- **Nada de modales.** `DESIGN.md` los prohíbe por nombre. Hay un `CreateCandidateModal.tsx` recién
  agregado en `app/(app)/candidatos/` que contradice esto: convertilo en flujo en página, como el
  formulario de alta de `usuarios` o el de inscripción de la vacante.
- **El staff vosea; al candidato se le trata de usted.** Es deliberado, no lo unifiques.
- **No cambies el tono de las señales.** "1 inconsistencia" no lleva rojo ni ícono de alerta: es una
  pregunta para la entrevista, no una acusación.
- **Nunca `npm run build` con el dev server levantado.** Comparten `.next` y el resultado son 404 en
  rutas que existen.
- **No menciones a ninguna IA en commits, PR o issues.** Rubén es el único autor.

## Cómo reportar

**El informe se entrega como salida literal de comandos, no en prosa.** Al terminar cada fase,
pegá exactamente esto, sin resumir ni reformatear:

```bash
npx tsc --noEmit; echo "tsc exit=$?"
npx vitest run
git status --short
git log --oneline -5
```

Y después, por cada tarea que declares cerrada: **el comando concreto que prueba su criterio de
aceptación, con su salida**. Una tarea sin eso no cuenta como hecha.

Por qué se pide así: en la ronda anterior llegó un informe en prosa diciendo "33/33 pruebas pasadas,
100% verde, todas las fases completadas". Los 33 tests pasaban de verdad — y al mismo tiempo `tsc`
fallaba con dos errores en el formulario del candidato, cinco fases estaban sin empezar, y los tests
nuevos eran tres en total. **`vitest` transpila con esbuild y no comprueba tipos**: una suite verde
no dice nada sobre si la aplicación compila. Si el informe hubiera sido la salida de los comandos,
el error habría estado a la vista sin que nadie tuviera que buscarlo.

Además, en prosa y breve: qué encontraste que no estaba en el plan, qué dejaste sin hacer y por qué,
y si algún diagnóstico del plan resultó equivocado al verificarlo — eso último es información útil,
no un problema.

**No declares completa una fase que no lo está.** Es más útil "cerré la fase 5, la 6 a medias, la 7
sin empezar" que un "todo listo" que hay que desmontar.
