#!/usr/bin/env python3
"""Calcula onde fica cada quilômetro dos dispositivos que o contrato localiza só pelo km.

Uso:  python3 scripts/posicao_do_km.py
Lê dados/dispositivos-transcritos.txt e grava dados/posicoes-do-km.json, que o dispositivos.py usa.
Rode só quando entrar linha nova sem coordenada; ele consulta apenas os quilômetros que faltam.

A posição vem do serviço de localização do DNIT (SNV). A quilometragem do SNV e a das placas não batem sempre,
então o desvio é corrigido pela mediana das cinco placas mais próximas no OpenStreetMap, quando há ao menos três
a até 12 km. Mesmo assim é aproximada: o erro comum é de algumas centenas de metros e pode passar de 1 km.
"""
import concurrent.futures, json, math, re, statistics, time, urllib.error, urllib.parse, urllib.request

from dispositivos import POSICOES, chave_km, transcritos

DNIT = "https://servicos.dnit.gov.br/sgplan/apigeo/rotas/espacializarponto"
AGENTE = {"User-Agent": "mapa-rodovias"}
PLACAS_NO_OSM = {"MS": False}  # em 12/2026 não havia placa de km mapeada nas rodovias de MS; mude quando houver


def abre(pedido, espera):
    for falta in (2, 1, 0):
        try:
            with urllib.request.urlopen(pedido, timeout=espera) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 or not falta:
                raise
        except (urllib.error.URLError, TimeoutError):
            if not falta:
                raise
        time.sleep(4)


def ponto(br, uf, km):
    """Posição do km no SNV, ou None quando o DNIT não tem esse km."""
    url = f"{DNIT}?" + urllib.parse.urlencode({"br": br, "tipo": "B", "uf": uf, "cd_tipo": "null", "data": "2026-01-01", "km": round(km, 3)})
    try:
        return json.loads(abre(urllib.request.Request(url, headers=AGENTE), 12))["geometry"]["coordinates"][0]
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
    except (ValueError, KeyError):  # às vezes responde texto solto em vez de 404
        pass
    return None


def placas(br, pontos):
    lons, lats = [p[1] for p in pontos], [p[2] for p in pontos]
    q = f"[out:json][timeout:60];node[highway=milestone][distance]({min(lats) - .02},{min(lons) - .02},{max(lats) + .02},{max(lons) + .02});out;"
    pedido = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": q}).encode(), AGENTE)
    nos = json.loads(abre(pedido, 90))["elements"]
    for n in nos:
        km = re.fullmatch(r"\D*(\d+(?:[.,]\d+)?)\D*", n["tags"]["distance"])
        if km and br in n["tags"].get("ref", br):
            yield float(km[1].replace(",", ".")), n["lon"], n["lat"]


def km_no_snv(lon, lat, pontos):
    """Distância até o traçado e o quilômetro do SNV ali. Os pontos estão de km em km."""
    cos, melhor = math.cos(math.radians(lat)), (math.inf, 0)
    for (k0, x0, y0), (k1, x1, y1) in zip(pontos, pontos[1:]):
        if k1 - k0 > 1:
            continue
        ax, ay, dx, dy = (x0 - lon) * cos * 111.32, (y0 - lat) * 111.32, (x1 - x0) * cos * 111.32, (y1 - y0) * 111.32
        t = max(0, min(1, -(ax * dx + ay * dy) / ((dx * dx + dy * dy) or 1)))
        melhor = min(melhor, (math.hypot(ax + t * dx, ay + t * dy), k0 + t))
    return melhor


def desvio(km, medidos):
    """Mediana das cinco placas mais próximas, com um voto por quilômetro (há placa dos dois lados e placa repetida)."""
    por_km = {}
    for k, d in medidos:
        por_km.setdefault(round(k), []).append(d)
    perto = [statistics.median(ds) for k, ds in sorted(por_km.items(), key=lambda m: abs(m[0] - km))[:5] if abs(k - km) <= 12]
    return statistics.median(perto) if len(perto) >= 3 else 0


def main():
    guardadas = json.loads(POSICOES.read_text("utf-8")) if POSICOES.exists() else {}
    faltam = {}
    for d in transcritos():
        if d["lon"] is None and chave_km(d) not in guardadas:
            faltam.setdefault((d["rodovia"], d["uf"]), set()).add(d["km"])
    for (rodovia, uf), kms in faltam.items():
        br = rodovia[-3:]
        with concurrent.futures.ThreadPoolExecutor(6) as varios:
            faixa = range(max(0, int(min(kms)) - 12), int(max(kms)) + 13)
            pontos = PLACAS_NO_OSM.get(uf, True) and [(k, *p) for k, p in zip(faixa, varios.map(lambda k: ponto(br, uf, k), faixa)) if p]
            medidos = set()
            for km, lon, lat in placas(br, pontos) if pontos else []:
                longe, no_snv = km_no_snv(lon, lat, pontos)
                if longe < 0.4 and abs(no_snv - km) < 4:
                    medidos.add((km, round(no_snv - km, 3)))
            kms = sorted(kms)
            # No começo e no fim da rodovia o km corrigido pode não existir; aí vale o do contrato.
            achados = list(varios.map(lambda k: ponto(br, uf, k + desvio(k, medidos)) or ponto(br, uf, k), kms))
        for km, p in zip(kms, achados):
            if p:
                guardadas[f"{rodovia}/{uf} {km}"] = [round(p[0], 5), round(p[1], 5)]
        print(f"{rodovia}/{uf}: {len(kms)} km, {len(medidos)} placas, maior correção {max(abs(desvio(k, medidos)) for k in kms):.2f} km, sem posição: {[k for k, p in zip(kms, achados) if not p]}", flush=True)
        POSICOES.write_text(json.dumps(dict(sorted(guardadas.items())), ensure_ascii=False, indent=0) + "\n", "utf-8", newline="\n")


if __name__ == "__main__":
    main()
