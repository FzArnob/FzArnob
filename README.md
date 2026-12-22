<a href="https://fzarnob.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
    <img alt="Farhan Zaman: Solution Architect and AI Engineer. I build living tools: software with AI at its core." src="assets/hero-light.svg" width="100%">
  </picture>
</a>

<p align="center">
  <a href="https://fzarnob.com"><img alt="Website" src="https://img.shields.io/badge/fzarnob.com-111827?style=for-the-badge&logo=googlechrome&logoColor=white"></a>
  <a href="https://www.linkedin.com/in/md-farhan-zaman/"><img alt="LinkedIn" src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white"></a>
  <a href="mailto:fz.arnob@gmail.com"><img alt="Email" src="https://img.shields.io/badge/fz.arnob@gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white"></a>
  <a href="https://fzarnob.com/syncbot"><img alt="Ask my AI" src="https://img.shields.io/badge/Ask_my_AI-D97757?style=for-the-badge&logo=claude&logoColor=white"></a>
  <a href="https://leetcode.com/u/farhanzamanarnob/"><img alt="LeetCode" src="https://img.shields.io/badge/LeetCode-FFA116?style=for-the-badge&logo=leetcode&logoColor=black"></a>
  <a href="https://codeforces.com/profile/farhanzamanarnob"><img alt="Codeforces" src="https://img.shields.io/badge/Codeforces-1F8ACB?style=for-the-badge&logo=codeforces&logoColor=white"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pulse-dark.svg">
  <img alt="Live stats: lines of code, contributions in the last year, active days and years shipping software, with a bar for every week." src="assets/pulse-light.svg" width="100%">
</picture>

```yaml
# now.yaml
work:      solution architecture and AI engineering at BJIT Group  # projects: fzarnob.com
running:   three AI studios that make and post videos on their own, every day
learning:  Claude Academy: tool use, MCP and agents (2 badges this December)
open_to:   solution architecture · AI engineering · building AI products with founders and teams
ask_me:    agent loops that check their own work · legacy → web migrations · running AI for $0 a month
```

## ✦ Living tools

Software where AI does the thinking work: it plans, builds, checks its own result against what was asked, fixes what's wrong, and keeps going until it's right. These repos are private; each card opens the project's page on my site.

<p align="center">
  <a href="https://fzarnob.com/work/3d-explainer-studio"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/3d-explainer-studio-dark.svg"><img alt="3D Explainer Studio: topic in, finished 3D explainer video out." src="assets/cards/3d-explainer-studio-light.svg" width="48%"></picture></a>
  <a href="https://fzarnob.com/work/golpo-studio"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/golpo-studio-dark.svg"><img alt="Golpo Studio: animated Bangla story videos from a three-line idea." src="assets/cards/golpo-studio-light.svg" width="48%"></picture></a>
  <a href="https://fzarnob.com/work/ai-ink-studio"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/ai-ink-studio-dark.svg"><img alt="AI Ink Studio: drawing-timelapse reels that plan, make and post themselves." src="assets/cards/ai-ink-studio-light.svg" width="48%"></picture></a>
  <a href="https://fzarnob.com/work/adit"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/adit-dark.svg"><img alt="Adit: finds every kill in Valorant footage and cuts a beat-synced montage." src="assets/cards/adit-light.svg" width="48%"></picture></a>
</p>

<details>
<summary><b>How a living tool works</b> (click to open the loop)</summary>
<br>

```mermaid
flowchart LR
    I([Idea or topic]) --> P["Plan<br/>Claude researches and plans every step"]
    P --> B["Build<br/>Claude Code writes the scene, script or code"]
    B --> C{"Check<br/>Does it match what was asked?"}
    C -- "no" --> F["Fix<br/>Find what's wrong and redo that part"]
    F --> C
    C -- "yes" --> S(["Ship<br/>video, app or post"])
```

1. **Start with the story.** Before any design, I learn the problem from the people living it.
2. **Design the whole path.** Data, services, AI, screens, deployment and support, so the parts fit.
3. **AI where it earns its place.** AI drafts, sorts and checks; people stay in charge. If plain code does it better, plain code it is.
4. **Prove it works.** Tests, measurements and side-by-side comparisons. Numbers, not opinions.
5. **Keep it cheap to run.** Free tiers, local GPUs and small models where they're enough.

</details>

## ✦ Agents and models

<p align="center">
  <a href="https://github.com/FzArnob/fzarnob.com"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/syncbot-dark.svg"><img alt="SyncBot: the assistant on my site, $0 a month to run. Public repo." src="assets/cards/syncbot-light.svg" width="48%"></picture></a>
  <a href="https://github.com/FzArnob/Chatbot-Simba"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/simba-dark.svg"><img alt="Simba: my first fine-tune, a support agent for online shops. Public repo." src="assets/cards/simba-light.svg" width="48%"></picture></a>
</p>

<details>
<summary><b>How SyncBot runs for $0 a month</b> (click to see the routing)</summary>
<br>

```mermaid
flowchart LR
    Q([Your question]) --> R{Router}
    R -- "needs fresh facts" --> W["Live web search<br/>Tavily · Brave · Wikipedia"]
    W --> R
    R --> L[("Quota ledger<br/>who has free calls left?")]
    L --> G[Gemini] & Gq[Groq] & O[OpenRouter] & E[Edge model]
    R -. "every cloud model busy" .-> B["Small model in your browser<br/>WebLLM"]
    G & Gq & O & E & B --> A([Answer, streamed back])
```

</details>

<p align="center">
  <a href="https://fzarnob.com/syncbot"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/ask-dark.svg"><img alt="Ask SyncBot anything about me" src="assets/ask-light.svg" width="62%"></picture></a>
</p>

## ✦ Released and open source

<p align="center">
  <a href="https://github.com/FzArnob/cutetube"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/cutetube-dark.svg"><img alt="CuteTube: browse YouTube, Instagram, Facebook and TikTok without ads." src="assets/cards/cutetube-light.svg" width="48%"></picture></a>
  <a href="https://github.com/FzArnob/cute-mute"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/cutemute-dark.svg"><img alt="CuteMute: one key mutes your microphone." src="assets/cards/cutemute-light.svg" width="48%"></picture></a>
  <a href="https://github.com/FzArnob/silicon-agent"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/silicon-agent-dark.svg"><img alt="Silicon Agent: plans and posts a month of content on local models." src="assets/cards/silicon-agent-light.svg" width="48%"></picture></a>
  <a href="https://github.com/FzArnob/tally"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/cards/tally-dark.svg"><img alt="Tally: books for small shops and makers." src="assets/cards/tally-light.svg" width="48%"></picture></a>
</p>

## ✦ The stack, layer by layer

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/stack-dark.svg">
  <img alt="My stack from top to bottom. Ship and run, Product, Agents and Claude, Models, Data." src="assets/stack-light.svg" width="100%">
</picture>

## ✦ career.log

```console
$ git log --oneline --graph career
* 2025-07 (HEAD -> main) Senior Software Engineer @ BJIT · solution architecture + AI engineering
* 2024    MBA, Operations Management · BRAC University
* 2022-04 Software Engineer @ BJIT · backend engineering on Java, Spring Boot and GCP
* 2021-09 Full Stack Engineer @ Doodle Inc. · React, serverless on AWS
* 2021-09 BSc in CSE · BRAC University · thesis: pose estimation → behaviour prediction
* 2017    init: first line of code
```

The systems I've built for companies, and the teams I built them with, are on **[fzarnob.com](https://fzarnob.com)**.

<details>
<summary><b>Credentials</b></summary>
<br>

| Credential | Issuer | Date | |
|---|---|---|---|
| Tool use with the Messages API | Claude Academy (Anthropic) | Dec 2026 | [verify](https://academy.claude.com/verify/61f37c4270c4620ec2c6d391097a027f) |
| Building with the Claude API | Claude Academy (Anthropic) | Dec 2026 | [verify](https://academy.claude.com/verify/b0a25337e1198bd8895a23840cfd851f) |
| Prompt Engineering with GitHub Copilot | Microsoft | Mar 2026 | |
| SQL (Advanced) | HackerRank | Aug 2023 | [verify](https://www.hackerrank.com/certificates/46b43016daff) |
| JavaScript (Intermediate) | HackerRank | Feb 2022 | [verify](https://www.hackerrank.com/certificates/ed1793e0e97a) |
| Java with Selenium | TestDome | Feb 2022 | [verify](https://www.testdome.com/certificates/550c055c41aa429a88d9ea52f93f2228) |
| IELTS, band 7.0 | British Council | Feb 2022 | |
| Python (Basic) | HackerRank | Dec 2021 | [verify](https://www.hackerrank.com/certificates/3859fe77dc98) |

</details>

<details>
<summary><b>Earlier work, 2018 to 2025</b></summary>
<br>

| Project | What it is | |
|---|---|---|
| [C Academy TMS](https://github.com/FzArnob/Training-Management-System) | Training management for a large company's recruits | JavaScript |
| [CovidEase](https://github.com/FzArnob/Covidease) | COVID-19 services in Bangladesh, in one app (ICT Innovation Fest) | Java |
| [Pose estimation with YOLOv3](https://github.com/FzArnob/Pose-Estimation-with-YOLOv3-Model) | My undergraduate thesis: behaviour from body poses | Python |
| [Examiner](https://github.com/FzArnob/Examiner) | Real-time MCQ exams | PHP |
| [Space Ninja](https://github.com/FzArnob/SpaceNinja) | A 2D arcade game | Java |
| [QR Queen](https://github.com/FzArnob/QRQueen) | Scan, make and keep QR codes (Android) | Java |
| [Evento](https://github.com/FzArnob/evento) | Events, participants and reports in a desktop app | Java |
| [CORS proxy server](https://github.com/FzArnob/Cors-Proxy-Server---Node-Js) | A small proxy for pulling public data into the browser | JavaScript |
| [N-Queen solver](https://github.com/FzArnob/n-queen-solver-GA) | The N-Queen puzzle, solved with a genetic algorithm | Python |
| [problem_solving](https://github.com/FzArnob/problem_solving) | My solutions from LeetCode, Codeforces, Beecrowd and HackerRank | Java |

</details>

<br>

<p align="center">
  <sub>This profile is a living tool too. <a href=".github/workflows/refresh.yml">A workflow</a> runs <a href="scripts/build.mjs"><code>scripts/build.mjs</code></a> every morning in Dhaka and redraws every picture above from <a href="profile.json"><code>profile.json</code></a> and live GitHub data.</sub>
</p>
