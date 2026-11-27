# 🎯 Radar de Ofertas

Lista de desejos que acompanha preços, promoções e cupons todo dia. Funciona no PC e no celular
(dá para "instalar" na tela inicial).

## Como funciona

| Quem | Quando | O que faz | Arquivo |
|---|---|---|---|
| Você | quando quiser | adiciona/edita itens pelo site (botão ＋) | `data/itens.json` |
| Robô (GitHub Actions) | todo dia 06:00 e quando a lista muda | preço por loja e histórico (Zoom/Buscapé), cupons do Promobit. O Pelando bloqueia o GitHub: o robô mantém os dados anteriores dele | `data/precos.json`, `data/cupons-robo.json` |
| Claude (tarefa agendada no PC) | todo dia | roda o robô completo (inclui Pelando), acha o link do Zoom, confere cupons por produto, busca em outros sites, sugere modelos | todos em `data/` |

Para ver o que cada lugar consegue acessar: Actions → "Diagnóstico das fontes" → Run workflow
(ou `node scripts/diagnostico.mjs` no PC).

Instruções da tarefa do Claude: [claude/tarefa-diaria.md](claude/tarefa-diaria.md).

## Rodar localmente

```
node scripts/atualizar.mjs            # atualiza tudo
node scripts/atualizar.mjs --so=cortina --sem-cupons
npx http-server -p 5174 -c-1          # abre o site em http://localhost:5174 (?demo = dados de exemplo)
```

## Fontes e regras

- Zoom/Buscapé: só páginas de produto (a busca é proibida para robôs pelo robots.txt deles).
- Pelando: busca de promoções e páginas de cupons por loja (permitidas no robots.txt).
- Promobit: páginas de cupons por loja (a busca deles é proibida para robôs).
- O robô faz no máximo 1 requisição a cada 1,5 s.
