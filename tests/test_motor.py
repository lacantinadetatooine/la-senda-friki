import json
import unittest
from datetime import date
from bs4 import BeautifulSoup
from scripts import parser_salones as parser
from scripts import verificar_fechas_oficiales as ver
from scripts.bot_descubrimiento import relevante

class Motor(unittest.TestCase):
    def test_tres_dias(self):
        for texto, dia in [('7-8-9 mayo 2030',7), ('21, 22 y 23 de mayo de 2030',21)]:
            fechas = parser.extraer_fechas_candidatas(texto,date(2030,1,1))
            self.assertEqual(fechas[0],(date(2030,5,dia),date(2030,5,dia+2)))

    def test_texto_incompleto(self):
        self.assertFalse(ver.confirmar_fecha_en_texto('2030-05-07',date(2030,5,7),date(2030,5,9))[0])

    def verificar(self, datos):
        html = '<script type="application/ld+json">'+json.dumps({"@graph":datos})+'</script>'
        return ver.fechas_en_jsonld(BeautifulSoup(html,'html.parser'),'2030-05-07','2030-05-09')

    def test_distintos_eventos(self):
        self.assertFalse(self.verificar([{'@type':'Event','startDate':'2030-05-07'},
                                         {'@type':'Event','endDate':'2030-05-09'}]))

    def test_estado(self):
        evento = {'@type':'Event','startDate':'2030-05-07','endDate':'2030-05-09'}
        self.assertTrue(self.verificar(evento))
        evento['eventStatus']='https://schema.org/EventCancelled'
        with self.assertRaises(ver.CambioDetectado):
            self.verificar(evento)

    def test_ambito(self):
        self.assertTrue(relevante('Saló del còmic Andorra 2031',2030))
        self.assertTrue(relevante('Merkachusta',2030))
        self.assertFalse(relevante('Feria internacional del libro de Monterrey',2030))
        self.assertFalse(relevante('Salón Manga Madrid 2029',2030))
