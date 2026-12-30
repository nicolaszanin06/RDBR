#!/usr/bin/env python3
"""Monta public/dados/malha.bin, a malha que a página da viagem usa para achar o caminho entre duas cidades.

Uso:  python3 scripts/malha.py PASTA
Baixa do OpenStreetMap (Overpass) as rodovias principais de cada estado para a PASTA, fora do repositório: uns 330 MB.
Estado já baixado não é pedido de novo. Rode uma vez por ano. O site não depende deste script para ser montado.
Dados © colaboradores do OpenStreetMap, licença ODbL.

Formato: inteiros LEB128 (os com sinal em zigue-zague), coordenadas em 1e-4 grau, cada uma como diferença da anterior.
  nº de cruzamentos; lon e lat de cada um
  nº de arestas; de cada uma: início (diferença da aresta anterior), fim menos início,
  km x 100 dobrado, mais 1 se as pistas são separadas (cada sentido é uma via de mão única no OpenStreetMap), tempo em dezenas de segundos,
  nº de pontos intermediários e lon e lat de cada um
"""
import collections, heapq, json, math, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split()
VELOCIDADE = {"motorway": 105, "trunk": 85, "primary": 72}  # km/h, só para escolher o caminho
SEM_ASFALTO = {"unpaved", "dirt", "ground", "compacted", "gravel", "sand", "earth", "fine_gravel"}
JUNTA_KM = 0.15  # cruzamentos mais perto que isto viram um: pistas separadas e alças de trevo
PONTA_KM = 1.5  # beco menor que isto sai
CORTE_KM = 1.5  # duas pontas soltas, uma na direção da outra, mais perto que isto são a mesma rodovia,
VOLTA_KM = 5  # se o caminho entre elas for maior que isto; senão é só alça de trevo
ILHA_KM = 60  # pedaço solto menor que isto sai
TOLERANCIA_KM = 0.06


def baixar(pasta, uf):
    arq = pasta / f"{uf}.json"
    if arq.exists():
        return
    q = f'[out:json][timeout:180];area["ISO3166-2"="BR-{uf}"][admin_level=4]->.a;way(area.a)[highway~"^(motorway|trunk|primary)(_link)?$"];out geom;'
    for tentativa in range(1, 7):
        try:
            pedido = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "mapa-rodovias"})
            corpo = urllib.request.urlopen(pedido, timeout=240).read()
            r = json.loads(corpo)
            if not r["elements"] or r.get("remark"):
                raise ValueError(r.get("remark", "resposta vazia"))
            arq.write_bytes(corpo)
            return print(uf, len(r["elements"]), "vias")
        except (OSError, ValueError) as e:
            print(uf, "falhou:", str(e)[:90])
            time.sleep(15 * tentativa)
    sys.exit(f"ERRO: não consegui baixar {uf}")


def dist(a, b):
    return math.hypot((a[1] - b[1]) * 111.2, (a[0] - b[0]) * 111.3 * math.cos(math.radians(a[1])))


def velocidade(t):
    if t["highway"].endswith("_link"):
        return 45
    v = 40 if t.get("surface") in SEM_ASFALTO else VELOCIDADE[t["highway"]]
    limite = re.match(r"\d+", t.get("maxspeed", ""))
    return max(int(limite[0]) * 0.95, 30) if limite and 20 <= int(limite[0]) < v else v


def ler(pasta):
    """Arestas (início, fim, km, horas, pontos, pistas separadas) entre cruzamentos, sem mão de direção."""
    vias = {e["id"]: e for uf in UFS for e in json.loads((pasta / f"{uf}.json").read_bytes())["elements"] if e["type"] == "way" and "geometry" in e}
    pos, viz = {}, collections.defaultdict(list)
    for e in vias.values():
        t = e["tags"]
        unica = t.get("oneway") in ("yes", "1", "-1") or t["highway"].startswith("motorway")
        v, g = velocidade(t), [(p["lon"], p["lat"]) for p in e["geometry"]]
        pos.update(zip(e["nodes"], g))
        for a, b, pa, pb in zip(e["nodes"], e["nodes"][1:], g, g[1:]):
            if a != b:
                km = dist(pa, pb)
                viz[a].append((b, km, km / v, km * unica))
                viz[b].append((a, km, km / v, km * unica))
    cruz = {n for n, v in viz.items() if len({x[0] for x in v}) != 2 or len(v) != 2}
    arestas = []
    for n in cruz:
        for b, km, h, sep in viz[n]:
            caminho, antes, em = [n, b], n, b
            while em not in cruz:
                prox = next((x for x in viz[em] if x[0] != antes), None)
                if not prox:
                    break
                km, h, sep, antes, em = km + prox[1], h + prox[2], sep + prox[3], em, prox[0]
                caminho.append(em)
            if n <= em:
                arestas.append((n, em, km, h, caminho, sep > km / 2))
    return pos, arestas


def agrupar(pos, arestas):
    """Cada cruzamento vai para o mais importante que estiver a menos de JUNTA_KM."""
    lado, grade, lider = 0.0016, collections.defaultdict(list), {}
    grau = collections.Counter(n for a in arestas for n in a[:2])
    for n in sorted(grau, key=lambda n: (-grau[n], n)):
        p = pos[n]
        cx, cy = int(p[0] // lado), int(p[1] // lado)
        perto = min(((dist(p, pos[l]), l) for i in (-1, 0, 1) for j in (-1, 0, 1) for l in grade[cx + i, cy + j]), default=(9, None))
        if perto[0] < JUNTA_KM:
            lider[n] = perto[1]
        else:
            lider[n] = n
            grade[cx, cy].append(n)
    return [(lider[a], lider[b], km, h, [pos[lider[a]], *(pos[x] for x in c[1:-1]), pos[lider[b]]], s) for a, b, km, h, c, s in arestas]


def sem_paralelas(arestas):
    """As duas pistas da mesma rodovia viram uma linha só."""
    entre = {}
    for a, b, km, h, g, s in arestas:
        if a == b:
            continue
        if a > b:
            a, b, g = b, a, g[::-1]
        iguais = entre.setdefault((a, b), [])
        for i, x in enumerate(iguais):
            if abs(x[0] - km) < max(0.4, 0.08 * km):
                if h < x[1]:
                    iguais[i] = (km, h, g, s)
                break
        else:
            iguais.append((km, h, g, s))
    return [(a, b, *x) for (a, b), l in entre.items() for x in l]


def ligar_pontas(pos, arestas):
    """Fecha o corte de uma rodovia, comum onde o OpenStreetMap marca a pista como em construção."""
    grau, ponta = collections.Counter(n for e in arestas for n in e[:2]), {}
    for a, b, _, _, g, s in arestas:
        for n, l in ((a, g), (b, g[::-1])):
            if grau[n] == 1:
                antes = next((p for p in l if dist(p, l[0]) > 0.3), l[-1])
                ponta[n] = (l[0], antes, s)

    def alinhada(n, m):
        (p, antes, _), q = ponta[n], ponta[m][0]
        c = math.cos(math.radians(p[1]))
        ux, uy, vx, vy = (p[0] - antes[0]) * c, p[1] - antes[1], (q[0] - p[0]) * c, q[1] - p[1]
        return ux * vx + uy * vy > 0.85 * math.hypot(ux, uy) * math.hypot(vx, vy)

    viz = collections.defaultdict(list)
    for e in arestas:
        viz[e[0]].append((e[1], e[2]))
        viz[e[1]].append((e[0], e[2]))

    def perto(n, m):
        fila, vistos = [(0, n)], set()
        while fila:
            km, x = heapq.heappop(fila)
            if x == m:
                return True
            if x not in vistos:
                vistos.add(x)
                for y, k in viz[x]:
                    if km + k <= VOLTA_KM:
                        heapq.heappush(fila, (km + k, y))
        return False

    pares = sorted((dist(ponta[n][0], ponta[m][0]), n, m) for n in ponta for m in ponta if n < m and abs(ponta[n][0][1] - ponta[m][0][1]) < 0.014)
    novas, usadas = [], set()
    for km, n, m in pares:
        if km > CORTE_KM:
            break
        if n not in usadas and m not in usadas and alinhada(n, m) and alinhada(m, n) and not perto(n, m):
            usadas |= {n, m}
            novas.append((n, m, km, km / 60, [ponta[n][0], ponta[m][0]], ponta[n][2] and ponta[m][2]))
            print(f"  corte de {km:.1f} km ligado em {ponta[n][0][1]:.4f}, {ponta[n][0][0]:.4f}")
    return arestas + novas


def emendar(arestas):
    """Tira os cruzamentos em que só passam duas arestas do mesmo tipo de pista."""
    de, vivas = collections.defaultdict(list), dict(enumerate(arestas))
    for i, e in vivas.items():
        de[e[0]].append(i)
        de[e[1]].append(i)
    novo = len(arestas)
    vira = lambda e: (e[1], e[0], e[2], e[3], e[4][::-1], e[5])
    for n in list(de):
        if len(de[n]) != 2 or de[n][0] == de[n][1]:
            continue
        i, j = de[n]
        e = vivas[i] if vivas[i][1] == n else vira(vivas[i])
        f = vivas[j] if vivas[j][0] == n else vira(vivas[j])
        if e[0] == f[1] or e[5] != f[5]:
            continue
        del vivas[i], vivas[j]
        vivas[novo] = (e[0], f[1], e[2] + f[2], e[3] + f[3], e[4] + f[4][1:], e[5])
        de[e[0]][de[e[0]].index(i)] = novo
        de[f[1]][de[f[1]].index(j)] = novo
        de[n] = []
        novo += 1
    return list(vivas.values())


def sem_ilhas(arestas):
    pai = {}

    def raiz(x):
        pai.setdefault(x, x)
        while pai[x] != x:
            pai[x] = pai[pai[x]]
            x = pai[x]
        return x

    for e in arestas:
        pai[raiz(e[0])] = raiz(e[1])
    km = collections.Counter()
    for e in arestas:
        km[raiz(e[0])] += e[2]
    return [e for e in arestas if km[raiz(e[0])] > ILHA_KM]


def simplificar(p):
    """Douglas-Peucker."""
    fica, pilha, c = {0, len(p) - 1}, [(0, len(p) - 1)], math.cos(math.radians(p[0][1]))
    while pilha:
        a, b = pilha.pop()
        dx, dy = (p[b][0] - p[a][0]) * c, p[b][1] - p[a][1]
        q, maior, onde = dx * dx + dy * dy, TOLERANCIA_KM / 111.2, None
        for i in range(a + 1, b):
            x, y = (p[i][0] - p[a][0]) * c, p[i][1] - p[a][1]
            t = max(0, min(1, (x * dx + y * dy) / q)) if q else 0
            d = math.hypot(x - t * dx, y - t * dy)
            if d > maior:
                maior, onde = d, i
        if onde:
            fica.add(onde)
            pilha += [(a, onde), (onde, b)]
    return [p[i] for i in sorted(fica)]


def gravar(pos, arestas):
    saida = bytearray()

    def u(n):
        while n > 127:
            saida.append(n & 127 | 128)
            n >>= 7
        saida.append(n)

    def pontos(ps, x, y):
        for p in ps:
            nx, ny = round(p[0] * 1e4), round(p[1] * 1e4)
            for d in (nx - x, ny - y):
                u(d * 2 if d >= 0 else -d * 2 - 1)
            x, y = nx, ny

    nos = sorted({n for e in arestas for n in e[:2]}, key=lambda n: (round(pos[n][1], 1), pos[n][0]))
    num = {n: i for i, n in enumerate(nos)}
    u(len(nos))
    pontos((pos[n] for n in nos), 0, 0)
    prontas = sorted(((num[a], num[b], km, h, g, s) if num[a] < num[b] else (num[b], num[a], km, h, g[::-1], s) for a, b, km, h, g, s in arestas), key=lambda e: e[:2])
    u(len(prontas))
    ultimo = 0
    for a, b, km, h, g, s in prontas:
        g = simplificar(g)
        for v in (a - ultimo, b - a, round(km * 100) * 2 + s, round(h * 360), len(g) - 2):
            u(v)
        ultimo = a
        pontos(g[1:-1], round(g[0][0] * 1e4), round(g[0][1] * 1e4))
    (RAIZ / "public/dados/malha.bin").write_bytes(saida)
    print(f"{len(nos)} cruzamentos, {len(prontas)} arestas, {sum(e[2] for e in prontas):.0f} km, {len(saida) >> 10} KB")


def main():
    pasta = Path(sys.argv[1])
    pasta.mkdir(parents=True, exist_ok=True)
    for uf in UFS:
        baixar(pasta, uf)
    pos, arestas = ler(pasta)
    arestas = ligar_pontas(pos, sem_paralelas(agrupar(pos, arestas)))
    for _ in range(4):
        arestas = emendar(arestas)
        grau = collections.Counter(n for e in arestas for n in e[:2])
        arestas = sem_paralelas([e for e in arestas if e[2] >= PONTA_KM or min(grau[e[0]], grau[e[1]]) > 1])
    gravar(pos, sem_ilhas(arestas))


if __name__ == "__main__":
    main()
