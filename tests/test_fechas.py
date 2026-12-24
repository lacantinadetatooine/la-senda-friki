import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import Mock, patch

from scripts import verificar_fechas_oficiales as v


class Fechas(unittest.TestCase):
    url = "https://salon.example/"
    inicio, fin = date(2027, 2, 26), date(2027, 2, 28)
    portada = ('<h6>26 - 28 FEBRERO · FERIA VALENCIA</h6><h2>Carteles 2027</h2>'
               '<a href="/programacion/">Programación</a><a href="/visitar/">Visitar</a>')

    def verificar(self, portada, visita):
        respuestas = [Mock(url=self.url, text=portada), Mock(url=self.url+"visitar/", text=visita)]
        with patch.object(v.requests, "get", side_effect=respuestas) as get, patch.object(v.time, "sleep"):
            ok, _ = v.verificar_url(self.url, self.inicio, self.fin)
            self.assertEqual(get.call_args_list[1].args[0], self.url+"visitar/")
            return ok

    def test_valencia(self):
        self.assertTrue(self.verificar(self.portada, "Hasta el 28/02/2027"))

    def test_otro_anio(self):
        self.assertFalse(self.verificar(self.portada, "Hasta el 28/02/2026"))

    def test_sin_edicion(self):
        self.assertFalse(self.verificar(self.portada.replace("Carteles", "Copyright"), "28/02/2027"))

    def test_fecha_incompleta(self):
        self.assertFalse(self.verificar(self.portada, "Venta de entradas 2027"))

    def test_ediciones_contradictorias(self):
        self.assertFalse(self.verificar(self.portada+"<h2>Edición 2026</h2>", "28/02/2027"))

    def test_conservar_confirmado_y_bloqueado(self):
        with tempfile.TemporaryDirectory() as carpeta:
            eventos = Path(carpeta)/"eventos.json"
            fallos = Path(carpeta)/"fallos.json"
            ev = dict(id="uno", estado="CONFIRMADO", enlaceExterno=self.url,
                      fechaInicioISO=str(self.inicio), fechaFinISO=str(self.fin))
            eventos.write_text(json.dumps([ev, dict(ev,id="dos",estadoBloqueado=True)]))
            with patch.object(v,"RUTA_EVENTOS",str(eventos)), patch.object(v,"RUTA_FALLOS",str(fallos)), \
                 patch.object(v.time,"sleep"), patch.object(v,"verificar_url",return_value=(False,"sin fecha")) as consulta, \
                 patch("builtins.print"):
                for _ in range(3):
                    v.main()
            self.assertEqual(consulta.call_count,3)
            self.assertEqual(json.loads(fallos.read_text()),{"uno":3})
            self.assertEqual(json.loads(eventos.read_text())[0]["estado"],"CONFIRMADO")
