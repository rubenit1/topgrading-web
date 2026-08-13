---
target: pantalla de ingreso
total_score: 24
p0_count: 1
p1_count: 2
timestamp: 2026-08-13T06-06-55Z
slug: app-auth-ingresar-page-tsx
---
## Design Health Score

| # | Heurística | Puntaje | Hallazgo clave |
|---|---|---|---|
| 1 | Visibilidad del estado | 3 | Botón con estado de carga, pero el foco no se mueve al fallar |
| 2 | Correspondencia con el mundo real | 3 | Español llano; "Plataforma Topgrading" no dice nada a un candidato |
| 3 | Control y libertad | 2 | Sin recuperación de contraseña |
| 4 | Consistencia y estándares | 4 | autocomplete correcto, Enter envía, vocabulario compartido |
| 5 | Prevención de errores | 2 | Nada evita repetir el fallo; el bloqueo llega sin aviso |
| 6 | Reconocer antes que recordar | 2 | Se teclea a ciegas una contraseña generada |
| 7 | Flexibilidad y eficiencia | 3 | Foco automático, gestor de contraseñas funciona |
| 8 | Estética y minimalismo | 3 | Limpia, pero es la tarjeta centrada de manual |
| 9 | Recuperación ante errores | 1 | El backend tiene recuperación y la interfaz no la expone |
| 10 | Ayuda y documentación | 1 | Ninguna |
| **Total** | | **24/40** | Correcta; abandona al usuario cuando algo sale mal |

## Anti-patrones

LLM: ejecución con decisiones propias (logo real, paleta medida, 401 genérico deliberado); composición
en el reflejo de categoría (tarjeta centrada). Ninguna prohibición presente.
Detector: `detect.mjs` sobre `app/(auth)` devolvió `[]`, cero hallazgos.
Overlay: NO disponible. Inyección bloqueada por la CSP del propio proyecto (`script-src 'self'`).

## Problemas prioritarios

- **[P0] No hay recuperación de contraseña.** `/auth/forgot-password` y `/auth/reset-password` existen,
  probados, con token de un solo uso. La interfaz no los expone: quien olvida la contraseña depende de
  un Admin. Arreglo: enlace + dos pantallas, con respuesta idéntica exista o no el correo.
- **[P1] Cero ayuda en la única pantalla que ve alguien de fuera.** El candidato llega desde un correo
  y no tiene a quién escribir. Arreglo: línea de contacto al pie.
- **[P1] El error no está conectado a los campos ni mueve el foco.** `aria-invalid` sin
  `aria-describedby`; tras fallar el foco queda en `<body>` (verificado).
- **[P2] Se teclea la contraseña a ciegas.** Contraseña generada + teléfono + bloqueo a los 5 intentos.
- **[P2] La página no tiene `<h1>`.**

## Personas

Jordan (candidato, primera vez): abandona: sin ver lo que escribe, sin recuperación y sin ayuda,
la cuenta se bloquea a los 5 intentos y nunca sabe por qué.
Alex (Marta, uso diario): fluido, salvo el día que olvide la contraseña.
Ana en el teléfono: móvil ya resuelto; falta poder ver lo que escribe.

## Observaciones menores

El error carece de `role="alert"`. "Plataforma Topgrading" ocupa el lugar de la frase útil. La
contraseña se conserva tras el fallo (cómodo, pero conviene decidirlo a conciencia).

## Preguntas

¿Qué ve un candidato con enlace vencido? Hoy, lo mismo que uno con contraseña equivocada.
Sin correo conectado, ¿la recuperación sirve hoy o el primer paso es que un Admin entregue credenciales?
¿Debería la pantalla reconocer al candidato por su enlace de invitación?
