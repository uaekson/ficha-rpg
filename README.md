# Fichas RPG — Extensão Owlbear Rodeo (Fase 1, versão com build)

A versão anterior (import direto via CDN) não funciona de forma confiável
dentro do iframe sandboxado do Owlbear Rodeo. Esta versão usa o pacote
oficial `@owlbear-rodeo/sdk` via npm, compilado com Vite — o jeito
recomendado pela própria Owlbear Rodeo.

Você **não precisa instalar nada no seu computador**. Vamos compilar o
projeto online, usando o StackBlitz (roda Node.js dentro do navegador).

## Passo 1 — Criar o projeto no StackBlitz

1. Acesse: https://stackblitz.com/fork/vite (ou vá em stackblitz.com →
   "Create new" → "Vite" → template "Vanilla" / JavaScript).
2. Isso abre um projeto Vite vazio, com Node.js já rodando no navegador.

## Passo 2 — Subir os arquivos deste projeto

1. No painel de arquivos do StackBlitz (lado esquerdo), **apague** os
   arquivos de exemplo padrão (`main.js`, `counter.js`, `style.css`, etc. —
   pode deixar `index.html` e `package.json`, vamos sobrescrever).
2. Arraste a pasta `owlbear-fichas-vite` (ou os arquivos dela) do seu
   computador para dentro do painel de arquivos do StackBlitz, preservando
   a estrutura:
   ```
   index.html
   package.json
   netlify.toml
   public/
     manifest.json
     icon.svg
     _headers
   src/
     main.js
     style.css
   ```
3. Se o StackBlitz perguntar sobre sobrescrever `package.json` e
   `index.html`, confirme (substitua pelos nossos).

## Passo 3 — Instalar dependências e gerar o build

No terminal do StackBlitz (menu inferior, "Terminal" — se não aparecer,
procure no menu "+" ou ícone de terminal):

```bash
npm install
npm run build
```

Isso vai gerar uma pasta `dist/` com todos os arquivos finais já compilados
e otimizados.

## Passo 4 — Baixar a pasta `dist`

1. No painel de arquivos do StackBlitz, clique com o botão direito na pasta
   `dist`.
2. Escolha "Download" — isso baixa um `.zip` com o conteúdo da pasta.
3. Extraia esse `.zip` no seu computador.

## Passo 5 — Subir no Netlify

1. No painel do Netlify, vá em **Deploys**.
2. Arraste o **conteúdo** da pasta `dist` (os arquivos `index.html`,
   `manifest.json`, `icon.svg`, `_headers`, e a pasta `assets/`) para a
   área de deploy manual.
3. Aguarde o deploy finalizar.
4. A URL do manifest será:
   `https://SEU-SITE.netlify.app/manifest.json`

## Passo 6 — Testar no Owlbear Rodeo

1. Abra uma sala no Owlbear Rodeo.
2. Menu de extensões → "Add Custom Extension" (Adicionar extensão
   personalizada).
3. Cole a URL do `manifest.json`.
4. Clique no ícone da extensão (canto superior esquerdo da sala).

Agora o SDK é carregado de forma nativa (empacotado junto com o código),
então o handshake com o Owlbear Rodeo deve funcionar corretamente.

## Se precisar atualizar o código depois

Sempre que eu mandar uma nova versão do `src/main.js` (ou outros arquivos),
repita os passos 2–5: cole os arquivos atualizados no StackBlitz, rode
`npm run build` de novo, baixe `dist/` e suba no Netlify de novo.

## O que esta ficha já faz

- Ícones de Vida ❤️ e Sanidade 🧠 (sem números pro jogador, com estados
  visuais diferentes).
- Clique na Sanidade → teste 50/50; falha = -1 de Sanidade.
- Campo de Dano Recebido → se > 20% da vida máxima, dispara teste de
  Constituição; falha = Atordoado (com botão "Próxima Rodada" até passar).
- 8 perícias com rolagem de d20 (Fracasso / Falha / Sucesso / Crítico) e
  progressão (+1 na perícia em qualquer resultado != Fracasso).
- Painel do Mestre: vê todos os jogadores (online/offline), valores reais
  de vida/sanidade, e edita tudo em tempo real.

## Próximas fases

- Sala de Combate com ordem de turnos e "passar a vez".
- Construtor de Ações/Habilidades configurável pelo mestre.
