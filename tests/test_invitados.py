import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from bs4 import BeautifulSoup
import requests
from scripts import invitados as inv, validar_eventos

HOY = date(2026, 12, 24)
CIFI = "cifimad-2027-02-26"
MADRID = "japan-weekend-madrid-feb-2027"
CARTEL = """<main><h1>Invitados estrella 2027</h1>
<div class="elementor-inner-column"><h2>Tim Dry</h2>Foto · 20 € Firma · 25 €</div>
<div class="elementor-inner-column"><h2>Camilo García</h2>Foto · 20 €</div>
<h2>Invitados anteriores</h2><h2>Invitada de 2026</h2></main>"""
CAB = """<header><div class="header-edition"><a class="header-city-name">Madrid</a>
<strong>13 y 14 de febrero de 2027</strong></div></header>"""
LISTA = (
    CAB
    + """<main><div class="guest-grid"><a class="guest-card" href="/madrid/invitados/yoshitaka-amano/">
<span>Artista</span><strong>Yoshitaka Amano</strong></a></div></main>"""
)
FICHA = CAB + "<main><h1>Yoshitaka Amano .</h1>Una sesión de firmas cada día.</main>"


def sopa(texto):
    return BeautifulSoup(texto, "html.parser")


class Invitados(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.ruta = self.base / "data/eventos.json"
        self.eventos = [
            dict(
                id=k, estado="CONFIRMADO", fechaInicioISO=a, fechaFinISO=b, invitados=[]
            )
            for k, a, b in [
                (CIFI, "2027-02-26", "2027-02-28"),
                (MADRID, "2027-02-13", "2027-02-14"),
            ]
        ]
        inv.guardar(self.ruta, self.eventos)
        self.urls = {
            inv.FUENTES[CIFI][1]: CARTEL,
            inv.FUENTES[MADRID][1]: LISTA,
            inv.FUENTES[MADRID][1] + "yoshitaka-amano/": FICHA,
        }
        printer = patch("builtins.print")
        printer.start()
        self.addCleanup(printer.stop)

    def cargar(self):
        inv.actualizar(self.base, HOY, self.urls.__getitem__)
        return [ev["invitados"] for ev in inv.leer(self.ruta)]

    def test_fuentes_y_firmas(self):
        c, j = self.cargar()
        self.assertEqual([x["nombre"] for x in c], ["Tim Dry", "Camilo García"])
        self.assertIn("25 €", c[0]["firma"])
        self.assertIsNone(c[1]["firma"])
        self.assertIn("ambos días", j[0]["firma"])
        self.assertTrue(j[0]["fuente"].endswith("/yoshitaka-amano/"))
        self.assertEqual([c, j], self.cargar())

    def test_fichas_publicas_sin_creditos(self):
        for lista in self.cargar():
            for persona in lista:
                self.assertEqual(set(persona), {"id", "nombre", "alias", "funcion", "fuente", "firma"})

    def test_rechaza_creditos_en_datos_publicos(self):
        self.cargar()
        eventos = inv.leer(self.ruta)
        for ev in eventos:
            ev.update(nombre="Evento", categoria="manga", enlaceExterno=inv.FUENTES[ev["id"]][1])
        inv.guardar(self.ruta, eventos)
        with patch.object(validar_eventos, "RUTA_EVENTOS", self.ruta):
            validar_eventos.main()
            for campo in ("obras", "sagas", "creditos"):
                with self.subTest(campo=campo), self.assertRaises(SystemExit):
                    persona = eventos[0]["invitados"][0]
                    persona[campo] = ["Obra"]
                    inv.guardar(self.ruta, eventos)
                    persona.pop(campo)
                    validar_eventos.main()

    def test_archivo_y_mes_distinto(self):
        for url in self.urls:
            self.urls[url] = self.urls[url].replace("2027", "2026")
        self.assertEqual(self.cargar(), [[], []])
        self.assertFalse(
            inv.coincide_jw(
                sopa(CAB.replace("febrero", "septiembre")),
                self.eventos[1],
                inv.FUENTES[MADRID][1],
            )
        )

    def test_sin_horario_no_inventa_firma(self):
        for url in self.urls:
            self.urls[url] = self.urls[url].replace(
                "Una sesión de firmas cada día", "No habrá sesión de firmas cada día"
            )
        self.assertIsNone(self.cargar()[1][0]["firma"])

    def test_enlace_fuera_de_la_sede_queda_en_revision(self):
        self.urls[inv.FUENTES[MADRID][1]] = LISTA.replace(
            "/madrid/", "https://otro.example/"
        )
        self.assertFalse(self.cargar()[1])

    def test_no_importa_anteriores_si_se_pierde_separador(self):
        self.urls[inv.FUENTES[CIFI][1]] = CARTEL.split("<h2>Invitados anteriores")[0]
        self.assertFalse(self.cargar()[0])

    def test_sin_red_conserva_y_avisa(self):
        self.cargar()

        def desconectado(url):
            raise requests.Timeout()

        inv.actualizar(self.base, HOY, desconectado)
        for e in inv.leer(self.ruta):
            self.assertTrue(e["invitados"])
            self.assertTrue(e["revisionInvitados"]["pendiente"])

    def test_cancelacion_no_se_anuncia(self):
        self.cargar()
        self.urls[inv.FUENTES[CIFI][1]] = CARTEL.replace(
            "Foto · 20 € Firma", "Cancelada la visita · Firma"
        )
        self.assertEqual([x["nombre"] for x in self.cargar()[0]], ["Camilo García"])

    def test_ficzone_limite_historico(self):
        pieza = '<article class="fz-guest"><h3>Artista</h3><a href="/guests/artista">Perfil</a></article>'
        pagina = (
            '<main><h1>Invitados 2027</h1><section id="ya-estuvieron">'
            + pieza
            + "</section></main>"
        )
        ev = self.eventos[0]
        fuente = "https://www.ficzone.com/invitados"
        self.assertFalse(inv.ficzone(sopa(pagina), ev, fuente)[0])
        nueva = pagina.replace(
            "</h1>", "</h1><section>Confirmados 2027" + pieza + "</section>"
        )
        self.assertEqual(len(inv.ficzone(sopa(nueva), ev, fuente)[0]), 1)

    def test_salon_y_comic_barcelona_descartan_2026(self):
        for tipo in ("salon", "comic"):
            html = '<header>Mayo 2027</header><h2>Invitados 2026</h2><a class="font-body-bold">Invitados 2026</a>'
            self.assertEqual(inv.vigilar(sopa(html), self.eventos[0], tipo), ([], []))
            self.assertTrue(
                inv.vigilar(sopa(html.replace("2026", "2027")), self.eventos[0], tipo)[
                    1
                ]
            )

    def test_no_toca_listas_manuales(self):
        self.eventos[0]["invitados"] = [{"nombre": "Manual"}]
        self.eventos[1]["invitadosBloqueados"] = True
        inv.guardar(self.ruta, self.eventos)
        self.cargar()
        self.assertEqual(inv.leer(self.ruta), self.eventos)

    def test_respeta_alias_al_actualizar(self):
        self.cargar()
        eventos = inv.leer(self.ruta)
        eventos[0]["invitados"][0]["alias"] = ["Alias de prueba"]
        inv.guardar(self.ruta, eventos)
        self.assertEqual(self.cargar()[0][0]["alias"], ["Alias de prueba"])

    def test_429_suspende_el_mismo_host(self):
        otro = dict(self.eventos[1], id="japan-weekend-bilbao-feb-2027")
        inv.guardar(self.ruta, [self.eventos[1], otro])
        visitas = []

        def limite(url):
            visitas.append(url)
            r = requests.Response()
            r.status_code = 429
            raise requests.HTTPError("HTTP 429", response=r)

        datos = inv.actualizar(self.base, HOY, limite)
        self.assertEqual(len(visitas), 1)
        self.assertTrue(all("error" in x for x in datos["ediciones"]))
