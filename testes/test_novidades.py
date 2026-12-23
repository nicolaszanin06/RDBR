import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from novidades import comparar, registrar


def trecho(tid, categoria, x1, x2, titulo="SP-333", lat=-21.0, prazo=None, adm="DER-SP"):
    """Cada 0,01 grau tem perto de 1 km."""
    return {"properties": {"id": tid, "titulo": titulo, "rodovias": [titulo], "categoria": categoria, "administracao": adm, "ufs": {"SP": 1},
                           "km": round((x2 - x1) * 103.8, 1), "prazo_tipo": "data" if prazo else None, "prazo": prazo, "ano_concessao": None},
            "geometry": {"type": "LineString", "coordinates": [[x1, lat], [(x1 + x2) / 2, lat], [x2, lat]]}}


def resumo(antes, depois):
    return [(m["tipo"], m["id"], round(m["km"])) for m in comparar(antes, depois)]


class Novidades(unittest.TestCase):
    obra = trecho("a", "em_obras", -49.0, -48.8, prazo="2030-01")

    def test_sem_mudanca(self):
        self.assertEqual(resumo([self.obra], [self.obra]), [])

    def test_renomear_redesenhar_e_dividir_nao_e_novidade(self):
        self.assertEqual(resumo([self.obra], [trecho("b", "em_obras", -49.0, -48.8, titulo="Contorno", prazo="2030-01")]), [])
        self.assertEqual(resumo([self.obra], [trecho("b", "em_obras", -49.0, -48.8, lat=-21.002, prazo="2030-01")]), [])
        self.assertEqual(resumo([self.obra], [trecho("b", "em_obras", -49.0, -48.9, prazo="2030-01"), trecho("c", "em_obras", -48.9, -48.8, prazo="2030-01")]), [])

    def test_parte_da_obra_entregue(self):
        depois = [trecho("b", "duplicada", -49.0, -48.95), trecho("a", "em_obras", -48.95, -48.8, prazo="2030-01")]
        self.assertEqual(resumo([self.obra], depois), [("categoria", "b", 5)])
        m = comparar([self.obra], depois)[0]
        self.assertEqual((m["de"]["categoria"], m["para"]["categoria"]), ("em_obras", "duplicada"))

    def test_obra_entregue_emendada_na_pista_dupla_que_ja_existia(self):
        antes = [trecho("d", "duplicada", -49.3, -49.0), self.obra]
        self.assertEqual(resumo(antes, [trecho("e", "duplicada", -49.3, -48.8)]), [("categoria", "e", 21)])

    def test_prazo_administracao_entrada_e_saida(self):
        self.assertEqual(resumo([self.obra], [trecho("a", "em_obras", -49.0, -48.8, prazo="2031-01")]), [("prazo", "a", 21)])
        self.assertEqual(resumo([self.obra], [trecho("a", "em_obras", -49.0, -48.8, prazo="2030-01", adm="Ecovias")]), [("administracao", "a", 21)])
        self.assertEqual(resumo([self.obra], [trecho("a", "em_obras", -49.0, -48.8, prazo="2030-01", adm="Novo DER-SP")]), [])
        self.assertEqual(resumo([], [self.obra]), [("entrou", "a", 21)])
        self.assertEqual(resumo([self.obra], []), [("saiu", "a", 21)])

    def test_ajuste_de_ponta_nao_conta(self):
        self.assertEqual(resumo([self.obra], [trecho("a", "em_obras", -49.0, -48.795, prazo="2030-01")]), [])

    def test_mesmo_dia_vira_um_registro(self):
        h = registrar(registrar([], "2026-01-01", ["x"]), "2026-01-01", ["y"])
        self.assertEqual(h, [{"data": "2026-01-01", "mudancas": ["y", "x"]}])
        self.assertEqual(registrar(h, "2026-01-02", []), h)


if __name__ == "__main__":
    unittest.main()
