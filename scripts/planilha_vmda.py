"""Lê a planilha do VMDa por trecho da malha federal, que o DNIT publica uma vez por ano no portal do PNCT.

Uso: python3 scripts/planilha_vmda.py "VMDa 2025.xlsx" 2025
Guarda em dados/pnct-planilha.json os pontos de contagem ("Referencial") que caem nos trechos por gatilho e refaz
public/dados/trafego.json. Os outros valores da planilha são de modelo e chegam a ser o triplo do posto: não use.
"""
import json, re, sys, urllib.parse, urllib.request, zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import trafego

# A planilha não tem o traçado. Ele vem do SNV (Sistema Nacional de Viação) do DNIT, pelo código do trecho.
SNV = "https://geoservicos.inde.gov.br/geoserver/DNIT/ows"
N = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def linhas(caminho):
    """Cada linha da segunda aba, como dicionário pelo nome da coluna."""
    with zipfile.ZipFile(caminho) as z:
        textos = ["".join(t.text or "" for t in s.iter(N + "t")) for s in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        titulos = None
        for r in ET.fromstring(z.read("xl/worksheets/sheet2.xml")).iter(N + "row"):
            v = {re.sub(r"\d", "", c.get("r")): textos[int(c.findtext(N + "v"))] if c.get("t") == "s" else c.findtext(N + "v") for c in r if c.findtext(N + "v")}
            if titulos is None:
                titulos = v
            else:
                yield {titulos[k]: x for k, x in v.items() if k in titulos}


def meio(geometria):
    """Ponto do meio do maior pedaço da linha."""
    l = max(geometria["coordinates"], key=len) if geometria["type"] == "MultiLineString" else geometria["coordinates"]
    return [round(x, 5) for x in l[len(l) // 2]]


def lote(codigos):
    q = {"service": "WFS", "version": "1.1.0", "request": "GetFeature", "typeName": "DNIT:snv_202507a", "outputFormat": "application/json", "srsName": "EPSG:4326",
         "propertyName": "vl_codigo,the_geom", "CQL_FILTER": "vl_codigo IN (%s)" % ",".join(f"'{c}'" for c in codigos)}
    with urllib.request.urlopen(f"{SNV}?{urllib.parse.urlencode(q)}", timeout=50) as r:
        return {f["properties"]["vl_codigo"]: meio(f["geometry"]) for f in json.load(r)["features"]}


def tracado(codigos):
    """{código: ponto do meio}. De 20 em 20, porque o serviço recusa pedido longo."""
    with ThreadPoolExecutor(4) as fila:
        return {k: v for d in fila.map(lote, [codigos[i:i + 20] for i in range(0, len(codigos), 20)]) for k, v in d.items()}


def main():
    caminho, ano = sys.argv[1], int(sys.argv[2])
    feats = json.loads((trafego.RAIZ / "public/dados/trechos.geojson").read_text("utf-8"))["features"]
    alvo = {(r[3:], uf) for f in feats if f["properties"]["categoria"] == "gatilho" for r in f["properties"]["rodovias"] for uf in f["properties"]["ufs"]}
    ref = {}
    for l in linhas(caminho):
        if l.get("classifica") == "Referencial" and l["sg_tipo_tr"] == "B" and (l["vl_br"], l["sg_uf"]) in alvo:
            atual = ref.get(l["vl_codigo"])
            if not atual or float(l["ext_estim"]) > float(atual["ext_estim"]):
                ref[l["vl_codigo"]] = l
    pontos, links = tracado(sorted(ref)), []
    for codigo, l in sorted(ref.items()):
        if codigo not in pontos:
            print(f"AVISO {codigo} não está no traçado do SNV")
            continue
        classes = {nome: {k: round(float(l.get(f"{k}_{s}") or 0)) for k in trafego.EIXOS} for s, nome in (("C", "crescente"), ("D", "decrescente"))}
        link = {"br": l["vl_br"], "uf": l["sg_uf"], "km": round(float(l["km_i_estim"]), 1), "km_fim": round(float(l["km_f_estim"]), 1), "municipio": None, "codigo": codigo, "ponto": pontos[codigo],
                "vmda": {"ano": ano, "dias": None, **{s: sum(c.values()) for s, c in classes.items()}}, "classes": classes}
        if trafego.sobre(link, feats):
            links.append(link)
    if not links:
        sys.exit("ERRO nenhum ponto da planilha caiu nos trechos por gatilho. Nada foi trocado.")
    (trafego.RAIZ / "dados/pnct-planilha.json").write_text(json.dumps({"ano": ano, "links": links}, ensure_ascii=False, indent=1) + "\n", "utf-8", newline="\n")
    print(f"{len(ref)} pontos de contagem nas mesmas rodovias | {len(links)} sobre trechos por gatilho")
    for l in trafego.grava(feats).values():
        for c in l:
            if c["km_fim"] is not None:
                print(f"{c['rodovia']}/{c['uf']} km {c['km']} a {c['km_fim']}: {c['medido']} veículos, {c['estimativa']} equivalentes, gatilho {c['gatilho']}, {c['porcentagem']}%")


if __name__ == "__main__":
    main()
