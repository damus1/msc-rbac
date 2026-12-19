# Manuales del Portal de Accesos (versión para entregar)

| Archivo | Qué es |
|---|---|
| `Manual-de-usuario-MSC-RBAC.docx` / `.pdf` | Manual de usuario, procedimientos por rol con capturas del portal |
| `Manual-de-despliegue-MSC-RBAC.docx` / `.pdf` | Manual de despliegue desde cero en los servidores del profesor |

El **contenido** sale de `docs/MANUAL-USUARIO.md` y `docs/DESPLIEGUE.md`. Si cambia algo del sistema, se corrige primero ahí
y después se regenera el Word.

**Diseño:** los dos comparten identidad (tipografía Inter, fichas, pasos numerados, recuadros) y se distinguen por su
personalidad: el de usuario es claro, con acento azul y capturas; el de despliegue es técnico, con acento azul profundo,
fichas por paso y comandos en bloques tipo terminal.

Para ver los Word igual que los PDF hay que tener instalada la fuente **Inter** (gratis en Google Fonts); si no, Word
la reemplaza y los números de página del índice pueden correrse. El PDF es la versión exacta.

## Versión actual

Versión 1.6 (19-12-2026). Agrega al manual de usuario los procedimientos 3.8 a 3.12 (crear y desactivar perfiles,
departamentos, recertificación y bitácora), la clonación con perfiles elegidos y la sesión de 15 minutos con máximo de
8 horas. Esos procedimientos nuevos todavía no tienen captura: se agregan del portal desplegado con
`scripts\capturas-manual.cmd https://lcs-v2.alumnos.itlopez.com`, igual que la de comparar y clonar, que aún muestra
la pantalla sin las casillas de perfiles.

## Cómo se generan (`fuente/`)

Se generan con Node (paquete `docx`), Python (Pillow), LibreOffice y Poppler, en Linux:

1. `python3 anotar.py` y `python3 anotar_json.py`: marcan los números de los pasos sobre las capturas de `docs/manual/`.
2. `python3 redondear.py`: esquinas redondeadas y sombra de las capturas.
3. `node build.js usuario.js despliegue.js`: arma los dos Word en dos pasadas (la segunda escribe las páginas reales en
   el índice) y los convierte a PDF.
