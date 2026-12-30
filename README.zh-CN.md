<div align="center">

<img src="docs/img/readme/cabecera-zh.jpg" alt="kywai：一个智能体额度用完，团队继续工作。工作区在聊天中显示计划，并在数字空间里显示正在工作的智能体。" width="100%">

**Claude、Codex、Gemini、本地模型和任何其他 AI 智能体，在你的电脑上组成一个团队。**

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md) · [Français](README.fr.md) · **简体中文**

[网站](https://kywai.app/zh/) · [下载](https://github.com/Yiku21/kywai/releases/tag/kywai-2) · [更新内容](https://kywai.app/zh/updates/) · [手册（英文）](docs/MANUAL.md)

</div>

kywai 是一款适用于 Windows、macOS 和 Linux 的桌面应用。它用你自己的账号运行你已经付费的 AI 智能体，让它们协同工作：一个规划，几个动手，另一个检查。它适合开发者，也适合想把所有项目放在一处的人。

## 安装

**Windows 10 或 11**，在 PowerShell 中运行：

```powershell
irm https://kywai.app/install.ps1 | iex
```

**macOS 或 Linux**，在终端中运行：

```bash
curl -fsSL https://kywai.app/install.sh | bash
```

你也可以[下载安装程序](https://github.com/Yiku21/kywai/releases/tag/kywai-2)。首次打开时，kywai 会帮你选择智能体，安装缺少的程序，并打开每个智能体的官方登录页面。

<details>
<summary>所需条件，以及应用未签名的提示</summary>

- 至少一个智能体：订阅（Claude、ChatGPT……）、API 密钥或免费的本地模型。
- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`。如果没有，kywai 会安装。
- 可选：git，用于撤销更改；Ollama 或 LM Studio，用于本地模型；Tailscale，用于从其他设备使用 kywai。

安装程序目前还没有签名。在 Windows 上，选择“更多信息”→“仍要运行”。在 macOS 上，首次打开时右键点击应用并选择“打开”。

</details>

## kywai 的六个理念

**1. 一个智能体停下，工作不会停。** 如果某个智能体额度用完、登录失效或卡住，另一个会接手它的任务，并拿到已有的文件和笔记。

**2. 一切都在一处。** 不同公司的智能体、你的密钥、设置和项目都在 kywai 里。不用再把上下文从一个应用复制到另一个。

**3. 每项工作交给最擅长的智能体。** 协调者会看每个智能体的长处、剩余额度和以往表现。简单的工作交给更轻量的模型，从而节省 token。

**4. 多个智能体同时工作，互不干扰。** 互不依赖的部分并行进行，每个智能体都知道哪些文件归自己。

**5. 先行动，而不是先提问。** 例行任务、夜班和“我不在”模式让工作在你不在时继续推进。无法撤销的操作会等你决定。

**6. 不把任何结果当作理所当然。** 任务改动文件后，另一家族的智能体会对照你的要求和真正运行过的测试来检查结果。发现问题就修正，然后再检查一次。

<img src="docs/img/zh/uso.jpg" alt="“用量与模型”窗口，显示每个智能体的剩余额度和重置时间" width="100%">

<sub>在一个窗口里查看每个智能体的剩余额度。这些截图来自演示模式。</sub>

## 工作方式

1. 你写下或口述想要的结果。
2. 简单的问题，协调者会立即回答。较大的工作，它会提出计划：要做什么，以及每部分由哪个智能体完成。
3. 你批准计划，或用一句话修改。这一步可以关闭。
4. 智能体在你的项目文件夹中工作。你可以查看每条命令、每个文件和每处更改。
5. 另一个智能体检查工作，然后你会收到结果和简短的总结。

每个改动文件的任务都有自己的**撤销**。kywai 把这些副本保存在项目的 `.git` 之外。

## 你可以用它做什么

| | |
|---|---|
| **看板** | 把任务排进队列，团队会逐个完成。开启夜班后，你标记的任务会在你睡觉时运行，直到你设定的额度上限。 |
| **代码审查** | 查看你 GitHub 账号中的 pull request、每个还差什么才能合并，以及智能体的审查意见。自动驾驶会修复失败的部分，但绝不合并。 |
| **深入解读** | 指定一个仓库，它会分页讲解，并附上图表和指向具体代码行的链接。 |
| **主题线程** | 每项大工作都有自己的线程，你可以继续在主聊天中交谈。 |
| **例行任务和日历** | 按时间、GitHub 事件或文件变化重复执行的工作，与你的日历放在一起。 |
| **90 个可直接连接的应用** | Notion、Linear、Jira、Canva、Supabase 等。默认只读，由你决定哪些可以执行操作。 |
| **机密** | 智能体可以使用这些密钥，你无需把它们粘贴到聊天中。 |
| **记忆** | 所有智能体都会读取的决定、偏好和待办事项。 |
| **技能、MCP 和插件** | 工具只需添加一次，即可与整个团队共享。 |
| **数字空间** | 以 3D 或 2D 方式观看团队工作，也可以关闭它，只保留聊天。 |

在聊天中输入 `/` 可查看所有命令。例如，`/arreglar` 修复错误并创建 pull request 草稿，`/seguridad` 进行安全审计，`/consejo` 向多个智能体提出同一个问题。

<img src="docs/img/zh/inicio.jpg" alt="kywai 的开始页面，包含输入框、例行任务和即将到来的日程" width="100%">

## 你的智能体

Hermes、Claude Code、Codex、Gemini 和 Muse 可以直接连接，还可以通过 Ollama 或 LM Studio 使用本地模型。目录中另有 30 多个，例如 Cursor、GitHub Copilot、Qwen Code、Kimi Code、OpenCode、Goose、Cline 和 Aider。“其他程序…”可以连接任何命令行智能体。

任何智能体都可以担任协调者，默认是 Hermes。你也可以用 `@Claude` 直接给某个智能体写消息。

## 在手机和其他设备上使用

- **浏览器：** 在 Tailscale 网络中的另一台设备上打开你的 kywai。
- **Órbita：** 适用于 [Android](https://github.com/Yiku21/kywai/releases/latest/download/kywai-orbita.apk) 和 iPhone 的应用（iPhone 版在 TestFlight 测试中）。
- **Telegram、WhatsApp、Slack 和 Teams：** 在你已经使用的聊天应用中给团队写消息。

## 更多选择

kywai 本身就能在你的电脑上免费运行。以下是独立的可选项。

- **[kywai Cloud](https://kywai.app/zh/cloud/)：** 你在云端专属的 kywai，始终在线，不必让电脑一直开着。这是付费服务。
- **kywai Colab：** 实时白板，可与朋友和智能体一起规划。随 kywai Cloud 提供。
- **kywai pocket：** 带屏幕和语音功能的小型设备。按住说话，助手就会管理你的日程和提醒，或把工作交给你的团队。需配合 kywai Cloud 使用。

## 隐私

- 你的项目、记忆和历史记录保存在你的电脑上。智能体完成任务所需的内容会发送给它的提供商，除非你使用本地模型。
- kywai 从不接触你的密码：每个智能体都使用自己的官方登录方式。API 密钥加密保存。
- 远程访问默认关闭，由你开启，并且只通过你的 Tailscale 网络工作。
- 语音听写在你的电脑上用 Whisper 完成。
- 你决定智能体可以做什么：全部允许、仅限项目文件夹，或先问你。

## 开发

```bash
npm ci
npm run web          # 仅界面，演示模式：http://localhost:5199
npm run build        # 构建界面和引擎
npm start            # 启动引擎，在浏览器中使用
npm run instalador   # 为你的系统生成安装程序（需要 Rust）
npm run typecheck && npx vitest run
```

```
src/main/       引擎：智能体、计划、任务、审查和额度（Node.js）
src/renderer/   界面（React 和 Three.js）
src/shared/     两者共用：类型、默认值和翻译
src-tauri/      桌面窗口和安装程序（Tauri、Rust）
```

应用支持西班牙语、英语、葡萄牙语、法语、中文和印地语。后四种是机器翻译，欢迎指正。

## 支持 kywai

如果它为你节省了时间，可以[在 Ko-fi 上请我喝杯咖啡](https://ko-fi.com/yilsander)。

## 许可

本地应用是开源软件，采用 [AGPL-3.0](LICENSE) 许可。kywai Cloud、kywai pocket 和移动应用是独立的，不开源。名称和标志有[单独的规则](TRADEMARKS.md)。想参与贡献？请先阅读[贡献指南](CONTRIBUTING.md)。


<div align="center">
<br>
<a href="https://www.nvidia.com/en-us/startups/"><img src="docs/img/readme/nvidia-inception.svg" alt="NVIDIA Inception Program" height="40"></a>
<br>
<sub>kywai 是 NVIDIA Inception 计划成员。 © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</div>
