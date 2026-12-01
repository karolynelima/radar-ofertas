# Roteiro de testes — o que só você consegue testar

Estes testes precisam do **seu token do GitHub**, do **seu celular** ou da **sua conta**. O resto do
site já foi testado com cliques reais (celular e PC). Marque cada item conforme for fazendo.

Leva uns 20 minutos. Use um item de teste (ex.: "Teste Radar") e apague no final.

---

## 1. Criar e configurar o token (PC ou celular) — 5 min

- [ ] **1.1** Abra <https://github.com/settings/personal-access-tokens/new> (logada como `karolynelima`).
  - *Token name*: `radar-ofertas`
  - *Expiration*: o maior prazo que aparecer (anote quando vence)
  - *Repository access*: **Only select repositories** → `radar-ofertas`
  - *Permissions → Repository permissions*: **Contents: Read and write** e **Actions: Read and write**
  - Clique em **Generate token** e copie (começa com `github_pat_`). Ele só aparece uma vez.
- [ ] **1.2** No Radar → aba **Configurar**: usuário `karolynelima`, repositório `radar-ofertas`, branch `main`, cole o token → **Salvar configuração**.
  - ✅ Deve aparecer **"Conectado ao GitHub ✓"** e o site volta para "Meus itens".
  - ❌ Se aparecer "Falhou: GitHub respondeu 401/403/404": confira as duas permissões e se o repositório escolhido é o `radar-ofertas`.

> O token fica salvo **só naquele navegador**. Repita o passo 1.2 em cada aparelho (PC e celular), usando o mesmo token.

## 2. Salvar pelo site (com token) — 5 min

- [ ] **2.1** Toque em **＋**, crie o item **"Teste Radar"** com o termo `garrafa termica inox 1 litro` e salve.
  - ✅ Aparece **"Salvo ✓ Buscando ofertas para a lista nova…"** e, no topo, "Atualizando ofertas da lista… 0:xx".
  - ✅ Em 1 a 2 minutos: **"Ofertas atualizadas ✓"** e o card ganha opções do Zoom ("a partir de R$ …").
- [ ] **2.2** Abra o Radar no **outro aparelho** (já configurado) e toque em **⟳**.
  - ✅ O "Teste Radar" aparece lá também.
- [ ] **2.3** No outro aparelho, edite o "Teste Radar" (ex.: preço-alvo 50) e salve. Volte ao primeiro e toque em **⟳**.
  - ✅ A mudança aparece nos dois.
- [ ] **2.4** Toque em **🔄 Buscar agora**.
  - ✅ "Buscando preços e cupons… 0:xx" e depois "Ofertas atualizadas ✓".
  - ❌ Se der erro com 403: falta a permissão **Actions: Read and write** no token.

## 3. Alertas sincronizando (com token) — 2 min

- [ ] **3.1** Aba **Alertas** → no "Teste Radar", marque ✓ em **Pelando**.
  - ✅ Aparece **"Alertas salvos ✓"** (e não "salva neste aparelho").
- [ ] **3.2** No outro aparelho, abra a aba **Alertas** (toque em ⟳ antes).
  - ✅ O ✓ do Pelando aparece marcado lá também.
- [ ] **3.3** Toque em **Abrir Pelando ↗** e confira se abre a busca do item. (Se quiser, crie o alerta lá de verdade.)

## 4. Instalar no celular e Compartilhar (Android) — 5 min

- [ ] **4.1** No **Chrome do celular**, abra <https://karolynelima.github.io/radar-ofertas/> → ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
  - ✅ O ícone roxo do Radar aparece na tela inicial e abre sem a barra do navegador.
- [ ] **4.2** No app do **Mercado Livre**: abra qualquer produto → **Compartilhar** → procure **Radar** na lista.
  - ✅ O Radar abre com **"Novo item"** já preenchido (nome e link).
  - ❌ Se o Radar não aparecer na lista de compartilhar: desinstale e instale de novo pelo passo 4.1 (às vezes o Android só registra depois de reabrir o app uma vez).
  - Se o **nome** vier vazio ou estranho, me mande o texto que aparece — ajusto a leitura para esse app.
- [ ] **4.3** Repita com o app da **Amazon** e da **Shopee** (ou outra loja que você usa).
- [ ] **4.4** Cancele esses itens (não precisa salvar) ou salve e apague depois.

## 5. Importar com token — 1 min

- [ ] **5.1** Toque em **📥 Importar**, cole 2 links de produtos (de qualquer loja) e toque em **Adicionar 2 item(ns)**.
  - ✅ "Salvo ✓", os 2 itens aparecem e o robô roda sozinho.

## 6. Tarefa diária do Claude (opcional) — 5 min

Só se quiser os extras (sugestões de modelo, links diretos da Magalu, cupons conferidos por item) e o PC costuma ficar ligado.

- [ ] **6.1** No PowerShell: `git clone https://github.com/karolynelima/radar-ofertas.git "$HOME\repositorios\radar-ofertas"` (ou `git pull` se já clonou).
- [ ] **6.2** No app do Claude, aba **Code**, abra uma sessão na pasta `repositorios\radar-ofertas` e peça:
  *"Crie uma tarefa agendada que rode todo dia às 7h nesta pasta, seguindo claude/tarefa-diaria.md."*
- [ ] **6.3** Peça para rodar uma vez agora e acompanhe: autorize `node` e `git push` quando ele pedir.
  - ✅ No fim, aparece um commit "Claude: ofertas de DD/MM" no GitHub e o site mostra o resultado depois de ⟳.

## 7. Limpeza

- [ ] Apague o **"Teste Radar"** e os itens importados no teste (✏️ → **Excluir** → **Confirmar?**).
- [ ] Desmarque os alertas de teste na aba **Alertas**.

---

### Se algo der errado
Anote **qual passo**, **o que apareceu na tela** (um print ajuda) e **em qual aparelho**, e me mande.
