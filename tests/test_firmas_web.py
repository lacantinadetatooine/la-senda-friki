"""Incluye el cruce del pasaporte en la batería habitual de pruebas."""
import shutil
import subprocess
import unittest
from pathlib import Path


class PruebasFirmas(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Se necesita Node para probar el navegador")
    def test_coincidencias_y_mochila(self):
        subprocess.run(
            ["node", "--test", "tests/coincidencias.test.mjs", "tests/lectura.test.mjs", "tests/codigos.test.mjs", "tests/coleccion.test.mjs"],
            cwd=Path(__file__).resolve().parents[1],
            check=True,
        )
