#!/usr/bin/env python3
"""Informe de ejecución de las pruebas de la API (A6): lee los .trx que deja `dotnet test --logger trx` y escribe un
resumen en Markdown, por proyecto y por clase de prueba. El CI lo publica en el resumen del job y como artefacto.

Uso: python3 scripts/resumen-pruebas.py <carpeta-con-trx> > informe.md
"""
import collections
import glob
import os
import sys
import xml.etree.ElementTree as ET

NS = {'t': 'http://microsoft.com/schemas/VisualStudio/TeamTest/2010'}


def leer(ruta):
    raiz = ET.parse(ruta).getroot()
    metodos = {}
    for prueba in raiz.iterfind('.//t:UnitTest', NS):
        metodo = prueba.find('t:TestMethod', NS)
        clase = metodo.get('className', '') if metodo is not None else ''
        metodos[prueba.get('id')] = clase.rsplit('.', 1)[-1]
    resultados = []
    for r in raiz.iterfind('.//t:UnitTestResult', NS):
        resultados.append((metodos.get(r.get('testId'), '?'), r.get('testName'), r.get('outcome'), r.get('duration', '')))
    # Nombre del proyecto de pruebas: el ensamblado que ejecutó las pruebas (Msc.Rbac.Domain.Tests.dll, etc.).
    ensamblado = next((u.get('storage', '') for u in raiz.iterfind('.//t:UnitTest', NS)), '')
    proyecto = os.path.splitext(os.path.basename(ensamblado.replace('\\', '/')))[0] or os.path.basename(ruta)
    return proyecto, resultados


def main():
    carpeta = sys.argv[1] if len(sys.argv) > 1 else 'TestResults'
    archivos = sorted(glob.glob(os.path.join(carpeta, '**', '*.trx'), recursive=True))
    if not archivos:
        print('No se encontraron resultados de pruebas (.trx).')
        return 1
    total = aprobadas = fallidas = 0
    filas, fallas = [], []
    for ruta in archivos:
        proyecto, resultados = leer(ruta)
        por_clase = collections.Counter(c for c, _, _, _ in resultados)
        ok = sum(1 for r in resultados if r[2] == 'Passed')
        mal = [r for r in resultados if r[2] == 'Failed']
        total += len(resultados)
        aprobadas += ok
        fallidas += len(mal)
        filas.append((proyecto, len(resultados), ok, len(mal), por_clase))
        fallas += [(proyecto, *r) for r in mal]

    estado = 'todas aprobadas' if fallidas == 0 else f'{fallidas} fallidas'
    print(f'## Informe de pruebas de la API: {aprobadas} de {total} ({estado})\n')
    print('| Proyecto | Pruebas | Aprobadas | Fallidas |')
    print('|---|---|---|---|')
    for proyecto, n, ok, mal, _ in filas:
        print(f'| {proyecto} | {n} | {ok} | {mal} |')
    print(f'| **Total** | **{total}** | **{aprobadas}** | **{fallidas}** |\n')
    print('### Pruebas por clase\n')
    print('| Proyecto | Clase | Pruebas |')
    print('|---|---|---|')
    for proyecto, _, _, _, por_clase in filas:
        for clase, n in sorted(por_clase.items()):
            print(f'| {proyecto} | {clase} | {n} |')
    if fallas:
        print('\n### Pruebas fallidas\n')
        for proyecto, clase, nombre, _, _ in fallas:
            print(f'- {proyecto} · {clase} · {nombre}')
    return 0 if fallidas == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
