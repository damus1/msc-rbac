# Informe de ejecución de pruebas

Qué pruebas tiene el sistema, cómo se ejecutan, dónde queda la evidencia de cada ejecución y el último resultado
registrado. Los casos (CP-xx) y su criterio de aprobación están en el plan de pruebas del informe de la EVA 2 y en
[`PRUEBAS-HITO1.md`](PRUEBAS-HITO1.md).

## Dónde queda la evidencia

| Prueba | Cómo se ejecuta | Evidencia de cada ejecución |
|---|---|---|
| API (xUnit): reglas de la política, autorización por rol en todos los endpoints, caché y marca de versión | Automática en cada pull request y en cada cambio a main (job **Compilar y probar** del CI). En local: `dotnet test MscRbac.slnx` | Resumen del job en GitHub Actions (tabla por proyecto y por clase, y lista de las fallidas) y artefacto **informe-pruebas-api** con el informe y los `.trx`. Lo arma `scripts/resumen-pruebas.py` |
| Portal de punta a punta (Playwright, Edge 1366 × 768): 28 casos de Hito 1, Hito 2, bitácora, perfiles y departamentos, y recertificación | Con la API simulada: `scripts\probar-web.cmd` (corren los 28). Contra los servidores: `scripts\probar-web.cmd https://lcs-v2.alumnos.itlopez.com` (corren los del Hito 1; los que cambian datos conocidos se saltan y el informe dice por qué) | Informe HTML en `web/informe-pruebas/index.html`, con cada paso y la captura de los que fallan |
| Carga (k6, T-25): RD-01 a RD-04 | En el servidor Linux, según [`tests/carga/LEEME.md`](../../tests/carga/LEEME.md) | Resumen JSON de k6 por escenario en el servidor (carpeta de resultados de `tests/carga`) |
| Permisos del usuario de la API en SQL Server (RI-06, CP-38) | En la Windows 1, desde `C:\msc-rbac\codigo\tests\carga`: `.\ejecutar-sql.ps1 ..\..\database\pruebas\permisos_usuario_app.sql` | Tabla con cada permiso (esperado, obtenido, OK o FALLA) y el mensaje final `OK: msc_rbac_app tiene solo los permisos que la API necesita.` |

## Último resultado registrado

### Carga (T-25), 11-12-2026, 600 usuarios simultáneos

| Escenario | P95 | Meta | Errores | Resultado |
|---|---|---|---|---|
| RD-01 caché caliente | 1,5 ms | < 20 ms | 0 % | Aprobado |
| RD-02 sin caché | 2,0 ms | < 100 ms | 0 % | Aprobado |
| RD-03 Redis detenido (modo degradado) | 1,9 ms | < 100 ms | 0 % | Aprobado |
| RD-04 con un cambio de permisos por segundo | 1,5 ms | < 24 ms y 0 desfases SQL/Redis | 0 % | Aprobado |

Los datos sintéticos de la prueba se borraron después con `database/pruebas/borrar-datos-sinteticos.sql`
(0 filas restantes).

### Despliegue con el usuario de mínimo privilegio, 17-12-2026

| Verificación | Resultado |
|---|---|
| `/health` de api1 y api2 | `sql OK` y `redis OK` en las dos |
| Paso 3 del despliegue en la Windows 1 | `Usuario msc_rbac_app: lee=1 escribe=1 dueño de la base=0` |
| Configuración de IIS en la Windows 2 | La cadena de conexión usa solo `msc_rbac_app`; no aparece `sa` |
| Escritura real con `msc_rbac_app` | 16 bajas manuales de cuentas de prueba por la API, todas con respuesta 204 |

### API y portal

Pruebas de punta a punta con la API simulada, 19-12-2026: **28 de 28 aprobadas** (Hito 1: 11, Hito 2: 8, bitácora: 3,
perfiles y departamentos: 5, recertificación: 1). Los casos del plan de pruebas y su estado contra los servidores están
en [`PRUEBAS-HITO1.md`](PRUEBAS-HITO1.md).

El resultado de las pruebas de la API de cada versión es el del CI de su pull request: abrir **Actions → CI → la
ejecución → Compilar y probar** y ver el resumen, o descargar el artefacto **informe-pruebas-api**.
