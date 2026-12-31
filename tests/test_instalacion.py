"""Instalación bajo la ruta de proyecto de GitHub Pages."""
import json
import struct
import unittest
from pathlib import Path
from urllib.parse import urljoin

from bs4 import BeautifulSoup


RAIZ = Path(__file__).resolve().parents[1]
BASE = "https://lacantinadetatooine.github.io/la-senda-friki/"
APP = json.loads((RAIZ / "manifest.webmanifest").read_text(encoding="utf-8"))


class Instalacion(unittest.TestCase):
    def test_ambito_y_accesos(self):
        for campo in ("scope", "start_url", "id"):
            self.assertEqual(urljoin(BASE, APP[campo]), BASE)
        self.assertEqual(APP["display"], "standalone")
        for acceso in APP["shortcuts"]:
            self.assertTrue(urljoin(BASE, acceso["url"]).startswith(BASE))

    def test_iconos(self):
        medidas = set()
        for icono in APP["icons"]:
            datos = (RAIZ / icono["src"]).read_bytes()
            self.assertEqual(datos[:8], b"\x89PNG\r\n\x1a\n")
            ancho, alto = struct.unpack(">II", datos[16:24])
            self.assertEqual(icono["sizes"], f"{ancho}x{alto}")
            medidas.add((ancho, alto))
        self.assertTrue({(192, 192), (512, 512)} <= medidas)

    def test_paginas_comparten_identidad(self):
        for pagina in RAIZ.glob("*.html"):
            with self.subTest(pagina=pagina.name):
                doc = BeautifulSoup(pagina.read_text(encoding="utf-8"), "html.parser")
                self.assertEqual(doc.select_one('link[rel="manifest"]')["href"], "manifest.webmanifest")
                icono = doc.select_one('link[rel="apple-touch-icon"]')["href"]
                self.assertEqual(struct.unpack(">II", (RAIZ / icono).read_bytes()[16:24]), (180, 180))
