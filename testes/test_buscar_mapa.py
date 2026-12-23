import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from buscar_mapa import problema


def kml(**camadas):
    return "".join(f"<Folder><name>{c}</name>{'<LineString></LineString>' * n}</Folder>" for c, n in camadas.items())


class Buscar(unittest.TestCase):
    def test_mudanca_normal_passa(self):
        self.assertIsNone(problema(kml(A=100, B=50), kml(A=98, B=60, C=1)))

    def test_camada_que_some_ou_esvazia_para(self):
        self.assertIn("B", problema(kml(A=100, B=2), kml(A=100)))
        self.assertIn("B", problema(kml(A=100, B=2), kml(A=100, B=0)))

    def test_queda_grande_para(self):
        self.assertIn("150 para 120", problema(kml(A=100, B=50), kml(A=70, B=50)))


if __name__ == "__main__":
    unittest.main()
