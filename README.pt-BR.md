<div align="center">

<img src="docs/img/readme/cabecera-pt.jpg" alt="kywai: quando um agente fica sem cota, sua equipe continua trabalhando. O espaço de trabalho mostra o plano no chat e os agentes trabalhando no espaço digital." width="100%">

**Claude, Codex, Gemini, modelos locais e qualquer outro agente de IA, como uma só equipe no seu computador.**

[English](README.md) · [Español](README.es.md) · **Português** · [Français](README.fr.md) · [简体中文](README.zh-CN.md)

[Site](https://kywai.app/pt/) · [Baixar](https://github.com/Yiku21/kywai/releases/tag/kywai-2) · [Novidades](https://kywai.app/pt/atualizacoes/) · [Manual (em inglês)](docs/MANUAL.md)

</div>

O kywai é um app de desktop para Windows, macOS e Linux. Ele usa os agentes de IA que você já paga, com as suas próprias contas, e os faz trabalhar juntos: um planeja, vários constroem e outro confere. Foi feito para desenvolvedores e para quem quer todos os seus projetos em um só lugar.

## Instalar

**Windows 10 ou 11**, no PowerShell:

```powershell
irm https://kywai.app/install.ps1 | iex
```

**macOS ou Linux**, no Terminal:

```bash
curl -fsSL https://kywai.app/install.sh | bash
```

Você também pode [baixar o instalador](https://github.com/Yiku21/kywai/releases/tag/kywai-2). Na primeira vez, o kywai ajuda você a escolher os agentes, instala os programas que faltam e abre o login oficial de cada um.

<details>
<summary>O que é preciso, e o aviso de app não assinado</summary>

- Pelo menos um agente: uma assinatura (Claude, ChatGPT…), uma chave de API ou um modelo local gratuito.
- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. Se faltar, o kywai instala.
- Opcional: git, para desfazer mudanças; Ollama ou LM Studio, para modelos locais; Tailscale, para usar o kywai em outros dispositivos.

Os instaladores ainda não são assinados. No Windows, escolha “Mais informações” → “Executar assim mesmo”. No macOS, na primeira vez, clique com o botão direito no app e escolha Abrir.

</details>

## Os seis pilares do kywai

**1. O trabalho não para porque um agente parou.** Se um fica sem cota, perde a sessão ou trava, outro assume a tarefa, com os arquivos e as notas deixados até ali.

**2. Tudo em um só lugar.** Agentes de empresas diferentes, suas chaves, seus ajustes e seus projetos ficam no kywai. Chega de copiar o contexto de um app para outro.

**3. Cada trabalho para quem o faz melhor.** O coordenador olha os pontos fortes de cada agente, a cota que resta e como ele tem se saído. O que é fácil vai para um modelo mais leve, e aí você economiza tokens.

**4. Vários agentes ao mesmo tempo, sem se atrapalhar.** As partes independentes andam em paralelo, e cada agente sabe quais arquivos são seus.

**5. Faz, em vez de perguntar.** As rotinas, o turno da noite e o modo “Não estou” mantêm o trabalho andando sem você. O que não dá para desfazer espera por você.

**6. Nada é dado como certo.** Quando uma tarefa muda arquivos, um agente de outra família compara o resultado com o que você pediu e com os testes que realmente rodaram. Se encontra falhas, elas são corrigidas e conferidas de novo.

<img src="docs/img/pt/uso.jpg" alt="A janela Uso e modelos, com a cota que resta a cada agente e quando ela se renova" width="100%">

<sub>O que resta a cada agente, em uma janela. Estas capturas são do modo demo.</sub>

## Como funciona

1. Você escreve ou dita o que quer.
2. O coordenador responde na hora o que é simples. Para algo maior, propõe um plano: o que será feito e qual agente faz cada parte.
3. Você aprova ou muda o plano com uma frase. Dá para desligar esta etapa.
4. Os agentes trabalham na pasta do seu projeto. Você pode ver cada comando, arquivo e mudança.
5. Outro agente revisa o trabalho e você recebe o resultado, com um resumo curto.

Cada tarefa que muda arquivos tem o seu próprio **Desfazer**. O kywai guarda essas cópias fora do `.git` do seu projeto.

## O que você pode fazer

| | |
|---|---|
| **Quadro** | Deixe tarefas na fila e a equipe pega uma após a outra. Com o turno da noite, as que você marcar rodam enquanto você dorme, até o limite de cota que você definir. |
| **Revisar código** | Os pull requests da sua conta do GitHub, o que falta para cada um e a revisão de um agente. O piloto automático corrige o que falha, mas nunca faz o merge. |
| **A fundo** | Indique um repositório e receba a explicação em páginas, com diagramas e links para as linhas exatas. |
| **Threads** | Cada trabalho grande tem a sua própria thread, e você continua conversando no chat principal. |
| **Rotinas e calendário** | Trabalho que se repete por horário, por evento do GitHub ou quando arquivos mudam, junto com o seu calendário. |
| **90 apps com conexão direta** | Notion, Linear, Jira, Canva, Supabase e mais. Começam só com leitura; você decide quais podem agir. |
| **Segredos** | Chaves que os agentes podem usar sem que você as cole no chat. |
| **Memória** | Decisões, preferências e pendências que todos os agentes leem. |
| **Habilidades, MCP e plugins** | Adicione uma ferramenta uma vez e compartilhe com toda a equipe. |
| **Espaço digital** | Veja sua equipe em 3D ou 2D, ou feche o espaço e fique só com o chat. |

Digite `/` no chat para ver todos os comandos. Por exemplo, `/arreglar` corrige uma falha e abre um pull request em rascunho, `/seguridad` faz uma auditoria e `/consejo` pergunta a mesma coisa a vários agentes.

<img src="docs/img/pt/inicio.jpg" alt="A tela inicial do kywai, com a caixa de mensagem, as rotinas e os próximos eventos" width="100%">

## Seus agentes

Hermes, Claude Code, Codex, Gemini e Muse já vêm prontos para conectar, junto com um modelo local do Ollama ou do LM Studio. O catálogo traz mais de 30 outros, como Cursor, GitHub Copilot, Qwen Code, Kimi Code, OpenCode, Goose, Cline e Aider. Com “Outro programa…” você conecta qualquer agente de linha de comando.

Qualquer agente pode coordenar; por padrão é o Hermes. Você também pode escrever direto para um deles com `@Claude`.

## No celular e em outros dispositivos

- **Navegador:** abra o seu kywai em outro dispositivo da sua rede Tailscale.
- **Órbita:** o app para [Android](https://github.com/Yiku21/kywai/releases/latest/download/kywai-orbita.apk) e iPhone (em beta, no TestFlight).
- **Telegram, WhatsApp, Slack e Teams:** escreva para a sua equipe no chat que você já usa.

## Se você quiser mais

O kywai funciona sozinho e de graça no seu computador. Estes extras são opcionais e separados.

- **[kywai Cloud](https://kywai.app/pt/cloud/):** o seu próprio kywai na nuvem, sempre ligado, para você não precisar deixar um computador funcionando. É um serviço pago.
- **kywai Colab:** quadros ao vivo para planejar com seus amigos e seus agentes. Vem com o kywai Cloud.
- **kywai pocket:** um aparelho pequeno com tela e voz. Você aperta, fala, e o assistente cuida da sua agenda e dos lembretes ou passa o trabalho para a sua equipe. Funciona com o kywai Cloud.

## Privacidade

- Seus projetos, sua memória e seu histórico ficam no seu computador. O que um agente precisa para uma tarefa vai para o provedor dele, a não ser que você use um modelo local.
- O kywai nunca vê as suas senhas: cada agente usa o seu login oficial. As chaves de API são guardadas criptografadas.
- O acesso remoto fica desligado até você ligar, e só funciona pela sua rede Tailscale.
- O ditado roda no seu computador, com o Whisper.
- Você escolhe o que os agentes podem fazer: tudo, só a pasta do projeto ou perguntar antes.

## Desenvolvimento

```bash
npm ci
npm run web          # só a interface, em modo demo: http://localhost:5199
npm run build        # compila a interface e o motor
npm start            # inicia o motor; use pelo navegador
npm run instalador   # cria o instalador do seu sistema (precisa de Rust)
npm run typecheck && npx vitest run
```

```
src/main/       motor: agentes, planos, tarefas, revisão e cotas (Node.js)
src/renderer/   interface (React e Three.js)
src/shared/     o que é comum: tipos, valores padrão e traduções
src-tauri/      a janela de desktop e os instaladores (Tauri, Rust)
```

O app está em espanhol, inglês, português, francês, chinês e hindi. As quatro últimas são traduções automáticas, então correções são bem-vindas.

## Apoie o kywai

Se ele economiza o seu tempo, você pode [me pagar um café no Ko-fi](https://ko-fi.com/yilsander).

## Licença

O app local é de código aberto sob a licença [AGPL-3.0](LICENSE). O kywai Cloud, o kywai pocket e os apps para celular são separados e não são de código aberto. O nome e o logotipo têm [regras próprias](TRADEMARKS.md). Quer ajudar? Comece pelo [guia de contribuição](CONTRIBUTING.md).


<div align="center">
<br>
<a href="https://www.nvidia.com/en-us/startups/"><img src="docs/img/readme/nvidia-inception.svg" alt="NVIDIA Inception Program" height="40"></a>
<br>
<sub>O kywai é membro do NVIDIA Inception. © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</div>
