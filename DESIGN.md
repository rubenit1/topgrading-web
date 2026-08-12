---
name: Topgrading — Assertive Selection
description: Sistema de selección basado en la metodología Topgrading para Assertive Selection
# Los valores son los de app/globals.css, que es la fuente. Estaban copiados de la paleta
# provisional que se descartó al llegar la marca; un DESIGN.md que miente empuja el próximo
# cambio de vuelta hacia los colores viejos.
colors:
  primary: "oklch(30% 0.118 262)"      # marino del logo, #0C2B6B
  secondary: "oklch(78% 0.132 226)"    # cian del logo, #40C8F8 — relleno, nunca texto
  neutral-bg: "oklch(98.2% 0.004 262)"
  neutral-surface: "oklch(100% 0 0)"
  border: "oklch(90% 0.01 262)"
  border-strong: "oklch(82% 0.014 262)"
  text: "oklch(22% 0.02 262)"
  text-muted: "oklch(46% 0.03 262)"
  text-faint: "oklch(56% 0.025 262)"
typography:
  body:
    fontFamily: "Geist, system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    lineHeight: 1.5
rounded:
  sm: "4px"
  md: "8px"
spacing:
  2xs: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  3xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "oklch(99% 0.004 262)"
    rounded: "{rounded.md}"
    minHeight: "36px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "oklch(24% 0.11 262)"
  input-text:
    backgroundColor: "{colors.neutral-surface}"
    rounded: "{rounded.md}"
    minHeight: "36px"
    border: "1px solid {colors.border-strong}"
---

# Design System: Topgrading — Assertive Selection

## 1. Overview

**Creative North Star: "El Cuaderno del Reclutador"**

"El Cuaderno del Reclutador" es una filosofía de diseño enfocada en la claridad, la precisión estructural y la libre exposición de datos sin elementos ornamentales superfluos. Se comporta con la sobriedad y la eficiencia de Notion o Linear: un espacio de trabajo limpio donde la tipografía y los datos estructurados son los protagonistas absolutos. La UI debe desaparecer en la tarea diaria de evaluar candidatos y tomar decisiones complejas de contratación.

Este sistema rechaza explícitamente el desorden de los portales de RRHH tradicionales (tablas grises apretadas y sin jerarquía), los degradados y efectos llamativos de las SaaS orientadas a IA, y la estética infantil o juguetona. Es sereno, preciso y profesional.

**Key Characteristics:**
- **Jerarquía tipográfica compacta y predecible**: Diseñado para una lectura fluida en terminal y móvil.
- **Color utilitario y de marca comprometido**: El azul marino (#0C2B6B) carga la interactividad y las acciones; el cian (#40C8F8) se reserva para rellenos semánticos (barra de progreso y Snapshot).
- **Líneas divisorias y espaciado rítmico**: Prioriza los bordes finos sobre las sombras para organizar y delimitar la información.
- **Accesibilidad y respuesta física**: Interacciones robustas con estados de foco explícitos, pensados para un uso rápido y móvil (wizard táctil).

## 2. Colors

La paleta se apoya en un contraste fuerte, con neutros tintados sutilmente hacia el azul marino del logotipo corporativo, evitando la frialdad estéril del gris puro.

### Primary
- **Marino de Marca** (#0C2B6B / `oklch(30% 0.118 262)`): Color interactivo principal del sistema. Utilizado para enlaces, botones primarios, estados seleccionados y texto de énfasis.

### Secondary
- **Cian de Marca** (#40C8F8 / `oklch(78% 0.132 226)`): Color secundario de marca. **El cian nunca se utiliza como texto** debido a su bajo contraste (1.94:1 sobre blanco). Se emplea exclusivamente como relleno semántico (progreso, relleno en Snapshot, etc.).

### Neutral
- **Canvas (Fondo General)** (`oklch(98.2% 0.004 262)`): Fondo general de la aplicación.
- **Surface (Superficie)** (`oklch(100% 0 0)`): Fondo de tarjetas, paneles interactivos y zonas de edición.
- **Surface Sunken** (`oklch(96.5% 0.006 262)`): Fondo hundido para zonas secundarias de control o sidebars.
- **Border** (`oklch(90% 0.01 262)`): Delimitador de campos y secciones.
- **Border Strong** (`oklch(82% 0.014 262)`): Bordes en estados hover o componentes destacados.
- **Text** (`oklch(22% 0.02 262)`): Texto del cuerpo general y títulos con alto contraste.
- **Text Muted** (`oklch(46% 0.03 262)`): Texto secundario o descriptivo.

### Named Rules
**The 10% Accent Rule.** El Marino de Marca se reserva para los elementos interactivos y llamadas de atención primarias, ocupando menos del 10% de la superficie visual.
**The No-Cyan Text Rule.** Queda estrictamente prohibido utilizar el Cian de Marca como color de texto o en bordes finos sobre fondo claro. Debe usarse siempre como bloque de relleno.

## 3. Typography

**Display Font:** Geist (con fallback system-ui, sans-serif)
**Body Font:** Geist (con fallback system-ui, sans-serif)

La tipografía Geist aporta una legibilidad nítida y geométrica, ideal para números tabulares y visualización de datos de negocio.

### Hierarchy
- **Display** (Semibold (600), 2.25rem, 1.2): Títulos de páginas principales del Tablero.
- **Headline** (Medium (500), 1.5rem, 1.25): Títulos de sección del dashboard o cabeceras de tarjetas importantes.
- **Title** (Medium (500), 1.125rem, 1.3): Títulos de campos, listados y subsecciones.
- **Body** (Regular (400), 1rem, 1.5): Textos descriptivos, guías del candidato. Ancho máximo limitado a 65–75ch en prosa.
- **Label** (Medium (500), 0.875rem, 1.4): Etiquetas de campos de formulario, botones y cabeceras de tablas.

### Named Rules
**The Tabular Numbers Rule.** Todo dato numérico, tabla de salarios o marcador temporal debe renderizarse usando la variante numérica tabular (`font-variant-numeric: tabular-nums`) para evitar oscilaciones visuales en los listados.

## 4. Elevation

El sistema adopta una filosofía **Híbrida y Plana por Defecto**. Se priorizan las divisiones estructurales y los fondos contrastantes sobre las sombras proyectadas para evitar el ruido visual en la interfaz.

### Shadow Vocabulary
- **Resting state**: Sin sombra. Los componentes (tarjetas, inputs) se delimitan mediante bordes finos de color `--border` (`oklch(90% 0.01 262)`).
- **Hover/Active state** (`box-shadow: 0 1px 3px oklch(22% 0.02 262 / 8%), 0 4px 12px oklch(22% 0.02 262 / 4%)`): Utilizado como respuesta a la interacción física en tarjetas activas o modales de confirmación.

## 5. Components

### Buttons
- **Shape:** Esquinas suavemente redondeadas con un radio de 4px (`--radius-sm`).
- **Primary:** Fondo Marino de Marca (#0C2B6B), texto blanco, padding de 8px horizontal por 16px vertical.
- **Hover/Focus:** Fondo cambia a `oklch(24% 0.11 262)`. El anillo de enfoque se muestra con un contorno de 2px de color marino y un desplazamiento de 2px.

### Inputs / Fields
- **Style:** Fondo blanco, borde fino `--border`, radio de 4px.
- **Focus:** Cambia a borde `--border-strong` y muestra el contorno del anillo de enfoque `--brand-navy`.
- **Error:** Borde y texto en rojo semántico (`oklch(48% 0.16 25)`).

### Cards / Containers
- **Corner Style:** Radio de 8px (`--radius`).
- **Background:** `--surface` (blanco).
- **Border:** Borde sólido de 1px `--border`.
- **Internal Padding:** Spacing medio de 16px (`--space-md`) o grande de 24px (`--space-lg`).

### Navigation (Sidebar)
- **Style:** Fondo hundido `--surface-sunken`, ancho fijo en escritorio, enlaces con icono y texto alineado. El elemento seleccionado destaca con tipografía en peso medium y un fondo sutil `--border`.

## 6. Do's and Don'ts

### Do:
- **Do** alinear las fechas de empleos al primer día del mes para los cálculos de brechas.
- **Do** usar la escala semántica de colores (verde a rojo) exclusivamente para las valoraciones de desempeño de jefes e indicadores de motivos de salida en el Snapshot.
- **Do** diseñar interfaces móviles responsivas en el wizard del candidato con objetivos táctiles amplios (mínimo 44px de altura).

### Don't:
- **Don't** usar bordes decorativos de colores gruesos (como un borde izquierdo grueso de acento en tarjetas o alertas).
- **Don't** utilizar modales como la primera opción de interfaz para tareas de guardado parcial; prefiere flujos integrados en la página.
- **Don't** mezclar fuentes display decorativas en las etiquetas o marcadores de salarios del Snapshot.
- **Don't** usar gradientes de texto ni blurs de cristal (glassmorphism) de forma decorativa.
- **Don't** mostrar o exportar el DPI del candidato en la cabecera del Snapshot.
