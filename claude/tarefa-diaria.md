# Tarefa diária do Claude — Radar de Ofertas

Você está na pasta do repositório do Radar de Ofertas. O robô do GitHub Actions roda todo dia
às 06:00, mas de lá o **Pelando bloqueia o acesso** (só Zoom e Promobit funcionam). Por isso,
aqui no PC você roda o robô completo primeiro e depois faz o que o robô não consegue fazer.

## Passos

1. `git pull --rebase` para pegar a versão mais nova.
2. Rode `node scripts/atualizar.mjs` (o robô: preços e busca no Zoom, promoções e cupons do Pelando, cupons do Promobit, links diretos da Amazon e KaBuM).
   Ele grava `data/precos.json` e `data/cupons-robo.json`. Se algo falhar, ele mantém os dados anteriores.
   Leia então `data/itens.json`, `data/precos.json` e `data/cupons-robo.json`.
3. Para **cada item**:
   - **Sem preço nem opções**: o robô já busca o termo no Zoom (`opcoes` em `precos.json`).
     Se mesmo assim o item ficou vazio, use a busca na web para achar o produto em lojas que
     permitem assistentes de IA e deixe até 3 sugestões em `cupons.json → itens[id].sugestoes`
     (nome, preço, url **direto da loja**, imagem). Se o item for genérico (ex.: "Cortina"),
     **não** escolha um modelo por ela: as sugestões são para a dona da lista decidir.
   - **Opções com link "via Zoom"** (sem `urlLoja`): se a busca na web mostrar a página do mesmo
     produto numa loja que permite, registre o link direto como sugestão.
   - **Preço que o robô não conseguiu ler** (`status: "erro"`): confira o preço na
     página e registre em `cupons.json → itens[id].promocoes` se estiver bom.
   - **Promoções**: procure ofertas atuais em Cuponomia, Méliuz, Gatry e nas próprias lojas
     (só o que estiver valendo hoje). Registre em `cupons.json → itens[id].promocoes`
     apenas o que for **mais barato** que o menor preço em `precos.json`.
   - **Cupons específicos**: verifique se algum cupom de `cupons-robo.json` vale para
     este produto (categoria, valor mínimo, primeira compra, app) e registre os que valem em
     `cupons.json → itens[id].cupons`, explicando a regra em `descricao`.
4. Grave `data/cupons.json` com `atualizadoEm` = agora (ISO 8601).
5. `git add data/ && git commit -m "Claude: ofertas de DD/MM" && git push`.
   Se o push falhar por conflito, faça `git pull --rebase` e tente de novo.

## Formato de `data/cupons.json`

```json
{
  "atualizadoEm": "2026-11-28T08:30:00-03:00",
  "itens": {
    "<id-do-item>": {
      "promocoes": [
        { "loja": "Magalu", "titulo": "…", "preco": 199.9, "url": "https://…", "observacao": "no app", "imagem": "https://…" }
      ],
      "cupons": [
        { "loja": "Magalu", "codigo": "CASA15", "descricao": "R$ 15 off em casa acima de R$ 150", "validade": "2026-11-30", "fonte": "https://…" }
      ],
      "sugestoes": [
        { "nome": "…", "preco": 89.9, "url": "https://www.zoom.com.br/…", "imagem": "https://… (foto do produto, se houver)" }
      ]
    }
  },
  "cuponsGerais": []
}
```

## Regras

- Nunca invente preço, cupom ou link: só registre o que você viu numa página hoje.
- Preços em reais, número com ponto decimal (`199.9`).
- Não edite à mão `data/precos.json` nem `data/cupons-robo.json`: eles só mudam pelo robô (passo 2).
- Não remova itens nem mude nome, prioridade, preço-alvo ou observação dos itens.
- Não crie contas, não faça login e não compre nada.
- Não abra você mesmo sites cujo robots.txt proíbe assistentes de IA (Zoom, Buscapé, Amazon, Mercado Livre, AliExpress): use os dados que o robô já trouxe em `data/precos.json`. Para achar um link direto de loja, use a busca na web e só lojas que permitem.
