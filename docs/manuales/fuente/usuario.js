// Manual de usuario: personalidad visual y orientada a tareas (acento azul tecnológico, portada clara, fichas por rol).
const L = require('./lib.js');
const { d, C, ANCHO, SIN_BORDES, p, nota, vineta, h1, h2, h3, rotulo, tabla, espacio, aviso, figura, capturaPendiente, paso, ficha, franja, etiquetaProc, ANCHO_NUM, chip, codigo } = L;
const { Paragraph, TextRun, Table, TableRow, WidthType, TableLayoutType, HeightRule } = d;
const IMG = __dirname + '/img/r/';
const IND = L.ANCHO_NUM;

const ERR = {
  'ERR-01': ['El usuario no existe o no está activo en el directorio de la empresa', 'Verifique el usuario o consulte a RR. HH.'],
  'ERR-02': ['El colaborador está desactivado, o ya tiene cuenta o solicitud pendiente', 'Revise el estado del colaborador'],
  'ERR-03': ['Faltan campos obligatorios (motivo, ticket…)', 'Complete los campos marcados'],
  'ERR-04': ['Intenta aprobar algo que pidió usted', 'Pida a otro administrador que lo apruebe'],
  'ERR-05': ['Otro administrador modificó el registro', 'Presione **Recargar datos** y repita el cambio'],
  'ERR-06': ['El perfil o permiso no está vigente, o la persona ya lo tiene', 'Elija otro perfil'],
  'ERR-07': ['Eligió la misma persona como referencia y destino', 'Elija dos personas distintas'],
  'ERR-09': ['Su rol no permite esa acción', 'Solo los Administradores TI pueden hacerla'],
  'ERR-10': ['Archivo de más de 5 MB o de un formato no permitido', 'Use .msg, PDF, Word o imagen de hasta 5 MB'],
  'ERR-11': ['La fecha de término no está dentro de los próximos 180 días', 'Elija un plazo menor'],
  'ERR-12': ['El servicio no respondió', 'Intente nuevamente en unos minutos'],
  'ERR-13': ['Usuario o contraseña incorrectos', 'Revise ambos; tras 5 intentos la cuenta se bloquea'],
  'ERR-14': ['Cuenta bloqueada por intentos fallidos', 'Espere 15 minutos o use "Olvidé mi contraseña"'],
  'ERR-15': ['El enlace del correo ya se usó o venció', 'Pida uno nuevo'],
  'ERR-16': ['La contraseña no cumple la política', 'Al menos 12 caracteres, sin su usuario, no solo números'],
};

function portada() {
  const ind = { left: 1247, right: 1134 };
  const banda = new Table({
    width: { size: 11906, type: WidthType.DXA }, columnWidths: [11906], layout: TableLayoutType.FIXED, borders: SIN_BORDES,
    rows: [new TableRow({ height: { value: 420, rule: HeightRule.EXACT }, children: [L.celda(new Paragraph({ children: [] }), { w: 11906, fill: C.blue })] })],
  });
  const rol = (nombre, que, cap) => L.celda([
    new Paragraph({ children: [new TextRun({ text: nombre, bold: true, size: 24, color: C.navy })], spacing: { after: 80 } }),
    new Paragraph({ children: L.runs(que, { size: 19 }), spacing: { after: 140, line: 280 } }),
    new Paragraph({ children: [new TextRun({ text: cap, bold: true, size: 17, color: C.blue })], spacing: { after: 0 } }),
  ], { w: 4686, fill: C.celeste, margins: { top: 260, bottom: 260, left: 280, right: 240 },
    borders: { top: { style: d.BorderStyle.SINGLE, size: 18, color: C.blue }, bottom: L.NADA, left: L.NADA, right: L.NADA } });
  return [
    banda,
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'GUÍA DE USO   ·   MANUAL DE USUARIO', bold: true, size: 16, color: C.blue, characterSpacing: 60 })], spacing: { before: 1900, after: 500 } }),
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'Manual de usuario', bold: true, size: 64, color: C.navy })], spacing: { after: 160 } }),
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'Portal de Accesos MSC Chile', size: 30, color: C.blue })], spacing: { after: 60 } }),
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'Cómo usar el portal paso a paso, según su rol', size: 20, color: C.mut })], spacing: { after: 700 } }),
    new Table({
      width: { size: 9525, type: WidthType.DXA }, columnWidths: [4686, 153, 4686], layout: TableLayoutType.FIXED, indent: { size: 1247, type: WidthType.DXA }, borders: SIN_BORDES,
      rows: [new TableRow({ children: [
        rol('Colaborador', 'Ingresar, crear su contraseña, consultar sus permisos y cambiar su contraseña.', 'CAPÍTULO 2  →'),
        L.celda(new Paragraph({ children: [] }), { w: 153 }),
        rol('Administrador TI', 'Aprobar accesos, mantener perfiles y departamentos, manejar excepciones, dar de baja, recertificar y revisar la bitácora.', 'CAPÍTULOS 2 Y 3  →'),
      ] })],
    }),
    new Paragraph({ children: [], spacing: { after: 900 } }),
    L.metadatos(1247),
  ];
}

function cuerpo() {
  const out = [];
  const add = (...x) => x.forEach((e) => (Array.isArray(e) ? out.push(...e) : out.push(e)));
  const rolChip = (r) => [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: r.map((x, i) => [i ? new TextRun({ text: '  ' }) : null, chip(x, x === 'Administrador TI' ? C.navy : C.blue)]).flat().filter(Boolean), spacing: { after: 0 } })];
  function proc(num, titulo, { rol, objetivo, requisitos }) {
    add(etiquetaProc('Procedimiento ' + num));
    add(h2(num, titulo, { before: 0 }));
    add(p(objetivo, { run: { size: 21, color: C.mut }, after: 160, keepNext: true }));
    add(franja([['Rol autorizado', rolChip(rol)], ['Requisitos previos', requisitos || 'Ninguno']]));
    add(rotulo('Pasos', C.navy, { before: 60 }));
  }
  const fig = (img, leyenda, o = {}) => add(figura(IMG + img + '.png', leyenda, { indent: IND, maxPx: o.px || 570 }));
  const resultado = (lineas) => add(aviso('resultado', lineas, 'Resultado esperado · mensaje en pantalla'));
  const errores = (cods) => {
    add(rotulo('Errores frecuentes', C.rojo));
    add(tabla(['Código', 'Qué significa', 'Qué hacer'], cods.map((c) => [c, ERR[c][0], ERR[c][1]]), [1100, 4300, ANCHO - 5400],
      { colMono: 0, size: 17, lineaTop: C.rojo, cabFill: C.rojoTinte, junta: true }));
    add(espacio(200));
  };
  const alternativas = (filas) => {
    add(rotulo('Acciones alternativas', C.mut));
    add(tabla(['', 'En pantalla', 'Para qué'], filas, [500, 3300, ANCHO - 3800], { colFuerte: 0, size: 17, lineaTop: C.linea, cabFill: C.gris, junta: true }));
    add(espacio());
  };

  // 1 ─────────────────────────────────────────────
  add(h1('1', 'Introducción', { intro: 'Qué es el portal, quién lo usa y cómo leer este manual.' }));
  add(h2('1.1', 'Qué es el Portal de Accesos', { before: 0 }));
  add(p('El Portal de Accesos reemplaza la asignación de permisos "uno por uno, aplicación por aplicación" del sistema Security.NET. Ahora los permisos se entregan en **perfiles**: paquetes con todo lo que necesita un cargo en las distintas aplicaciones de la empresa.'));
  add(ficha([['Dirección', 'https://lcs-v2.alumnos.itlopez.com'], ['Ambiente', 'Ambiente de evaluación']], { color: C.blue }));
  add(h2('1.2', 'Roles y qué leer'));
  add(tabla(['Rol', 'Qué puede hacer', 'Lea'], [
    ['Colaborador', 'Cualquier persona de MSC. Ve sus propios permisos y cambia su contraseña.', 'Capítulo 2'],
    ['Administrador TI', 'Aprueba accesos, asigna y mantiene perfiles y departamentos, maneja excepciones, da de baja, recertifica accesos y consulta la bitácora.', 'Capítulos 2 y 3'],
    ['Aplicación satélite', 'Equipo que opera una de las 37 aplicaciones de MSC. Su aplicación consulta los permisos de cada persona; no entra al portal.', 'Capítulo 4'],
  ], [2200, ANCHO - 2200 - 1800, 1800], { colFuerte: 0 }));
  add(espacio());
  add(h2('1.3', 'Cómo leer este manual'));
  add(p('Cada tarea es un **procedimiento** con la misma estructura: rol autorizado, objetivo, requisitos previos, pasos numerados con sus capturas, resultado esperado y errores frecuentes.'));
  add(vineta('Los **números** sobre las capturas corresponden a los pasos del procedimiento.'));
  add(vineta('Las **letras** marcan acciones alternativas, explicadas en una tabla aparte.'));
  add(vineta('Los nombres de botones, menús y campos aparecen en **negrita**, tal como se ven en la pantalla.'));
  add(espacio(80));
  add(tabla(['Recuadro', 'Para qué se usa'], [
    ['Resultado esperado', 'El mensaje que confirma que la acción se hizo.'],
    ['Atención', 'Reglas que conviene conocer antes de actuar.'],
    ['Información', 'Aclaraciones complementarias.'],
    ['Errores frecuentes', 'Mensajes de error que pueden aparecer en esa tarea y qué hacer.'],
  ], [2600, ANCHO - 2600], { colFuerte: 0 }));

  // 2 ─────────────────────────────────────────────
  add(h1('2', 'Procedimientos para todos', { intro: 'Tareas que hace cualquier persona de MSC: Colaboradores y Administradores TI.' }));
  add(rotulo('En este capítulo aprenderá a', C.blue, { before: 0 }));
  ['Ingresar al portal y cerrar la sesión', 'Pedir acceso por primera vez y crear su contraseña', 'Recuperar el acceso o pedir un enlace nuevo', 'Consultar sus permisos y cambiar su contraseña'].forEach((t) => add(vineta(t)));

  proc('2.1', 'Ingresar al portal', { rol: ['Colaborador', 'Administrador TI'], objetivo: 'Entrar al portal con su usuario y contraseña.', requisitos: 'Tener una cuenta activa. Si es la primera vez, vea el procedimiento 2.2.' });
  add(paso(1, 'Escriba su **usuario** de la empresa (el mismo del correo, sin `@msc.com`).'));
  add(paso(2, 'Escriba su **contraseña** del portal.'));
  add(paso(3, 'Presione **Ingresar**.', { keepNext: true }));
  fig('u-ingreso', 'Pantalla de ingreso.', { px: 330 });
  alternativas([
    ['A', '**Olvidé mi contraseña**', 'Recibir un correo con un enlace para crear una contraseña nueva. También desbloquea la cuenta (procedimiento 2.3).'],
    ['B', '**¿Primera vez? Solicitar acceso**', 'Pedir una cuenta si nunca ha usado el portal (procedimiento 2.2).'],
    ['C', '**Tengo un enlace para crear mi contraseña**', 'Escribir a mano el código del correo, si el enlace no abre.'],
    ['D', '**Mi enlace venció: pedir otro**', 'Recibir un enlace nuevo de activación; el anterior deja de servir (procedimiento 2.4).'],
  ]);
  add(aviso('resultado', 'Se abre el portal con el menú de su rol: el Colaborador ve **Mis permisos**; el Administrador TI ve además **Solicitudes de acceso**, **Colaboradores**, **Comparar y clonar**, **Perfiles**, **Departamentos**, **Excepciones**, **Recertificación** y **Bitácora**.'));
  add(aviso('atencion', ['Después de **5 intentos fallidos** la cuenta queda bloqueada **15 minutos**. Si olvidó la contraseña, use **Olvidé mi contraseña** en vez de seguir probando.',
    'Por seguridad, el mensaje es siempre el mismo ("Usuario o contraseña incorrectos"), sin indicar cuál de los dos está mal.'], 'Seguridad'));
  add(aviso('info', 'La sesión se cierra sola después de **15 minutos sin uso** y dura como máximo **8 horas** (un turno), aunque se siga usando. Al terminar, presione **Cerrar sesión** (abajo en el menú), sobre todo en equipos compartidos.', 'Cerrar sesión'));
  errores(['ERR-13', 'ERR-14', 'ERR-12']);

  proc('2.2', 'Pedir acceso por primera vez y crear la contraseña', { rol: ['Colaborador'], objetivo: 'Obtener una cuenta del portal. Después entra con su usuario y contraseña, sin volver a pasar por TI.', requisitos: 'Existir en el directorio de la empresa (Active Directory). Un Administrador TI debe aprobar la solicitud.' });
  add(paso(1, 'En la pantalla de ingreso, presione **¿Primera vez? Solicitar acceso** (letra B de la figura 1).'));
  add(paso(2, 'Escriba su usuario del directorio de la empresa (el mismo con que inicia sesión en su computador) y presione **Enviar solicitud**.'));
  add(paso(3, 'Aparece la confirmación de que la solicitud se envió.', { keepNext: true }));
  fig('u-solicitud-enviada', 'Solicitud de acceso enviada.', { px: 310 });
  add(paso(4, 'Un **Administrador TI** revisa la solicitud y la aprueba con un perfil inicial (procedimiento 3.1).'));
  add(paso(5, 'Le llega un **correo con un enlace**. Ábralo: el enlace sirve **una sola vez** y **vence en 15 minutos**.', { keepNext: true }));
  add(codigo('CORREO · De: portal-accesos@msc.example · Asunto: Active su cuenta del portal de accesos', [
    'Hola Nuevo Ingreso:',
    '',
    'Su solicitud de acceso al Portal de Accesos de MSC Chile fue aprobada.',
    'Para activar su cuenta (nuevo01), abra este enlace y cree su contraseña:',
    '',
    'https://lcs-v2.alumnos.itlopez.com/#activar=<código del enlace>',
    '',
    'El enlace sirve una sola vez y vence en 15 minutos. Si venció, pida uno nuevo en el portal',
    'con "Mi enlace venció: pedir otro".',
    '',
    'Si usted no pidió acceso, ignore este correo.',
  ]));
  add(nota('Texto exacto que envía el portal. El código del enlace es distinto en cada correo. En el ambiente de evaluación los correos llegan al buzón de prueba (sección A).'));
  add(paso(6, 'Escriba su contraseña nueva dos veces.'));
  add(paso(7, 'Presione **Crear contraseña**.', { keepNext: true }));
  fig('u-crear-contrasena', 'Crear la contraseña. A: código del enlace, si lo escribe a mano.', { px: 330 });
  add(aviso('info', [vineta('Al menos **12 caracteres**.'), vineta('No puede contener su nombre de usuario.'), vineta('No puede ser solo números.'),
    'Le recomendamos una frase corta, como `Muelle.Norte.2026`.'], 'Reglas de la contraseña'));
  resultado(['"Solicitud enviada. Recibirá un correo cuando TI la apruebe." (paso 3)', '"Su cuenta está activa. Ya puede ingresar al portal." (paso 7)']);
  errores(['ERR-01', 'ERR-02', 'ERR-15', 'ERR-16']);

  proc('2.3', 'Recuperar el acceso si olvidó la contraseña', { rol: ['Colaborador', 'Administrador TI'], objetivo: 'Crear una contraseña nueva. Si la cuenta estaba bloqueada por intentos fallidos, también queda desbloqueada.', requisitos: 'Tener una cuenta del portal.' });
  add(paso(1, 'En la pantalla de ingreso, presione **Olvidé mi contraseña** (letra A de la figura 1).'));
  add(paso(2, 'Escriba su **usuario** y presione **Enviar enlace**.', { keepNext: true }));
  fig('u-olvide', 'Olvidé mi contraseña.', { px: 330 });
  add(paso(3, 'Abra el correo y siga el enlace. Sirve **una sola vez** y **vence en 15 minutos**.'));
  add(paso(4, 'Escriba la contraseña nueva dos veces y presione **Crear contraseña**. El **Código del enlace** se completa solo.', { keepNext: true }));
  fig('u-contrasena-nueva', 'Crear una contraseña nueva.', { px: 330 });
  resultado(['"Si el usuario corresponde a una cuenta del portal, recibirá un correo con el enlace en unos minutos. Revise también la carpeta de correo no deseado." (paso 2)', '"Su contraseña fue cambiada. Ya puede ingresar al portal." (paso 4)']);
  add(aviso('info', 'La respuesta del paso 2 es siempre la misma, exista o no el usuario, para no revelar quién tiene cuenta.'));
  errores(['ERR-15', 'ERR-16']);

  proc('2.4', 'Pedir un enlace de activación nuevo', { rol: ['Colaborador'], objetivo: 'Recibir otro enlace para crear la contraseña, si TI ya aprobó su acceso pero el enlace venció o no le llegó.', requisitos: 'Solicitud de acceso aprobada (procedimiento 2.2).' });
  add(paso(1, 'En la pantalla de ingreso, presione **Mi enlace venció: pedir otro** (letra D de la figura 1).'));
  add(paso(2, 'Escriba su **usuario** y presione **Reenviar enlace**. El enlace anterior deja de servir.'));
  add(paso(3, 'Siga los pasos 5 a 7 del procedimiento 2.2.'));
  resultado('"Si el usuario corresponde a una cuenta del portal, recibirá un correo con el enlace en unos minutos. Revise también la carpeta de correo no deseado."');
  errores(['ERR-15']);

  proc('2.5', 'Consultar mis permisos', { rol: ['Colaborador', 'Administrador TI'], objetivo: 'Ver, solo para consulta, los permisos que tiene en cada aplicación, de dónde vienen y cuándo vencen.' });
  add(paso(1, 'Menú **Mis permisos**.'));
  add(paso(2, 'Revise la tabla: **Aplicación**, **Perfil**, **Origen** y **Vence**.', { keepNext: true }));
  fig('u-mis-permisos', 'Mis permisos (vista de un Colaborador).');
  add(tabla(['Origen', 'De dónde viene el permiso'], [
    ['PERFIL', 'De un perfil asignado.'], ['EXCEPCION', 'De una excepción temporal, con su vencimiento.'], ['MIGRADO', 'Venía del sistema anterior.'],
  ], [2000, ANCHO - 2000], { colMono: 0 }));
  add(espacio());
  add(aviso('info', 'Si necesita un cambio, pídalo a TI con un ticket.'));
  errores(['ERR-12']);

  proc('2.6', 'Cambiar su contraseña', { rol: ['Colaborador', 'Administrador TI'], objetivo: 'Reemplazar la contraseña actual por una nueva.', requisitos: 'Haber ingresado al portal (procedimiento 2.1).' });
  add(paso(1, 'En **Mis permisos**, sección **Cambiar contraseña**, escriba la **contraseña actual**.'));
  add(paso(2, 'Escriba la **contraseña nueva** dos veces. Debe cumplir las reglas del procedimiento 2.2.'));
  add(paso(3, 'Presione **Cambiar contraseña**.', { keepNext: true }));
  fig('u-cambiar-contrasena', 'Cambiar contraseña.', { px: 450 });
  resultado('"Su contraseña fue cambiada. Las sesiones abiertas en otros equipos se cerraron."');
  errores(['ERR-03', 'ERR-13', 'ERR-16']);

  // 3 ─────────────────────────────────────────────
  add(h1('3', 'Procedimientos del Administrador TI', { intro: 'Tareas de administración de accesos. Solo las ve y las puede hacer quien tiene el rol Administrador TI.' }));
  add(rotulo('En este capítulo aprenderá a', C.blue, { before: 0 }));
  ['Aprobar o rechazar solicitudes de acceso', 'Asignar o quitar perfiles y dar de baja', 'Comparar y clonar accesos entre dos personas', 'Versionar un perfil', 'Pedir, aprobar o rechazar excepciones temporales'].forEach((t) => add(vineta(t)));
  add(espacio(120));
  add(aviso('atencion', ['Nadie puede aprobar lo que pidió él mismo: una solicitud de acceso o una excepción la aprueba **otro administrador**.',
    'Si otro administrador cambió el mismo registro mientras usted lo tenía abierto, aparece el aviso "Otro administrador modificó este registro" y **no se guarda nada**. Presione **Recargar datos**, revise lo que cambió y vuelva a hacer su cambio.'], 'Reglas que aplican a todo el capítulo'));

  proc('3.1', 'Aprobar o rechazar solicitudes de acceso', { rol: ['Administrador TI'], objetivo: 'Dar una cuenta a quien la pidió, con su perfil inicial según su cargo.', requisitos: 'Una solicitud pendiente, creada por otra persona.' });
  add(paso(1, 'Menú **Solicitudes de acceso**.'));
  add(paso(2, 'Para cada persona, elija su **perfil inicial** según su cargo.'));
  add(paso(3, 'Presione **Aprobar**. La persona recibe el correo para crear su contraseña.', { keepNext: true }));
  fig('u-solicitudes', 'Solicitudes de acceso.');
  alternativas([['A', '**Rechazar**', 'Úselo si la solicitud no corresponde.']]);
  resultado(['"Aprobada. [usuario] recibirá un enlace para crear su contraseña (vence en 15 minutos)."', 'Si rechaza: "Solicitud de [usuario] rechazada."']);
  errores(['ERR-04', 'ERR-05', 'ERR-06']);

  proc('3.2', 'Consultar a un colaborador y asignar o quitar perfiles', { rol: ['Administrador TI'], objetivo: 'Ver los perfiles y permisos efectivos de una persona, y cambiar sus perfiles.' });
  add(paso(1, 'Menú **Colaboradores**.'));
  add(paso(2, 'Busque por usuario, nombre o departamento y presione **Buscar**.'));
  add(paso(3, 'Presione **Ver** en la persona.', { keepNext: true }));
  fig('u-colaboradores-lista', 'Colaboradores: búsqueda y lista.');
  add(paso(4, 'Revise los **Perfiles asignados**, con su versión.'));
  add(paso(5, 'Para asignar un perfil, elíjalo en **Asignar perfil**…'));
  add(paso(6, '…y presione **Asignar**. Los permisos rigen de inmediato en todas las aplicaciones.'));
  add(paso(7, 'Revise los **Permisos efectivos**: lo que la persona puede hacer en cada aplicación, con su origen (PERFIL, EXCEPCION o MIGRADO).', { keepNext: true }));
  fig('u-colaborador-detalle', 'Ficha del colaborador.', { px: 520 });
  alternativas([['A', '**Quitar**', 'Retira ese perfil a la persona.']]);
  resultado(['"Perfil asignado. Los permisos ya están vigentes."', 'Si quita un perfil: "Se quitó [perfil]."']);
  errores(['ERR-02', 'ERR-05', 'ERR-06']);

  proc('3.3', 'Dar de baja a un colaborador', { rol: ['Administrador TI'], objetivo: 'Quitar todos los accesos de una persona que deja la empresa.', requisitos: 'Aviso de Recursos Humanos. El flujo lo inicia RR. HH.' });
  add(tabla(['Lo normal', 'Si el aviso no llegó a tiempo'], [[
    'RR. HH. avisa a TI antes de la salida y TI desactiva a la persona en el directorio de la empresa (Active Directory). El portal recibe ese aviso y quita **todos** sus accesos solo, **sin que nadie entre al portal**.',
    'TI la da de baja **a mano** desde el portal con los pasos siguientes. Quita todos los permisos **al instante**, sin esperar al directorio.',
  ]], [ANCHO / 2, ANCHO / 2], { lineaTop: C.blue }));
  add(espacio(160));
  add(paso(1, 'Abra la ficha de la persona (procedimiento 3.2, pasos 1 a 3).'));
  add(paso(2, 'Al final de la ficha, en **Dar de baja**, presione **Dar de baja a …**.', { keepNext: true }));
  fig('u-baja', 'Sección Dar de baja, al final de la ficha del colaborador.', { px: 520 });
  add(paso(3, 'Escriba el **Motivo de la baja** (obligatorio).'));
  add(paso(4, 'Presione **Confirmar baja**. Con **Cancelar** se vuelve atrás sin cambios.', { keepNext: true }));
  fig('u-confirmar-baja', 'Confirmar la baja, al final de la ficha del colaborador.', { px: 570 });
  resultado(['"[usuario] fue dado de baja."', 'En los dos casos, la persona ya no podrá ingresar al portal ni a las aplicaciones.']);
  errores(['ERR-02', 'ERR-03', 'ERR-05']);

  proc('3.4', 'Comparar y clonar accesos', { rol: ['Administrador TI'], objetivo: 'Dar a una persona los mismos perfiles de otra; por ejemplo, cuando asume su cargo.' });
  add(paso(1, 'Menú **Comparar y clonar**.'));
  add(paso(2, 'Elija la **Referencia** (la persona cuyos accesos se copian) y el **Destino**.'));
  add(paso(3, 'Presione **Comparar**.'));
  add(paso(4, 'Revise las filas **destacadas**: son las diferencias entre ambos.'));
  add(paso(5, 'En **Perfiles que se copian** quedan marcados todos los perfiles de la referencia. Desmarque los que no corresponden; si el destino ya tiene alguno, se indica al lado.'));
  add(paso(6, 'Escriba el **motivo** y el **ticket**.'));
  add(paso(7, 'Presione **Clonar perfiles**.', { keepNext: true }));
  fig('u-comparar', 'Comparar y clonar.');
  add(aviso('info', 'Se copian solo los **perfiles marcados**. **Las excepciones nunca se copian**, porque son personales y temporales.'));
  resultado('"Se copiaron los perfiles de [referencia] a [destino]. Las excepciones no se copian."');
  errores(['ERR-02', 'ERR-03', 'ERR-07']);

  proc('3.5', 'Crear una versión nueva de un perfil', { rol: ['Administrador TI'], objetivo: 'Cambiar los permisos de un perfil. Cada cambio crea una versión nueva y la anterior queda registrada.' });
  add(p('Un perfil es un paquete de permisos de varias aplicaciones (por ejemplo, "Operador de muelle").'));
  add(paso(1, 'Menú **Perfiles**.'));
  add(paso(2, 'Presione **Editar** en el perfil que quiere cambiar.'));
  add(paso(3, 'Marque o desmarque los permisos de cada aplicación.'));
  add(paso(4, 'Elija **a quién se aplica la versión nueva**: **A todos** los que tienen el perfil, o **Solo a algunos**, marcando a quiénes. Los demás **siguen en su versión actual**; sirve, por ejemplo, para probar un cambio con una persona antes de aplicarlo a todo el equipo.'));
  add(paso(5, 'Escriba el **motivo** del cambio.'));
  add(paso(6, 'Presione **Guardar versión nueva**.', { keepNext: true }));
  fig('u-perfiles', 'Perfiles: edición de una versión nueva.', { px: 500 });
  resultado('"Se creó la versión [n] y se aplicó [a todos / a las personas elegidas]."');
  errores(['ERR-03', 'ERR-05', 'ERR-06']);

  proc('3.6', 'Pedir una excepción temporal', { rol: ['Administrador TI'], objetivo: 'Dar un permiso extra (concesión) o quitar uno del perfil (retiro) a una persona, por un tiempo limitado; por ejemplo, para cubrir las vacaciones de un compañero.', requisitos: 'Respaldo de la autorización (por ejemplo, el correo de la jefatura).' });
  add(paso(1, 'Menú **Excepciones**.'));
  add(paso(2, 'Elija el **colaborador**, el **tipo** (concesión o retiro) y el **permiso**.'));
  add(paso(3, 'Elija el **plazo**: 7, 30, 90 o 180 días, o **Personalizado** para elegir la fecha en el calendario. El máximo es **180 días**.'));
  add(paso(4, 'Escriba el **ticket** y el **motivo**.'));
  add(paso(5, 'Adjunte el **respaldo**: correo de Outlook (`.msg`), PDF, Word o imagen (JPG, PNG); hasta **5 archivos** de **5 MB** cada uno, y puede mezclar formatos.'));
  add(paso(6, 'Presione **Enviar para aprobación**.', { keepNext: true }));
  fig('u-excepcion-pedir', 'Pedir una excepción.');
  resultado('"Excepción enviada para aprobación. Otro administrador debe aprobarla antes de que rija."');
  errores(['ERR-03', 'ERR-06', 'ERR-10', 'ERR-11']);

  proc('3.7', 'Aprobar o rechazar una excepción', { rol: ['Administrador TI'], objetivo: 'Revisar una excepción pendiente y decidir si rige.', requisitos: 'Ser un administrador **distinto** del que la pidió.' });
  add(paso(1, 'Menú **Excepciones**. En **Solicitudes de excepción**, deje **Mostrar** en **Pendientes de aprobar**.', { keepNext: true }));
  fig('u-excepcion-lista', 'Solicitudes de excepción, con el filtro Mostrar en Pendientes de aprobar.', { px: 520 });
  add(paso(2, 'Revise el motivo, el ticket y el respaldo adjunto.'));
  add(paso(3, 'Presione **Aprobar**, o **Rechazar…** indicando el motivo.', { keepNext: true }));
  fig('u-aprobar-excepcion', 'La misma excepción vista por un segundo administrador (ctorres): puede aprobarla o rechazarla.', { px: 570 });
  alternativas([['A', '"Pedida por usted: la aprueba otro administrador."', 'Aparece en las excepciones que pidió usted: no puede aprobarlas.']]);
  resultado(['"Excepción aprobada: vigente hasta el [fecha]." El permiso rige de inmediato y **se quita solo** en la fecha de término.', 'Si rechaza: "Excepción rechazada."']);
  errores(['ERR-03', 'ERR-04', 'ERR-05']);

  proc('3.8', 'Crear un perfil', { rol: ['Administrador TI'], objetivo: 'Crear el paquete de permisos de un cargo nuevo. Queda en la versión 1 y ya se puede asignar.', requisitos: 'El departamento del perfil debe estar activo (procedimiento 3.10).' });
  add(paso(1, 'Menú **Perfiles** → **Nuevo perfil**.'));
  add(paso(2, 'Escriba el **nombre** y elija el **departamento**. El nombre no se puede repetir dentro del departamento.'));
  add(paso(3, 'Marque al menos un **permiso** de las aplicaciones.'));
  add(paso(4, 'Escriba el **motivo** y presione **Crear perfil**.'));
  resultado('"Se creó el perfil [nombre] (versión 1). Ya se puede asignar."');
  errores(['ERR-03', 'ERR-06']);

  proc('3.9', 'Desactivar o activar un perfil', { rol: ['Administrador TI'], objetivo: 'Dejar de usar un perfil sin perder su historia. Un perfil nunca se borra.', requisitos: 'Para desactivarlo, que **nadie** lo tenga asignado.' });
  add(paso(1, 'Menú **Perfiles** → **Editar** en el perfil.'));
  add(paso(2, 'En **Desactivar el perfil**, escriba el **motivo** y presione **Desactivar perfil**. Si alguien lo tiene asignado, la pantalla lo indica: quíteselo o asígnele otro perfil primero (procedimiento 3.2).'));
  add(paso(3, 'Para volver a usarlo, presione **Ver** en el perfil desactivado y luego **Activar perfil**.'));
  resultado(['"El perfil [nombre] quedó desactivado: ya no se puede asignar. Su historia se conserva."', '"El perfil [nombre] está vigente otra vez y se puede asignar."']);
  errores(['ERR-03', 'ERR-05', 'ERR-06']);

  proc('3.10', 'Mantener los departamentos', { rol: ['Administrador TI'], objetivo: 'Crear, renombrar, desactivar o activar los departamentos que organizan los perfiles. Un departamento nunca se borra.' });
  add(paso(1, 'Menú **Departamentos**.'));
  add(paso(2, '**Crear:** escriba el nombre y presione **Crear departamento**. No se puede repetir un nombre.'));
  add(paso(3, '**Cambiar nombre:** presione **Cambiar nombre**, escriba el nuevo y presione **Guardar nombre**.'));
  add(paso(4, '**Desactivar:** presione **Desactivar**, escriba el motivo y presione **Confirmar**. Solo se puede si el departamento no tiene perfiles vigentes; si los tiene, la pantalla lo indica.'));
  resultado(['"Se creó el departamento [nombre]."', '"El departamento [nombre] quedó desactivado."']);
  errores(['ERR-03', 'ERR-06']);

  proc('3.11', 'Recertificar los accesos de un departamento', { rol: ['Administrador TI'], objetivo: 'Revisar cada cierto tiempo si los accesos de un departamento siguen correspondiendo, y dejar la evidencia.' });
  add(paso(1, 'Menú **Recertificación**. Elija el **departamento a revisar** y presione **Abrir campaña**. La campaña toma los accesos vigentes de sus personas activas: perfiles, excepciones vigentes y permisos migrados del sistema anterior.'));
  add(paso(2, 'En cada acceso, presione **Confirmar** si sigue correspondiendo.'));
  add(paso(3, 'Si ya no corresponde, presione **Revocar**, escriba el **motivo** y presione **Confirmar revocación**. El acceso se quita **al instante**.'));
  add(paso(4, 'Con todos los accesos revisados, presione **Cerrar campaña**.'));
  add(aviso('info', ['Un departamento tiene **una sola campaña abierta** a la vez.', 'Cada decisión es definitiva y queda en la bitácora. La campaña cerrada es de **solo lectura**: queda como evidencia de quién decidió qué y por qué.']));
  resultado(['"Se abrió la campaña de [departamento] con [n] accesos para revisar."', '"La campaña quedó cerrada como evidencia."']);
  errores(['ERR-03', 'ERR-05', 'ERR-06']);

  proc('3.12', 'Consultar la bitácora', { rol: ['Administrador TI'], objetivo: 'Ver quién cambió qué acceso, cuándo, a quién y por qué. Nadie puede modificar ni borrar la bitácora.' });
  add(paso(1, 'Menú **Bitácora**. Los eventos aparecen del más nuevo al más antiguo, 25 por página.'));
  add(paso(2, 'Filtre por **colaborador**, **tipo de evento**, **fechas** (desde y hasta) o **ticket**, y presione **Buscar**. **Limpiar filtros** vuelve a mostrar todo.'));
  add(paso(3, '**Ver detalle** muestra los datos del evento y sus adjuntos, que se pueden descargar.'));
  add(aviso('info', 'También quedan los eventos de seguridad: cada **ingreso fallido** (nunca la contraseña) y cada **acceso denegado**, es decir, cada intento de hacer algo que el rol no permite.'));
  errores(['ERR-03']);

  // 4 ─────────────────────────────────────────────
  add(h1('4', 'Consulta de permisos para las aplicaciones', { intro: 'Para los equipos que operan las aplicaciones satélite (HU05). La aplicación pregunta qué puede hacer una persona y el sistema responde en milisegundos, sin pasar por el portal.' }));
  proc('4.1', 'Consultar los permisos de una persona desde una aplicación', { rol: ['Aplicación satélite'], objetivo: 'Saber, desde su aplicación, qué perfiles tiene una persona en ella antes de mostrarle las opciones de menú.', requisitos: 'El **código de la aplicación** y su **clave**, entregados por TI. La clave se guarda como secreto de la aplicación, nunca en el código.' });
  add(paso(1, 'Su aplicación llama a la dirección de consulta con el **usuario** de la persona. Con `?sistema=` recibe solo los permisos de su aplicación:'));
  add(codigo('SOLICITUD · HTTP', ['GET https://lcs-v2.alumnos.itlopez.com/api/aplicaciones/permisos/lrojas?sistema=20', 'X-Aplicacion: 20', 'X-Clave-Aplicacion: <clave entregada por TI>']));
  add(paso(2, 'Lee la respuesta: la lista **permisos** con el sistema, el perfil y de dónde viene cada permiso.', { keepNext: true }));
  add(codigo('RESPUESTA · 200', ['{ "usuario": "lrojas", "version": 1,', '  "permisos": [ { "dcSistema": 20, "sistema": "Operaciones Demo",', '                  "dcPerfil": 3, "perfil": "OPERADOR", "origen": "MIGRADO" } ] }']));
  add(paso(3, 'Habilita en su aplicación solo las opciones de los perfiles recibidos. Si la lista viene **vacía**, la persona no tiene acceso: está dada de baja, no existe o no tiene permisos en esa aplicación.'));
  add(tabla(['Encabezado X-Cache', 'Qué significa'], [
    ['HIT', 'La respuesta salió de la memoria rápida (Redis). Es lo normal.'],
    ['MISS', 'Primera consulta de esa persona o sus permisos acaban de cambiar: se leyó la base de datos y se guardó en memoria.'],
    ['DEGRADADO', 'La memoria rápida no responde; se respondió igual desde la base de datos. Los permisos son correctos; solo tarda un poco más.'],
  ], [2400, ANCHO - 2400], { colMono: 0 }));
  add(espacio());
  add(aviso('info', ['Cuando TI cambia los permisos de una persona en el portal (asignar o quitar un perfil, una excepción o una baja), **la siguiente consulta ya trae el cambio**: no hay que esperar.', 'La aplicación no necesita guardar los permisos por su cuenta; puede consultar cada vez que la persona ingresa.']));
  add(rotulo('Errores frecuentes', C.rojo));
  add(tabla(['Respuesta', 'Qué significa', 'Qué hacer'], [
    ['401 · ERR-09', 'El código o la clave de la aplicación no son válidos, o la aplicación está desactivada', 'Revise los encabezados X-Aplicacion y X-Clave-Aplicacion. Si TI acaba de cambiar la clave, espere 1 minuto'],
    ['400 · ERR-03', 'El parámetro sistema no es un número', 'Envíe solo el código numérico de la aplicación'],
  ], [1700, 4000, ANCHO - 5700], { colMono: 0, size: 17, lineaTop: C.rojo, cabFill: C.rojoTinte, junta: true }));
  add(espacio(200));

  // 5 ─────────────────────────────────────────────
  add(h1('5', 'Cuando algo falla', { intro: 'Qué ve cada rol cuando una pantalla no puede cargar, y el catálogo completo de mensajes de error.' }));
  add(h2('5.1', 'Qué ve cada rol cuando algo falla', { before: 0 }));
  add(p('Cada pantalla muestra su propio recuadro rojo cuando no puede cargar su información: dice **qué** no se pudo cargar (por ejemplo, "No se pudo cargar sus permisos"), **por qué**, **qué hacer** y, cuando lo hay, el **código para TI**. La pantalla nunca queda en "Cargando…" ni muestra una lista vacía como si no hubiera datos.'));
  add(tabla(['Qué pasó', 'Colaborador', 'Administrador TI', 'Botón en el recuadro'], [
    ['No hay conexión con el servidor', 'En **Mis permisos**: "No se pudo cargar sus permisos. No hay conexión con el servidor."', 'En la pantalla que estaba usando (Solicitudes, Colaboradores, Comparar y clonar, Perfiles, Departamentos, Excepciones, Recertificación, Bitácora), con el mismo texto', '**Reintentar**'],
    ['Su sesión terminó (venció o la cuenta fue dada de baja)', 'Vuelve a la pantalla de ingreso con el aviso "Su sesión terminó. Ingrese nuevamente para continuar."', 'Igual que el Colaborador; lo que no alcanzó a guardar debe repetirlo', '**Ingresar de nuevo**'],
    ['La cuenta no tiene el permiso', 'No ve las pantallas de administración en el menú', 'Si su rol cambió mientras trabajaba: "Su cuenta no tiene permiso para ver esta información."', 'Ninguno: pida el acceso a TI con un ticket'],
    ['Lo que abrió ya no existe', '—', 'Al abrir la ficha de un colaborador o un perfil que otro administrador cambió: "Lo que busca ya no existe o fue cambiado por otra persona."', '**Reintentar** o volver a la lista'],
    ['El servidor tuvo un problema', '"El servidor tuvo un problema al responder." y el código para TI', 'Lo mismo, en la pantalla que falló', '**Reintentar**; si se repite, avise a TI con la hora y el código'],
  ], [2000, 2500, 2900, ANCHO - 7400], { size: 17 }));
  add(espacio());
  add(aviso('info', ['Si falla una acción (aprobar, guardar, dar de baja), la pantalla no se borra: el mensaje aparece arriba con su código ERR-xx, y la tabla de la sección 5.2 dice qué hacer.', 'Si falla el servidor de caché (Redis), el portal y las aplicaciones siguen respondiendo con los permisos de la base de datos; nadie ve un error, solo una respuesta algo más lenta.']));
  add(h2('5.2', 'Catálogo de mensajes de error'));
  add(tabla(['Código', 'Qué significa', 'Qué hacer'], Object.entries(ERR).map(([c, [a, b]]) => [c, a, b]), [1100, 4500, ANCHO - 5600],
    { colMono: 0, size: 18, lineaTop: C.rojo, cabFill: C.rojoTinte }));
  add(espacio());
  add(nota('ERR-08 (fechas no válidas) existe en el catálogo del sistema, pero no aparece en los procedimientos de este manual.'));

  // Anexo ─────────────────────────────────────────
  add(h1('A', 'Cuentas de prueba', { intro: 'Cuentas del ambiente de evaluación para recorrer los procedimientos.' }));
  add(tabla(['Usuario', 'Rol', 'Para probar'], [
    ['rsalas, ctorres', 'Administrador TI', 'Aprobar solicitudes y excepciones (son dos, para probar la separación de funciones)'],
    ['lrojas, mgarcia, jperez', 'Colaborador', 'Mis permisos, cambio de contraseña'],
    ['nuevo01', 'Sin cuenta, existe en el directorio', 'Solicitar acceso por primera vez'],
    ['noexiste', 'No existe en el directorio', 'ERR-01'],
  ], [2500, 2700, ANCHO - 5200], { colMono: 0 }));
  add(espacio());
  add(aviso('atencion', 'La contraseña de las cuentas de prueba la entrega el equipo por un canal aparte.'));
  return out;
}

module.exports = {
  titulo: 'Manual de usuario · Portal de Accesos MSC Chile',
  archivo: 'Manual-de-usuario-MSC-RBAC',
  acento: C.blue, etiqueta: 'MANUAL DE USUARIO',
  portada, cuerpo,
};
