"""Links antigos de trechos.

O id de um trecho muda quando a linha é renomeada, redesenhada ou dividida. Aqui
fica a memória dos ids que já existiram (dados/links-antigos.json) e, a cada
conversão, a procura de quem ocupa hoje o lugar de cada um.
"""
import math

KM_POR_GRAU = 111.2
PERTO_MESMA_RODOVIA = 2.0  # km: a linha pode ter sido redesenhada
PERTO_QUALQUER = 0.3  # km: mudou de nome, mas está no mesmo lugar


def _linhas(f):
    g = f["geometry"]
    return [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]


def ancora(f):
    """O que guardar de um trecho para achá-lo depois: título, rodovias e um ponto no meio dele."""
    linha = max(_linhas(f), key=len)
    p = f["properties"]
    return {"titulo": p["titulo"], "rodovias": p["rodovias"], "ponto": list(linha[len(linha) // 2])}


def distancia(ponto, f, limite):
    """Km do ponto até a linha do trecho; infinito se passar do limite."""
    lon, lat = ponto
    kx, folga, menor = KM_POR_GRAU * math.cos(math.radians(lat)), limite / 90, math.inf
    for linha in _linhas(f):
        for (x1, y1), (x2, y2) in zip(linha, linha[1:]):
            if min(x1, x2) - folga > lon or max(x1, x2) + folga < lon or min(y1, y2) - folga > lat or max(y1, y2) + folga < lat:
                continue
            ax, ay, bx, by = (x1 - lon) * kx, (y1 - lat) * KM_POR_GRAU, (x2 - lon) * kx, (y2 - lat) * KM_POR_GRAU
            dx, dy = bx - ax, by - ay
            t = max(0, min(1, -(ax * dx + ay * dy) / ((dx * dx + dy * dy) or 1)))
            menor = min(menor, math.hypot(ax + t * dx, ay + t * dy))
    return menor if menor <= limite else math.inf


def lembrar(memoria, antes, depois):
    """Acrescenta à memória os trechos que existiam antes e sumiram. O que já está nela não muda."""
    atuais = {f["properties"]["id"] for f in depois}
    novos = {f["properties"]["id"]: ancora(f) for f in antes if f["properties"]["id"] not in atuais}
    return dict(sorted({**novos, **memoria}.items()))


def resolver(memoria, feats):
    """{id antigo: id atual}. Fica de fora quem voltou a existir ou não tem substituto por perto."""
    atuais, links = {f["properties"]["id"] for f in feats}, {}
    for velho, a in memoria.items():
        if velho in atuais:
            continue
        def mesma(f):
            p = f["properties"]
            return p["titulo"] == a["titulo"] or bool(set(p["rodovias"]) & set(a["rodovias"]))
        for candidatos, limite in (([f for f in feats if mesma(f)], PERTO_MESMA_RODOVIA), (feats, PERTO_QUALQUER)):
            d, novo = min(((distancia(a["ponto"], f, limite), f["properties"]["id"]) for f in candidatos), default=(math.inf, None))
            if d < math.inf:
                links[velho] = novo
                break
    return links
