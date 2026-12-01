# Tarefa diária do Claude — Radar de Ofertas

Você está na pasta do repositório do Radar de Ofertas. O robô do GitHub Actions roda todo dia
às 06:00, mas de lá o **Pelando bloqueia o acesso** (só Zoom e Promobit funcionam). Por isso,
aqui no PC você roda o robô completo primeiro e depois faz o que o robô não consegue fazer.

## Passos

1. `git pull --rebase` para pegar a versão mais nova.
2. Rode `node scripts/atualizar.mjs` (preços do Zoom, promoções e cupons do Pelando, cupons do Promobit).
   Ele grava `data/precos.json` e `data/cupons-robo.json`. Se algo falhar, ele mantém os dados anteriores.
   Leia então `data/itens.json`, `data/precos.json` e `data/cupons-robo.json`.
3. Para **cada item**:
   - **Sem link do Zoom e sem preço**: procure na web o produto no Zoom
     (`site:zoom.com.br <termoBusca>`). Se houver uma página de produto que corresponda
     claramente ao item, adicione o link em `links` do item em `data/itens.json`
     (`{ "loja": "Zoom", "url": "..." }`). Se o item for genérico (ex.: "Cortina"),
     **não** escolha um modelo: deixe uma sugestão em `cupons.json → itens[id].sugestoes`
     com até 3 opções bem avaliadas (nome, preço, url) para a dona da lista decidir.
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
