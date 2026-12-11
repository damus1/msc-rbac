// Manual de despliegue: personalidad técnica (acento azul profundo, números monoespaciados, portada oscura).
const L = require('./lib.js');
const { d, C, F, ANCHO, NADA, SIN_BORDES, p, nota, vineta, h1, h2, h3, rotulo, tabla, espacio, aviso, codigo, figura, paso, ficha, franja, etiquetaProc, chip } = L;
const { Paragraph, TextRun, Table, TableRow, WidthType, TableLayoutType, HeightRule, Document } = d;
const IMG = __dirname + '/img/';
const M = { mono: true };

function portada() {
  const banda = new Table({
    width: { size: 11906, type: WidthType.DXA }, columnWidths: [11906], layout: TableLayoutType.FIXED, borders: SIN_BORDES,
    rows: [new TableRow({ height: { value: 9300, rule: HeightRule.EXACT }, children: [L.celda([
      new Paragraph({ children: [new TextRun({ text: 'DOCUMENTACIÓN TÉCNICA   ·   DESPLIEGUE', bold: true, size: 16, color: '9DC2EA', characterSpacing: 60 })], spacing: { before: 1900, after: 500 } }),
      new Paragraph({ children: [new TextRun({ text: 'Manual de despliegue', bold: true, size: 64, color: C.blanco })], spacing: { after: 160 } }),
      new Paragraph({ children: [new TextRun({ text: 'Portal de Accesos MSC Chile', size: 30, color: C.celeste })], spacing: { after: 60 } }),
      new Paragraph({ children: [new TextRun({ text: 'Modernización del control de accesos (RBAC) · Caso MSC-01', size: 20, color: '9DC2EA' })], spacing: { after: 700 } }),
      ...[
        ['linux ', '10.80.0.10', 'nginx · Redis 7 · Mailpit · portal'],
        ['win-1 ', '10.80.0.11', 'IIS · API api1 · SQL Server Express 2025'],
        ['win-2 ', '10.80.0.12', 'IIS · API api2'],
      ].map(([a, b, c]) => new Paragraph({ children: [
        new TextRun({ text: a, font: F.mono, size: 17, color: '9DC2EA' }),
        new TextRun({ text: '  ' + b + '   ', font: F.mono, size: 17, color: C.blanco, bold: true }),
        new TextRun({ text: c, font: F.mono, size: 17, color: C.celeste }),
      ], spacing: { after: 50 } })),
    ], { w: 11906, fill: C.navy, margins: { top: 0, bottom: 0, left: 1247, right: 1134 } })] })],
  });
  const ind = { left: 1247, right: 1134 };
  return [
    banda,
    new Paragraph({ children: [], spacing: { after: 700 } }),
    L.metadatos(1247),
    new Paragraph({ children: [], spacing: { after: 420 } }),
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'PARA QUIÉN', bold: true, size: 15, color: C.mut, characterSpacing: 30 })], spacing: { after: 60 } }),
    new Paragraph({ indent: ind, children: L.runs('Quien instala, configura y verifica el sistema **desde cero**, en servidores limpios y sin ayuda del equipo.', { size: 21 }), spacing: { after: 300 } }),
    new Paragraph({ indent: ind, children: [new TextRun({ text: 'DÓNDE ENCONTRAR CADA ELEMENTO', bold: true, size: 15, color: C.mut, characterSpacing: 30 })], spacing: { after: 80 } }),
    ...[
      ['02', 'Prerrequisitos'], ['03', 'Secretos y variables de entorno'], ['04', 'Instalación paso a paso'],
      ['05', 'Datos semilla'], ['06', 'Verificación posterior'], ['10', 'Solución de problemas'],
    ].map(([n, t]) => new Paragraph({ indent: ind, children: [
      new TextRun({ text: n + '  ', font: F.mono, bold: true, color: C.navy, size: 19 }), new TextRun({ text: t, size: 19 }),
    ], spacing: { after: 40 } })),
  ];
}

function cuerpo() {
  const out = [];
  const add = (...x) => x.forEach((e) => (Array.isArray(e) ? out.push(...e) : out.push(e)));

  // 01 ─────────────────────────────────────────────
  add(h1('01', 'Antes de empezar', { mono: true, intro: 'Qué se instala, en qué orden y cómo leer este manual.' }));
  add(h2('1.1', 'Qué instala este manual', { before: 0, ...M }));
  add(p('La solución reproduce el ambiente de MSC: la API corre en **IIS sobre Windows Server**, en dos servidores (granja IIS), detrás de una puerta de entrada que reparte la carga. Este manual la instala **desde cero** en los servidores que habilitó el profesor para el grupo LCS v2, y explica cómo repetirlo en servidores propios con la misma configuración (capítulo 09).'));
  add(figura(IMG + 'd-arquitectura.png', 'Arquitectura desplegada. nginx reparte /api entre las dos Windows; cada respuesta trae el encabezado X-Instancia.', { maxPx: 620 }));
  add(h3('Decisiones de arquitectura'));
  add(vineta('**Dos instancias de la API** en IIS, como pide el plan de pruebas (sección 10.1). nginx reparte las solicitudes; si una Windows no responde, reintenta en la otra (CP-28, CP-50). Cada respuesta de `/api` trae el encabezado `X-Instancia` con la IP de la Windows que respondió.'));
  add(vineta('**Solo api1 aplica los scripts de la base** al arrancar, para que dos servidores no los ejecuten a la vez.'));
  add(vineta('**SQL Server Express** cabe en el disco disponible y soporta las tablas ledger de la bitácora (RI-06). SQL Server solo acepta conexiones desde las dos Windows; Redis exige contraseña.'));
  add(vineta('**HTTPS** lo termina el proxy del sitio publicado; nginx informa a la API que la conexión original fue HTTPS.'));

  add(h2('1.2', 'Ruta del despliegue', M));
  add(p('El despliegue tiene siete pasos y se hace **en este orden**. Cada script se puede repetir sin problema.'));
  add(figura(IMG + 'd-ruta.png', 'Orden de los pasos del capítulo 04.', { maxPx: 620 }));

  add(h2('1.3', 'Convenciones de este manual', M));
  add(p('Cada bloque de comandos indica **dónde** se ejecuta. Los comandos se copian tal cual, una línea a la vez o el bloque completo. Las líneas que empiezan con `#` son comentarios.'));
  add(codigo('LINUX 10.80.0.10 · bash · root', ['# ejemplo de bloque de comandos', 'systemctl status nginx']));
  add(tabla(['Componente', 'Para qué se usa'], [
    ['Resultado esperado', 'Cómo comprobar que el paso terminó bien antes de seguir.'],
    ['Atención', 'Acciones que requieren cuidado o que no se deben omitir.'],
    ['Si algo falla', 'Síntoma más probable del paso y qué hacer.'],
    ['Información', 'Aclaraciones complementarias.'],
  ], [2600, ANCHO - 2600], { colFuerte: 0 }));

  // 02 ─────────────────────────────────────────────
  add(h1('02', 'Prerrequisitos', { mono: true, intro: 'Lo que debe existir antes del paso 1. Todo lo demás lo instalan los scripts.' }));
  add(h2('2.1', 'Servidores', { before: 0, ...M }));
  add(tabla(['Servidor', 'Sistema', 'Qué corre', 'Recursos'], [
    ['Linux 10.80.0.10', 'Debian 12', 'nginx, Redis, Mailpit, portal compilado', '2 vCPU, 2 GB, 8 GB de disco'],
    ['Windows 1 10.80.0.11', 'Windows Server 2025', 'IIS con la API (api1) y SQL Server Express 2025', '2 vCPU, 8 GB, 15 GB libres'],
    ['Windows 2 10.80.0.12', 'Windows Server 2025', 'IIS con la API (api2)', '2 vCPU, 8 GB, 15 GB libres'],
  ], [2050, 1900, 3175, 2400], { colFuerte: 0 }));
  add(espacio());
  add(aviso('info', 'Los servidores parten **limpios**: solo con el sistema operativo y acceso a internet, porque los scripts descargan los paquetes (apt, winget, el repositorio de GitHub y el instalador de SQL Server).', 'Máquina limpia'));

  add(h2('2.2', 'Acceso a los servidores', M));
  add(p('Por el navegador, en **Guacamole** (`https://aula.alumnos.itlopez.com`), con el usuario del grupo. Hay tres conexiones:'));
  add(tabla(['Conexión', 'Tipo', 'Entra como'], [
    ['Linux', 'SSH', '`root`'], ['Windows 1', 'Escritorio remoto', '`Administrador`'], ['Windows 2', 'Escritorio remoto', '`Administrador`'],
  ], [3000, 3000, ANCHO - 6000], { colFuerte: 0 }));
  add(espacio());
  add(p('En las Windows, abrir **PowerShell como administrador** con `Win + R`, escribir `powershell` y Enter.'));

  add(h2('2.3', 'Software que instalan los scripts', M));
  add(p('No hay que instalar nada a mano, salvo Git en las Windows (paso 2). Esta es la lista completa, para saber qué queda en cada servidor:'));
  add(tabla(['Componente', 'Versión', 'Servidor', 'Lo instala'], [
    ['Git', 'Reciente', 'Linux', '`apt-get` (paso 1)'],
    ['nginx, Redis, Mailpit', 'Redis 7', 'Linux', '`instalar.sh` (paso 1)'],
    ['Node.js', '22', 'Linux', '`instalar.sh` (paso 1)'],
    ['Git', 'Reciente', 'Windows 1 y 2', '`winget` (paso 2)'],
    ['IIS', '—', 'Windows 1 y 2', '`1-preparar-servidor.ps1` (paso 3)'],
    ['.NET 10 Hosting Bundle y SDK de .NET 10', '10', 'Windows 1 y 2', '`1-preparar-servidor.ps1` (paso 3)'],
    ['SQL Server Express', '2025', 'Windows 1', '`2-instalar-sql.ps1` (paso 4)'],
  ], [3300, 1300, 1900, ANCHO - 6500], { colFuerte: 0 }));

  add(h2('2.4', 'Puertos y red', M));
  add(tabla(['Puerto', 'Servicio', 'Servidor', 'Quién puede conectarse'], [
    ['80', 'nginx (portal, `/api`, `/correo/`)', 'Linux', 'Proxy del sitio publicado'],
    ['80', 'IIS (API)', 'Windows 1 y 2', 'nginx del Linux'],
    ['1433', 'SQL Server', 'Windows 1', 'Solo 10.80.0.11 y 10.80.0.12'],
    ['6379', 'Redis (con contraseña)', 'Linux', 'Las dos API'],
    ['1025', 'SMTP de prueba (Mailpit)', 'Linux', 'Las dos API'],
  ], [1100, 3400, 1800, ANCHO - 6300], { colMono: 0 }));

  // 03 ─────────────────────────────────────────────
  add(h1('03', 'Secretos y variables de entorno', { mono: true, intro: 'Ninguna contraseña está en el repositorio (SEC-04, CP-48). Este capítulo explica dónde se generan, dónde quedan y cómo los usa la API.' }));
  add(h2('3.1', 'Elegir cómo se crean los secretos', { before: 0, ...M }));
  add(p('Hay **dos opciones**, y se elige **antes del paso 1**:'));
  add(h3('Opción A · Las genera el script (recomendada)'));
  add(p('No hacer nada. El script del Linux crea las contraseñas una sola vez en `/etc/msc-rbac/secretos.env` (solo `root`).'));
  add(h3('Opción B · Contraseñas propias'));
  add(p('Por ejemplo, las que el grupo entrega en un documento aparte, fuera del repositorio. La plantilla está en el repositorio, así que se hace **dentro del paso 1**: después de clonar y antes de ejecutar `instalar.sh`. El script no reemplaza el archivo si ya existe.'));
  add(codigo('LINUX 10.80.0.10 · bash · root · opción B (reemplaza el bloque del paso 1)', [
    'apt-get update && apt-get install -y git',
    'git clone https://github.com/kashii1i/msc-rbac.git /opt/msc-rbac',
    'install -d -m 700 /etc/msc-rbac',
    'install -m 600 /opt/msc-rbac/deploy/linux/secretos.ejemplo /etc/msc-rbac/secretos.env',
    'nano /etc/msc-rbac/secretos.env      # escribir las tres contraseñas y guardar',
    'bash /opt/msc-rbac/deploy/linux/instalar.sh',
  ]));
  add(aviso('atencion', ['La clave de SQL Server debe tener al menos 8 caracteres con mayúsculas, minúsculas, números y un símbolo.',
    'Si el archivo todavía tiene valores `CAMBIAR` de la plantilla, el script se detiene y lo avisa.']));

  add(h2('3.2', 'Secretos', M));
  add(tabla(['Variable', 'Propósito', 'Obligatoria', 'Sensible'], [
    ['SQL_SA_PASSWORD', 'Contraseña del usuario `sa` de SQL Server', 'Sí', 'Sí'],
    ['REDIS_PASSWORD', 'Contraseña de Redis', 'Sí', 'Sí'],
    ['CORREO_UI_AUTH', 'Usuario y clave del buzón de prueba, forma `usuario:clave`', 'Sí', 'Sí'],
  ], [2500, ANCHO - 2500 - 2500, 1350, 1150], { colMono: 0 }));
  add(espacio());
  add(h3('Dónde quedan'));
  add(vineta('**Linux:** `/etc/msc-rbac/secretos.env`, solo lo lee `root`. Para verlos: `cat /etc/msc-rbac/secretos.env`.'));
  add(vineta('**Windows:** quedan en `C:\\msc-rbac\\secretos.txt`, que solo leen los administradores. **No viajan por la red**: se copian a mano la primera vez (ver el recuadro siguiente).'));
  add(vineta('**IIS:** las cadenas de conexión son variables de entorno del grupo de aplicaciones (`applicationHost.config`, solo administradores), no se escriben en `web.config`.'));
  add(espacio(60));
  add(aviso('atencion', ['La primera vez que un script de Windows necesita las contraseñas (pasos 4 y 5 en la Windows 1, paso 6 en la Windows 2) pide **pegar una línea**. Esa línea se obtiene en el Linux, como `root`:',
    ...L.codigo('LINUX 10.80.0.10 · bash · root', ['bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh']),
    'Se copia desde la sesión del Linux y se pega en la de la Windows (en Guacamole, con el portapapeles del menú `Ctrl+Alt+Shift`). La línea está en Base64, que **no cifra**: no se envía por correo ni por chat.'], 'Copiar las contraseñas a cada Windows'));

  add(h2('3.3', 'Variables de entorno de la API (IIS)', M));
  add(p('Las define `3-desplegar-api.ps1` en el grupo de aplicaciones `msc-rbac`. No hay que escribirlas a mano.'));
  add(tabla(['Variable', 'Propósito', 'Valor', 'Sensible'], [
    ['ASPNETCORE_ENVIRONMENT', 'Ambiente de ejecución', '`Production`', 'No'],
    ['ConnectionStrings__Sql', 'Conexión a SQL Server (base `SecurityNetDemo`)', 'Servidor `-Sql`, puerto 1433, usuario `sa` y `SQL_SA_PASSWORD`', 'Sí'],
    ['ConnectionStrings__Redis', 'Conexión a Redis', 'Servidor `-Redis`, puerto 6379 y `REDIS_PASSWORD`', 'Sí'],
    ['Correo__Servidor', 'Servidor SMTP de prueba', 'Parámetro `-Correo`', 'No'],
    ['Correo__Puerto', 'Puerto SMTP', '`1025`', 'No'],
    ['Portal__Url', 'Dirección pública del portal, para los enlaces de los correos', 'Parámetro `-Portal`', 'No'],
    ['BaseDatos__InicializarAlArrancar', 'Aplicar los scripts de la base al arrancar', '`true` en api1, `false` en api2', 'No'],
    ['DirectorioSimulado__Habilitado', 'Encender la API que simula el aviso del directorio (T-13). En producción va apagada', '`true` en el servidor de evaluación', 'No'],
  ], [2900, 2400, ANCHO - 2900 - 2400 - 1150, 1150], { colMono: 0 }));
  add(espacio());
  add(nota('Todas son obligatorias para que la API arranque; el script las define siempre.'));

  add(h2('3.4', 'Parámetros de los scripts', M));
  add(tabla(['Script', 'Parámetro', 'Valor por defecto', 'Para qué'], [
    ['instalar.sh', '`API1`, `API2`', '10.80.0.11, 10.80.0.12', 'IP de las dos Windows'],
    ['2-instalar-sql.ps1', '`-PermitirDesde`', '10.80.0.11, 10.80.0.12', 'IP que pueden conectarse a SQL Server'],
    ['2-instalar-sql.ps1', '`-Configuracion`', '—', 'Secretos pegados a mano'],
    ['3-desplegar-api.ps1', '`-Instancia`', 'obligatorio', '`api1` o `api2`'],
    ['3-desplegar-api.ps1', '`-Sql`', '10.80.0.11', 'Servidor de SQL Server'],
    ['3-desplegar-api.ps1', '`-Redis`', '10.80.0.10', 'Servidor de Redis'],
    ['3-desplegar-api.ps1', '`-Correo`', '10.80.0.10', 'Servidor SMTP'],
    ['3-desplegar-api.ps1', '`-Repo`', 'https://github.com/kashii1i/msc-rbac.git', 'Repositorio del código'],
    ['3-desplegar-api.ps1', '`-Rama`', 'main', 'Rama que se despliega'],
    ['3-desplegar-api.ps1', '`-Configuracion`', '—', 'Secretos pegados a mano'],
  ], [2250, 1900, 2900, ANCHO - 7050], { colMono: 0, size: 17 }));

  // 04 ─────────────────────────────────────────────
  add(h1('04', 'Instalación paso a paso', { mono: true, intro: 'Siete pasos, en este orden. Cada paso indica dónde se ejecuta, qué comandos copiar y cómo comprobar que terminó bien.' }));
  add(rotulo('Al terminar este capítulo tendrá', C.navy, { before: 0 }));
  ['El portal y la puerta de entrada funcionando en el Linux', 'SQL Server con la base y los datos semilla en la Windows 1', 'La API en IIS en las dos Windows, repartiendo la carga'].forEach((t) => add(vineta(t)));
  add(espacio(120));
  const ubic = (servidor, quien) => franja([
    ['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip(servidor, C.navy)] })]],
    ['Cómo', quien],
  ]);

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 1 de 7', num: 'Paso 1', titulo: 'Linux: portal, nginx, Redis y secretos', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('LINUX 10.80.0.10', C.navy)] })]], ['Cómo', 'Conexión Linux de Guacamole, como root']] }));
  add(codigo('LINUX 10.80.0.10 · bash · root', [
    'apt-get update && apt-get install -y git',
    'git clone https://github.com/kashii1i/msc-rbac.git /opt/msc-rbac',
    'bash /opt/msc-rbac/deploy/linux/instalar.sh',
  ]));
  add(nota('Si eligió la **opción B** de secretos (sección 3.1), use ese bloque en lugar de este.'));
  add(p('Instala nginx, Redis, Mailpit y Node.js 22, genera los secretos, compila el portal y configura nginx.'));
  add(aviso('resultado', 'Al final, el script indica si las dos API ya responden y cómo obtener la línea de contraseñas para las Windows. **La primera vez todavía no responden**: es lo esperado, porque las API se instalan en los pasos 5 y 6.'));
  add(aviso('info', 'Para instalar en servidores con otras IP: `API1=<ip-windows-1> API2=<ip-windows-2> bash deploy/linux/instalar.sh` (capítulo 09).'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 2 de 7', num: 'Paso 2', titulo: 'Windows 1 y 2: instalar Git', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('WINDOWS 1 Y 2', C.navy)] })]], ['Cómo', 'En cada Windows, PowerShell como administrador']] }));
  add(codigo('WINDOWS 1 Y 2 · PowerShell (administrador)', [
    'winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements',
  ]));
  add(aviso('atencion', '**Cerrar y abrir PowerShell** antes del paso 3, para que reconozca el comando `git`.'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 3 de 7', num: 'Paso 3', titulo: 'Windows 1 y 2: preparar el servidor', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('WINDOWS 1 Y 2', C.navy)] })]], ['Cómo', 'En cada Windows, PowerShell como administrador']] }));
  add(codigo('WINDOWS 1 Y 2 · PowerShell (administrador)', [
    'git clone https://github.com/kashii1i/msc-rbac.git C:\\msc-rbac\\codigo',
    'cd C:\\msc-rbac\\codigo\\deploy\\windows',
    'powershell -ExecutionPolicy Bypass -File .\\1-preparar-servidor.ps1',
  ]));
  add(p('Instala IIS, el **.NET 10 Hosting Bundle** (módulo de ASP.NET Core para IIS) y el SDK de .NET 10.'));
  add(aviso('atencion', 'Al terminar, **cerrar y abrir PowerShell**.'));
  add(aviso('error', 'Si después IIS muestra **"HTTP Error 500.19"**, falta el Hosting Bundle: repetir `1-preparar-servidor.ps1` y ejecutar `iisreset`.'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 4 de 7', num: 'Paso 4', titulo: 'Windows 1: SQL Server', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('WINDOWS 1 · 10.80.0.11', C.navy)] })]], ['Cómo', 'PowerShell como administrador']] }));
  add(codigo('WINDOWS 1 · PowerShell (administrador)', [
    'cd C:\\msc-rbac\\codigo\\deploy\\windows',
    'powershell -ExecutionPolicy Bypass -File .\\2-instalar-sql.ps1',
  ]));
  add(p('Descarga e instala SQL Server Express 2025 como instancia predeterminada (puerto 1433), con autenticación mixta y la contraseña de `sa` generada en el Linux. **Tarda de 5 a 10 minutos.**'));
  add(aviso('error', 'Si falla la descarga de SQL Server Express, probablemente cambió el enlace de Microsoft. Descargar "SQL Server Express 2025" a mano y dejar el instalador (`SQLEXPR_x64_ESN.exe` en Windows en español) en `C:\\msc-rbac\\sql`. Luego repetir este paso.'));
  add(aviso('info', 'La primera vez pide **pegar la línea de contraseñas** (sección 3.2). Después queda guardada y no se vuelve a pedir.', 'Contraseñas'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 5 de 7', num: 'Paso 5', titulo: 'Windows 1: desplegar la API (api1)', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('WINDOWS 1 · 10.80.0.11', C.navy)] })]], ['Cómo', 'PowerShell como administrador · antes que la Windows 2']] }));
  add(codigo('WINDOWS 1 · PowerShell (administrador)', [
    'cd C:\\msc-rbac\\codigo\\deploy\\windows',
    'powershell -ExecutionPolicy Bypass -File .\\3-desplegar-api.ps1 -Instancia api1',
  ]));
  add(p('El script descarga la última versión del código, compila la API, crea el grupo de aplicaciones `msc-rbac` y el sitio `msc-rbac-api` en el puerto 80, configura las variables de entorno (sección 3.3) y prueba `http://localhost/api/salud`. **La primera vez crea la base `SecurityNetDemo` con los datos semilla** (capítulo 05).'));
  add(aviso('resultado', 'La prueba de `http://localhost/api/salud` termina bien y la respuesta indica `"sql": "OK"` y `"redis": "OK"`.'));
  add(aviso('error', 'Si IIS muestra **"HTTP Error 500.30"**, la API no pudo arrancar porque no llega a SQL Server o a Redis: revisar el Visor de eventos y comprobar que ambos respondan.'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 6 de 7', num: 'Paso 6', titulo: 'Windows 2: desplegar la API (api2)', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('WINDOWS 2 · 10.80.0.12', C.navy)] })]], ['Cómo', 'PowerShell como administrador · después de la Windows 1']] }));
  add(codigo('WINDOWS 2 · PowerShell (administrador)', [
    'cd C:\\msc-rbac\\codigo\\deploy\\windows',
    'powershell -ExecutionPolicy Bypass -File .\\3-desplegar-api.ps1 -Instancia api2',
  ]));
  add(p('Hace lo mismo que el paso 5, pero **no aplica los scripts de la base**: la base ya la creó api1.'));
  add(aviso('resultado', 'La prueba de `http://localhost/api/salud` termina bien en la Windows 2.'));

  add(espacio(200, true));
  add(L.fichaBloque({ etiqueta: 'Paso 7 de 7', num: 'Paso 7', titulo: 'Verificar el despliegue', fondo: C.gris, mono: true,
    pares: [['Dónde', [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [chip('NAVEGADOR', C.navy)] })]], ['Cómo', 'Desde cualquier equipo con acceso al sitio']] }));
  add(p('Se hace desde cualquier navegador. El detalle está en el capítulo 06.'));

  // 05 ─────────────────────────────────────────────
  add(h1('05', 'Datos semilla', { mono: true, intro: 'Datos de prueba que se cargan solos la primera vez que arranca api1. Son 100 % sintéticos: no derivan de la base real de MSC.' }));
  add(h2('5.1', 'Cómo se cargan', { before: 0, ...M }));
  add(p('Al arrancar con `BaseDatos__InicializarAlArrancar = true` (solo api1), la API crea la base `SecurityNetDemo` y aplica los scripts de la carpeta `database/` en este orden: primero la base legada del taller y luego el esquema del sistema nuevo. **Cada script se aplica una sola vez** y queda registrado en la tabla `dbo.script_aplicado`.'));
  add(tabla(['Script', 'Contenido'], [
    ['database/legado/00_crear_bases.sql', 'Crea la base demo de MSC.Security'],
    ['database/legado/01_esquema.sql', 'Tablas de la base legada'],
    ['database/legado/02_procedimientos.sql', 'Procedimientos de la base legada'],
    ['database/legado/03_datos_semilla.sql', 'Personas, empresa y agencias sintéticas del taller'],
    ['database/rbac/001_esquema.sql', 'Esquema `rbac` del sistema nuevo'],
    ['database/rbac/002_bitacora.sql', 'Bitácora de auditoría'],
    ['database/rbac/003_datos_semilla.sql', 'Usuarios del plan de pruebas: `rsalas` y `ctorres` (Administradores TI) y `nuevo01` (solo existe en el directorio)'],
  ], [3900, ANCHO - 3900], { colMono: 0, size: 17 }));
  add(espacio());
  add(nota('Los scripts `00` a `03` de `database/legado` son la base demo de MSC.Security entregada por el docente en el material del Taller Integrado, copiados sin cambios.'));
  add(h2('5.2', 'Cuentas de prueba', M));
  add(aviso('pendiente', 'Las cuentas de prueba con contraseña se crean con el script `database/rbac/004_cuentas_prueba.sql`, que está en la rama principal de José y todavía no en esta versión de la documentación. Confirmar la lista de scripts al fusionar.'));
  add(tabla(['Usuario', 'Rol / situación'], [
    ['rsalas, ctorres', 'Administradores TI (dos, para probar la separación de funciones)'],
    ['lrojas, jperez, mgarcia, admin', 'Colaboradores con perfiles migrados'],
    ['nuevo01', 'Solo existe en el directorio simulado (CP-05)'],
    ['noexiste', 'No existe en ninguna parte (CP-26, CP-49)'],
    ['csoto', 'Usuario legado no vigente'],
  ], [3300, ANCHO - 3300], { colMono: 0 }));
  add(espacio());
  add(aviso('atencion', 'La contraseña de las cuentas de prueba **no está en este manual**: la entrega el equipo por un canal aparte (SEC-04).'));

  // 06 ─────────────────────────────────────────────
  add(h1('06', 'Verificación posterior', { mono: true, intro: 'Comprobaciones para dar por terminado el despliegue. Todas se hacen desde un navegador.' }));
  add(tabla(['#', 'Qué comprobar', 'Dónde', 'Resultado esperado'], [
    ['1', 'Portal', 'https://lcs-v2.alumnos.itlopez.com/', 'Se abre la pantalla **Ingresar** del Portal de Accesos'],
    ['2', 'Salud de la API', 'https://lcs-v2.alumnos.itlopez.com/api/salud', 'Respuesta con `"sql": "OK"` y `"redis": "OK"`'],
    ['3', 'Reparto entre las dos Windows', 'Encabezado `X-Instancia` de la respuesta anterior', 'Alterna entre 10.80.0.11 y 10.80.0.12 al recargar'],
    ['4', 'Buzón de prueba', 'https://lcs-v2.alumnos.itlopez.com/correo/', 'Pide usuario y clave (`CORREO_UI_AUTH`) y muestra el buzón'],
    ['5', 'Inicio de sesión', 'Portal, con una cuenta de prueba (sección 5.2)', 'Entra al portal y muestra el menú del rol'],
    ['6', 'Sesión en los dos servidores (CP-50)', 'Con la sesión iniciada, recargar el portal varias veces y luego apagar la API de una Windows (`Stop-WebAppPool msc-rbac`)', 'Sigue dentro aunque `X-Instancia` cambie de servidor o uno esté apagado. Al final, `Start-WebAppPool msc-rbac`'],
  ], [500, 2300, 3400, ANCHO - 6200], { colFuerte: 0, size: 17 }));
  add(espacio());
  add(aviso('pendiente', 'Prueba de la baja por aviso del directorio (T-13): disponible cuando se fusione el PR #31. La guía está en `docs/BAJAS-Y-SESIONES.md` del repositorio.', 'Pendiente · prueba de bajas'));
  add(aviso('info', 'Para ver el encabezado `X-Instancia`: en el navegador, abrir las herramientas de desarrollo (F12) → pestaña **Red** → seleccionar la solicitud a `/api/salud` → **Encabezados de respuesta**.'));

  add(h3('Siguiente paso'));
  add(p('Con el despliegue verificado, el uso del portal por rol está en el **Manual de usuario** del Portal de Accesos MSC Chile.'));

  // 07 ─────────────────────────────────────────────
  add(h1('07', 'Actualizar a una versión nueva', { mono: true }));
  add(paso(1, '**Linux** (actualiza el portal):', M));
  add(codigo('LINUX 10.80.0.10 · bash · root', ['cd /opt/msc-rbac && git pull && bash deploy/linux/instalar.sh']));
  add(paso(2, '**Cada Windows** (descarga, compila y reemplaza la API):', M));
  add(codigo('WINDOWS 1 Y 2 · PowerShell (administrador)', ['cd C:\\msc-rbac\\codigo\\deploy\\windows', '.\\3-desplegar-api.ps1 -Instancia api1   # en la Windows 1', '.\\3-desplegar-api.ps1 -Instancia api2   # en la Windows 2']));
  add(aviso('info', 'Para desplegar una rama de prueba: en el Linux, `git checkout <rama>` antes del paso 1; en las Windows, `-Rama <rama>` (y `-Repo <url>` si la rama está en un fork).'));

  // 08 ─────────────────────────────────────────────
  add(h1('08', 'Operación', { mono: true, intro: 'Comandos habituales para revisar el estado del sistema y ejecutar pruebas.' }));
  add(tabla(['Para', 'Dónde', 'Comando'], [
    ['Estado de nginx, Redis y Mailpit', 'Linux', '`systemctl status nginx redis-server mailpit`'],
    ['Registros de nginx', 'Linux', '`tail -f /var/log/nginx/access.log`'],
    ['Consultar Redis', 'Linux', '`redis-cli -a "$(grep REDIS /etc/msc-rbac/secretos.env | cut -d= -f2)"`'],
    ['Detener una API para probar CP-50', 'Windows', '`Stop-WebAppPool msc-rbac` y luego `Start-WebAppPool msc-rbac`'],
    ['Consultar SQL Server', 'Windows 1', '`sqlcmd -S localhost -U sa -C` (pide la contraseña), o SQL Server Management Studio'],
    ['Registros de la API', 'Windows', 'Visor de eventos → Registros de Windows → Aplicación'],
  ], [2700, 1300, ANCHO - 4000], { colFuerte: 0, size: 17 }));

  // 09 ─────────────────────────────────────────────
  add(h1('09', 'Instalar en otros servidores', { mono: true, intro: 'Los mismos scripts sirven en servidores propios: un Linux Debian 12 o Ubuntu 24.04 y dos Windows Server 2022 o 2025, en la misma red.' }));
  add(p('Seguir el capítulo 04 cambiando las IP con parámetros:'));
  add(codigo('LINUX · bash · root', ['API1=<ip-windows-1> API2=<ip-windows-2> bash deploy/linux/instalar.sh']));
  add(nota('Las IP de `allow` en `deploy/linux/nginx-msc-rbac.conf` se toman de las mismas variables.'));
  add(codigo('WINDOWS 1 · PowerShell (administrador)', ['.\\2-instalar-sql.ps1 -PermitirDesde <ip-windows-1>,<ip-windows-2>']));
  add(codigo('WINDOWS 1 Y 2 · PowerShell (administrador)', ['.\\3-desplegar-api.ps1 -Instancia api1 -Sql <ip-windows-1> -Redis <ip-linux> -Correo <ip-linux>']));
  add(nota('En la Windows 2, el mismo comando con `-Instancia api2`.'));

  // 10 ─────────────────────────────────────────────
  add(h1('10', 'Solución de problemas', { mono: true, intro: 'Síntomas más probables, su causa y qué hacer.' }));
  const prob = [
    ['El portal muestra "502 Bad Gateway" en /api', 'Ninguna Windows responde', 'En cada Windows, `.\\3-desplegar-api.ps1` y revisar `http://localhost/api/salud`.'],
    ['IIS muestra "HTTP Error 500.19"', 'Falta el Hosting Bundle', 'Repetir `1-preparar-servidor.ps1` y ejecutar `iisreset`.'],
    ['IIS muestra "HTTP Error 500.30"', 'La API no pudo arrancar (SQL o Redis)', 'Visor de eventos; comprobar que SQL Server y Redis respondan.'],
    ['El script de Windows dice "La configuración no es válida"', 'La línea de contraseñas se pegó incompleta', 'En el Linux, `bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh` y volver a copiar la línea completa.'],
    ['configuracion-windows.sh dice que falta secretos.env', 'El Linux no está configurado', 'Ejecutar primero `deploy/linux/instalar.sh` (paso 1).'],
    ['Error al descargar SQL Server Express', 'Cambió el enlace de Microsoft', 'Descargar "SQL Server Express 2025" a mano y dejar el instalador (`SQLEXPR_x64_ESN.exe` en Windows en español) en `C:\\msc-rbac\\sql`.'],
    ['instalar.sh se detiene por valores CAMBIAR', 'La plantilla de secretos (opción B) no se completó', 'Escribir las contraseñas en `/etc/msc-rbac/secretos.env` y repetir.'],
  ];
  prob.forEach(([s, c, q]) => add(aviso('error', [
    new Paragraph({ children: [new TextRun({ text: 'Causa probable: ', bold: true, size: 19 }), ...L.runs(c, { size: 19 })], spacing: { after: 40 } }),
    new Paragraph({ children: [new TextRun({ text: 'Qué hacer: ', bold: true, size: 19 }), ...L.runs(q, { size: 19 })], spacing: { after: 0 } }),
  ], s)));

  // 11 ─────────────────────────────────────────────
  add(h1('11', 'Pendientes conocidos', { mono: true, intro: 'Puntos que todavía no están resueltos en la versión desplegada. Se mantienen identificados para verificarlos.' }));
  add(aviso('pendiente', 'La API usa el usuario `sa` de SQL Server. El diseño (RI-06, CP-38) pide un usuario propio de la aplicación con permisos mínimos; se agregará junto con los scripts de la base.', 'Pendiente · usuario de SQL Server'));
  add(aviso('pendiente', 'La sesión sirve en las dos Windows: las llaves de protección de datos están en Redis (PR #29) y la prueba CP-50 pasó en el ambiente el 09-12-2026, incluso con una Windows apagada. Falta que la API confíe en los encabezados del proxy (`UseForwardedHeaders`), que viene en el PR #31.', 'Pendiente · encabezados del proxy'));
  add(aviso('pendiente', 'El envío de correos queda configurado (`Correo__Servidor` y `Correo__Puerto` apuntan a Mailpit en el Linux); lo usará la API cuando implemente la aprobación de solicitudes. Verificar con la versión de la API que se entregue.', 'Pendiente · envío de correos'));
  return out;
}

module.exports = {
  titulo: 'Manual de despliegue · Portal de Accesos MSC Chile',
  archivo: 'Manual-de-despliegue-MSC-RBAC',
  acento: C.navy, etiqueta: 'MANUAL DE DESPLIEGUE', codigoOscuro: true, pasoOscuro: true,
  portada, cuerpo,
};
