const fs = require('fs');
const { execFileSync } = require('child_process');
const L = require('./lib.js');
const { d } = L;
const SALIDA = require('path').join(__dirname, '..') + '/';
fs.mkdirSync(SALIDA, { recursive: true });

function documento(m, paginas) {
  L.setManual(m.acento, m.etiqueta);
  L.setCodigoOscuro(!!m.codigoOscuro);
  L.setPasoOscuro(!!m.pasoOscuro);
  const cuerpo = m.cuerpo();             // llena el índice
  const indice = L.indice(paginas);
  return new d.Document({
    creator: 'Catalina Cubillos, José Morales', title: m.titulo, description: m.titulo,
    styles: L.estilos,
    sections: [
      { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 } } },
        children: m.portada() },
      { properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1500, bottom: 1250, left: 1247, right: 1134, header: 600, footer: 560 } } },
        headers: { default: L.encabezado(m.titulo.split(' · ')[1], 'Versión 1.2 · 11-12-2026') },
        footers: { default: L.pie('Proyecto Integrado TIHV43 · INACAP · Grupo LCS v2') },
        children: [...indice, ...cuerpo] },
    ],
  });
}

async function generar(m) {
  const ruta = SALIDA + m.archivo + '.docx';
  const tmp = '/tmp/mb/'; fs.mkdirSync(tmp, { recursive: true });
  // 1.ª pasada: medir en qué página queda cada título
  fs.writeFileSync(tmp + 'p1.docx', await d.Packer.toBuffer(documento(m, null)));
  execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', tmp, tmp + 'p1.docx'], { stdio: 'ignore' });
  const n = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [tmp + 'p1.pdf']).toString())[1]);
  const norm = (s) => s.replace(/\s+/g, '').toLowerCase();
  const textos = [];
  for (let i = 1; i <= n; i++) textos.push(norm(execFileSync('pdftotext', ['-f', i, '-l', i, tmp + 'p1.pdf', '-']).toString()));
  const inicio = textos.findIndex((t) => t.includes('contenido')) + 1; // saltar portada e índice
  const paginas = {};
  let desde = inicio;
  for (const e of L.TOC) {
    const clave = norm(e.titulo);
    for (let i = desde; i < n; i++) if (textos[i].includes(clave)) { paginas[e.id] = i + 1; desde = i; break; }
  }
  const faltan = L.TOC.filter((e) => !paginas[e.id]).map((e) => e.num + ' ' + e.titulo);
  // 2.ª pasada con las páginas reales
  fs.writeFileSync(ruta, await d.Packer.toBuffer(documento(m, paginas)));
  execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', SALIDA, ruta], { stdio: 'ignore' });
  console.log(m.archivo, 'páginas:', n, faltan.length ? 'SIN PÁGINA: ' + faltan.join(' | ') : 'índice completo');
}

(async () => { for (const a of process.argv.slice(2)) await generar(require('./' + a)); })();
