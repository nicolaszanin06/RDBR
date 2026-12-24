"""Compara os trechos por gatilho com o tráfego medido pelo DNIT no PNCT (Plano Nacional de Contagem de Tráfego).

Uso: python3 scripts/trafego.py
Baixa os postos que ficam sobre os trechos por gatilho para dados/pnct.json e refaz public/dados/trafego.json.
Rode uma ou duas vezes por ano, ou quando entrar trecho por gatilho novo. O conversor não acessa o DNIT:
ele só refaz o cruzamento com o que está em dados/pnct.json.
"""
import datetime, json, math, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
API = "https://servicos.dnit.gov.br/dadospnct-api/api/v1/coletaContinua"
LONGE = 0.5  # km entre o posto e a linha
DIAS_MINIMOS = 240  # ano com menos dias contados que isso não representa a média anual
# Peso de cada veículo no volume equivalente, igual nos PERs da Way-262, Way-153, Way-364, Via Cristais e 116 Sertões
# (volume I, 3.2.3) e da Ecovias Cerrado (tabela 5):
# carro 1; caminhão e ônibus de 2 e 3 eixos 1,5; de 4 a 6 eixos 2; 7 eixos ou mais 2,5.
# Os postos só separam leves, pesados até 5 eixos e pesados com 6 ou mais. Por isso o resultado é uma faixa.
GRUPOS = {"leves": (1, 1), "pesados5": (1.5, 2), "pesados6": (2, 2.5)}
# A planilha do VMDa separa por eixos: A 2, B 3, C 4, D 5, E 6, F 7, G 8, H 9; I é carro e J é moto.
EIXOS = {"A": 1.5, "B": 1.5, "C": 2, "D": 2, "E": 2, "F": 2.5, "G": 2.5, "H": 2.5, "I": 1, "J": 0.33}
PESOS = {**GRUPOS, **{k: (p, p) for k, p in EIXOS.items()}}
SENTIDOS = {"Crescente": "crescente", "Decrescente": "decrescente"}


def chave(p):
    return f"br-{p['br']}-{p['uf'].lower()}-{p['km']}"


def dist_linha(ponto, geometria):
    """Distância em km do ponto à linha."""
    x, y = ponto
    kx, melhor = math.cos(math.radians(y)) * 111.2, math.inf
    linhas = [geometria["coordinates"]] if geometria["type"] == "LineString" else geometria["coordinates"]
    for l in linhas:
        for a, b in zip(l, l[1:]):
            ax, ay, bx, by = (a[0] - x) * kx, (a[1] - y) * 111.2, (b[0] - x) * kx, (b[1] - y) * 111.2
            dx, dy = bx - ax, by - ay
            q = dx * dx + dy * dy
            t = max(0, min(1, -(ax * dx + ay * dy) / q)) if q else 0
            melhor = min(melhor, math.hypot(ax + t * dx, ay + t * dy))
    return melhor


def sobre(posto, feats):
    """Trecho por gatilho da mesma rodovia em que o posto está, ou None."""
    perto = [(dist_linha(posto["ponto"], f["geometry"]), i) for i, f in enumerate(feats)
             if f["properties"]["categoria"] == "gatilho" and f"BR-{posto['br']}" in f["properties"]["rodovias"]]
    d, i = min(perto, default=(math.inf, None))
    return feats[i] if d <= LONGE else None


def compara(posto, gatilho, no_posto=None):
    """Volume medido, estimativa em veículos equivalentes e quanto isso é do gatilho, em %."""
    total = {s: posto["vmda"][s] for s in SENTIDOS.values()}
    sentidos = [max(total, key=total.get)] if gatilho["por_sentido"] else list(total)
    medido = sum(total[s] for s in sentidos)
    faixa = None
    if not gatilho["equivalente"]:
        faixa = [medido, medido]
    elif posto["classes"]:
        faixa = [0, 0]
        for s in sentidos:
            c = posto["classes"][s]
            for i in (0, 1):
                faixa[i] += total[s] * sum(n * PESOS[k][i] for k, n in c.items()) / sum(c.values())
    limites = no_posto or [gatilho["min"], gatilho["max"]]
    return {
        "municipio": posto["municipio"], "uf": posto["uf"], "rodovia": f"BR-{posto['br']}", "km": posto["km"], "km_fim": posto.get("km_fim"),
        "ano": posto["vmda"]["ano"], "dias": posto["vmda"]["dias"], "medido": medido,
        "estimativa": [round(v / 100) * 100 for v in faixa] if faixa and gatilho["equivalente"] else None,
        "gatilho": [min(limites), max(limites)], "gatilho_no_posto": no_posto is not None or gatilho["min"] == gatilho["max"],
        "por_sentido": gatilho["por_sentido"], "equivalente": gatilho["equivalente"],
        "porcentagem": [round(100 * faixa[0] / max(limites)), round(100 * faixa[1] / min(limites))] if faixa else None,
    }


def cruza(feats, pnct, nos_postos, planilha=()):
    """{id do trecho: comparações, da mais perto do gatilho para a mais longe}. A planilha só entra onde não há posto."""
    r = {}
    for posto in [*pnct["postos"], *planilha]:
        f = sobre(posto, feats)
        g = f and f["properties"]["gatilho_vdmaeq"]
        if g and not ("km_fim" in posto and any(c["km_fim"] is None for c in r.get(f["properties"]["id"], []))):
            r.setdefault(f["properties"]["id"], []).append(compara(posto, g, nos_postos.get(chave(posto), {}).get("gatilho")))
    for l in r.values():
        l.sort(key=lambda c: -(c["porcentagem"] or [0, 0])[1])
    return dict(sorted(r.items()))


def grava(feats):
    ler = lambda n: json.loads((RAIZ / "dados" / n).read_text("utf-8"))
    pnct = ler("pnct.json")
    saida = {"consultado_em": pnct["consultado_em"], "trechos": cruza(feats, pnct, ler("gatilhos-nos-postos.json"), ler("pnct-planilha.json")["links"])}
    (RAIZ / "public/dados/trafego.json").write_text(json.dumps(saida, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    return saida["trechos"]


def pega(caminho, **parametros):
    url = f"{API}{caminho}?{urllib.parse.urlencode(parametros)}"
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.load(r)
        except (OSError, ValueError):
            if tentativa == 2:
                raise SystemExit(f"ERRO o DNIT não respondeu: {url}. Nada foi trocado.")
            time.sleep(5)


def baixa_posto(f):
    """Último ano com dias suficientes e a soma dos tipos de veículo nos meses desse ano. None se não houver."""
    p = f["properties"]
    anos = [a for a in pega("/vmda", idPosto=p["id"]) if a["diasConsiderados"] >= DIAS_MINIMOS]
    if not anos:
        return None
    u, classes = max(anos, key=lambda a: a["ano"]), {s: dict.fromkeys(GRUPOS, 0) for s in SENTIDOS.values()}
    for m in pega("/chartbar/vmdm/anoMes", id=p["id"]):
        if m["ano"] == u["ano"]:
            c = pega("/chartbar/vmdm", idPosto=p["id"], ano=m["ano"], mes=m["mes"])
            for s, nome in SENTIDOS.items():
                for k in GRUPOS:
                    classes[nome][k] += c.get(k + s) or 0
    completas = all(sum(c.values()) for c in classes.values())
    return {"br": p["br"], "uf": p["uf"], "km": p["km"], "municipio": pega(f"/{p['id']}")["municipio"], "ponto": f["geometry"]["coordinates"],
            "vmda": {"ano": u["ano"], "dias": u["diasConsiderados"], "crescente": u["crescente"], "decrescente": u["decrescente"]},
            "classes": classes if completas else None}


def main():
    feats = json.loads((RAIZ / "public/dados/trechos.geojson").read_text("utf-8"))["features"]
    lista = pega("", historico="false")["features"]
    perto = [f for f in lista if sobre({"ponto": f["geometry"]["coordinates"], "br": f["properties"]["br"]}, feats)]
    if not perto:
        sys.exit("ERRO nenhum posto do PNCT sobre os trechos por gatilho. Nada foi trocado.")
    with ThreadPoolExecutor(4) as fila:
        postos = sorted(filter(None, fila.map(baixa_posto, perto)), key=chave)
    (RAIZ / "dados/pnct.json").write_text(json.dumps({"consultado_em": datetime.date.today().isoformat(), "postos": postos}, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    print(f"{len(lista)} postos no PNCT | {len(perto)} sobre trechos por gatilho | {len(postos)} com dados suficientes")
    for tid, l in grava(feats).items():
        for c in l:
            aviso = "" if c["gatilho_no_posto"] else " (gatilho do posto não conferido no PER; usa a faixa do trecho)"
            print(f"{c['rodovia']} km {c['km']} {c['municipio'] or 'planilha'}/{c['uf']} {c['ano']}: {c['medido']} medidos, estimativa {c['estimativa']}, gatilho {c['gatilho']}, {c['porcentagem']}%{aviso}")


if __name__ == "__main__":
    main()
