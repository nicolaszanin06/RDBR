import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from trafego import EIXOS, compara, cruza

CLASSES = {"leves": 50, "pesados5": 30, "pesados6": 20}
POSTO = {"br": "153", "uf": "MG", "km": 185.04, "municipio": "Frutal", "ponto": [-49.0, -20.001],
         "vmda": {"ano": 2025, "dias": 250, "crescente": 2000, "decrescente": 3000}, "classes": {"crescente": CLASSES, "decrescente": CLASSES}}
GATILHO = {"min": 10000, "max": 20000, "por_sentido": False, "equivalente": True}


def trecho(tid, titulo="BR-153", categoria="gatilho", lat=-20.0, gatilho=GATILHO):
    return {"properties": {"id": tid, "rodovias": [titulo], "categoria": categoria, "gatilho_vdmaeq": gatilho},
            "geometry": {"type": "LineString", "coordinates": [[-49.1, lat], [-48.9, lat]]}}


class Trafego(unittest.TestCase):
    def test_estimativa_e_uma_faixa(self):
        # 50 leves + 30 x 1,5 + 20 x 2 = 135 a 160 para cada 100 veículos
        c = compara(POSTO, GATILHO)
        self.assertEqual((c["medido"], c["estimativa"]), (5000, [6800, 8000]))
        self.assertEqual((c["porcentagem"], c["gatilho_no_posto"]), ([34, 80], False))

    def test_gatilho_do_posto_vale_mais_que_o_da_linha(self):
        c = compara(POSTO, GATILHO, [16000])
        self.assertEqual((c["gatilho"], c["porcentagem"], c["gatilho_no_posto"]), ([16000, 16000], [42, 50], True))

    def test_por_sentido_usa_o_mais_carregado(self):
        self.assertEqual(compara(POSTO, {**GATILHO, "por_sentido": True})["medido"], 3000)

    def test_sem_tipo_de_veiculo_nao_ha_estimativa_nem_porcentagem(self):
        c = compara({**POSTO, "classes": None}, GATILHO)
        self.assertEqual((c["medido"], c["estimativa"], c["porcentagem"]), (5000, None, None))

    def test_contrato_em_veiculos_comuns_nao_e_convertido(self):
        c = compara(POSTO, {**GATILHO, "max": 10000, "equivalente": False})
        self.assertEqual((c["estimativa"], c["porcentagem"]), (None, [50, 50]))

    def test_planilha_separa_por_eixo_e_so_entra_onde_nao_ha_posto(self):
        classes = {**dict.fromkeys(EIXOS, 0), "I": 1000, "A": 400, "E": 300, "H": 200, "J": 100}
        link = {**POSTO, "km_fim": 200.0, "municipio": None, "vmda": {"ano": 2025, "dias": None, "crescente": 2000, "decrescente": 2000}, "classes": {"crescente": classes, "decrescente": classes}}
        # por sentido: 1000 + 600 + 600 + 500 + 33 = 2733
        c = cruza([trecho("a")], {"postos": []}, {}, [link])["a"]
        self.assertEqual((c[0]["estimativa"], c[0]["km_fim"]), ([5500, 5500], 200.0))
        self.assertEqual([x["km_fim"] for x in cruza([trecho("a")], {"postos": [POSTO]}, {}, [link])["a"]], [None])

    def test_so_casa_com_gatilho_da_mesma_rodovia_e_perto(self):
        pnct = {"postos": [POSTO]}
        self.assertEqual(list(cruza([trecho("a"), trecho("b", "BR-262"), trecho("c", categoria="duplicada")], pnct, {})), ["a"])
        self.assertEqual(cruza([trecho("a", lat=-20.02)], pnct, {}), {})
        self.assertEqual(cruza([trecho("a", gatilho=None)], pnct, {}), {})
        self.assertEqual(cruza([trecho("a")], pnct, {"br-153-mg-185.04": {"gatilho": [16000]}})["a"][0]["gatilho"], [16000, 16000])


if __name__ == "__main__":
    unittest.main()
