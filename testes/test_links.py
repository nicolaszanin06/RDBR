import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from links import lembrar, resolver


def trecho(tid, titulo, *pontos):
    return {"properties": {"id": tid, "titulo": titulo, "rodovias": [titulo] if "-" in titulo else []},
            "geometry": {"type": "LineString", "coordinates": [list(p) for p in pontos]}}


class Links(unittest.TestCase):
    antigo = trecho("velho", "SP-333", (-49, -21), (-48.8, -21), (-48.6, -21))

    def muda(self, *novos, memoria=None):
        return resolver(lembrar(memoria or {}, [self.antigo], novos), novos)

    def test_renomeado_no_mesmo_lugar(self):
        self.assertEqual(self.muda(trecho("novo", "Contorno", (-49, -21), (-48.6, -21))), {"velho": "novo"})

    def test_dividido_vai_para_a_parte_do_meio(self):
        self.assertEqual(self.muda(trecho("a", "SP-333", (-49, -21), (-48.9, -21)), trecho("b", "SP-333", (-48.9, -21), (-48.6, -21))), {"velho": "b"})

    def test_cruzamento_com_outra_rodovia_perde_para_a_mesma(self):
        self.assertEqual(self.muda(trecho("outra", "BR-153", (-48.8, -22), (-48.8, -20)), trecho("mesma", "SP-333", (-49, -21.01), (-48.6, -21.01))), {"velho": "mesma"})

    def test_apagado_nao_vai_para_qualquer_lugar(self):
        self.assertEqual(self.muda(trecho("longe", "SP-333", (-47, -21), (-46, -21))), {})

    def test_segunda_mudanca_continua_valendo(self):
        meio = [trecho("meio", "SP-333", (-49, -21), (-48.6, -21))]
        memoria = lembrar({}, [self.antigo], meio)
        fim = [trecho("fim", "SP-333", (-49, -21), (-48.5, -21))]
        self.assertEqual(resolver(lembrar(memoria, meio, fim), fim), {"velho": "fim", "meio": "fim"})

    def test_id_que_voltou_nao_precisa_de_desvio(self):
        self.assertEqual(self.muda(self.antigo, memoria={"velho": {"titulo": "SP-333", "rodovias": [], "ponto": [-48.8, -21]}}), {})


if __name__ == "__main__":
    unittest.main()
