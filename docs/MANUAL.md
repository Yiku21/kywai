# kywai manual

[Español](MANUAL.es.md)

This manual covers the local app, the open part of kywai. The app itself has more help under ⚙ → Help.

- [Run it from source](#run-it-from-source)
- [Your team](#your-team)
- [From a message to a result](#from-a-message-to-a-result)
- [Review and undo](#review-and-undo)
- [Permissions](#permissions)
- [Projects, memory and secrets](#projects-memory-and-secrets)
- [Board, routines and time away](#board-routines-and-time-away)
- [Code review and Deep dive](#code-review-and-deep-dive)
- [Extensions](#extensions)
- [Use it from other devices](#use-it-from-other-devices)
- [Where things are stored](#where-things-are-stored)
- [Chat commands](#chat-commands)

## Run it from source

You need Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. The desktop window also needs Rust and [Tauri’s requirements for your system](https://v2.tauri.app/start/prerequisites/).

| Command | What it does |
|---|---|
| `npm ci` | Installs the dependencies |
| `npm run web` | Opens only the interface, in demo mode, at `http://localhost:5199` |
| `npm run build` | Builds the interface (`out/renderer`) and the engine (`out/nucleo`) |
| `npm start` | Runs the engine without a window. You use it from the browser |
| `npm run instalador` | Creates the installer in `src-tauri/target/release/bundle/` |
| `npm run typecheck` | Checks the types |
| `npx vitest run` | Runs the tests |

After `npm start`, the access code is in `acceso-servidor.txt`, inside the data folder.

## Your team

Hermes, Claude, Codex, Gemini and Muse are ready to connect, along with one local model. Change the team in ⚙ → Settings → “Set up agents…”.

- **Add an agent** opens a catalog with more than 30. Each card says which account or key it uses.
- **Other program…** connects any command-line agent. You give the command, its arguments and how it receives the task: standard input, a file or an argument.
- **Local models** run through Ollama or LM Studio. In “Usage and models” → “Local models”, kywai suggests models that fit your computer.
- **The coordinator** plans and assigns work. Hermes does it by default. If it isn’t available, the next agent in the list does it.

Agents use their own official program and the session you opened in it. If one asks for an API key, kywai stores it encrypted and gives it only to that agent.

## From a message to a result

The coordinator reads each message and picks one of three ways:

1. **It answers right away.** Greetings, explanations and questions about the conversation.
2. **One agent looks into it.** Questions that need a file, a screenshot or a web page, without changing anything.
3. **The team does it.** Anything that creates or changes something gets a plan, one or more agents and a review.

A plan shows each task, who will do it and why. Approve it, or write what you want to change. To skip this step, turn off “Ask for my approval on every plan” in Settings.

Tasks that don’t depend on each other run at the same time. The coordinator tells each agent which files are its own, and a last task joins the parts and runs the tests.

If an agent runs out of quota, has no session or stops responding, another one continues with the files already changed and the notes so far.

To talk to one agent without the coordinator, start with its name: `@Claude rename this function`. In that case the task stays with that agent, even if it fails.

## Review and undo

When a task changes files, an agent from another family checks it in read-only mode. It receives your request, the acceptance criteria, the changed files and the output of the tests that ran.

- If it passes, the task is done.
- If it finds problems, the author fixes them, up to twice, and each fix is checked again.
- If it still fails, another strong agent takes over.
- If nobody can solve it, it appears in “Needs you” with what is missing.

kywai saves the state of the folder before and after each task, in its own git store and never in your project’s `.git`. That is how you can see each task’s changes and undo only that one. Undo needs git installed.

## Permissions

In ⚙ → Settings → Agents you choose what agents may do:

- **Full access:** install programs and use the internet without asking.
- **Project folder only.**
- **Ask me first:** Claude asks before each action that changes something. You can allow it once, for the session or always in that project. The other agents work only in the project folder and ask you when they need more.

Claude Code has one more check: some commands always ask, even with full access. Examples are force-pushing, deleting whole folders, using `sudo` or publishing packages. **The other agents don’t have this check with full access**, so choose another mode if you don’t want them to act on their own. If you run kywai from source, build that check first with `npm run reglas` (it needs Rust). The installers already include it.

## Projects, memory and secrets

Each project has its own folder, chats, tasks, files and settings. You can add GitHub repositories to it; the team leaves its changes in a pull request.

- **Memory** keeps decisions, preferences and pending work. Every agent reads it. Add something with `/recuerda`.
- **AGENTS.md:** with a single file in your project, all agents follow the same rules.
- **Secrets** are keys that agents can use in that project. The interface never shows the value again. Save one with `/secreto NAME value`; that message doesn’t reach the chat or the agents.

An agent that runs commands receives those secrets as environment variables, so add only the ones the project needs.

## Board, routines and time away

- **Board:** write tasks in “To do” and the team takes them one by one. What needs you moves to “Waiting for you”.
- **Night shift:** off by default. Mark tasks with the moon, choose the hours and set a quota limit. In the morning you get a summary.
- **Routines:** a request that starts by itself at a time, every few hours, by webhook or when files change in a folder.
- **I’m away:** the team doesn’t stop to ask. It picks the careful option and tells you what it assumed. It is an instruction to the agents, not a technical block.

## Code review and Deep dive

**Code review** uses GitHub’s `gh` program and your session. It lists your pull requests and those waiting for you, with what each one needs. Autopilot is off by default. When you turn it on, it updates branches and sends fixes to the team. It never approves or merges.

**Deep dive** reads a document (PDF, scan, Word, Excel, PowerPoint…), a website, a repository or a folder and explains it page by page, with diagrams and links to where everything comes from. Documents are turned into text on your computer with [MinerU](https://github.com/opendatalab/MinerU), which installs itself the first time.

## Extensions

In ⚙ → Settings → Extensions you can add:

- **MCP servers**, and choose which agents use each one.
- **Skills** from skills.sh, a repository or a folder.
- **Plugins:** kywai uses the skills, commands and MCP servers they contain.
- **Mods**, which change kywai itself: commands, panels, themes, sounds, styles and hooks. A hook doesn’t run until you allow it. There are examples in [docs/mods](mods/).

In **Connectors**, 90 apps connect by signing in from your browser. They start read-only. You decide which ones can act, and deleting is always blocked.

**Internet sources**, in the same tab, lets your agents search and read on 14 sites with the `kywai-reach` command, powered by [Agent Reach](https://github.com/Panniantong/Agent-Reach). The web, GitHub, YouTube, V2EX and Bilibili need no account. For Reddit, LinkedIn, X and others, you sign in yourself in a separate Chrome window. It only reads.

## Use it from other devices

1. Install Tailscale on both devices.
2. On the computer that runs kywai, open ⚙ → Settings → “Access from other devices…” and turn on access.
3. Open the link it shows on the other device.

kywai listens only on your own computer and your Tailscale address, and every request needs the code or a paired device. You can revoke devices one by one.

For a computer without a screen, use `npm start` or `node out/nucleo/index.js --headless`. `KYWAI_BIND` adds another address to listen on. Don’t use `0.0.0.0` on a computer connected directly to the internet without an HTTPS proxy in front.

You can also link a Telegram, WhatsApp, Slack or Teams chat in Settings → Connection.

## Where things are stored

The data folder keeps the old name of the app, `AI Cowork`:

- Windows: `%APPDATA%\AI Cowork`
- macOS: `~/Library/Application Support/AI Cowork`
- Linux: `~/.config/AI Cowork`

## Chat commands

Type `/` to see them all. The most useful:

| Command | What it does |
|---|---|
| `/plan` | Prepares the plan without starting |
| `/arreglar` | Reproduces a bug with a test, fixes it and opens a draft pull request |
| `/seguridad` | Audits the project’s security; another agent checks each finding |
| `/explorar` | Several agents try the same task and the best attempt stays |
| `/consejo` | Asks several agents the same question and joins the answers |
| `/ordenar-app` | Suggests the three changes that would tidy your code the most |
| `/vigilar` | Watches a web page and tells you when something changes |
| `/aprende` | Turns a link, a document or a video into a skill |
| `/rutina` | Creates a routine |
| `/recuerda` | Saves something in the project’s memory |
| `/uso` | Shows how much quota each agent has left |
| `/nuevo` | Starts a new chat |
