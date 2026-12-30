"""Las imágenes de la agenda son ilustraciones de la web, una por categoría."""
import json
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

from scripts import validar_eventos

RAIZ = Path(__file__).resolve().parents[1]
EVENTOS = json.loads((RAIZ / "data/eventos.json").read_text(encoding="utf-8"))


class Ilustraciones(unittest.TestCase):
    def test_categoria_con_svg_local(self):
        css = (RAIZ / "ui/agenda.css").read_text(encoding="utf-8")
        for categoria in validar_eventos.CATEGORIAS_VALIDAS:
            with self.subTest(categoria=categoria):
                nombre = categoria + ".svg"
                self.assertRegex(css, rf'\.art-{categoria}\s*\{{[^}}]*url\("{categoria}\.svg"\)')
                svg = ElementTree.parse(RAIZ / "ui" / nombre)
                for nodo in svg.iter():
                    self.assertNotEqual(nodo.tag.split("}")[-1], "image")
                    for atributo, valor in nodo.attrib.items():
                        if atributo.endswith("href"):
                            self.assertTrue(valor.startswith("#"))

    def test_agenda_sin_carteles(self):
        for evento in EVENTOS:
            self.assertFalse(any(k.startswith("cartel") for k in evento), evento["id"])
        self.assertFalse(any((RAIZ / "carteles").glob("*.*")))

    def test_no_readmitir_campos_antiguos(self):
        for campo in ("cartel", "cartelOrigenUrl", "cartelProvisional"):
            with self.subTest(campo=campo), patch.object(
                validar_eventos.json, "load", return_value=[{**EVENTOS[0], campo: "antiguo"}]
            ), redirect_stdout(StringIO()) as salida, self.assertRaises(SystemExit):
                validar_eventos.main()
            self.assertIn("campos de cartel", salida.getvalue())
