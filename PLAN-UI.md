# Plan de trabajo de interfaz — Assertive Selection

## ESTADO — actualizado 2026-08-13, segunda ronda

**Hecho y commiteado** (`af6a69d`): fases 0, 1, 2 y 3. Las primitivas compartidas existen y se
usan — `Field` corregido, `QueryState`, `ErrorNote` con `onRetry`, `LoadFailure`, `InlineConfirm`,
`RowActions`, `SaveIndicator` mudado, `MonthField`, el token `--tap-min`, `useAutosave` endurecido,
y el modal de alta convertido en `/candidatos/nuevo`.

**Pendiente: fases 5 a 9, más las dos tareas nuevas de la sección 5.bis.** Un informe anterior las
declaró completas y no lo estaban; están verificadas como no hechas contra el código.

**Dos lecciones de esa ronda, que ahora son reglas:**

1. **`vitest` no comprueba tipos.** Transpila con esbuild y borra los tipos sin mirarlos. Una suite
   entera en verde convivió con `tsc` fallando en el formulario del candidato. **Corré siempre
   `npx tsc --noEmit` y tratá su salida distinta de cero como un fallo de la tarea.**
2. **El informe se entrega como salida literal de comandos, no en prosa.** Ver la sección de
   reporte en `PROMPT-ANTIGRAVITY.md`.

### Regla legal, permanente y por encima de todo lo demás

**El nombre de la metodología no aparece en ningún texto que lea un tercero** — ni candidato, ni
cliente, ni en un correo, ni en un título, ni en metadatos. Ya se limpiaron los tres correos y el
título de la aplicación (que viajaba dentro del PDF vía `page.pdf()`). Si escribís texto visible,
no lo reintroduzcas. Los `namespace`, nombres de repo y comentarios de código no están afectados.

Queda pendiente y **es de la propietaria, no tuya**: las definiciones de las competencias 32 y 39
del catálogo lo usan y se imprimen en la hoja de evaluación. No las toques.

---

## 0. ANTES DE TOCAR NADA — el arranque local

> **Esto ya rompió el entorno tres veces.** Si el login se queda en "cargando", o si todo va lento,
> la causa está casi siempre acá y se descarta en 30 segundos. Leelo antes de empezar a depurar la
> sesión, el token o la cookie: **el problema nunca ha estado ahí**.

### El fallo número uno: no existe `.env`

`.gitignore` tiene `.env*` con excepción sólo para `.env.example`, así que **el archivo real nunca
viaja con el repo**. Cualquier clon nuevo, cualquier entorno recién creado y cualquier agente que
trabaje sobre un checkout limpio arranca sin él.

Sin `API_ORIGIN`, el proxy `app/api/[...ruta]/route.ts` corta **antes de hablar con la API** y
devuelve a *todas* las llamadas:

```json
{"title":"API_ORIGIN no está configurado","status":500}
```

En 6 ms. El login no puede funcionar, y como el 500 llega rapidísimo no parece un problema de red.

**Arreglo, siempre el primero:**

```bash
cd topgrading-web
[ -f .env ] || cp .env.example .env     # API_ORIGIN=http://localhost:5010
```

### Los tres puertos tienen que coincidir

| Qué | Dónde se fija | Valor |
|---|---|---|
| API | `ASPNETCORE_URLS` al arrancar | `http://localhost:5010` |
| Proxy del front | `.env` → `API_ORIGIN` | `http://localhost:5010` |
| Postgres | `docker-compose.yml` | `localhost:5433` (5433, no 5432) |

Si levantás la API en otro puerto "para probar", **acordate de que `.env` sigue apuntando a 5010**.
Un desajuste acá produce exactamente el mismo síntoma que no tener `.env`.

### Arranque limpio, en orden

```bash
# 1. Base de datos y migraciones
cd topgrading-api && docker compose up -d db && docker compose up flyway

# 2. API — en 5010, que es lo que espera el .env
ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS="http://localhost:5010" \
  ConnectionStrings__DefaultConnection="Host=localhost;Port=5433;Database=topgrading;Username=topgrading;Password=devonly" \
  Jwt__Key="$(openssl rand -base64 48)" \
  dotnet run --project Topgrading.Api --no-launch-profile

# 3. Front
cd topgrading-web && npm run dev
```

### Por qué "tarda": dos causas distintas, ninguna es el código

**1. `next build` corriendo a la vez que `next dev`.** Comparten el directorio `.next` y el build
pisa el manifiesto de rutas del servidor de desarrollo. El resultado no es sólo lentitud: son
**404 en rutas que existen** y respuestas de 20-40 segundos. Pasó en esta sesión y se arregla así:

```bash
pkill -f "next dev"; rm -rf .next; npm run dev
```

**Regla: nunca corras `npm run build` con el dev server levantado.** Bajalo primero.

**2. Archivos duplicados con sufijo `" 2"`.** Aparecieron `EvaluationScope 2.tsx` (20 KB, copia
byte a byte), su CSS y dos critiques. Es el artefacto de macOS cuando algo copia en vez de mover
—Finder, iCloud o Dropbox sincronizando la carpeta, o una herramienta resolviendo un conflicto de
escritura—. No rompen el build porque nadie los importa, pero el watcher y TypeScript los procesan
igual y se compilan dos veces en cada arranque en frío.

```bash
find . -name "* 2.*" -not -path "./node_modules/*" -not -path "./.next/*"
```

Si aparecen otra vez, revisá qué está sincronizando la carpeta del proyecto: la causa está fuera del
repo y va a seguir volviendo.

### Escalera de diagnóstico — 30 segundos, de abajo hacia arriba

Corré esto **antes** de sospechar de la sesión o del token. Cada escalón descarta el anterior.

```bash
# 1. ¿La API responde?           → si no: no está levantada, o está en otro puerto
curl -s -o /dev/null -w "API: %{http_code}\n" http://localhost:5010/health

# 2. ¿El proxy llega a la API?   → 500 en ~6ms = falta .env
#                                 → 401 = correcto, no hay sesión todavía
curl -s -X POST http://localhost:3000/api/auth/refresh

# 3. ¿El login funciona?         → 200 en menos de 1s
curl -s -o /dev/null -w "login: %{http_code} en %{time_total}s\n" \
  -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"...","password":"..."}'
```

**Lo que dice cada resultado:**

| Síntoma | Causa | Arreglo |
|---|---|---|
| Todo `500` en ~6 ms | No hay `.env` | `cp .env.example .env` |
| `000` / sin respuesta en el paso 1 | La API no está levantada, o está en otro puerto | Arrancala en 5010 |
| `500` tras ~30 s | La API no contesta; el proxy aborta a los 30 s | Mirá el log de la API |
| Todo lento, y algún `404` en rutas que existen | `next build` pisó `.next` | `rm -rf .next` y reiniciar |
| Sólo el primer acceso a cada ruta es lento | Compilación normal de `next dev` | No es un fallo |

### Un aviso sobre el proxy

El comentario de `app/api/[...ruta]/route.ts` documenta un bug **ya arreglado** y que conviene no
reintroducir: reenviar un cuerpo vacío en un `POST` sin cuerpo —como `/auth/refresh`, que lleva su
credencial en la cookie— dejaba la petición colgada 39 segundos y terminaba en 500, con la
aplicación en "cargando" para siempre. La línea que lo evita es:

```ts
body: crudo && crudo.byteLength > 0 ? crudo : undefined,
```

No la "simplifiques" a `body: crudo`.

---

**Estado: PLAN, NO EJECUTADO.** Ninguna tarea de este documento está hecha. Fue redactado el
2026-08-13 a partir de una auditoría de las 20 pantallas de `topgrading-web`, hecha por cinco
revisores independientes, uno por módulo.

**Para quien ejecuta**: leé las secciones 1 a 4 antes de tocar código. La sección 3 es el catálogo
de patrones y contiene la implementación de referencia de cada uno: **no reinventes ninguno**. La
sección 5 son las tareas, en orden, con sus dependencias y su criterio de aceptación.

---

## 1. El hallazgo transversal

La auditoría encontró defectos en los cinco módulos, pero **no son defectos de estilo**. El detector
determinista (`node .claude/skills/impeccable/scripts/detect.mjs`) devolvió `[]` en los cinco: cero
degradados, cero glassmorphism, cero bordes laterales de acento, cero métricas gigantes con
gradiente. La capa visual está limpia.

Lo que se repite es otra cosa, y es más grave:

> ### La interfaz le promete al usuario algo que el código no sostiene.

| Dónde | La promesa, textual | Lo que hace el código |
|---|---|---|
| `components/form/ConsentStep.tsx:70` | *"Sus respuestas quedan guardadas conforme las escribe"* | No hay autoguardado en **ninguna** pantalla del candidato |
| `app/(app)/snapshot/[id]/page.tsx:80` | *"Nada de esta sección aparece en la hoja que recibe {cliente}"* | No existe una sola regla `@media print` en `app/(app)/`: `Ctrl+P` la imprime entera |
| `components/snapshot/SnapshotChart.tsx:316` | *"…y como apéndice impreso en la hoja"* | Ninguna página anula `.visuallyHidden`; la tabla nunca se imprime |
| `app/(app)/usuarios/page.tsx:232` | *"Define qué puede hacer. Se puede cambiar después."* | No existe edición de rol; `updateUser` está importado y sin usar |
| `app/(auth)/layout.tsx:27` | La línea de contacto para quien no puede entrar | Es un TODO sin correo real |
| `lib/useAutosave.ts:37` | *"nada se pierde en pantalla"* | Cierto, y por eso nadie nota que sí se perdió en el servidor |

Ninguna de estas se ve usando la aplicación por el camino feliz, y ninguna la detecta un escáner de
estilo. Por eso **la regla de revisión de este plan** es:

> **Toda frase que le promete algo al usuario necesita una prueba que la sostenga.** Si el texto dice
> "se guarda solo", hay un test que corta la red y verifica que se guardó. Si dice "esto no llega al
> cliente", hay un test que imprime y verifica que no salió. Si no se puede probar, se cambia el
> texto.

---

## 2. Reglas del proyecto que aplican aquí

Copiadas de `CLAUDE.md` y `DESIGN.md` para que no haya que ir a buscarlas. **No las contradigas sin
avisar**: si el documento está equivocado, se corrige el documento, no se diverge en silencio.

### Código
- Todo el código en inglés: componentes, props, funciones, variables. **Los textos visibles van en
  español**, y vosean (`Escribí`, `Revisá`, `Elegí`) — excepto el módulo del candidato, que trata de
  usted (`Escriba`, `Revise`). No unifiques eso sin preguntar: es deliberado.
- Controllers/páginas delgados. La lógica vive en componentes y en `lib/`.
- Una entidad, un componente, una carpeta.

### Decisión por código de error, nunca por texto
- La API responde `application/problem+json` (RFC 9457) con `errorCode`. **El frontend decide por
  `errorCode`, jamás por el texto del mensaje**, que está en inglés y va a cambiar.
- `42201` es un cajón: cubre más de diez reglas distintas. **De un `42201` no se puede derivar una
  causa concreta.** Si necesitás decir *qué* pasó, o la regla tiene su propio código registrado, o el
  mensaje nombra todas las causas posibles. Ver `ARQUITECTURA.md §10`.
- Códigos ya registrados y utilizables: `40001` payload inválido · `40302` cuenta de rol equivocado ·
  `40401` no existe · `40901` duplicado · `40902` postulación congelada · `40903` sin enviar ·
  `40904` decisión cerrada · `42201` regla de negocio (ambiguo) · `42202` vacante cerrada ·
  `42203` cuenta dada de baja.

### Diseño
- Color **Restrained**: el marino `--accent` es lo interactivo y ocupa menos del 10% de la
  superficie. **El cian nunca es texto** (da 1.94:1 sobre blanco): es relleno o nada.
- El arco verde→rojo está reservado a la escala de desempeño, que viene de la base y significa algo.
  No lo uses para nada más.
- **Prohibido**: degradados de texto, bordes laterales de color gruesos como acento, glassmorphism
  decorativo, rejillas de tarjetas idénticas, la métrica gigante con etiqueta chica, y **modales
  como primera opción** — sobre todo para guardado parcial.
- Nunca `#000` ni `#fff`. Todo neutro tintado hacia el marino. Usá los tokens de `globals.css`; un
  `var()` que no resuelve anula la declaración entera y cae al valor inicial **sin avisar en build ni
  en consola**. Hay un test que lo vigila: `lib/design/tokens.test.ts`.
- WCAG 2.2 AA es el piso. En el wizard del candidato, el objetivo táctil mínimo es **44px** (regla
  propia, más estricta que los 24px de la norma).

### Producto
- **La evidencia manda, no el juicio.** La plataforma no etiqueta a nadie A/B/C. Nada en la interfaz
  debe sonar a que el sistema ya decidió.
- **Una señal no es una acusación.** Las banderas automáticas son preguntas para la entrevista.
- **Densidad donde se trabaja, aire donde se decide.**
- **Al candidato se le explica antes de pedirle**, en el punto del pedido, no en un prólogo.
- **El entregable es una hoja, no una pantalla.** Lo que sirve en pantalla y no sobrevive al PDF, no
  sirve.

---

## 3. Catálogo de patrones

Estos son los patrones a construir **primero**. Cada tarea de la sección 5 los consume. La
implementación de referencia es copiable: usala tal cual salvo que la tarea diga otra cosa.

Todos viven en `components/ui/Ui.tsx` y `components/ui/Ui.module.css` salvo donde se indique.

---

### P1 · `Field` — el nombre accesible no incluye la ayuda ni el error

**El defecto**: `Ui.tsx` envuelve todo en un `<label>`, así que el nombre accesible del control es la
concatenación de **todo el subárbol**. Un lector de pantalla anuncia el campo de correo de la ficha
de candidato como *"Correo Quien controla el correo controla la cuenta: cambiarlo cierra todas sus
sesiones y queda registrado, cuadro de edición"*. Con error visible, además se le pega el error.

Afecta a **todos** los formularios de la aplicación. Es el arreglo de mayor alcance por línea tocada,
y **hay que hacerlo antes** de migrar cualquier pantalla hacia `Field`, o se propaga el bug.

```tsx
// components/ui/Ui.tsx
import { useId } from 'react';
import type { ReactNode } from 'react';

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  /** Recibe los ids que el control debe enlazar. */
  children: (props: {
    id: string;
    'aria-describedby': string | undefined;
    'aria-invalid': 'true' | undefined;
  }) => ReactNode;
};

/**
 * La etiqueta se asocia con `htmlFor`, no envolviendo: un `<label>` envolvente mete la ayuda y el
 * mensaje de error dentro del nombre accesible del control, y las hints de este producto son largas
 * a propósito. La ayuda y el error se enlazan por `aria-describedby`, que es donde van.
 */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field} data-error={error ? 'true' : undefined}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      {hint && (
        <span className={styles.fieldHint} id={hintId}>
          {hint}
        </span>
      )}
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? 'true' : undefined,
      })}
      {error && (
        <span className={styles.fieldError} id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
```

Uso, con `react-hook-form`:

```tsx
<Field label="DPI" hint="13 dígitos, como viene en el documento." error={errors.nationalId?.message}>
  {(field) => (
    <TextInput
      {...field}
      inputMode="numeric"
      {...register('nationalId', { required: 'Escribí el DPI.', validate: validateNationalId })}
    />
  )}
</Field>
```

**Criterio de aceptación**: en el árbol de accesibilidad, el nombre del input es exactamente el
texto de `label`; `aria-describedby` apunta al hint y al error; `aria-invalid` sólo con error. Un
test con `@testing-library` que afirme `getByRole('textbox', { name: 'DPI' })` — con nombre exacto,
no substring — y falle si el hint se cuela.

---

### P2 · `QueryState` — las tres ramas obligatorias

**El defecto más extendido del repo.** Con TanStack Query, escribir `{data && <Tabla/>}` deja un
hueco exacto: cuando la consulta falla, `isPending` es falso y `data` es `undefined`, así que **no se
renderiza nada** — ni tabla, ni vacío, ni error. La pantalla queda muda y el usuario recarga a
ciegas.

Sitios confirmados: `app/(app)/page.tsx:62-69` (`pipeline`) · `app/(app)/page.tsx:81-87` (`flagged`)
· `app/(app)/candidatos/[id]/page.tsx:76-82` (`processes`) · `app/(app)/vacantes/page.tsx:144-146`
(`clients`, `templates`, `recruiters`) · `app/(app)/evaluacion/[applicationId]/page.tsx:124-170`
(`interviews`, `scores`, `answers`, `culture`) · `components/vacancy/EvaluationScope.tsx`
(`CultureQuestions`, ya corregido — usalo de modelo).

```tsx
// components/ui/Ui.tsx
import type { UseQueryResult } from '@tanstack/react-query';

/**
 * Hace imposible olvidarse de una rama. El caso que se olvidaba siempre es `isError`: sin él,
 * `isPending` falso más `data` undefined no dibujan nada y la sección desaparece en silencio.
 */
export function QueryState<T>({
  query,
  skeleton,
  empty,
  errorText,
  isEmpty = (data: T) => Array.isArray(data) && data.length === 0,
  children,
}: {
  query: UseQueryResult<T>;
  skeleton?: ReactNode;
  empty?: ReactNode;
  errorText: string;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{skeleton ?? <TableSkeleton />}</>;

  if (query.isError) {
    return <ErrorNote onRetry={() => query.refetch()}>{errorText}</ErrorNote>;
  }

  if (empty && isEmpty(query.data)) return <>{empty}</>;

  return <>{children(query.data)}</>;
}
```

**Cuidado**: donde el vacío falso es peligroso —un `PUT` que reemplaza el conjunto entero— no basta
con mostrar el error: hay que **impedir la escritura** hasta que la lectura haya tenido éxito. Ver
tarea T-12.

**Criterio de aceptación**: por cada sitio migrado, un test que fuerce el fallo de la consulta
(mock que rechaza) y afirme que aparece el texto de error y el botón de reintento. Verificarlo
rompiendo a propósito: si el test pasa con y sin la rama `isError`, el test no sirve.

---

### P3 · `ErrorNote` con reintento

Hoy `ErrorNote` sólo pinta texto, y cuatro pantallas dicen "no se pudo cargar" sin ofrecer forma de
volver a intentar que no sea recargar el navegador. El patrón ya está escrito a mano en
`app/(app)/vacantes/[id]/page.module.css:50` (`.retry`) y duplicado en
`components/vacancy/EvaluationScope.module.css`. Subilo y borrá las dos copias.

```tsx
export function ErrorNote({
  children,
  onRetry,
  retryLabel = 'Reintentar',
}: {
  children: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <p className={styles.errorNote} role="alert">
      {children}
      {onRetry && (
        <>
          {' '}
          <button type="button" className={styles.retry} onClick={onRetry}>
            {retryLabel}
          </button>
        </>
      )}
    </p>
  );
}
```

```css
/* Ui.module.css — un botón dentro del aviso: hereda su color y se comporta como el enlace que aparenta. */
.retry {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-size: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
```

---

### P4 · `LoadFailure` — 404 no es lo mismo que 500

**El defecto**: `if (query.isError) return <ErrorNote>No se encontró a esta persona.</ErrorNote>`.
Con `retry: false`, una caída de red o un 500 producen esa misma frase: le dice a la reclutadora que
la persona no existe cuando el servidor se cayó, y la manda a buscar un problema que no tiene.
Además deja la pantalla sin ninguna salida.

Ya resuelto en `app/(app)/vacantes/[id]/page.tsx:69-84`. Extraelo.

```tsx
export function LoadFailure({
  error,
  missingText,
  backHref,
  backLabel,
}: {
  error: unknown;
  missingText: string;
  backHref: string;
  backLabel: string;
}) {
  const missing = error instanceof ApiError && error.status === 404;

  return (
    <>
      <ErrorNote>
        {missing
          ? missingText
          : 'No se pudo cargar. Puede ser un problema momentáneo del servidor.'}
      </ErrorNote>
      <p className={styles.backNote}>
        <Link href={backHref}>{backLabel}</Link>
      </p>
    </>
  );
}
```

---

### P5 · `InlineConfirm` — y la inversión que hay que corregir

**El defecto es de criterio, no de código**: hoy la única acción que confirma es **reversible**
(cerrar una vacante), y las cuatro irreversibles no confirman nada. Está exactamente al revés.

| Acción | Archivo | ¿Reversible? | ¿Confirma hoy? |
|---|---|---|---|
| Cerrar el proceso (decisión final) | `components/evaluation/DecisionPanel.tsx:134-144` | **No** | No |
| Dar de baja una cuenta | `app/(app)/usuarios/page.tsx:159-161` | **No** (no hay API de reactivación) | No |
| Dar de baja una pregunta | `components/catalog/QuestionList.tsx:129-137` | No desde la UI | No |
| Dar de baja una competencia | `app/(app)/catalogos/page.tsx:169-175` | Sí | No |
| Cerrar una vacante | `app/(app)/vacantes/[id]/page.tsx:157-176` | **Sí** | **Sí** |

Nada de modales: `DESIGN.md` los prohíbe por nombre para este uso. Confirmación **en la página**.

```tsx
export function InlineConfirm({
  trigger,
  consequence,
  confirmLabel,
  onConfirm,
  pending = false,
}: {
  /** El botón que abre la confirmación. Recibe el `onClick` que la revela. */
  trigger: (open: () => void) => ReactNode;
  /** Qué pasa si confirma, en prosa. Si es irreversible, decilo con esa palabra. */
  consequence: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  // El foco va al panel al aparecer: si no, quien navega por teclado no se entera de que apareció.
  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  if (!open) return <>{trigger(() => setOpen(true))}</>;

  return (
    <div
      className={styles.confirm}
      role="group"
      aria-label="Confirmar"
      ref={panel}
      tabIndex={-1}
    >
      <p className={styles.confirmText}>{consequence}</p>
      <div className={styles.confirmActions}>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
        <Button variant="primary" loading={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
```

El CSS está en `app/(app)/vacantes/[id]/page.module.css:23-47` (`.confirm`, `.confirmText`,
`.confirmActions`). Mudalo a `Ui.module.css` y borralo de ahí.

**Regla**: acción irreversible ⇒ `InlineConfirm`, sin excepciones. Y `variant="danger"` **sólo** para
lo irreversible: un rojo que se deshace con el botón de al lado enseña a ignorar el rojo que sí
importa.

---

### P6 · `RowActions` — 24px y jerarquía por construcción

**El defecto**: enlaces de texto de `0.8125rem` sin padding (~19px de alto) con `gap` de 8-12px:
fallan WCAG 2.5.8 y no se salvan por la excepción de espaciado. Y todas las acciones pesan igual,
así que "Evaluar" —lo que sigue— se ve idéntico a "Ver historial".

Ya resuelto en `app/(app)/vacantes/[id]/page.module.css` (`.action` / `.actionPrimary`). Extraelo.

```css
/* Ui.module.css */
.rowActions { text-align: right; }

.rowActionsInner {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  justify-content: flex-end;
  flex-wrap: wrap;
}

/* 24px de caja: WCAG 2.2 AA §2.5.8. */
.rowAction {
  display: inline-flex;
  align-items: center;
  min-height: 1.5rem;
  padding: 0 var(--space-2xs);
  font-size: 0.8125rem;
  color: var(--text-muted);
  text-decoration: none;
  white-space: nowrap;
}

.rowAction:hover { color: var(--accent); text-decoration: underline; }
.rowActionPrimary { color: var(--accent); font-weight: 600; }
```

> **Ojo con el `<td>`**: no le pongas `display: flex` a una celda. La saca de la caja de tabla y su
> `border-bottom` pasa a dibujarse a la altura del contenido, así que la línea que separa las filas
> se corta justo antes de esa columna. El flex va en un `div` interno. Ya pasó una vez.

---

### P7 · `ScaleInput` — el radiogroup con tabulación itinerante

**El defecto**: `components/evaluation/ScoreSheet.tsx:98-113` renderiza cinco `<button>` por
competencia. Con 29 competencias son **145 paradas de tabulación**, y calificar la número 12 cuesta
59 pulsaciones de Tab. Es la pantalla donde la reclutadora pasa el día, llenándola *mientras la
persona habla*. Además `aria-pressed` es semánticamente incorrecto: describe cinco conmutadores
independientes cuando es una selección única.

Este componente sirve dos veces: la escala 1-5 de competencias y la escala 5-1+I del desempeño del
jefe, que el candidato llena **desde el móvil** — donde el mínimo es 44px.

```tsx
/**
 * Selección única con tabulación itinerante: el grupo entero es UNA parada de tabulación y las
 * flechas mueven la selección. Baja la hoja de competencias de 145 paradas a 29, y las teclas
 * numéricas califican sin tocar el ratón, que es lo que pide una entrevista en vivo.
 */
export function ScaleInput<T extends string | number>({
  label,
  options,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  options: { value: T; label: string; hint?: string }[];
  value: T | null;
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const activeIndex = Math.max(options.findIndex((o) => o.value === value), 0);

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const last = options.length - 1;
    let next: number | null = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;

    // Atajo directo: las teclas que coinciden con la etiqueta seleccionan.
    const typed = options.findIndex((o) => o.label === event.key);
    if (typed !== -1) next = typed;

    if (next === null) return;
    event.preventDefault();
    onChange(options[next].value);
    (event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={styles.scale}>
      {options.map((option, index) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-label={option.hint ?? option.label}
          tabIndex={index === activeIndex ? 0 : -1}
          className={[styles.scaleButton, compact && styles.scaleCompact]
            .filter(Boolean)
            .join(' ')}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
```

**Criterio de aceptación**: con 29 competencias en pantalla, `Tab` recorre 29 paradas, no 145
(medible con `@testing-library` contando elementos con `tabIndex !== -1`). Las flechas cambian la
selección y mueven el foco. Un lector anuncia "radio, marcado, 1 de 5" y no "botón, pulsado".

---

### P8 · `useAutosave` endurecido — la única vía de pérdida de datos del producto

**El defecto, en `lib/useAutosave.ts:26-41`**: `pending.current = null` se ejecuta **antes** del
`await`, y el `catch` no lo restaura. Si el guardado falla, el valor pendiente se descarta: no hay
reintento, ni backoff, ni re-encolado. El comentario dice *"el valor se queda en el campo, así que
nada se pierde en pantalla"* — cierto, y ésa es la trampa: **parece a salvo**.

Tres agujeros más: el `flush` de desmontaje sólo cubre la navegación SPA (React no ejecuta cleanups
al cerrar la pestaña); el debounce no tiene tope, así que escribir sin pausar 1.2s no guarda nunca;
y no hay espejo local.

Las cuatro piezas van juntas:

```ts
export function useAutosave<T>(save: (value: T) => Promise<unknown>, {
  delay = 1200,
  maxWait = 5000,
  storageKey,
}: { delay?: number; maxWait?: number; storageKey?: string } = {}) {
  const pending = useRef<T | null>(null);
  const firstScheduled = useRef<number | null>(null);
  const attempts = useRef(0);

  const flush = useCallback(async () => {
    if (pending.current === null) return;
    const value = pending.current;
    setState('saving');

    try {
      await saveRef.current(value);
      // Sólo se descarta DESPUÉS de que el servidor lo confirmó. Si otro `schedule` entró
      // mientras tanto, no se pisa: se compara identidad.
      if (pending.current === value) pending.current = null;
      attempts.current = 0;
      firstScheduled.current = null;
      if (storageKey) localStorage.removeItem(storageKey);
      setState('saved');
    } catch {
      // El valor SE QUEDA en la cola. Sin esto, un fallo de red descartaba en silencio las notas
      // de una conversación que no se repite.
      attempts.current += 1;
      if (attempts.current <= 3) {
        timer.current = setTimeout(flush, 500 * 2 ** attempts.current); // backoff
        return;
      }
      setState('failed');
    }
  }, [storageKey]);

  const schedule = useCallback((value: T) => {
    pending.current = value;
    if (storageKey) localStorage.setItem(storageKey, JSON.stringify(value));
    if (firstScheduled.current === null) firstScheduled.current = Date.now();

    if (timer.current) clearTimeout(timer.current);
    // Tope: aunque siga escribiendo sin pausas, se guarda como muy tarde cada `maxWait`.
    const waited = Date.now() - firstScheduled.current;
    timer.current = setTimeout(flush, Math.min(delay, Math.max(0, maxWait - waited)));
  }, [delay, maxWait, flush, storageKey]);

  // El cleanup de React no corre al cerrar la pestaña ni al caerse el proceso.
  useEffect(() => {
    const onLeave = () => { if (pending.current !== null) void flush(); };
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('pagehide', onLeave);
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [flush]);
  // …
}
```

**Criterio de aceptación** (y es el ejemplo de la regla de la sección 1): un test que haga fallar
`save` una vez y verifique que **el mismo valor se reintenta**; otro que lo haga fallar cuatro veces
y verifique `state === 'failed'` con el valor todavía en la cola; otro que escriba sin pausas durante
6 segundos y verifique que hubo al menos un guardado. Rompé cada pieza a propósito y comprobá que el
test correspondiente falla.

---

### P9 · `MonthField` — Safari no implementa `<input type="month">`

**El defecto**: `components/form/JobStep.tsx:150,161`. Safari (iOS y macOS) degrada `type="month"` a
caja de texto libre. El candidato escribe `enero 2019`, el `required` pasa, `toDate` produce
`"enero 2019-01"`, el servidor devuelve 400, y el formulario muestra un mensaje genérico que no
señala el campo. **Es el bucle de abandono**: repetir lo mismo produce lo mismo. Y el requisito
explícito del producto es que el candidato llena esto desde el teléfono.

Dos `<Select>` (mes / año). Ya existe `Select` en `Ui.tsx`. Es además más rápido con una mano que
cualquier selector nativo.

```tsx
const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/** Precisión de mes sin depender de `type="month"`, que Safari no implementa. */
export function MonthField({ label, hint, error, value, onChange, minYear = 1970 }: {
  label: string; hint?: string; error?: string;
  value: string | null;            // 'YYYY-MM'
  onChange: (value: string) => void;
  minYear?: number;
}) {
  const [year, month] = (value ?? '-').split('-');
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - minYear + 1 }, (_, i) => thisYear - i);

  return (
    <Field label={label} hint={hint} error={error}>
      {(field) => (
        <div className={styles.monthPair}>
          <Select
            {...field}
            value={month ?? ''}
            aria-label={`${label}: mes`}
            onChange={(e) => onChange(`${year || thisYear}-${e.target.value}`)}
          >
            <option value="">Mes</option>
            {MONTHS.map((name, i) => (
              <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
            ))}
          </Select>
          <Select
            value={year ?? ''}
            aria-label={`${label}: año`}
            onChange={(e) => onChange(`${e.target.value}-${month || '01'}`)}
          >
            <option value="">Año</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </div>
      )}
    </Field>
  );
}
```

---

### P10 · `--tap-min` — la regla de 44px como token, no como costumbre

**El defecto**: `Wizard.module.css` conoce la regla y la escribe en su primer comentario, y la
aplica **a mano en tres de siete sitios**. Quedan fuera los 11 inputs de cada empleo, el "Guardar" de
formación y "Agregar otro empleo". Toda regla que se repite a mano se olvida en el cuarto sitio.

```css
/* globals.css */
:root {
  /* El wizard del candidato se llena con una mano, en un teléfono. DESIGN.md pide 44px, más
     estricto que los 24 de WCAG 2.5.8. Es un token para que no haya que acordarse. */
  --tap-min: 2.75rem;
}
```

```css
/* Wizard.module.css — un solo sitio, no siete */
.wizard :is(button, input, select, textarea, [role='radio'], label.choice) {
  min-height: var(--tap-min);
}
```

**Criterio de aceptación**: extender `lib/design/tokens.test.ts` con una aserción que recorra los CSS
del wizard y falle si algún control declara `min-height` menor que `--tap-min`.

---

### P11 · Aislamiento de impresión

**El defecto**: no existe ni una regla `@media print` bajo `app/(app)/`. La pantalla del snapshot
tiene una sección titulada *"Lo que sabe Assertive"* —promedio de competencias, examen, banderas, la
razón escrita de la decisión— encabezada por la frase *"Nada de esta sección aparece en la hoja que
recibe {cliente}"*. Es verdad para la ruta de exportación y **falso para `Ctrl+P`**.

```css
/* app/(app)/layout.module.css */
@media print {
  /* La app interna no está hecha para imprimirse. Lo que va al cliente sale de /hoja. */
  .sidebar { display: none; }
  [data-internal] { display: none !important; }
  .printRedirect { display: block; }
}
```

```tsx
// app/(app)/snapshot/[id]/page.tsx
<section className={styles.internal} data-internal aria-labelledby="interno">
```

Y una nota que sólo se ve en papel: *"Esta es la vista interna. La hoja para el cliente se descarga
desde el botón «Ver la hoja del cliente»."*

**Criterio de aceptación**: un test de impresión (Playwright `page.pdf()` o `emulateMedia({media:'print'})`)
sobre `/snapshot/{id}` que afirme que el texto "Lo que sabe Assertive" **no** aparece en la salida.
Éste es literalmente el test que sostiene la promesa de la sección 1.

---

### P12 · Otros patrones a extraer, sin código de referencia

Están descritos con precisión suficiente; seguí el modelo de los anteriores.

- **`PasswordInput`** — input + botón "Mostrar/Ocultar" con `aria-label` conmutado. **Ya está escrito**
  en `app/(auth)/ingresar/page.tsx:134-152`, atrapado en una ruta. Las dos pantallas donde se *crea*
  una contraseña de 12+ caracteres —donde un error tipográfico se duplica y no se ve— no lo tienen.
- **`NewPasswordFields`** — el par contraseña/confirmación con la política **visible antes de
  escribir**, y `deps: ['newPassword']` en el `validate` (hoy, corregir el primer campo no limpia el
  error del segundo). Son ~35 líneas duplicadas entre `cambiar-contrasena` y `restablecer`.
- **`SaveIndicator`** — **mover**, no escribir: de `components/evaluation/` a `components/ui/`, con
  sus tres reglas de CSS. No depende de nada de evaluación. Además: renderizar siempre el contenedor
  con `role="status"` y vaciar su contenido en `idle` — una región viva que se monta junto con su
  texto no se anuncia de forma fiable. Y **un solo indicador por página**, no diez.
- **`ListShell` / `ListRow`** — `catalogos/page.module.css:60-88` y `Evaluation.module.css:84-109`
  son el mismo CSS duplicado, y ya divergieron (`max-width` 70ch contra 76ch).
- **`SheetFrame`** — `<article className="sheet">` con `data-sheet-ready` / `data-sheet-name` /
  `data-detail`, el footer de marca y el encabezado. Hoy esos atributos se escriben a mano en dos
  archivos y `hoja/comparar` **ya olvidó uno** (`data-detail`), por lo que su altura de gráfico no se
  ajusta y tres trayectorias desbordan a la página 2 en silencio.
- **`TruncationNote`** — "se muestran los primeros N". Modelo en
  `app/(app)/vacantes/[id]/page.tsx:374-378`.
- **`RadioGroup` con `hint`** — que `<fieldset>` acepte una ayuda igual que `Field`. Dos líneas de
  infraestructura que resuelven los diez pedidos incómodos sin razón del formulario del candidato.

---

## 4. Puntajes de partida

Para medir si el trabajo sirvió. Volvé a correr `/impeccable critique` por módulo al terminar.

| Módulo | Puntaje | Lo que lo hunde |
|---|---|---|
| Tablero | **19/40** | Es la plantilla que `PRODUCT.md` rechaza por nombre, duplicada |
| Formulario del candidato | **22/40** | Promete autoguardado que no existe; cinco P0 |
| Autenticación | **23/40** | Contraseña a ciegas; nombre accesible corrupto en 6 campos |
| Snapshot y hoja | **24/40** | `Ctrl+P` filtra la sección interna; la hoja no tiene estado de error |
| Evaluación | **26/40** | 145 paradas de tabulación; la hoja se evapora si falla una consulta |
| Catálogos y usuarios | **26/40** | Cinco mutaciones mudas; bajas irreversibles sin confirmar |
| Listados y ficha | **30/40** | Sólido en el día normal, frágil cuando algo falla |

> **Advertencia sobre un archivo del repo.** `.impeccable/critique/2026-08-13T16-16-08Z__dashboard.md`
> le pone **37.8/40 y cero problemas prioritarios** al tablero, con 4.0 en minimalismo a la pantalla
> que contiene la única plantilla que el producto prohíbe por nombre. Está escrito en inglés sobre un
> producto cuyo registro es español y afirma que hay bloque de error donde no lo hay. **Está
> superado por esta auditoría; no lo tomes como línea de base.**

---

## 5. Tareas

Cada tarea lleva: qué, dónde, de qué depende, y **cómo se verifica**. No marques una tarea como
hecha sin su criterio de aceptación cumplido.

### Fase 0 — Fundaciones (bloquea casi todo lo demás)

Estas son primitivas compartidas. Hacerlas después de migrar pantallas significa migrar dos veces.

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-01** | Arreglar `Field` (P1) | — | Test: el nombre accesible del input es **exactamente** la etiqueta. Falla si el hint se cuela. Verificado en las 14 pantallas que ya usan `Field`. |
| **T-02** | `ErrorNote` con `onRetry` (P3); borrar las dos copias de `.retry` | — | `grep -r "\.retry"` no encuentra copias fuera de `Ui.module.css`. |
| **T-03** | `QueryState` (P2) | T-02 | Test con consulta que rechaza: aparece error + reintento. Roto a propósito, el test falla. |
| **T-04** | `LoadFailure` (P4) | T-02 | Un 404 y un 500 producen textos distintos; los dos ofrecen salida. |
| **T-05** | `InlineConfirm` (P5); mudar el CSS desde `vacantes/[id]` | — | `vacantes/[id]` sigue funcionando usando el componente compartido. |
| **T-06** | `RowActions` / `RowAction` (P6) | — | Todo objetivo ≥24px, medido. El borde de fila no se corta (no hay `display:flex` en `<td>`). |
| **T-07** | Mover `SaveIndicator` a `components/ui/` + región viva siempre montada (P12) | — | El contenedor existe en el DOM con `state === 'idle'`. |
| **T-08** | Token `--tap-min` + regla única en el wizard (P10) | — | Test de tokens: ningún control del wizard bajo `--tap-min`. |

### Fase 1 — Pérdida de datos (lo más urgente del producto)

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-09** | Endurecer `useAutosave`: reintento, `maxWait`, `beforeunload`/`pagehide`, espejo local (P8) | T-07 | Los tres tests de P8. Rotos a propósito, fallan. |
| **T-10** | Cablear `useAutosave` en `JobStep` y `EducationStep`, **o** corregir la frase de `ConsentStep.tsx:70` | T-09 | **La promesa y el código coinciden**, y hay un test que lo demuestra. Si se elige corregir el texto, el texto nuevo describe lo que pasa: *"Guardamos cada página cuando pulsa Continuar"*. |
| **T-11** | `EducationStep`: "Continuar" hace flush antes de avanzar; quitar los "Guardar" por bloque | T-10 | Escribir y pulsar el botón primario no pierde nada. Un solo modelo de guardado por página. |
| **T-12** | `CultureQuestions`-style: **ninguna** escritura que reemplace un conjunto se ofrece si la lectura falló | T-03 | Con el `GET` fallando, el botón de editar no aparece. Modelo ya hecho en `EvaluationScope.tsx`. |

### Fase 2 — El candidato (si abandona, no hay proceso)

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-13** | `MonthField` y reemplazar los dos `type="month"` (P9) | T-01 | Probado en Safari real (o `webkit` de Playwright): se puede elegir mes y año, y el valor viaja como `YYYY-MM`. |
| **T-14** | Preguntar al inicio cuántos empleos (1-5) | — | El denominador del progreso es correcto desde el paso 1; la barra nunca retrocede. **Elimina de raíz** el paso vacío sin salida. |
| **T-15** | Salida del paso de empleo agregado por error ("Quitar este empleo") | T-14 | Doble toque en "Agregar otro empleo" no atrapa al candidato. |
| **T-16** | Scroll al tope + foco al `<h1>` al cambiar de paso | — | Respeta `prefers-reduced-motion`. Un lector anuncia el nuevo paso. |
| **T-17** | Mapear `errorCode` → `setError` por campo en `JobStep` (hoy 11 campos, un mensaje) | — | Un 400 señala el campo y `shouldFocusError` lo enfoca. |
| **T-18** | Razón junto a cada dato incómodo: motivo de salida y calificación del jefe (P12 `RadioGroup` con hint) | T-01 | Los cuatro datos sensibles tienen su razón **en el punto del pedido**, no sólo en el consentimiento. |
| **T-19** | Salario: aceptar `8,000`, prefijo `Q`, y decir si incluye bonificaciones (la spec §4.4 lo exige) | — | `8,000` y `8000` se aceptan igual. |
| **T-20** | Acuse de recibo tras enviar | — | El candidato ve un agradecimiento, no una redirección a una lista. |

### Fase 3 — Estados que faltan (el agujero más extendido)

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-21** | Migrar a `QueryState` las 10 consultas sin `isError` (lista en P2) | T-03 | Ninguna sección puede desaparecer en silencio. Un test por sitio. |
| **T-22** | `onError` en las cinco mutaciones mudas de catálogos y usuarios | T-02 | Cada fallo dice qué pasó y qué estado quedó. |
| **T-23** | `LoadFailure` en la ficha de candidato; `back` en su `PageHeader` | T-04 | Un 500 no dice "no se encontró a esta persona". |
| **T-24** | Extraer `ResendCredentialsButton` de `vacantes/[id]` a `components/candidate/` y borrar el duplicado roto de la ficha | T-02 | Una sola implementación. El 429 se explica en las dos pantallas. |

### Fase 4 — Acciones destructivas

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-25** | `InlineConfirm` en las cuatro destructivas (tabla de P5) | T-05 | Ninguna acción irreversible se ejecuta con un clic. |
| **T-26** | Exponer reactivación de cuenta, o decir en la confirmación que no tiene vuelta | T-25 | La interfaz no oculta que una baja es definitiva. |
| **T-27** | Identidad por `id`, no por `fullName` (`usuarios/page.tsx:125`) | — | Dos personas con el mismo nombre no se dan de baja entre sí. |

### Fase 5 — La hoja de 29 competencias

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-28** | `ScaleInput` con tabulación itinerante (P7), en competencias y en la decisión | T-01 | 29 paradas de tabulación, no 145. Flechas y teclas numéricas funcionan. `role="radio"`, no `aria-pressed`. |
| **T-29** | Definición de competencia truncada a una línea, revelada al foco | — | La hoja baja de ~3 pantallas a ~1.5. |
| **T-30** | `.sectionHead` sticky; un solo contador de progreso | — | En la competencia 29 se ven el progreso y el estado de guardado. |
| **T-31** | Barra de saltos entre secciones (los `id` ya existen) | — | Se llega a "Decisión" sin rueda de ratón. |

### Fase 5.bis — El comparativo entrega un documento incorrecto (EMPEZAR POR ACÁ)

Esto no estaba en la primera versión del plan: salió de generar un PDF real y mirarlo, no de leer
código. **Es lo más urgente de todo el documento**, porque hoy sale por correo a un cliente un
documento factualmente equivocado, y quien lo recibe no tiene a quién preguntarle.

`app/hoja/comparar/page.tsx:162` renderiza `<SnapshotLegend snapshot={first} />` — la leyenda del
**primer** candidato. Pero las letras de compañía son por candidato: en un comparativo real de dos,

| Letra | En el gráfico de Beto | En el gráfico de Ana |
|---|---|---|
| A | Transportes Quetzal | Distribuidora del Sur |
| B | Logística Central | Grupo Andino |
| C | — | Corporación Maya |

y la leyenda impresa dice sólo *"A Transportes Quetzal · B Logística Central"*. **El cliente lee la
barra "A" de Ana como una empresa donde Ana nunca trabajó.**

| # | Tarea | Criterio de aceptación |
|---|---|---|
| **T-A** | La leyenda de compañías y posiciones baja a cada gráfico, junto a su candidato | Generá el PDF de un comparativo de 2 y comprobá **en el PDF** que cada bloque lista sus propias empresas |
| **T-B** | La leyenda de desempeño y motivo de salida se queda una sola vez: sí es catálogo común | Aparece una vez, y en la primera página |

**Decisión de producto ya tomada, no la reabras**: el comparativo **puede ocupar dos páginas**. Ya
no hay que forzar todo a una hoja. Lo que no se acepta es que la página 1 salga sin leyenda, ni que
un candidato quede partido entre dos páginas.

### Fase 6 — El entregable

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-32** | Aislamiento de impresión (P11) | — | Test de impresión: "Lo que sabe Assertive" no aparece en el PDF de `/snapshot/{id}`. |
| **T-33** | Estado de error en `hoja/comparar` (hoy muestra "Cargando" para siempre) | T-02 | La hoja que sale de la empresa dice qué pasó. |
| **T-34** | Mover la nota de escala compartida **dentro** de `.sheet` | — | La frase aparece en el PDF. Hoy vive en el toolbar, que no se imprime. |
| **T-35** | `data-detail` en `hoja/comparar` y altura de gráfico por número de tablas | T-A | Dos páginas están permitidas (decisión tomada). Lo que no se acepta: que **un candidato quede partido** entre páginas — su gráfico y su tabla van juntos. Verificalo en el PDF generado, no en el CSS. |
| **T-36** | Conectar `passes` de `inkFor()` (guardarraíl construido y sin enchufar) | — | Si un admin pone un color ilegible, algo avisa. |
| **T-37** | `SheetFrame` y `SnapshotHeading` únicos (P12) | — | La cabecera deja de estar definida en tres sitios. |

### Fase 7 — El tablero

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-38** | **Rediseñar** el tablero: quitar las dos rejillas de stat tiles | T-21 | No hay métrica gigante con etiqueta chica ni tarjetas idénticas. La pantalla responde "¿qué hago hoy?", no "¿cuántos hay?". Es superficie nueva: no lo retoques, rediseñalo. |
| **T-39** | Paginar de verdad las inconsistencias — `totalCount` ya llega y se descarta | T-21 | "20 de 47" visible, con navegación. |
| **T-40** | Usar `PageHeader`, `TableShell`, `ErrorNote`, `EmptyState`, `StatusTag` | Fase 0 | El tablero deja de tener CSS propio para lo que el sistema ya resuelve. |

### Fase 8 — Autenticación

| # | Tarea | Depende de | Criterio de aceptación |
|---|---|---|---|
| **T-41** | `PasswordInput` y `NewPasswordFields` (P12); aplicarlos en las tres pantallas | T-01 | Se puede ver lo que se escribe en las dos pantallas que crean contraseña. |
| **T-42** | Migrar los seis campos de auth a `Field` | T-01, T-41 | Ningún nombre accesible incluye el error. |
| **T-43** | Romper la herencia de CSS: cada ruta con su módulo | — | Ninguna pantalla importa el CSS de otra. Desaparece el `style` inline que corrige un margen heredado. |
| **T-44** | Usar `PageLoading` en los cuatro `return null` | — | Nunca se ve una tarjeta con el logo y nada dentro. |
| **T-45** | Media queries: el módulo cuyo usuario es "el candidato desde el teléfono" no tiene ninguna | T-08 | Usable a 360px. |
| **T-46** | Poner un correo real en la línea de ayuda, o quitarla | — | La promesa y el código coinciden. |

### Fase 9 — Contraste y detalles finos

| # | Tarea | Criterio de aceptación |
|---|---|---|
| **T-47** | `--text-faint` no se usa para texto con significado (da 4.42:1 sobre `--canvas`) | Test de tokens que lo fije. Queda para lo decorativo y `aria-hidden`. |
| **T-48** | `<th scope="col" />` vacíos → `<span class="sr-only">Acciones</span>` | Ninguna columna sin nombre accesible. |
| **T-49** | Enlace de salto al contenido en `app/(app)/layout.tsx` | WCAG 2.4.1. |
| **T-50** | Estado de filtro y búsqueda en la URL | "Mirá esta búsqueda" es un enlace que se puede pegar. |

---

## 6. Lo que NO hay que hacer

- **No toques `app/(app)/vacantes/[id]/`** salvo para extraer patrones hacia `Ui.tsx`. Es la pantalla
  de referencia: ya pasó por critique, reforma y tres revisiones, y de ahí salen `InlineConfirm`,
  `RowActions`, `LoadFailure` y `ErrorNote` con reintento.
- **No unifiques el voseo con el usted.** El staff vosea, al candidato se le trata de usted. Es
  deliberado.
- **No metas modales.** Ni para confirmar, ni para guardar, ni para editar en línea.
- **No "mejores" el tono de las señales.** "1 inconsistencia" no lleva rojo ni ícono de alerta: es
  una pregunta para la entrevista, no una acusación. Lo mismo con "No continuar" en la decisión, que
  hoy va en `--danger` y **no debería** (T-25 vecino): no continuar es un resultado válido, no un
  error.
- **No agregues un `pageSize` mayor para "arreglar" la paginación.** Si la API no devuelve total, el
  arreglo honesto es el aviso de truncación; el arreglo real es cambiar la API.
- **No confíes en que el detector determinista en `[]` significa que la pantalla está bien.** Devolvió
  `[]` en los cinco módulos, incluido el tablero de 19/40.

---

## 7. Lo que depende de la API y no se puede cerrar sólo desde aquí

Anotalo si te topás con ello; no lo parchees en el cliente.

- **`CultureQuestionDto` no expone si las preguntas están congeladas.** Hoy la reclutadora escribe
  tres preguntas y descubre al guardar que no se pueden cambiar. Se arregla con un campo derivado en
  el DTO, no con más lógica de cliente.
- **El DPI no se valida en el servidor.** `lib/validation/nationalId.ts` implementa el dígito
  verificador y departamento/municipio; el servidor sólo exige `^\d{13}$`. `ARQUITECTURA §10.0.1`
  pide ambos lados para una regla estructural del dato.
- **El límite de reenvío de credenciales existe en `CLAUDE.md` y no en la base.** O se implementa con
  su código registrado, o se saca del documento.
- **`Application` no trae si la vacante está abierta**, así que la ficha de candidato ofrece "Evaluar"
  en procesos cerrados.
- **Ningún listado devuelve total** salvo `dashboard/flagged`. Sin eso, "todo listado pagina" no se
  puede cumplir de verdad en ninguna pantalla.
- **El reenvío de credenciales es por persona, no por postulación**, así que no se puede atar al
  estado de una vacante sin cambiar el contrato del endpoint.
