"""Incluye el cruce del pasaporte en la batería habitual de pruebas."""
import shutil
import subprocess
import unittest
from pathlib import Path


class PruebasFirmas(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Se necesita Node para probar el navegador")
    def test_coincidencias_y_mochila(self):
        raiz = Path(__file__).resolve().parents[1]
        pruebas = sorted((raiz / "tests").glob("*.test.mjs"))
        subprocess.run(
            ["node", "--test", *pruebas],
            cwd=raiz,
            check=True,
        )
