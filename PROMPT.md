Leia o CLAUDE.md inteiro, rode `python3 scripts/converter.py` e os testes, e olhe `referencia/prototipo` (abra com um servidor local). O protótipo mostra o clima visual e a interação que eu aprovei; os dados dele estão velhos e o código não precisa ser reaproveitado.

Quero a primeira versão publicável do site do meu Mapa de Rodovias Duplicadas do Brasil. Antes de escrever código, me mostre um plano curto (estrutura de pastas, dependências, como fica no celular e no computador) e espere meu ok.

## Tecnologia
- Vite + TypeScript + MapLibre GL JS, sem framework de interface, a menos que você me convença no plano. Consulte a documentação das versões atuais antes de usar as APIs.
- Mapa de fundo: OpenFreeMap (não pede chave), com a URL do estilo em um único arquivo de configuração, porque o serviço não garante disponibilidade. Mantenha a atribuição visível. Se o fundo não carregar, as rodovias e os estados (`dados/uf.geojson`) têm de aparecer mesmo assim.
- Site estático, pronto para o GitHub Pages, funcionando também em subpasta.

## O que a primeira versão precisa ter
1. **Mapa** com as cinco categorias, legenda que liga e desliga cada uma e mostra os km, e linhas legíveis do Brasil inteiro até o zoom de cidade.
2. **Clique ou toque em um trecho** abre a ficha: título, categoria, administração, estados, extensão, prazo com o aviso de que é limite contratual, segmento e página do PER, gatilho quando houver e notas. A área de toque tem de ser maior que a linha.
3. **Filtros** por estado, rodovia, administração e prazo ("até o ano X", vencido, sem data). O mapa e os totais acompanham. Um botão limpa tudo.
4. **Busca** por rodovia, administração, contorno ou cidade (`public/dados/cidades.json`), sem ligar para acento, hífen ou maiúscula: "br116", "BR 116" e "BR-116" dão no mesmo.
5. **Link compartilhável**: trecho aberto, filtros e posição do mapa ficam na URL. O botão voltar do navegador funciona.
6. **Lista dos trechos filtrados**, navegável pelo teclado, para quem não consegue usar o mapa.
7. **Página "Sobre"**: o que é cada categoria, o que é PER, como os prazos são calculados, critérios do mapa, limitações, data de atualização (`resumo.json`), contato e link para o My Maps.
8. **Compartilhamento**: título, descrição e imagem de prévia para WhatsApp e redes.

## Qualidade
- Celular primeiro: a maioria vai abrir pelo WhatsApp. No celular, a ficha e os filtros sobem de baixo e não escondem o mapa inteiro.
- Carregamento rápido no 4G. O GeoJSON tem cerca de 2 MB (0,5 MB comprimido); mostre um estado de carregamento e um erro claro com "tentar de novo".
- Contraste, foco visível, rótulos para leitor de tela e respeito a "reduzir movimento".
- Escape todo texto que vem dos dados.
- Teste de verdade em 390 px e 1440 px, com capturas de tela, e confira o console sem erros.
- Confira que os km da legenda sem filtro batem com `resumo.json`.

## Automação
GitHub Actions que, a cada push na `main`, roda o conversor, os testes e o build, e publica no GitHub Pages. Se o conversor der ERRO, não publica. Quero só trocar `dados/mapa.kmz` e fazer push para atualizar o site. Escreva no README esse passo a passo.

## Fora desta versão
Dispositivos previstos (retornos, viadutos, passarelas), páginas por rodovia e linha do tempo. Só não feche a porta para eles na estrutura.

## Como trabalhar
Vá em etapas pequenas, com commit em cada uma: base e mapa, ficha, filtros e busca, URL, lista e Sobre, celular e acessibilidade, publicação. Mostre o resultado depois do mapa com a ficha e espere meu retorno antes de seguir.

Me pergunte antes de começar: o nome e o domínio do site, o contato que vai aparecer, o link do My Maps e o nome do repositório. Não publique nem faça push sem eu confirmar.
