"""O que mudou no mapa entre duas conversões.

Compara pelo lugar, não pelo id: cada linha nova é medida a cada 250 m, e cada
pedaço procura o que havia ali antes. Assim, dividir, renomear ou redesenhar uma
linha não aparece como mudança, a não ser que a categoria ou o prazo também mudem.
"""
import collections
import math

from links import KM_POR_GRAU, _linhas, distancia

PASSO = 0.25  # km entre as medidas
PERTO_MESMA_RODOVIA = 0.5  # km: folga para linha redesenhada
PERTO_QUALQUER = 0.1  # km: a linha pode ter mudado de nome
MINIMO = 1.0  # km: menos que isso é ajuste de ponta, a não ser que seja o trecho quase todo
SEM_PRAZO = ("duplicada", "gatilho")


def _situacao(p):
    """O que interessa comparar. Em pista dupla e gatilho, prazo não se aplica."""
    s = {"categoria": p["categoria"], "prazo_tipo": None, "prazo": None, "ano_concessao": None}
    if p["categoria"] not in SEM_PRAZO:
        s.update({k: p[k] for k in ("prazo_tipo", "prazo")})
        if p["prazo_tipo"] == "ano_concessao":
            s["ano_concessao"] = p["ano_concessao"]
    return s


def _caixa(f):
    xs, ys = zip(*((x, y) for l in _linhas(f) for x, y in l))
    return min(xs), min(ys), max(xs), max(ys)


def _pontos(f):
    """(ponto, km que ele representa), ao longo da linha."""
    for linha in _linhas(f):
        for (x1, y1), (x2, y2) in zip(linha, linha[1:]):
            km = math.hypot((x2 - x1) * math.cos(math.radians((y1 + y2) / 2)), y2 - y1) * KM_POR_GRAU
            n = max(1, math.ceil(km / PASSO))
            for i in range(n):
                t = (i + 0.5) / n
                yield (x1 + (x2 - x1) * t, y1 + (y2 - y1) * t), km / n


def _no_lugar(ponto, p, caixas):
    """O trecho que ocupa o ponto. No empate de uma emenda, vale o que está na mesma situação."""
    melhor, folga = (math.inf, None), PERTO_MESMA_RODOVIA / 90
    for f, (a, b, c, d) in caixas:
        if not (a - folga <= ponto[0] <= c + folga and b - folga <= ponto[1] <= d + folga):
            continue
        q = f["properties"]
        mesma = q["titulo"] == p["titulo"] or bool(set(q["rodovias"]) & set(p["rodovias"]))
        dist = distancia(ponto, f, PERTO_MESMA_RODOVIA if mesma else PERTO_QUALQUER)
        dist += (0 if mesma else 0.5) + (0 if _situacao(q) == _situacao(p) else 0.05)
        if dist < melhor[0]:
            melhor = (dist, f)
    return melhor[1]


def _trocou(a, b):
    """Mudou de administração? 'RioSP' e 'Motiva RioSP' são a mesma, só com o nome completado."""
    return bool(a and b) and a.lower() not in b.lower() and b.lower() not in a.lower()


def comparar(antes, depois):
    """Lista de mudanças: categoria, prazo, administracao, entrou e saiu."""
    por_id = {f["properties"]["id"]: f for f in antes}
    igual = lambda f, g: g and f["geometry"] == g["geometry"] and all(
        f["properties"][k] == g["properties"][k] for k in ("categoria", "prazo_tipo", "prazo", "ano_concessao", "administracao"))
    mexidos = [f for f in depois if not igual(f, por_id.get(f["properties"]["id"]))]
    atuais = {f["properties"]["id"]: f for f in depois}
    sumidos = [f for f in antes if f["geometry"] != atuais.get(f["properties"]["id"], {}).get("geometry")]
    r = []

    def anotar(tipo, p, km, **x):
        if km < MINIMO and km < 0.8 * p["km"]:
            return
        r.append({"tipo": tipo, "id": p["id"], "titulo": p["titulo"], "administracao": p["administracao"], "ufs": list(p["ufs"]),
                  "km": p["km"] if km > 0.95 * p["km"] else round(km, 1), **x})

    caixas = [(f, _caixa(f)) for f in antes] if mexidos else []
    for f in mexidos:
        p, agora = f["properties"], _situacao(f["properties"])
        havia, donos = collections.Counter(), collections.Counter()
        for ponto, km in _pontos(f):
            g = _no_lugar(ponto, p, caixas)
            havia[tuple(_situacao(g["properties"]).items()) if g else None] += km
            if g:
                donos[g["properties"]["administracao"]] += km
        for era, km in havia.items():
            if era is None:
                anotar("entrou", p, km, para=agora)
            elif dict(era) != agora:
                anotar("categoria" if dict(era)["categoria"] != agora["categoria"] else "prazo", p, km, de=dict(era), para=agora)
        for dono, km in donos.items():
            if _trocou(dono, p["administracao"]):
                anotar("administracao", p, km, de=dono, para=p["administracao"])
    caixas = [(f, _caixa(f)) for f in depois] if sumidos else []
    for f in sumidos:
        p = f["properties"]
        km = sum(k for ponto, k in _pontos(f) if not _no_lugar(ponto, p, caixas))
        if km:
            anotar("saiu", p, km, de=_situacao(p))
    ordem = ("categoria", "entrou", "saiu", "prazo", "administracao")
    return sorted(r, key=lambda m: (ordem.index(m["tipo"]), m["titulo"], -m["km"]))


def registrar(historico, dia, mudancas):
    """Põe as mudanças no topo. Mais de uma atualização no mesmo dia vira um registro só."""
    if not mudancas:
        return historico
    if historico and historico[0]["data"] == dia:
        return [{"data": dia, "mudancas": mudancas + historico[0]["mudancas"]}, *historico[1:]]
    return [{"data": dia, "mudancas": mudancas}, *historico]
