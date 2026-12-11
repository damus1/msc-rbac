# Prueba de carga · 600 consultas concurrentes (T-25, RNF-01)

Implementa el escenario de rendimiento del informe EVA 2 (sección 10.5) con [k6](https://k6.io).

| Archivo | Qué hace |
|---|---|
| `datos-sinteticos.sql` | 1.000 colaboradores (`sint0001`–`sint1000`), 37 aplicaciones y 8 permisos por persona (8.000 filas en `rbac.permiso_efectivo`). Solo ambiente de pruebas. |
| `borrar-datos-sinteticos.sql` | Quita esos datos. |
| `consulta-permisos.js` | Script de k6: calentamiento de 1 minuto y escalones de 150, 300 y 600 consumidores; pausa de 1 a 3 s; 80 % de las consultas a 300 colaboradores. |
| `ejecutar.sh` | Instala k6 en el servidor Linux (si falta) y ejecuta un escenario. |
| `resultados/` | Cada ejecución deja un resumen `.md` y el detalle `.json`. |

## Escenarios y criterios de aceptación

| ID | Escenario | Cómo se prepara | Criterio (escalón de 600) |
|---|---|---|---|
| RD-01 | Caché caliente, Redis disponible | Normal | P95 < 20 ms; aciertos de caché ≥ 95 %; error < 0,1 % |
| RD-02 | Sin caché: toda consulta lee SQL | En las dos Windows, variable `Permisos__UsarCache=false` y reciclar el grupo de aplicaciones | P95 < 100 ms; error < 0,1 % |
| RD-03 | Redis detenido durante la carga | `systemctl stop redis-server` a mitad del escalón de 600 | Cero errores; P95 < 100 ms; alerta emitida |
| RD-04 | Carga con un cambio de permisos por segundo | Pide una cuenta de administrador | RD-01 con a lo más 20 % de degradación (P95 < 24 ms) y **cero desfases** entre SQL y Redis justo después de cada cambio (CP-41) |

## Cómo ejecutarla (en el servidor Linux, desde Guacamole)

Requisitos: la consulta de permisos de las aplicaciones (`GET /api/aplicaciones/permisos/{usuario}`, T-22) desplegada,
y la clave de la aplicación de prueba en `/etc/msc-rbac/secretos.env` como `CLAVE_APP_CARGA` (su hash va en
`rbac.aplicacion.clave_hash` de la aplicación 10). Ambas cosas las deja listas `bash deploy/linux/clave-aplicacion.sh`
(ver docs/DESPLIEGUE.md, sección 4.6).

1. Cargar los datos sintéticos en la Windows 1, PowerShell como administrador (no necesita `sqlcmd`, que SQL Server
   Express no siempre instala):
   ```powershell
   cd C:\msc-rbac\codigo\tests\carga
   .\ejecutar-sql.ps1 datos-sinteticos.sql
   ```
   Debe mostrar `colaboradores_sinteticos = 1000` y `permisos_efectivos = 8000` (aprox.). Al terminar todas las
   mediciones: `.\ejecutar-sql.ps1 borrar-datos-sinteticos.sql`.
2. En el Linux:
   ```bash
   cd /opt/msc-rbac && git pull
   DURACION=30s bash tests/carga/ejecutar.sh RD-01   # ensayo rápido (unos 3 minutos)
   bash tests/carga/ejecutar.sh RD-01                # medición del informe (unos 16 minutos)
   ```
3. Repetir con `RD-02`, `RD-03` y `RD-04`. Mientras corre, en la Windows 1 se puede observar el uso de CPU de SQL
   Server en el Administrador de tareas (lo pide el informe).
4. Copiar los resúmenes de `tests/carga/resultados/` al informe de la EVA 3.

El resultado se informa como **la carga máxima que cumple cada criterio**: si el escalón de 600 no cumple, se informa
el de 300 o 150 y se analiza el cuello de botella.

## Nota sobre el ambiente

Los servidores del curso (Linux 2 vCPU/2 GB y dos Windows 2 vCPU/8 GB) son más chicos que los de producción. Por eso el
informe pide comparar la carga máxima medida con la de producción cuando MSC confirme sus servidores, en vez de
concluir solo con este ambiente.
