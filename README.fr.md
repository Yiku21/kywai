<div align="center">

<img src="docs/img/readme/cabecera-fr.jpg" alt="kywai : quand un agent n’a plus de quota, votre équipe continue de travailler. L’espace de travail montre le plan dans le chat et les agents à l’œuvre dans l’espace numérique." width="100%">

**Claude, Codex, Gemini, des modèles locaux et tout autre agent IA, réunis en une seule équipe sur votre ordinateur.**

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md) · **Français** · [简体中文](README.zh-CN.md)

[Site](https://kywai.app/fr/) · [Télécharger](https://github.com/Yiku21/kywai/releases/tag/kywai-2) · [Nouveautés](https://kywai.app/fr/mises-a-jour/) · [Manuel (en anglais)](docs/MANUAL.md)

</div>

kywai est une application de bureau pour Windows, macOS et Linux. Elle utilise les agents IA que vous payez déjà, avec vos propres comptes, et les fait travailler ensemble : l’un planifie, plusieurs construisent, un autre vérifie. Elle s’adresse aux développeurs et à tous ceux qui veulent réunir leurs projets au même endroit.

## Installer

**Windows 10 ou 11**, dans PowerShell :

```powershell
irm https://kywai.app/install.ps1 | iex
```

**macOS ou Linux**, dans le Terminal :

```bash
curl -fsSL https://kywai.app/install.sh | bash
```

Vous pouvez aussi [télécharger l’installateur](https://github.com/Yiku21/kywai/releases/tag/kywai-2). À la première ouverture, kywai vous aide à choisir vos agents, installe les programmes manquants et ouvre la connexion officielle de chacun.

<details>
<summary>Ce qu’il faut, et l’avertissement d’application non signée</summary>

- Au moins un agent : un abonnement (Claude, ChatGPT…), une clé API ou un modèle local gratuit.
- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0`. S’il manque, kywai l’installe.
- Facultatif : git, pour annuler des changements ; Ollama ou LM Studio, pour les modèles locaux ; Tailscale, pour utiliser kywai depuis d’autres appareils.

Les installateurs ne sont pas encore signés. Sous Windows, choisissez « Informations complémentaires » → « Exécuter quand même ». Sous macOS, la première fois, faites un clic droit sur l’application puis Ouvrir.

</details>

## Les six piliers de kywai

**1. Le travail ne s’arrête pas parce qu’un agent s’arrête.** Si l’un n’a plus de quota, perd sa session ou se bloque, un autre reprend sa tâche, avec les fichiers et les notes déjà produits.

**2. Tout au même endroit.** Les agents de différentes entreprises, vos clés, vos réglages et vos projets sont dans kywai. Fini de copier le contexte d’une application à l’autre.

**3. Chaque travail à celui qui le fait le mieux.** Le coordinateur regarde les points forts de chaque agent, son quota restant et ses résultats passés. Le plus simple va à un modèle plus léger, ce qui vous fait économiser des tokens.

**4. Plusieurs agents à la fois, sans se gêner.** Les parties indépendantes avancent en parallèle, et chaque agent sait quels fichiers sont les siens.

**5. Il agit au lieu de demander.** Les routines, le service de nuit et le mode « Je suis absent » font avancer le travail sans vous. Ce qui ne peut pas être annulé vous attend.

**6. Rien n’est tenu pour acquis.** Quand une tâche modifie des fichiers, un agent d’une autre famille compare le résultat à votre demande et aux tests réellement exécutés. S’il trouve des problèmes, ils sont corrigés puis vérifiés à nouveau.

<img src="docs/img/fr/uso.jpg" alt="La fenêtre Usage et modèles, avec le quota restant de chaque agent et sa date de renouvellement" width="100%">

<sub>Ce qu’il reste à chaque agent, dans une seule fenêtre. Ces captures viennent du mode démo.</sub>

## Comment ça marche

1. Vous écrivez ou dictez ce que vous voulez.
2. Le coordinateur répond tout de suite aux choses simples. Pour un travail plus grand, il propose un plan : ce qui sera fait et quel agent fait chaque partie.
3. Vous l’approuvez ou le modifiez d’une phrase. Cette étape peut être désactivée.
4. Les agents travaillent dans le dossier de votre projet. Vous pouvez voir chaque commande, chaque fichier et chaque changement.
5. Un autre agent relit le travail et vous recevez le résultat, avec un court résumé.

Chaque tâche qui modifie des fichiers a son propre bouton **Annuler**. kywai garde ces copies en dehors du `.git` de votre projet.

## Ce que vous pouvez faire

| | |
|---|---|
| **Tableau** | Mettez des tâches en file et l’équipe les prend l’une après l’autre. Avec le service de nuit, celles que vous marquez avancent pendant que vous dormez, jusqu’à la limite de quota choisie. |
| **Revue de code** | Les pull requests de votre compte GitHub, ce qui manque à chacune pour être fusionnée et la revue d’un agent. Le pilote automatique corrige ce qui échoue, mais ne fusionne jamais. |
| **En profondeur** | Donnez-lui un dépôt : il vous l’explique par pages, avec des schémas et des liens vers les lignes exactes. |
| **Fils** | Chaque grand travail a son propre fil, et vous continuez à parler dans le chat principal. |
| **Routines et calendrier** | Du travail qui se répète à heure fixe, sur un événement GitHub ou quand des fichiers changent, à côté de votre calendrier. |
| **90 apps en connexion directe** | Notion, Linear, Jira, Canva, Supabase et d’autres. Elles commencent en lecture seule ; vous décidez lesquelles peuvent agir. |
| **Secrets** | Des clés que vos agents peuvent utiliser sans que vous les colliez dans le chat. |
| **Mémoire** | Les décisions, les préférences et le travail en attente, lus par tous les agents. |
| **Compétences, MCP et plugins** | Ajoutez un outil une fois et partagez-le avec toute l’équipe. |
| **Espace numérique** | Regardez votre équipe en 3D ou en 2D, ou fermez-le et gardez seulement le chat. |

Tapez `/` dans le chat pour voir toutes les commandes. Par exemple, `/arreglar` corrige un bug et ouvre une pull request en brouillon, `/seguridad` lance un audit et `/consejo` pose la même question à plusieurs agents.

<img src="docs/img/fr/inicio.jpg" alt="L’écran d’accueil de kywai, avec la zone de message, les routines et les prochains événements" width="100%">

## Vos agents

Hermes, Claude Code, Codex, Gemini et Muse sont prêts à être connectés, avec un modèle local via Ollama ou LM Studio. Le catalogue en ajoute plus de 30, dont Cursor, GitHub Copilot, Qwen Code, Kimi Code, OpenCode, Goose, Cline et Aider. « Autre programme… » connecte n’importe quel agent en ligne de commande.

N’importe quel agent peut coordonner ; par défaut, c’est Hermes. Vous pouvez aussi écrire directement à l’un d’eux avec `@Claude`.

## Depuis votre téléphone et vos autres appareils

- **Navigateur :** ouvrez votre kywai depuis un autre appareil de votre réseau Tailscale.
- **Órbita :** l’application pour [Android](https://github.com/Yiku21/kywai/releases/latest/download/kywai-orbita.apk) et iPhone (en bêta, sur TestFlight).
- **Telegram, WhatsApp, Slack et Teams :** écrivez à votre équipe depuis la messagerie que vous utilisez déjà.

## Pour aller plus loin

kywai fonctionne seul et gratuitement sur votre ordinateur. Ces options sont séparées et facultatives.

- **[kywai Cloud](https://kywai.app/fr/cloud/) :** votre propre kywai dans le cloud, toujours actif, sans laisser un ordinateur allumé. C’est un service payant.
- **kywai Colab :** des tableaux blancs en direct pour planifier avec vos amis et vos agents. Inclus avec kywai Cloud.
- **kywai pocket :** un petit appareil avec écran et voix. Vous appuyez, vous parlez, et son assistant gère votre agenda et vos rappels ou confie le travail à votre équipe. Il fonctionne avec kywai Cloud.

## Confidentialité

- Vos projets, votre mémoire et votre historique restent sur votre ordinateur. Ce dont un agent a besoin pour une tâche va à son fournisseur, sauf si vous utilisez un modèle local.
- kywai ne voit jamais vos mots de passe : chaque agent utilise sa connexion officielle. Les clés API sont enregistrées chiffrées.
- L’accès à distance est désactivé tant que vous ne l’activez pas, et ne passe que par votre réseau Tailscale.
- La dictée se fait sur votre ordinateur, avec Whisper.
- Vous choisissez ce que les agents peuvent faire : tout, seulement le dossier du projet, ou vous demander avant.

## Développement

```bash
npm ci
npm run web          # l’interface seule, en mode démo : http://localhost:5199
npm run build        # compile l’interface et le moteur
npm start            # lance le moteur ; on l’utilise depuis le navigateur
npm run instalador   # crée l’installateur de votre système (Rust requis)
npm run typecheck && npx vitest run
```

```
src/main/       moteur : agents, plans, tâches, revue et quotas (Node.js)
src/renderer/   interface (React et Three.js)
src/shared/     ce qui est commun : types, valeurs par défaut et traductions
src-tauri/      la fenêtre de bureau et les installateurs (Tauri, Rust)
```

L’application existe en espagnol, anglais, portugais, français, chinois et hindi. Les quatre dernières sont des traductions automatiques : les corrections sont les bienvenues.

## Soutenir kywai

S’il vous fait gagner du temps, vous pouvez [m’offrir un café sur Ko-fi](https://ko-fi.com/yilsander).

## Licence

L’application locale est open source sous licence [AGPL-3.0](LICENSE). kywai Cloud, kywai pocket et les applications mobiles sont séparés et ne sont pas open source. Le nom et le logo ont [leurs propres règles](TRADEMARKS.md). Envie d’aider ? Commencez par le [guide de contribution](CONTRIBUTING.md).


<div align="center">
<br>
<a href="https://www.nvidia.com/en-us/startups/"><img src="docs/img/readme/nvidia-inception.svg" alt="NVIDIA Inception Program" height="40"></a>
<br>
<sub>kywai est membre de NVIDIA Inception. © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</sub>
</div>
