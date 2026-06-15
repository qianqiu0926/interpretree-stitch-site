# Interpretree Stitch Demo 部署说明

## 当前本地部署

本项目是 Stitch 导出的静态网页整理版，不需要后端服务。

## Vercel 公网部署

生产地址：

```text
https://interpretree-stitch-site.vercel.app/
```

当前首页已改为统一训练工作台 UI，不再使用 iframe 嵌套 Stitch 导出页。功能区包括：首页成长树、训练工作台、AI 对话陪练、逐词反馈、上传材料、能力画像与历史记录。Stitch 原页面仍保留在 `pages/` 目录，首页底部可打开查看。

Vercel 项目：

```text
qianqiu0926s-projects/interpretree-stitch-site
```

本地预览命令：

```bash
cd /Users/sugeladi/Documents/英语课作业/interpretree-stitch-site
python3 -m http.server 5174
```

打开：

```text
http://localhost:5174/
```

## 页面结构

- `index.html`：统一演示入口，可切换不同 Stitch 页面。
- `pages/dashboard.html`：首页 Dashboard。
- `pages/training.html`：训练工作台。
- `pages/analysis.html`：逐词反馈。
- `pages/ai-practice.html`：AI 对话陪练。
- `pages/logo.html`：Stitch 导出的 logo 页面。

## 后续接入 AI 功能还缺什么

当前已经新增：

- `api/chat.js`：服务端调用 MiniMax OpenAI-compatible Chat Completions，用于 AI 对话、题目生成和口译反馈。
- `api/tts.js`：服务端调用 MiniMax T2A HTTP，用于把 AI 反馈朗读成音频。
- `ai-lab.js`：前端实验区，支持文本对话、生成训练题、浏览器录音转写和朗读反馈。

密钥已按服务端环境变量方式接入，变量名为：

```text
MINIMAX_API_KEY
```

密钥不能写入任何前端 HTML、CSS 或 JavaScript 文件。

当前注意事项：

- MiniMax Chat 与 TTS 已连通，当前自动选择可用的中国区端点 `https://api.minimaxi.com/v1`。
- 录音转文字没有出现在当前公开 Speech API 目录里，所以本 demo 暂时使用浏览器 Web Speech API 做录音转写。
- 前端保留本地演示反馈兜底：如果未来 API key 过期或额度不足，课堂展示不会直接中断。

## 注意

页面使用 Tailwind CDN、Google Fonts、Material Symbols 和 Stitch 生成的远程图片资源，因此公网或本地预览时需要网络连接。
