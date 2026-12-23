import contextlib
import io
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import buscar_mapa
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

    def roda(self, respostas):
        """Roda a busca com respostas prontas e devolve o que ficou no arquivo."""
        with tempfile.TemporaryDirectory() as d, mock.patch.object(buscar_mapa, "RAIZ", Path(d)), \
                mock.patch.object(buscar_mapa, "ESPERA", 0), mock.patch.object(sys, "argv", ["x"]), \
                mock.patch.object(buscar_mapa, "baixa", side_effect=respostas), contextlib.redirect_stdout(io.StringIO()):
            arq = Path(d) / "dados/mapa.kmz"
            arq.parent.mkdir()
            with zipfile.ZipFile(arq, "w") as z:
                z.writestr("doc.kml", kml(A=10))
            antigo = arq.read_bytes()
            with contextlib.suppress(SystemExit):
                buscar_mapa.main()
            return arq.read_bytes(), antigo

    def test_resposta_vazia_passageira(self):
        self.assertEqual(self.roda([(b"vazio", kml(Z=0)), (None, None), (b"bom", kml(A=11))])[0], b"bom")

    def test_resposta_vazia_que_persiste_nao_troca_o_mapa(self):
        novo, antigo = self.roda([(b"vazio", kml(Z=0))] * 4)
        self.assertEqual(novo, antigo)


if __name__ == "__main__":
    unittest.main()
