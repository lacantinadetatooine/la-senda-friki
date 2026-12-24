import unittest
from scripts.actualizar_carteles import es_cartel_no_confirmado


class Carteles(unittest.TestCase):
    def provisional(self, archivo, contexto=""):
        return es_cartel_no_confirmado({"estado": "CONFIRMADO"},
            "https://ejemplo.es/uploads/2026/11/"+archivo, contexto, 2027)[0]

    def test_valencia(self):
        self.assertFalse(self.provisional("Cartel-Comic-27-scaled.jpg"))

    def test_madrid(self):
        self.assertTrue(self.provisional("CartelFeriaComic26_a4_AF_rgb-724x1024.jpg"))

    def test_ambiguo(self):
        self.assertTrue(self.provisional("Cartel-Comic-27-scaled.jpg", "Edición 2026"))

    def test_numeracion_generica(self):
        self.assertTrue(self.provisional("foto-27.jpg"))
        self.assertTrue(self.provisional("cartel-01.jpg"))

    def test_anio_completo(self):
        self.assertFalse(self.provisional("cartel-2027.webp"))
