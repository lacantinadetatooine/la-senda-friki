import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import bot_descubrimiento as bot
from scripts import radar as r
from scripts import validar_eventos

HOY = date(2026, 12, 24)
U = "https://eventosfrikis.com/2026/12/12/nueva/"
EMPTY = '<div class="entry-content"></div>'


class Radar(unittest.TestCase):
    def setUp(self):
        silencio = patch("builtins.print")
        silencio.start()
        self.addCleanup(silencio.stop)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for k in ("eventos", "candidatas"):
            r.guardar(self.root / f"data/{k}.json", r.leer(r.BASE / f"data/{k}.json"))
        self.eventos = self.root / "data/eventos.json"
        self.sel = self.root / "data/seleccion.json"

    def fetch(self, u):
        if u.endswith("/feed/"):
            return "<rss><channel/></rss>"
        if u.endswith("/enero-2027/"):
            return f'<div class="entry-content"><li>10 y 11 de Enero – <a href="{U}">Salón Manga de Prueba</a></li></div>'
        if u == U:
            return '<div class="entry-content"><p>Fecha</p><p>10 y 11 de enero de 2027</p><p>Lugar</p><p>Parque, Prueba</p></div>'
        return EMPTY

    def test_fuera_de_la_lista_y_sin_duplicar(self):
        antes = self.eventos.read_bytes()
        uno = r.rastrear(self.root, HOY, self.fetch)
        dos = r.rastrear(self.root, HOY, self.fetch)
        self.assertEqual(len(uno["altas"]), 1)
        self.assertEqual(dos["altas"], [])
        self.assertEqual(dos["hallazgos"][0]["recinto"], "Parque, Prueba")
        self.assertEqual(antes, self.eventos.read_bytes())

    def test_conflicto(self):
        d = r.rastrear(
            self.root,
            HOY,
            lambda u: self.fetch(u).replace("enero de 2027", "enero de 2026"),
        )
        self.assertEqual(d["hallazgos"][0]["nivel"], "Conflicto")

    def test_ignorar_publicada(self):
        r.guardar(
            self.eventos,
            [dict(nombre="Salón Manga de Prueba 2027", fechaInicioISO="2027-01-10")],
        )
        self.assertFalse(r.rastrear(self.root, HOY, self.fetch)["altas"])

    def test_circuito(self):
        self.assertEqual(
            list(r.circuito('<a href="https://mangafest.es/otra"><img></a>'))[0][0],
            "Mangafest Otra",
        )

    def test_filtrar(self):
        self.assertFalse(r.sin_ruido("Taller de videojuegos"))
        self.assertFalse(r.ficha_segura("https://ejemplo.org/2027/01/01/comic/"))
        self.assertTrue(r.tema_de("Merkachusta"))
        self.assertTrue(r.tema_de("Festival de bruixes Barcelona"))

    def test_sin_permiso_no_publica(self):
        self.assertEqual(r.incorporar(self.root, HOY), [])
        r.guardar(self.sel, ["inventada@2027-03-01"])
        with self.assertRaises(ValueError):
            r.incorporar(self.root, HOY)

    def test_aceptar_una_sola_vez(self):
        c = dict(
            id="prueba",
            nombre="Salón de prueba",
            tema="Cómic",
            ciudad="Madrid",
            comunidad="Comunidad de Madrid",
            pais="ES",
            inicio="2027-02-26",
            fin="2027-02-27",
            nivel="Contraste oficial",
            web="https://example.org/",
            recinto="Ejemplo",
        )
        r.guardar(self.root / "data/candidatas.json", [c])
        base = r.leer(self.eventos)
        r.guardar(self.sel, ["prueba@2027-02-26"])
        self.assertEqual(len(r.incorporar(self.root, HOY)), 1)
        self.assertEqual(r.incorporar(self.root, HOY), [])
        nuevas = r.leer(self.eventos)
        self.assertEqual(len(nuevas), len(base) + 1)
        for original in base:
            self.assertIn(original, nuevas)
        with patch.object(validar_eventos, "RUTA_EVENTOS", str(self.eventos)):
            validar_eventos.main()

    def test_esperar_y_reintentar(self):
        err = HTTPError(
            "https://news.google.com/", 429, "límite", {"Retry-After": "10"}, None
        )
        with (
            patch.object(bot, "fetch_url", side_effect=[err, ("ok", 200)]),
            patch.object(bot.time, "sleep") as espera,
        ):
            self.assertEqual(bot.descargar_rss("x"), "ok")
            espera.assert_called_once_with(11)

    def test_aplazar(self):
        err = HTTPError(
            "https://news.google.com/", 429, "límite", {"Retry-After": "600"}, None
        )
        with patch.object(bot, "fetch_url", side_effect=err) as f:
            with self.assertRaises(bot.LimiteRSS):
                bot.descargar_rss("x")
            self.assertEqual(f.call_count, 1)

    def test_caida_parcial(self):
        def caida(u):
            if u == U:
                raise ValueError("no responde")
            return self.fetch(u)

        res = r.rastrear(self.root, HOY, caida)
        self.assertEqual(len(res["errores"]), 1)
        self.assertFalse(res["hallazgos"][0]["detalle"])

    def test_no_repetir_una_alerta_publicada_en_dos_canales(self):
        def rss(u):
            if u.endswith("/feed/"):
                return f"<rss><channel><item><title>Salón Manga de Prueba</title><link>{U}</link><description>Nombre Salón manga Fecha 10 y 11 de enero de 2027 Horario</description></item></channel></rss>"
            return self.fetch(u)

        self.assertEqual(len(r.rastrear(self.root, HOY, rss)["hallazgos"]), 1)

    def test_rotacion(self):
        self.assertNotEqual(bot.busquedas_extra(1), bot.busquedas_extra(2))
        self.assertTrue(bot.relevante("Festival de videojuegos en Andalucía", 2026))

    def test_promocion_al_catalogo(self):
        data = r.rastrear(self.root, HOY, self.fetch)
        r.guardar(self.root / "data/candidatas.json", data["hallazgos"])
        self.assertFalse(r.rastrear(self.root, HOY, self.fetch)["hallazgos"])
