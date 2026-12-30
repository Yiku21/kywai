<div align="center">

<img src="docs/img/readme/cabecera-en.jpg" alt="kywai: when one agent runs out of quota, your team keeps working. The workspace shows the plan in the chat and the agents working in the digital space." width="100%">

**Claude, Codex, Gemini, local models and any other AI agent, working as one team on your computer.**

**English** · [Español](README.es.md) · [Português](README.pt-BR.md) · [Français](README.fr.md) · [简体中文](README.zh-CN.md)

[Website](https://kywai.app) · [Download](https://github.com/Yiku21/kywai/releases/tag/kywai-2) · [What’s new](https://kywai.app/updates/) · [Manual](docs/MANUAL.md)

</div>

kywai is a desktop app for Windows, macOS and Linux. It runs the AI agents you already pay for, with your own accounts, and makes them work together: one plans, several build, another checks. It is made for developers and for anyone who wants all their projects in one place.

## Install

**Windows 10 or 11**, in PowerShell:

```powershell
irm https://kywai.app/install.ps1 | iex
```

**macOS or Linux**, in the Terminal:

```bash
curl -fsSL https://kywai.app/install.sh | bash
```

You can also [download the installer](https://github.com/Yiku21/kywai/releases/tag/kywai-2). The first time you open it, kywai helps you choose your agents, installs the programs that are missing and opens each one’s official sign-in.

<details>
<summary>What you need, and the unsigned app warning</summary>

- At least one agent: a subscription (Claude, ChatGPT…), an API key or a free local model.
- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. If it is missing, kywai installs it.
- Optional: git, to undo changes; Ollama or LM Studio, for local models; Tailscale, to use kywai from other devices.

The installers are not signed yet. On Windows, choose “More info” → “Run anyway”. On macOS, right-click the app and choose Open the first time.

</details>

## The six ideas behind kywai

**1. Work doesn’t stop because one agent does.** If an agent runs out of quota, loses its session or gets stuck, another one takes over the task, with the files and notes left so far.

**2. Everything in one place.** Agents from different companies, your keys, your settings and your projects live in kywai. No more copying context from one app to another.

**3. Each job goes to whoever does it best.** The coordinator looks at each agent’s strengths, remaining quota and track record. Easy work goes to a lighter model, so you save tokens on it.

**4. Several agents at once, without stepping on each other.** Independent parts run in parallel, and each agent knows which files are its own.

**5. It acts instead of asking.** Routines, the night shift and “I’m away” mode keep work moving without you. Anything that can’t be undone waits for you.

**6. Nothing is taken for granted.** When a task changes files, an agent from another family reviews the result against what you asked and the tests that really ran. If it finds problems, they are fixed and checked again.

<img src="docs/img/en/uso.jpg" alt="The Usage and models window, with how much quota each agent has left and when it renews" width="100%">

<sub>What each agent has left, in one window. These screenshots come from demo mode.</sub>

## How it works

1. You write what you want, or dictate it.
2. The coordinator answers simple things right away. For bigger jobs it proposes a plan: what will be done and which agent does each part.
3. You approve the plan or change it with a sentence. You can turn this step off.
4. The agents work in your project folder. You can watch every command, file and change.
5. Another agent reviews the work, and you get the result with a short summary.

Every task that changes files has its own **Undo**. kywai keeps those copies outside your project’s `.git`.

## What you can do with it

| | |
|---|---|
| **Board** | Queue up tasks and the team takes them one after another. With the night shift, the ones you mark run while you sleep, up to the quota limit you set. |
| **Code review** | See the pull requests in your GitHub account, what each one needs to merge and a review by an agent. Autopilot fixes what fails, but never merges. |
| **Deep dive** | Point it at a repository and get it explained in pages, with diagrams and links to the exact lines. |
| **Threads** | Each big job gets its own thread, so you can keep talking in the main chat. |
| **Routines and calendar** | Work that repeats by time, by GitHub event or when files change, next to your calendar. |
| **90 apps with direct connection** | Notion, Linear, Jira, Canva, Supabase and more. They start read-only; you decide which ones can act. |
| **Secrets** | Keys your agents can use without you pasting them into the chat. |
| **Memory** | Decisions, preferences and pending work that every agent reads. |
| **Skills, MCP and plugins** | Add tools once and share them with the whole team. |
| **Digital space** | Watch your team in 3D or 2D, or close it and keep only the chat. |

Type `/` in the chat to see every command, for example `/arreglar` to fix a bug and open a draft pull request, `/seguridad` for a security audit or `/consejo` to ask several agents the same question.

<img src="docs/img/en/inicio.jpg" alt="The kywai start screen, with the message box, routines and upcoming events" width="100%">

## Your agents

Hermes, Claude Code, Codex, Gemini and Muse come ready to connect, along with a local model through Ollama or LM Studio. The catalog adds more than 30, such as Cursor, GitHub Copilot, Qwen Code, Kimi Code, OpenCode, Goose, Cline and Aider. “Other program…” connects any command-line agent.

Any agent can coordinate; Hermes does it by default. You can also write to one directly with `@Claude`.

## From your phone and other devices

- **Browser:** open your kywai from another device on your Tailscale network.
- **Órbita:** the app for [Android](https://github.com/Yiku21/kywai/releases/latest/download/kywai-orbita.apk) and iPhone (in beta on TestFlight).
- **Telegram, WhatsApp, Slack and Teams:** write to your team from the chat you already use.

## If you want more

kywai works on its own, for free, on your computer. These optional extras are separate.

- **[kywai Cloud](https://kywai.app/cloud/):** your own kywai in the cloud, always on, so you don’t have to leave a computer running. It’s a paid service.
- **kywai Colab:** live whiteboards to plan with your friends and your agents. It comes with kywai Cloud.
- **kywai pocket:** a small device with a screen and voice. Press, talk, and its assistant handles your calendar and reminders or hands the work to your team. It works with kywai Cloud.

## Privacy

- Your projects, memory and history stay on your computer. What an agent needs for a task goes to that agent’s provider, unless you use a local model.
- kywai never sees your passwords: each agent uses its own official sign-in. API keys are stored encrypted.
- Remote access is off until you turn it on, and works only through your Tailscale network.
- Dictation runs on your computer with Whisper.
- You choose what agents may do: everything, only the project folder, or ask you first.

## Development

```bash
npm ci
npm run web          # the interface only, in demo mode: http://localhost:5199
npm run build        # builds the interface and the engine
npm start            # runs the engine; you use it from the browser
npm run instalador   # builds the installer for your system (needs Rust)
npm run typecheck && npx vitest run
```

```
src/main/       engine: agents, planning, tasks, review and quotas (Node.js)
src/renderer/   interface (React and Three.js)
src/shared/     what both share: types, defaults and translations
src-tauri/      the desktop window and installers (Tauri, Rust)
```

The app is in Spanish, English, Portuguese, French, Chinese and Hindi. The last four are machine-translated, so corrections are welcome.

## Support kywai

If it saves you time, you can [buy me a coffee on Ko-fi](https://ko-fi.com/yilsander).

## License

The local app is open source under the [AGPL-3.0](LICENSE). kywai Cloud, kywai pocket and the mobile apps are separate and are not open source. The name and logo have [their own rules](TRADEMARKS.md). Want to help? Start with the [contributing guide](CONTRIBUTING.md).

<div align="center">
<br>
<a href="https://www.nvidia.com/en-us/startups/"><img src="docs/img/readme/nvidia-inception.svg" alt="NVIDIA Inception Program" height="40"></a>
<br>
<sub>kywai is a member of NVIDIA Inception. © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</div>
