import json, sys, tempfile, unittest, zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import converter as c


class Nomes(unittest.TestCase):
    def test_rodovias(self):
        self.assertEqual(c.rodovias("SP-330/BR-050"), ["SP-330", "BR-050"])
        self.assertEqual(c.rodovias("BR-163/364"), ["BR-163", "BR-364"])
        self.assertEqual(c.rodovias("Contorno de Fundão"), [])

    def test_prazo(self):
        self.assertEqual(c.prazo("BR-101 (X) - até mar/2028"), ("data", "2028-03", None, None))
        self.assertEqual(c.prazo("BR-116 (X) - até o 5º ano de concessão")[:3], ("ano_concessao", None, 5))
        self.assertEqual(c.prazo("BR-386 (X) - até fev/2029 (adiamento em análise)")[3], "adiamento_em_analise")
        self.assertEqual(c.prazo("SP-294 (Eixo SP) - até jun/2029 (data proposta)"), ("data", "2029-06", None, "data_proposta"))
        self.assertEqual(c.prazo("SP-073 (DER-SP) - prazo a definir")[0], "a_definir")

    def test_descricao(self):
        d = c.descricao("Prazo do PER: até mar/2029 (3º ano de concessão).<br>Segmento no PER: km 1,0 a 11,5 (GO), 10,5 km.<br>Fonte: PER do contrato (jul/2025), p. 12. Início da concessão: 01/04/2026. Consulta em dez/2026.")
        self.assertEqual((d["km_per"], d["fonte"], d["inicio_concessao"], d["ano_concessao"], d["notas"]), (10.5, "PER do contrato (jul/2025), p. 12", "2026-04-01", 3, []))

    def test_gatilho(self):
        g = lambda t: c.descricao(f"Duplicação prevista somente se o tráfego atingir o gatilho do {t}. Sem data.")["gatilho_vdmaeq"]
        self.assertEqual(g("PER: 9.265 a 11.015 veículos equivalentes por dia, nos dois sentidos somados"), {"min": 9265, "max": 11015, "por_sentido": False, "equivalente": True})
        self.assertEqual(g("PER: 14.100 veículos equivalentes por dia por sentido"), {"min": 14100, "max": 14100, "por_sentido": True, "equivalente": True})
        self.assertEqual(g("contrato: 5.000 veículos por dia em qualquer dos sentidos"), {"min": 5000, "max": 5000, "por_sentido": True, "equivalente": False})


class Exportacao(unittest.TestCase):
    def test_data_vem_de_dentro_do_kmz(self):
        with tempfile.TemporaryDirectory() as d:
            kmz = Path(d) / "x.kmz"
            with zipfile.ZipFile(kmz, "w") as z:
                z.writestr(zipfile.ZipInfo("doc.kml", (2026, 12, 22, 15, 54, 28)), "<kml/>")
            self.assertEqual(c.data_exportacao(kmz), "2026-12-22")
            with zipfile.ZipFile(kmz, "w") as z:
                z.writestr(zipfile.ZipInfo("doc.kml"), "<kml/>")
            self.assertIsNone(c.data_exportacao(kmz))


class Dados(unittest.TestCase):
    """Conferem o resultado publicado. Rode o converter.py antes."""

    @classmethod
    def setUpClass(cls):
        cls.p = [f["properties"] for f in json.loads((RAIZ / "public/dados/trechos.geojson").read_text("utf-8"))["features"]]

    def test_ids_unicos(self):
        self.assertEqual(len({p["id"] for p in self.p}), len(self.p))

    def test_ufs_somam_km(self):
        for p in self.p:
            self.assertAlmostEqual(sum(p["ufs"].values()), p["km"], delta=0.5, msg=p["id"])

    def test_prazo_so_em_prevista_e_obra(self):
        self.assertLessEqual({p["categoria"] for p in self.p if p["prazo"]}, {"prevista", "em_obras"})


if __name__ == "__main__":
    unittest.main()
