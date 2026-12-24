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
<div class="elementor-inner-column"><h2>Persona Uno</h2>Foto · 20 € Firma · 25 €</div>
<div class="elementor-inner-column"><h2>Persona Dos</h2>Foto · 20 €</div>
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
        eventos = inv.leer(self.ruta)
        inv.recopilar(eventos, HOY, self.urls.__getitem__)
        inv.guardar(self.ruta, eventos)
        return [ev["invitados"] for ev in inv.leer(self.ruta)]

    def test_fuentes_y_firmas(self):
        c, j = self.cargar()
        self.assertEqual([x["nombre"] for x in c], ["Persona Uno", "Persona Dos"])
        self.assertIn("25 €", c[0]["firma"])
        self.assertIsNone(c[1]["firma"])
        self.assertIn("ambos días", j[0]["firma"])
        self.assertTrue(j[0]["fuente"].endswith("/yoshitaka-amano/"))
        self.assertEqual([c, j], self.cargar())

    def test_sorteo_estable_ante_reordenacion_y_altas(self):
        lista = [{"nombre": f"Persona {i}"} for i in range(10)]
        nombres = inv.elegir_avance(CIFI, lista, None)
        self.assertEqual(len(set(nombres)), 3)
        self.assertEqual(nombres, inv.elegir_avance(CIFI, lista[::-1], None))
        anterior = {"edicion": CIFI, "nombres": nombres}
        lista += [{"nombre": "Nueva persona"}]
        self.assertEqual(nombres, inv.elegir_avance(CIFI, lista, anterior))
        restantes = [x for x in lista if x["nombre"] != nombres[1]]
        otros = inv.elegir_avance(CIFI, restantes, anterior)
        self.assertEqual(otros[:2], [nombres[0], nombres[2]])
        self.assertEqual(len(otros), 3)
        self.assertNotIn(nombres[1], otros)
        self.assertEqual(
            inv.elegir_avance(MADRID, lista, anterior),
            inv.elegir_avance(MADRID, lista, None),
        )

    def test_solo_avance_publico_y_sin_pistas_en_logs(self):
        self.urls[inv.FUENTES[CIFI][1]] = CARTEL.replace(
            "<h2>Invitados anteriores",
            "".join(
                f'<div class="elementor-inner-column"><h2>Persona {i}</h2>Firma · 30 €</div>'
                for i in range(7)
            )
            + "<h2>Invitados anteriores",
        )
        self.urls[inv.FUENTES[MADRID][1]] = LISTA.replace(
            "Yoshitaka Amano", "Nombre pendiente"
        )

        def ejecutar():
            inv.actualizar(self.base, HOY, self.urls.__getitem__)
            ev, j = inv.leer(self.ruta)
            self.assertNotIn("avanceInvitados", j)
            self.assertNotIn("invitados", ev)
            self.assertNotIn("revisionInvitados", ev)
            self.assertEqual(len(ev["avanceInvitados"]["nombres"]), 3)
            self.assertNotIn("firma", self.ruta.read_text())
            informe = inv.leer(self.base / "logs/invitados.json")
            self.assertEqual(informe["ediciones"][1]["pendientes"], 1)
            for reg in informe["ediciones"]:
                self.assertEqual(set(reg), {"id", "pendientes", "error"})
            return ev["avanceInvitados"]

        a = ejecutar()
        self.assertEqual(a, ejecutar())
        inv.actualizar(
            self.base, HOY, lambda url: (_ for _ in ()).throw(requests.Timeout())
        )
        b = inv.leer(self.ruta)[0]["avanceInvitados"]
        self.assertEqual(a["nombres"], b["nombres"])
        self.assertTrue(b["pendiente"])

    def test_rechaza_fichas_completas_y_avances_invalidos(self):
        ev = self.eventos[0]
        ev.update(
            nombre="Evento", categoria="manga", enlaceExterno=inv.FUENTES[ev["id"]][1]
        )
        a = {"edicion": CIFI, "nombres": ["Ana"]}
        with patch.object(validar_eventos, "RUTA_EVENTOS", self.ruta):
            inv.guardar(self.ruta, [dict(ev, avanceInvitados=a)])
            validar_eventos.main()
            for cambio in (
                {"invitados": [{"nombre": "Persona"}]},
                {"revisionInvitados": {}},
                {"avanceInvitados": dict(a, firma="25 €")},
                {"avanceInvitados": dict(a, edicion=MADRID)},
                {"avanceInvitados": dict(a, nombres=["Ana", "Bea", "Caro", "Dora"])},
                {"avanceInvitados": dict(a, nombres=[{"nombre": "Ana"}])},
            ):
                inv.guardar(self.ruta, [dict(ev, **cambio)])
                with self.subTest(cambio=cambio), self.assertRaises(SystemExit):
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

        eventos = inv.leer(self.ruta)
        inv.recopilar(eventos, HOY, desconectado)
        for e in eventos:
            self.assertTrue(e["invitados"])
            self.assertTrue(e["revisionInvitados"]["pendiente"])

    def test_cancelacion_no_se_anuncia(self):
        self.cargar()
        self.urls[inv.FUENTES[CIFI][1]] = CARTEL.replace(
            "Foto · 20 € Firma", "Cancelada la visita · Firma"
        )
        self.assertEqual([x["nombre"] for x in self.cargar()[0]], ["Persona Dos"])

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
