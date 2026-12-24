"""Pruebas sin internet para las fuentes del radar y los fallos parciales."""

import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import requests
from scripts import radar as r

DIA = date(2026, 12, 24)
ENERO = r.AGENDA + "enero-2027/"
FICHA = r.AGENDA + "2026/10/27/una-feria/"
BLOG = "https://ejemplo.org/"
VACIO = '<div class="entry-content"></div>'


class Fuentes(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        r.guardar(self.root / "data/eventos.json", [])
        r.guardar(
            self.root / "data/candidatas.json",
            [
                dict(
                    id="prueba",
                    nombre="Blog de prueba",
                    fuente=BLOG,
                    web=BLOG,
                    vigilar=True,
                    inicio="",
                    fin="",
                )
            ],
        )
        self.codigos = {}
        self.visitas = []
        self.espera = "3"
        self.enlace = BLOG
        for objetivo in ("builtins.print", "scripts.radar.time.sleep"):
            p = patch(objetivo)
            self.addCleanup(p.stop)
            self.sleep = p.start()
        p = patch("scripts.radar.requests.get", side_effect=self.peticion)
        p.start()
        self.addCleanup(p.stop)

    def peticion(self, url, **opciones):
        self.assertTrue(opciones.get("verify", True))
        self.visitas.append(url)
        res = requests.Response()
        res.url = self.enlace if url == BLOG else url
        estado = self.codigos.get(url, [200]).pop(0)
        if isinstance(estado, Exception):
            raise estado
        res.status_code = estado
        res.headers["Retry-After"] = self.espera
        res._content = {
            r.AGENDA + "feed/": "<rss><channel/></rss>",
            ENERO: f'<div class="entry-content"><li>30 de Enero – <a href="{FICHA}">Feria Manga</a></li></div>',
            FICHA: '<div class="entry-content"><p>Fecha</p><p>30 de enero de 2027</p></div>',
        }.get(url, VACIO).encode()
        return res

    def test_pausa_y_segundo_intento(self):
        self.codigos[BLOG] = [429, 200]
        d = r.rastrear(self.root, DIA)
        self.assertFalse(d["errores"])
        self.assertEqual(self.visitas.count(BLOG), 2)
        self.sleep.assert_any_call(4)

    def test_limite_persistente(self):
        self.codigos[BLOG] = [429, 429]
        d = r.rastrear(self.root, DIA)
        self.assertEqual(len(d["errores"]), 1)
        self.assertEqual(self.visitas.count(BLOG), 2)
        self.assertIn("429", d["errores"][0]["error"])

    def test_pausa_larga(self):
        self.codigos[BLOG] = [429]
        self.espera = "3600"
        self.assertEqual(len(r.rastrear(self.root, DIA)["errores"]), 1)
        self.assertEqual(self.visitas.count(BLOG), 1)

    def test_ficha_ausente_y_recuperada(self):
        self.codigos[FICHA] = [404, 404, 200]
        d = r.rastrear(self.root, DIA)
        ficha = d["hallazgos"][0]
        self.assertEqual(ficha["fuente"], ENERO)
        self.assertEqual(ficha["nivel"], "Solo agenda")
        self.assertEqual(ficha["ficha_original"], FICHA)
        self.assertFalse(ficha["detalle"])
        self.assertFalse(r.rastrear(self.root, DIA)["altas"])
        recuperada = r.rastrear(self.root, DIA)
        self.assertEqual(len(recuperada["hallazgos"]), 1)
        self.assertTrue(recuperada["hallazgos"][0]["detalle"])
        self.assertEqual(recuperada["hallazgos"][0]["fuente"], FICHA)
        self.assertEqual(recuperada["cambios"], [ficha["id"]])
        self.assertEqual(r.leer(self.root / "data/eventos.json"), [])

    def test_certificado(self):
        self.codigos[r.CIRCUITO] = [requests.exceptions.SSLError("test")]
        d = r.rastrear(self.root, DIA)
        self.assertEqual(self.visitas.count(r.CIRCUITO), 1)
        self.assertIn("HTTPS", d["errores"][0]["error"])
        self.assertTrue(d["altas"])

    def test_redireccion_a_panel(self):
        self.enlace = BLOG + "login_up.php"
        d = r.rastrear(self.root, DIA)
        self.assertEqual(d["revisadas"], 0)
        self.assertIn("panel", d["errores"][0]["error"])
