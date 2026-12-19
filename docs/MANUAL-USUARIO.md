# Manual de usuario · Portal de Accesos MSC Chile

El Portal de Accesos reemplaza la asignación de permisos "uno por uno, aplicación por aplicación" del sistema
Security.NET. Ahora los permisos se entregan en **perfiles**: paquetes con todo lo que necesita un cargo en las
distintas aplicaciones de la empresa.

- **Dirección:** https://lcs-v2.alumnos.itlopez.com (ambiente de evaluación)
- **Quiénes lo usan:**
  - **Colaborador:** cualquier persona de MSC. Ve sus propios permisos y cambia su contraseña.
  - **Administrador TI:** aprueba accesos, asigna y mantiene perfiles y departamentos, maneja excepciones, da de baja,
    recertifica accesos y consulta la bitácora.

| Si usted es… | Lea |
|---|---|
| Colaborador | Secciones 1, 2 y 8 |
| Administrador TI | Todo el manual |

---

## 1. Ingresar al portal

![Pantalla de ingreso](manual/01-ingreso.png)

1. Escriba su **usuario** de la empresa (el mismo del correo, sin `@msc.com`) y su **contraseña** del portal.
2. Presione **Ingresar**.

Desde esta pantalla también puede:

| Enlace | Para qué |
|---|---|
| **Olvidé mi contraseña** | Recibir un correo con un enlace para crear una contraseña nueva. También desbloquea la cuenta. |
| **¿Primera vez? Solicitar acceso** | Pedir una cuenta si nunca ha usado el portal (sección 2). |
| **Tengo un enlace para crear mi contraseña** | Escribir a mano el código del correo, si el enlace no abre. |
| **Mi enlace venció: pedir otro** | Recibir un enlace nuevo de activación (el anterior deja de servir). |

> **Seguridad:** después de **5 intentos fallidos** la cuenta queda bloqueada **15 minutos**. Si olvidó la contraseña,
> use "Olvidé mi contraseña" en vez de seguir probando. Por seguridad, el mensaje es siempre el mismo
> ("Usuario o contraseña incorrectos"), sin indicar cuál de los dos está mal.

La sesión se cierra sola después de **15 minutos sin uso**, y dura como máximo **8 horas** (un turno) aunque se siga
usando. Al terminar, presione **Cerrar sesión**, sobre todo en equipos compartidos.

## 2. Primera vez: pedir acceso y crear la contraseña

![Solicitar acceso](manual/02-solicitar-acceso.png)

1. En la pantalla de ingreso, presione **¿Primera vez? Solicitar acceso**.
2. Escriba su usuario del directorio de la empresa y presione **Enviar solicitud**. Solo pueden pedir acceso las
   personas que existen en el directorio (Active Directory).
3. Un **Administrador TI** revisa la solicitud y la aprueba con un perfil inicial.
4. Le llega un **correo con un enlace**. Ábralo: el enlace sirve **una sola vez** y **vence en 15 minutos**.
5. Cree su contraseña y presione **Crear contraseña**.

![Crear la contraseña](manual/04-activar-cuenta.png)

**Reglas de la contraseña:**
- Al menos **12 caracteres**.
- No puede contener su nombre de usuario.
- No puede ser solo números.

Le recomendamos una frase corta, como `Muelle.Norte.2026`.

Desde ese momento entra con su usuario y contraseña, sin volver a pasar por TI.

---

## 3. Aprobar solicitudes de acceso (Administrador TI)

![Solicitudes de acceso](manual/03-solicitudes.png)

1. Menú **Solicitudes de acceso**.
2. Para cada persona, elija su **perfil inicial** según su cargo.
3. Presione **Aprobar**. La persona recibe el correo para crear su contraseña.

Use **Rechazar** si la solicitud no corresponde.

> **Regla de separación de funciones:** nadie puede aprobar una solicitud que creó él mismo. La debe aprobar otro
> administrador.

## 4. Colaboradores: ver, asignar perfiles y dar de baja (Administrador TI)

![Colaboradores](manual/05-colaboradores.png)

1. Menú **Colaboradores**. Busque por usuario, nombre o departamento y presione **Ver**.
2. Verá:
   - **Perfiles asignados**, con su versión. **Quitar** retira un perfil.
   - **Asignar perfil**: elija uno y presione **Asignar**. Los permisos rigen de inmediato en todas las aplicaciones.
   - **Permisos efectivos**: lo que la persona puede hacer en cada aplicación, con su **origen**.
     - **PERFIL:** viene de un perfil asignado.
     - **EXCEPCION:** viene de una excepción temporal, con su vencimiento.
     - **MIGRADO:** venía del sistema anterior.

**Cómo se da de baja a alguien que deja la empresa.** El flujo lo inicia **Recursos Humanos**:

- **Lo normal:** RR. HH. avisa a TI antes de la salida y TI desactiva a la persona en el directorio de la empresa
  (Active Directory). El portal recibe ese aviso y quita **todos** sus accesos solo, sin que nadie entre al portal.
- **Si el aviso no llegó a tiempo**, TI la da de baja a mano desde esta pantalla. Quita todos los permisos **al
  instante**, sin esperar al directorio:
  1. Presione **Dar de baja a …**.
  2. Escriba el **motivo**.
  3. Presione **Confirmar baja**.

En los dos casos, la persona ya no podrá ingresar al portal ni a las aplicaciones.

> **Si otro administrador cambió a la misma persona** mientras usted la tenía abierta, aparece el aviso "Otro
> administrador modificó este registro" y **no se guarda nada**. Presione **Recargar datos**, revise lo que cambió y
> vuelva a hacer su cambio.

## 5. Comparar y clonar (Administrador TI)

Sirve cuando alguien asume el cargo de otra persona y debe tener sus mismos accesos.

![Comparar y clonar](manual/06-comparar.png)

1. Menú **Comparar y clonar**.
2. Elija la **Referencia** (la persona cuyos accesos se copian) y el **Destino**. Presione **Comparar**.
3. Las filas **destacadas** son las diferencias entre ambos.
4. En **Perfiles que se copian** quedan marcados todos los perfiles de la referencia. Desmarque los que no corresponden;
   si el destino ya tiene alguno, se indica al lado.
5. Escriba el **motivo** y el **ticket**, y presione **Clonar perfiles**.

Se copian solo los **perfiles marcados**. **Las excepciones nunca se copian**, porque son personales y temporales.

## 6. Perfiles (Administrador TI)

Un perfil es un paquete de permisos de varias aplicaciones (por ejemplo, "Operador de muelle"). Cada cambio crea una
**versión nueva** y la anterior queda registrada.

![Perfiles](manual/07-perfiles.png)

1. Menú **Perfiles** → **Editar** en el perfil que quiere cambiar.
2. Marque o desmarque los permisos de cada aplicación.
3. Elija **a quién se aplica la versión nueva**:
   - **A todos** los que tienen el perfil.
   - **Solo a algunos**: marque a quiénes. Los demás **siguen en su versión actual**. Sirve, por ejemplo, para probar
     un cambio con una persona antes de aplicarlo a todo el equipo.
4. Escriba el **motivo** y presione **Guardar versión nueva**.

**Crear un perfil:** presione **Nuevo perfil**, escriba el **nombre**, elija el **departamento**, marque al menos un
**permiso**, escriba el **motivo** y presione **Crear perfil**. Queda en la versión 1 y ya se puede asignar. El nombre no
se puede repetir dentro del mismo departamento.

**Desactivar un perfil:** abra el perfil y, en **Desactivar el perfil**, escriba el motivo y presione **Desactivar
perfil**. Solo se puede si **nadie lo tiene asignado**: si alguien lo tiene, la pantalla lo indica y hay que quitárselo
o asignarle otro perfil primero. Un perfil desactivado no se borra (su historia se conserva), no se puede asignar y se
puede volver a **activar**.

## 7. Excepciones (Administrador TI)

Una excepción da un permiso **extra** (concesión) o **quita** uno del perfil (retiro) a una persona, **por un tiempo
limitado**. Por ejemplo, para cubrir las vacaciones de un compañero.

![Excepciones](manual/08-excepciones.png)

**Pedir una excepción:**
1. Menú **Excepciones**.
2. Elija el **colaborador**, el **tipo** (concesión o retiro) y el **permiso**.
3. Elija el **plazo**: 7, 30, 90 o 180 días, o **Personalizado** para elegir la fecha en el calendario. El máximo es
   **180 días**.
4. Escriba el **ticket** y el **motivo**.
5. Adjunte el **respaldo** de la autorización:
   - Formatos: correo de Outlook (`.msg`), PDF, Word o imagen (JPG, PNG).
   - Hasta **5 archivos** de **5 MB** cada uno, y puede mezclar formatos.
6. Presione **Enviar para aprobación**.

**Aprobar o rechazar:** en la lista **Solicitudes de excepción** aparecen las pendientes. **Otro administrador**
distinto del que la pidió presiona **Aprobar**, o **Rechazar…** indicando el motivo. Usted ve "Pedida por usted" en
las suyas y no puede aprobarlas.

Al aprobarse, el permiso rige de inmediato y **se quita solo** en la fecha de término.

## 7b. Departamentos (Administrador TI)

Los departamentos organizan los perfiles.

1. Menú **Departamentos**.
2. **Crear:** escriba el nombre y presione **Crear departamento**. No se puede repetir un nombre.
3. **Cambiar nombre:** presione **Cambiar nombre**, escriba el nuevo y presione **Guardar nombre**.
4. **Desactivar:** presione **Desactivar**, escriba el motivo y presione **Confirmar**. Solo se puede si el departamento
   **no tiene perfiles vigentes**; si los tiene, la pantalla lo indica. Un departamento desactivado no se borra y se
   puede volver a **activar**.

## 7c. Recertificación de accesos (Administrador TI)

Cada cierto tiempo se revisa si los accesos de un departamento siguen correspondiendo.

1. Menú **Recertificación**.
2. Elija el **departamento a revisar** y presione **Abrir campaña**. La campaña toma los accesos vigentes de las personas
   activas de ese departamento: sus perfiles, sus excepciones vigentes y los permisos migrados del sistema anterior.
   Un departamento tiene una sola campaña abierta a la vez.
3. Para cada acceso:
   - **Confirmar** si sigue correspondiendo.
   - **Revocar** si ya no corresponde: escriba el motivo y presione **Confirmar revocación**. El acceso se quita
     **al instante**.

   Cada decisión es definitiva y queda en la bitácora.
4. Cuando todos los accesos están revisados, presione **Cerrar campaña**. La campaña cerrada queda de **solo lectura**,
   como evidencia de quién decidió qué y por qué.

## 7d. Bitácora de auditoría (Administrador TI)

Registro de cada cambio de accesos: quién lo hizo, cuándo, a quién y por qué. **Nadie puede modificarlo ni borrarlo.**

1. Menú **Bitácora**. Los eventos aparecen del más nuevo al más antiguo, 25 por página.
2. Filtre por **colaborador**, **tipo de evento**, **fechas** (desde y hasta) o **ticket**, y presione **Buscar**.
   **Limpiar filtros** vuelve a mostrar todo.
3. **Ver detalle** muestra los datos del evento y sus **adjuntos**, que se pueden descargar.

También quedan los eventos de seguridad: cada ingreso fallido (nunca la contraseña) y cada intento de hacer algo que
el rol no permite.

## 8. Mis permisos y cambio de contraseña (todos)

![Mis permisos](manual/09-mis-permisos.png)

- **Mis permisos** muestra, **solo para consulta**, los permisos que tiene en cada aplicación, de dónde vienen y cuándo
  vencen. Si necesita un cambio, pídalo a TI con un ticket.
- **Cambiar contraseña:**
  1. Escriba la actual y la nueva dos veces.
  2. Presione **Cambiar contraseña**.

  Las sesiones abiertas en otros equipos se cierran por seguridad.

---

## 8b. Consulta de permisos para las aplicaciones (aplicaciones satélite)

Para los equipos que operan las 37 aplicaciones de MSC (HU05). La aplicación no entra al portal: se identifica con su
código y la clave que entrega TI (la clave se guarda como secreto de la aplicación, nunca en el código).

1. Llamar a `GET /api/aplicaciones/permisos/{usuario}?sistema={codigo}` con los encabezados `X-Aplicacion: {codigo}` y
   `X-Clave-Aplicacion: {clave}`.
2. Leer la lista `permisos` (`dcSistema`, `sistema`, `dcPerfil`, `perfil`, `origen`). Lista vacía = sin acceso.
3. Habilitar solo las opciones de los perfiles recibidos.

| `X-Cache` | Qué significa |
|---|---|
| `HIT` | Salió de la memoria rápida (Redis). Es lo normal. |
| `MISS` | Primera consulta o permisos recién cambiados: se leyó la base y se guardó en memoria. |
| `DEGRADADO` | Redis no responde; se respondió igual desde la base de datos. |

Cuando TI cambia los permisos en el portal, la siguiente consulta ya trae el cambio.

| Respuesta | Qué hacer |
|---|---|
| `401` ERR-09 | Revisar código y clave de la aplicación; si TI acaba de cambiar la clave, esperar 1 minuto. |
| `400` ERR-03 | `sistema` debe ser un número. |

## 9. Cuando algo falla

### 9.1 Qué ve cada rol cuando algo falla

Cada pantalla muestra su propio recuadro rojo cuando no puede cargar su información: dice **qué** no se pudo cargar
(por ejemplo, "No se pudo cargar sus permisos"), **por qué**, **qué hacer** y, cuando lo hay, el **código para TI**.
La pantalla nunca queda en "Cargando…" ni muestra una lista vacía como si no hubiera datos.

| Qué pasó | Colaborador | Administrador TI | Botón en el recuadro |
|---|---|---|---|
| No hay conexión con el servidor | En **Mis permisos**: "No se pudo cargar sus permisos. No hay conexión con el servidor." | En la pantalla que estaba usando (Solicitudes, Colaboradores, Perfiles, Comparar y clonar, Excepciones), con el mismo texto | **Reintentar** |
| Su sesión terminó (venció o la cuenta fue dada de baja) | Vuelve a la pantalla de ingreso con el aviso "Su sesión terminó. Ingrese nuevamente para continuar." | Igual que el Colaborador; lo que no alcanzó a guardar debe repetirlo | **Ingresar de nuevo** |
| La cuenta no tiene el permiso | No ve las pantallas de administración en el menú | Si su rol cambió mientras trabajaba: "Su cuenta no tiene permiso para ver esta información." | Ninguno: pida el acceso a TI con un ticket |
| Lo que abrió ya no existe | — | Al abrir la ficha de un colaborador o un perfil que otro administrador cambió: "Lo que busca ya no existe o fue cambiado por otra persona." | **Reintentar** o volver a la lista |
| El servidor tuvo un problema | "El servidor tuvo un problema al responder." y el código para TI | Lo mismo, en la pantalla que falló | **Reintentar**; si se repite, avise a TI con la hora y el código |

- Si falla una acción (aprobar, guardar, dar de baja), la pantalla no se borra: el mensaje aparece arriba con su código
  ERR-xx, y la tabla de la sección 9.2 dice qué hacer.
- Si falla el servidor de caché (Redis), el portal y las aplicaciones siguen respondiendo con los permisos de la base de
  datos; nadie ve un error, solo una respuesta algo más lenta.

### 9.2 Catálogo de mensajes de error

| Código | Qué significa | Qué hacer |
|---|---|---|
| ERR-01 | El usuario no existe o no está activo en el directorio de la empresa | Verifique el usuario o consulte a RR. HH. |
| ERR-02 | El colaborador está desactivado, o ya tiene cuenta o solicitud pendiente | Revise el estado del colaborador |
| ERR-03 | Faltan campos obligatorios (motivo, ticket…) | Complete los campos marcados |
| ERR-04 | Intenta aprobar algo que pidió usted | Pida a otro administrador que lo apruebe |
| ERR-05 | Otro administrador modificó el registro | Presione **Recargar datos** y repita el cambio |
| ERR-06 | El perfil o permiso no está vigente, o la persona ya lo tiene | Elija otro perfil |
| ERR-07 | Eligió la misma persona como referencia y destino | Elija dos personas distintas |
| ERR-09 | Su rol no permite esa acción | Solo los Administradores TI pueden hacerla |
| ERR-10 | Archivo de más de 5 MB o de un formato no permitido | Use .msg, PDF, Word o imagen de hasta 5 MB |
| ERR-11 | La fecha de término no está dentro de los próximos 180 días | Elija un plazo menor |
| ERR-12 | El servicio no respondió | Intente nuevamente en unos minutos |
| ERR-13 | Usuario o contraseña incorrectos | Revise ambos; tras 5 intentos la cuenta se bloquea |
| ERR-14 | Cuenta bloqueada por intentos fallidos | Espere 15 minutos o use "Olvidé mi contraseña" |
| ERR-15 | El enlace del correo ya se usó o venció | Pida uno nuevo |
| ERR-16 | La contraseña no cumple la política | Al menos 12 caracteres, sin su usuario, no solo números |

## 10. Cuentas de prueba (ambiente de evaluación)

| Usuario | Rol | Para probar |
|---|---|---|
| `rsalas`, `ctorres` | Administrador TI | Aprobar solicitudes y excepciones (son dos, para probar la separación de funciones) |
| `lrojas`, `mgarcia`, `jperez` | Colaborador | Mis permisos, cambio de contraseña |
| `nuevo01` | Sin cuenta, existe en el directorio | Solicitar acceso por primera vez |
| `noexiste` | No existe en el directorio | ERR-01 |

La contraseña de las cuentas de prueba la entrega el equipo por un canal aparte.
