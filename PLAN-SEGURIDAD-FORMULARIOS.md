# Plan — que un formulario no pueda volver a filtrar lo que se teclea

**Estado: el defecto ya está corregido** (commit `81e6b70`). Lo que sigue es evitar que vuelva, y
buscar el resto de la familia.

---

## 1. Qué pasó

Al probar el ingreso con el JavaScript a medio cargar, la barra de direcciones quedó así:

```
/ingresar?email=rubperz145%40gmail.com&password=DevLocal%232026
```

Un `<form>` sin `method` usa **GET**. Mientras React hidrata, `onSubmit` no existe todavía; si el
usuario envía antes —o si la hidratación nunca ocurre porque un chunk falla, la red va lenta o una
extensión bloquea el script— el navegador hace el envío nativo y **todo lo tecleado viaja en la
URL**: queda en el historial, en los registros del servidor, y se filtra a terceros por la cabecera
`Referer` de la siguiente petición.

Ninguno de los trece formularios de la aplicación declaraba `method`. Ya lo declaran todos.

**Por qué importa aunque "el JavaScript siempre carga":** en esta misma sesión pasó tres veces que
no cargó — `.next` desincronizado, chunks en 404, la hidratación a medias. Y el proyecto ya trata
esto como regla para los tokens: *nunca por query string*, y la pantalla de restablecer llega a
borrar el token de la barra al montar. Una contraseña merece al menos lo mismo.

---

## 2. La regla, para que sea revisable

> **Todo `<form>` lleva `method="post"`.** Sin excepción, incluso cuando el envío lo maneja React.
> El atributo no cambia nada cuando el JavaScript funciona; es lo único que protege cuando no.

---

## 3. Tareas

### S-1 · Un test que impida la regresión

Un test que recorra los `.tsx` de `app/` y `components/`, encuentre cada `<form` y afirme que lleva
`method="post"`. Es el mismo patrón que ya usa `lib/design/tokens.test.ts` para los `var()` sin
respaldo, y por la misma razón: es un defecto que no rompe nada y no avisa.

**Criterio de aceptación**: quitá el `method` de un formulario cualquiera y comprobá que el test
falla nombrando el archivo. Si pasa igual, no sirve.

### S-2 · Buscar el resto de la familia

El defecto no es "faltaba un atributo": es **qué pasa cuando el JavaScript no está**. Revisá y
reportá, sin arreglar todavía:

- **Botones que envían.** Un `<button>` sin `type` dentro de un formulario es `type="submit"` por
  defecto. Cualquiera que hoy sea un botón de acción —"Mostrar contraseña", "Quitar este empleo",
  "Agregar otro"— envía el formulario si el JavaScript no llegó. Buscá `<button>` sin `type` dentro
  de un `<form>`.
- **Enlaces que en realidad son acciones.** Un `<a href="#">` con `onClick` no hace nada sin
  JavaScript, y peor, navega.
- **La pantalla de restablecer.** Borra el token de la barra al montar con `replaceState`. Sin
  hidratación **no se borra**. ¿Qué tan grave es? Decilo, no lo arregles todavía.
- **`autoComplete` en los campos sensibles.** El DPI y el teléfono del exjefe no deberían quedar en
  el autocompletado del navegador de una computadora compartida.

Reportá qué encontraste y qué proponés para cada uno. **No toques nada sin confirmar.**

### S-3 · Registrar la regla donde se lee

Agregar la regla del `method` a la sección de seguridad del `CLAUDE.md` del proyecto, junto a las
otras lecciones aprendidas. Una regla que sólo vive en un commit se pierde en el siguiente.

---

## 4. Verificación

```bash
npx tsc --noEmit; echo "tsc exit=$?"
npx vitest run
npm run build
```

Salida literal, `git status --short`, y el enlace a GitHub Actions en verde.
