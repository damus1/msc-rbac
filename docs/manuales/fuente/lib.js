// Sistema de diseño común a los dos manuales (identidad compartida, acento por manual).
const fs = require('fs');
const sizeOf = (p) => {
  const b = fs.readFileSync(p);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const d = require('docx');
const {
  Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, AlignmentType,
  ImageRun, TabStopType, TabStopPosition, Header, Footer, PageNumber, InternalHyperlink, Bookmark,
  VerticalAlign, HeightRule, TableLayoutType, LineRuleType,
} = d;

const C = {
  navy: '152B45', blue: '2878C7', celeste: 'EAF3FA', gris: 'F3F5F7', texto: '344054', ambar: 'E6A23C',
  rojo: 'D64545', linea: 'D9E1E8', mut: '667085', blanco: 'FFFFFF', ambarTinte: 'FCF4E6', rojoTinte: 'FBEDED',
};
const F = { base: 'Inter', mono: 'Consolas' };
const ANCHO = 9525; // ancho útil en DXA (A4, márgenes 2,2 / 2,0 cm)
const NADA = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const SIN_BORDES = { top: NADA, bottom: NADA, left: NADA, right: NADA, insideHorizontal: NADA, insideVertical: NADA };

let ACENTO = C.navy; // lo fija cada manual
let ETIQUETA = '';
let NUM_FIG = 0;


// ---- texto con marcas simples: **negrita**, `código`, [[chip]] ----
function runs(txt, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let i = 0, m;
  while ((m = re.exec(txt))) {
    if (m.index > i) out.push(new TextRun({ text: txt.slice(i, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), ...base, bold: true }));
    else out.push(new TextRun({ text: t.slice(1, -1), ...base, font: F.mono, size: (base.size || 20) - 2, color: C.navy,
      shading: { type: ShadingType.CLEAR, fill: C.gris, color: 'auto' } }));
    i = m.index + t.length;
  }
  if (i < txt.length) out.push(new TextRun({ text: txt.slice(i), ...base }));
  return out;
}

const p = (txt, o = {}) => new Paragraph({
  children: typeof txt === 'string' ? runs(txt, o.run || {}) : txt,
  spacing: { after: o.after ?? 120, before: o.before ?? 0, line: 300 },
  keepNext: o.keepNext, indent: o.indent, alignment: o.align,
});
const nota = (txt, o = {}) => p(txt, { ...o, run: { size: 17, color: C.mut, ...(o.run || {}) } });

function vineta(txt, nivel = 0) {
  return new Paragraph({
    children: [new TextRun({ text: nivel ? '–\t' : '•\t', color: ACENTO, bold: true }), ...runs(txt)],
    tabStops: [{ type: TabStopType.LEFT, position: 340 + nivel * 340 }],
    indent: { left: 340 + nivel * 340, hanging: 340 },
    spacing: { after: 80, line: 290 },
  });
}

// ---- títulos ----
let bm = 0;
const ancla = (s) => 'h_' + (++bm) + '_' + s.replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
const TOC = [];
const setManual = (acento, etiqueta) => { ACENTO = acento; ETIQUETA = etiqueta; NUM_FIG = 0; bm = 0; TOC.length = 0; };

function h1(num, titulo, o = {}) {
  const id = ancla(titulo);
  TOC.push({ nivel: 1, num, titulo, id });
  const estiloNum = o.mono
    ? new TextRun({ text: num, font: F.mono, color: ACENTO, size: 34, bold: true })
    : new TextRun({ text: num, color: ACENTO, size: 34, bold: true });
  return [
    new Paragraph({
      pageBreakBefore: !o.sinSalto,
      children: [new Bookmark({ id, children: [estiloNum, new TextRun({ text: '   ' + titulo, bold: true, size: 34, color: C.navy })] })],
      spacing: { before: 0, after: 100 },
      keepNext: true,
      heading: d.HeadingLevel.HEADING_1,
    }),
    ...(o.intro ? [p(o.intro, { run: { size: 21, color: C.mut }, after: 140 })] : []),
    new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACENTO, space: 1 } }, spacing: { after: 260 } }),
  ];
}

function h2(num, titulo, o = {}) {
  const id = ancla(titulo);
  TOC.push({ nivel: 2, num, titulo, id });
  return new Paragraph({
    children: [new Bookmark({ id, children: [
      new TextRun({ text: num + '   ', color: ACENTO, bold: true, size: 26, font: o.mono ? F.mono : F.base }),
      new TextRun({ text: titulo, bold: true, size: 26, color: C.navy }),
    ] })],
    spacing: { before: o.before ?? 360, after: 140 },
    keepNext: true, keepLines: true,
    pageBreakBefore: !!o.salto,
    heading: d.HeadingLevel.HEADING_2,
  });
}

const h3 = (titulo, o = {}) => new Paragraph({
  children: [new TextRun({ text: titulo, bold: true, size: 21, color: C.navy })],
  spacing: { before: o.before ?? 220, after: 100 }, keepNext: true,
});

// Rótulo pequeño en mayúsculas (Pasos, Resultado esperado…)
const rotulo = (txt, color = C.mut, o = {}) => new Paragraph({
  children: [new TextRun({ text: txt.toUpperCase(), size: 15, bold: true, color, characterSpacing: 30 })],
  spacing: { before: o.before ?? 200, after: 80 }, keepNext: true,
});

// ---- celdas y tablas ----
function celda(children, o = {}) {
  return new TableCell({
    children: Array.isArray(children) ? children : [children],
    width: { size: o.w, type: WidthType.DXA },
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined,
    margins: o.margins || { top: 90, bottom: 90, left: 140, right: 140 },
    borders: o.borders, verticalAlign: o.va || VerticalAlign.TOP, columnSpan: o.span,
  });
}

// Tabla técnica: cabecera celeste, líneas horizontales finas, sin verticales.
function tabla(cab, filas, anchos, o = {}) {
  const total = anchos.reduce((a, b) => a + b, 0);
  const lin = { style: BorderStyle.SINGLE, size: 4, color: C.linea };
  const tam = o.size || 18;
  const celdaTxt = (t, i, esCab, ultima) => celda(
    (Array.isArray(t) ? t : [t]).map((x) => (x instanceof Paragraph ? x : new Paragraph({
      children: esCab ? [new TextRun({ text: x, bold: true, size: 16, color: C.navy, characterSpacing: 10 })]
        : runs(String(x), { size: tam, ...(o.colFuerte === i ? { bold: true, color: C.navy } : {}),
          ...(o.colMono === i ? { font: F.mono, color: C.navy } : {}) }),
      spacing: { after: 30, line: 270 }, keepNext: (o.junta ?? filas.length <= 8) && !ultima,
    }))),
    { w: anchos[i], fill: esCab ? (o.cabFill || C.celeste) : (o.zebra && filas.indexOf(t) % 2 ? C.gris : undefined) },
  );
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: anchos, layout: TableLayoutType.FIXED,
    borders: { top: { style: BorderStyle.SINGLE, size: 8, color: o.lineaTop || C.navy }, bottom: lin, left: NADA, right: NADA, insideHorizontal: lin, insideVertical: NADA },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: cab.map((t, i) => celdaTxt(t, i, true)) }),
      ...filas.map((f, k) => new TableRow({ cantSplit: true, children: f.map((t, i) => celdaTxt(t, i, false, k === filas.length - 1)) })),
    ],
  });
}
const espacio = (after = 160, keepNext = false) => new Paragraph({ children: [], spacing: { after, line: 120 }, keepNext });

// ---- componentes de aviso ----
const TIPOS = {
  info: { borde: C.blue, fondo: C.celeste, titulo: 'Información', color: C.blue },
  atencion: { borde: C.ambar, fondo: C.ambarTinte, titulo: 'Atención', color: 'A8701C' },
  error: { borde: C.rojo, fondo: C.rojoTinte, titulo: 'Si algo falla', color: C.rojo },
  resultado: { borde: C.navy, fondo: C.gris, titulo: 'Resultado esperado', color: C.navy },
  pendiente: { borde: C.ambar, fondo: C.ambarTinte, titulo: 'Pendiente de verificar', color: 'A8701C' },
};
function aviso(tipo, contenido, titulo) {
  const t = TIPOS[tipo];
  const cuerpo = (Array.isArray(contenido) ? contenido : [contenido]).map((x) =>
    x instanceof Paragraph || x instanceof Table ? x : p(x, { after: 60, run: { size: 19 } }));
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO], layout: TableLayoutType.FIXED,
    borders: SIN_BORDES,
    rows: [new TableRow({ cantSplit: true, children: [celda([
      new Paragraph({ children: [new TextRun({ text: (titulo || t.titulo).toUpperCase(), bold: true, size: 15, color: t.color, characterSpacing: 30 })], spacing: { after: 60 } }),
      ...cuerpo,
    ], { w: ANCHO, fill: t.fondo, margins: { top: 120, bottom: 100, left: 220, right: 200 },
      borders: { left: { style: BorderStyle.SINGLE, size: 24, color: t.borde }, top: NADA, bottom: NADA, right: NADA } })] })],
  }), espacio(140)];
}

// ---- bloque de código ----
let CODIGO_OSCURO = false;
const setCodigoOscuro = (v) => { CODIGO_OSCURO = v; };
function codigo(etiqueta, lineas) {
  const ls = Array.isArray(lineas) ? lineas : [lineas];
  if (!CODIGO_OSCURO) {
    return [
      new Paragraph({ children: [new TextRun({ text: etiqueta, font: F.mono, size: 15, color: C.mut, bold: true })], spacing: { before: 60, after: 40 }, keepNext: true }),
      new Table({
        width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO], layout: TableLayoutType.FIXED, borders: SIN_BORDES,
        rows: [new TableRow({ cantSplit: true, children: [celda(ls.map((l) => new Paragraph({
          children: [new TextRun({ text: l, font: F.mono, size: 17, color: l.trim().startsWith('#') ? C.mut : C.navy })],
          spacing: { after: 0, line: 260 },
        })), { w: ANCHO, fill: C.gris, margins: { top: 140, bottom: 140, left: 220, right: 160 },
          borders: { left: { style: BorderStyle.SINGLE, size: 18, color: ACENTO }, top: NADA, bottom: NADA, right: NADA } })] })],
      }),
      espacio(140),
    ];
  }
  const barra = '0F2236';
  return [
    new Table({
      width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO], layout: TableLayoutType.FIXED, borders: SIN_BORDES,
      rows: [
        new TableRow({ cantSplit: true, children: [celda(new Paragraph({ keepNext: true, spacing: { after: 0 }, children: [
          new TextRun({ text: '●  ●  ●     ', size: 12, color: '3D5674' }),
          new TextRun({ text: etiqueta.toUpperCase(), font: F.mono, size: 14, bold: true, color: '9DC2EA', characterSpacing: 20 }),
        ] }), { w: ANCHO, fill: barra, margins: { top: 80, bottom: 80, left: 220, right: 160 } })] }),
        new TableRow({ cantSplit: true, children: [celda(ls.map((l) => new Paragraph({
          children: [new TextRun({ text: l, font: F.mono, size: 17, color: l.trim().startsWith('#') ? '8FA6C0' : 'EAF3FA' })],
          spacing: { after: 0, line: 270 },
        })), { w: ANCHO, fill: C.navy, margins: { top: 160, bottom: 180, left: 220, right: 160 } })] }),
      ],
    }),
    espacio(160),
  ];
}

// ---- imágenes ----
function figura(ruta, leyenda, o = {}) {
  const { w, h } = sizeOf(ruta);
  const maxPx = o.maxPx || 600; // 600 px ≈ 15,9 cm
  const ancho = Math.min(maxPx, o.px || maxPx);
  const alto = Math.round((h / w) * ancho);
  NUM_FIG++;
  return [
    new Paragraph({ children: [new ImageRun({ type: 'png', data: fs.readFileSync(ruta), transformation: { width: ancho, height: alto },
      altText: { title: leyenda, description: leyenda, name: leyenda } })],
    indent: o.indent ? { left: o.indent } : undefined, spacing: { before: 80, after: 60 }, keepNext: true, alignment: o.centro ? AlignmentType.CENTER : AlignmentType.LEFT }),
    new Paragraph({ children: [new TextRun({ text: `Figura ${NUM_FIG}. `, bold: true, size: 16, color: C.mut }), new TextRun({ text: leyenda, size: 16, color: C.mut })],
      indent: o.indent ? { left: o.indent } : undefined, spacing: { after: 120 }, alignment: o.centro ? AlignmentType.CENTER : AlignmentType.LEFT }),
    new Paragraph({ children: [], spacing: { after: 0, line: 120 } }),
  ];
}

function capturaPendiente(texto, o = {}) {
  const rayas = { style: BorderStyle.DASHED, size: 6, color: 'B8C2CC' };
  const ancho = ANCHO - (o.indent || 0);
  return [new Table({
    width: { size: ancho, type: WidthType.DXA }, columnWidths: [ancho], layout: TableLayoutType.FIXED, indent: o.indent ? { size: o.indent, type: WidthType.DXA } : undefined,
    borders: SIN_BORDES,
    rows: [new TableRow({ height: { value: 1100, rule: HeightRule.ATLEAST }, cantSplit: true, children: [celda([
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'CAPTURA PENDIENTE', bold: true, size: 15, color: C.mut, characterSpacing: 40 })], spacing: { after: 50 } }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: runs(texto, { size: 17, color: C.mut }), spacing: { after: 0 } }),
    ], { w: ancho, va: VerticalAlign.CENTER, fill: 'FAFBFC', borders: { top: rayas, bottom: rayas, left: rayas, right: rayas } })] })],
  }), espacio(160)];
}

// ---- pasos numerados: número en caja ("01") y texto al lado ----
const ANCHO_NUM = 820;
// Versión 2 (manual de usuario): número en caja celeste. Versión 3 (despliegue): caja oscura con letra blanca.
let PASO_OSCURO = false;
const setPasoOscuro = (v) => { PASO_OSCURO = v; };
function paso(n, txt, o = {}) {
  const num = typeof n === 'number' ? String(n).padStart(2, '0') : String(n);
  const caja = PASO_OSCURO ? (o.letra ? C.mut : ACENTO) : (o.letra ? C.gris : C.celeste);
  // Un párrafo mínimo después de cada tabla: si dos tablas quedan juntas, Word y LibreOffice las funden en una.
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO_NUM, ANCHO - ANCHO_NUM], layout: TableLayoutType.FIXED,
    borders: SIN_BORDES, indent: { size: 0, type: WidthType.DXA },
    rows: [new TableRow({ cantSplit: true, children: [
      celda(new Paragraph({ keepNext: o.keepNext, alignment: AlignmentType.CENTER, children: [
        new TextRun({ text: num, bold: true, size: PASO_OSCURO ? 24 : 19, font: F.mono, color: PASO_OSCURO ? C.blanco : (o.letra ? C.mut : ACENTO) }),
      ], spacing: { after: 0 } }), { w: ANCHO_NUM, fill: caja, va: VerticalAlign.CENTER, margins: PASO_OSCURO ? { top: 90, bottom: 90, left: 60, right: 60 } : { top: 50, bottom: 50, left: 60, right: 60 },
        borders: { top: { style: BorderStyle.SINGLE, size: 4, color: 'FFFFFF' }, bottom: { style: BorderStyle.SINGLE, size: 40, color: 'FFFFFF' }, left: NADA, right: { style: BorderStyle.SINGLE, size: 48, color: 'FFFFFF' } } }),
      celda(new Paragraph({ keepNext: o.keepNext, children: typeof txt === 'string' ? runs(txt) : txt, spacing: { after: 0, line: 290 } }),
        { w: ANCHO - ANCHO_NUM, va: VerticalAlign.CENTER, margins: { top: 50, bottom: 50, left: 160, right: 0 } }),
    ] })],
  }), new Paragraph({ children: [], keepNext: o.keepNext, spacing: { before: 0, after: 0, line: 60, lineRule: LineRuleType.EXACT } })];
}

// ---- franja de datos (Rol autorizado | Requisitos | …) en columnas, como en las fichas de referencia ----
function franja(pares, o = {}) {
  const w = Math.floor(ANCHO / pares.length);
  const anchos = pares.map((_, i) => (i === pares.length - 1 ? ANCHO - w * (pares.length - 1) : w));
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos, layout: TableLayoutType.FIXED,
    borders: { top: { style: BorderStyle.SINGLE, size: 4, color: C.linea }, bottom: { style: BorderStyle.SINGLE, size: 4, color: C.linea }, left: NADA, right: NADA, insideHorizontal: NADA, insideVertical: NADA },
    rows: [new TableRow({ cantSplit: true, children: pares.map(([k, v], i) => celda([
      new Paragraph({ keepNext: true, children: [new TextRun({ text: k.toUpperCase(), bold: true, size: 14, color: C.mut, characterSpacing: 30 })], spacing: { after: 50 } }),
      ...(Array.isArray(v) ? v : [new Paragraph({ keepNext: true, children: typeof v === 'string' ? runs(v, { size: 20, bold: true, color: C.navy }) : v, spacing: { after: 0, line: 270 } })]),
    ], { w: anchos[i], margins: { top: 140, bottom: 140, left: i ? 200 : 0, right: 160 } })) })],
  }), espacio(160, true)];
}

// Ficha en bloque de color: etiqueta, título (entra al índice), objetivo y datos en columnas, todo en un bloque.
function fichaBloque({ etiqueta, num, titulo, descripcion, pares, fondo, mono }) {
  const n = pares.length;
  const w = Math.floor((ANCHO - 0) / n);
  const anchos = pares.map((_, i) => (i === n - 1 ? ANCHO - w * (n - 1) : w));
  const borde = { left: { style: BorderStyle.SINGLE, size: 36, color: ACENTO }, top: NADA, bottom: NADA, right: NADA };
  const sep = { top: { style: BorderStyle.SINGLE, size: 4, color: 'FFFFFF' } };
  const titulo2 = h2(num, titulo, { before: 0, mono });
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: anchos, layout: TableLayoutType.FIXED, borders: SIN_BORDES,
    rows: [
      new TableRow({ cantSplit: true, children: [celda([
        new Paragraph({ keepNext: true, spacing: { after: 80 }, children: [
          new TextRun({ text: ` ${etiqueta.toUpperCase()} `, bold: true, size: 14, color: C.blanco, characterSpacing: 40, shading: { type: ShadingType.CLEAR, fill: ACENTO, color: 'auto' } }),
        ] }),
        titulo2,
        ...(descripcion ? [new Paragraph({ keepNext: true, spacing: { after: 0, line: 280 }, children: runs(descripcion, { size: 20, color: C.texto }) })] : []),
      ], { w: ANCHO, span: n, fill: fondo, margins: { top: 240, bottom: 160, left: 300, right: 260 }, borders: borde })] }),
      new TableRow({ cantSplit: true, children: pares.map(([k, v], i) => celda([
        new Paragraph({ keepNext: true, children: [new TextRun({ text: k.toUpperCase(), bold: true, size: 14, color: C.mut, characterSpacing: 30 })], spacing: { after: 50 } }),
        ...(Array.isArray(v) ? v : [new Paragraph({ keepNext: true, children: typeof v === 'string' ? runs(v, { size: 20, bold: true, color: C.navy }) : v, spacing: { after: 0, line: 270 } })]),
      ], { w: anchos[i], fill: fondo, margins: { top: 140, bottom: 220, left: i ? 200 : 300, right: 200 },
        borders: { ...(i === 0 ? borde : { left: NADA, right: NADA, bottom: NADA }), ...sep } })) }),
    ],
  }), espacio(200, true)];
}

// Rótulo de procedimiento ("PROCEDIMIENTO 2.1"), encima del título.
const etiquetaProc = (txt) => new Paragraph({
  keepNext: true, spacing: { before: 420, after: 60 },
  children: [new TextRun({ text: ` ${txt.toUpperCase()} `, bold: true, size: 14, color: ACENTO, characterSpacing: 40, shading: { type: ShadingType.CLEAR, fill: C.celeste, color: 'auto' } })],
});

// ---- ficha (rol, objetivo, requisitos…) ----
function ficha(pares, o = {}) {
  const w1 = 1900, w2 = ANCHO - w1;
  const lin = { style: BorderStyle.SINGLE, size: 4, color: C.linea };
  return [new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [w1, w2], layout: TableLayoutType.FIXED,
    borders: { top: { style: BorderStyle.SINGLE, size: 12, color: o.color || ACENTO }, bottom: lin, left: NADA, right: NADA, insideHorizontal: lin, insideVertical: NADA },
    rows: pares.map(([k, v]) => new TableRow({ cantSplit: true, children: [
      celda(new Paragraph({ keepNext: true, children: [new TextRun({ text: k.toUpperCase(), bold: true, size: 15, color: C.mut, characterSpacing: 25 })], spacing: { after: 0 } }), { w: w1, margins: { top: 80, bottom: 80, left: 0, right: 120 } }),
      celda(Array.isArray(v) ? v : new Paragraph({ keepNext: true, children: typeof v === 'string' ? runs(v, { size: 19 }) : v, spacing: { after: 0, line: 270 } }), { w: w2, margins: { top: 80, bottom: 80, left: 120, right: 0 } }),
    ] })),
  }), espacio(120, true)];
}
const chip = (txt, fondo = ACENTO, color = C.blanco) => new TextRun({ text: ` ${txt} `, bold: true, size: 16, color, shading: { type: ShadingType.CLEAR, fill: fondo, color: 'auto' } });

// ---- encabezado y pie ----
function encabezado(titulo, version) {
  return new Header({ children: [new Paragraph({
    children: [
      new TextRun({ text: `  ${ETIQUETA}  `, bold: true, size: 14, color: C.blanco, characterSpacing: 40, shading: { type: ShadingType.CLEAR, fill: ACENTO, color: 'auto' } }),
      new TextRun({ text: '   ' + titulo, size: 15, color: C.mut }),
      new TextRun({ text: '\t' + version, size: 15, color: C.mut }),
    ],
    tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.linea, space: 6 } },
  })] });
}
function pie(texto) {
  return new Footer({ children: [new Paragraph({
    children: [
      new TextRun({ text: texto, size: 15, color: C.mut }),
      new TextRun({ text: '\tPágina ', size: 15, color: C.mut }), new TextRun({ children: [PageNumber.CURRENT], size: 15, color: C.navy, bold: true }),
      new TextRun({ text: ' de ', size: 15, color: C.mut }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 15, color: C.mut }),
    ],
    tabStops: [{ type: TabStopType.RIGHT, position: ANCHO }],
    border: { top: { style: BorderStyle.SINGLE, size: 4, color: C.linea, space: 6 } },
  })] });
}

// ---- índice con páginas (las calcula build.js en una segunda pasada) ----
function indice(paginas) {
  const out = [
    new Paragraph({ children: [new TextRun({ text: 'Contenido', bold: true, size: 34, color: C.navy })], spacing: { after: 100 } }),
    new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACENTO, space: 1 } }, spacing: { after: 240 } }),
  ];
  for (const e of TOC) {
    const pg = paginas ? String(paginas[e.id] ?? '—') : '00';
    const n1 = e.nivel === 1;
    out.push(new Paragraph({
      children: [new InternalHyperlink({ anchor: e.id, children: [
        new TextRun({ text: e.num, bold: true, color: ACENTO, size: n1 ? 20 : 19 }),
        new TextRun({ text: '\t' + e.titulo, bold: n1, color: n1 ? C.navy : C.texto, size: n1 ? 20 : 19 }),
        new TextRun({ text: '\t' + pg, bold: n1, color: n1 ? C.navy : C.texto, size: n1 ? 20 : 19 }),
      ] })],
      tabStops: [{ type: TabStopType.LEFT, position: n1 ? 560 : 1500 }, { type: TabStopType.RIGHT, position: ANCHO, leader: n1 ? 'none' : 'dot' }],
      indent: { left: n1 ? 560 : 1500, hanging: n1 ? 560 : 940 },
      spacing: { before: n1 ? 200 : 0, after: n1 ? 80 : 60 },
      keepNext: n1,
    }));
  }
  return out;
}

const estilos = {
  default: { document: { run: { font: F.base, size: 20, color: C.texto } } },
  paragraphStyles: [
    { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
      run: { font: F.base, size: 34, bold: true, color: C.navy }, paragraph: { spacing: { before: 0, after: 100 }, keepNext: true, outlineLevel: 0 } },
    { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
      run: { font: F.base, size: 26, bold: true, color: C.navy }, paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, outlineLevel: 1 } },
  ],
};

module.exports = { setPasoOscuro, setCodigoOscuro, d, C, F, ANCHO, NADA, SIN_BORDES, setManual, runs, p, nota, vineta, h1, h2, h3, rotulo, celda, tabla, espacio,
  aviso, codigo, figura, capturaPendiente, paso, ficha, franja, fichaBloque, etiquetaProc, ANCHO_NUM, chip, encabezado, pie, indice, estilos, TOC, get ACENTO() { return ACENTO; } };

// Ficha de metadatos de la portada (idéntica en los dos manuales: parte de la identidad común).
const META = [
  ['Versión', '1.2'], ['Fecha', '11-12-2026'], ['Proyecto', 'Proyecto Integrado TIHV43 · EVA 3'],
  ['Equipo', 'Catalina Cubillos · José Morales (grupo LCS v2)'], ['Ambiente', 'https://lcs-v2.alumnos.itlopez.com'],
];
function metadatos(margenIzq) {
  const { Paragraph: P, TextRun: R, Table: T, TableRow: TR, WidthType: W, TableLayoutType: L, BorderStyle: B } = d;
  const ancho = 11906 - margenIzq - 1134;
  const w = [1700, 1700, ancho - 3400];
  const lin = { style: B.SINGLE, size: 4, color: C.linea };
  const cel = (k, v, i) => celda([
    new P({ children: [new R({ text: k.toUpperCase(), bold: true, size: 14, color: C.mut, characterSpacing: 30 })], spacing: { after: 40 } }),
    new P({ children: [new R({ text: v, size: 19, color: C.navy, bold: i < 2 })], spacing: { after: 0 } }),
  ], { w: w[i], margins: { top: 120, bottom: 120, left: i ? 160 : 0, right: 120 } });
  return new T({
    width: { size: ancho, type: W.DXA }, columnWidths: w, layout: L.FIXED, indent: { size: margenIzq, type: W.DXA },
    borders: { top: { style: B.SINGLE, size: 8, color: C.navy }, bottom: lin, left: NADA, right: NADA, insideHorizontal: lin, insideVertical: NADA },
    rows: [
      new TR({ children: [cel(META[0][0], META[0][1], 0), cel(META[1][0], META[1][1], 1), cel(META[2][0], META[2][1], 2)] }),
      new TR({ children: [celda([
        new P({ children: [new R({ text: 'EQUIPO', bold: true, size: 14, color: C.mut, characterSpacing: 30 })], spacing: { after: 40 } }),
        new P({ children: [new R({ text: META[3][1], size: 19, color: C.navy })], spacing: { after: 0 } }),
      ], { w: w[0] + w[1], span: 2, margins: { top: 120, bottom: 120, left: 0, right: 120 } }), cel(META[4][0], META[4][1], 2)] }),
    ],
  });
}
module.exports.metadatos = metadatos;
