# 开场动画素材来源与授权

本目录中的四段 AI 主题开场动画来自开源项目
[wynneceles/ai-boot-animations](https://github.com/wynneceles/ai-boot-animations)，
仅用于本个人博客的本地非商用展示（主页开场动画）。页面只在本机 `assets/intro/web/` 读取播放，
不引用任何 GitHub / CDN 远程地址。

| 博客内标识 | 动画 | 原仓库目录 | 原始文件（未改动） | 本地网页播放版（H.264 1080p） |
|---|---|---|---|---|
| `deepseek` | DeepSeek · 深海弓手 | `deepseek/` | `source/deepseek-intro.mp4` | `web/deepseek-intro.mp4` |
| `gpt` | GPT / Codex · 星空塔罗 | `codex/` | `source/gpt-intro.mp4` | `web/gpt-intro.mp4` |
| `claude` | Claude · 月下持剑 | `claude/` | `source/claude-intro.mp4` | `web/claude-intro.mp4` |
| `gemini` | Gemini（Antigravity）· 双剑少女 | `antigravity/` | `source/gemini-intro.mp4` | `web/gemini-intro.mp4` |

## 画质升级记录（2026-12-22）

- 原始文件：1920×1080，HEVC + AAC（约 14–17 Mbps），60 fps（DeepSeek）/ 30 fps（其余三段），下载后未做任何修改，保存在 `source/`，页面不加载。
- 旧网页版：1280×720，H.264 约 2.6–4 Mbps，AAC 被重编码为 31–96 kbps，画质和音质损失明显。
- 现网页版：由 `source/` 原始文件直接转码为 **1920×1080、H.264 High@L4.2、CRF 17、约 11–16 Mbps**，帧率与原始一致（DeepSeek 60 fps，其余 30 fps），**音频流直接复制（不做二次编码）**，并做 `+faststart` 便于网页即点即播。
- 封面图 `*-poster.jpg`：由新 1080p 视频抽帧生成（1920×1080）。
- 文件体积：deepseek ≈ 21.4 MB、gpt ≈ 39.3 MB、claude ≈ 42.6 MB、gemini ≈ 33.4 MB，均从本机 `http://127.0.0.1:8787/assets/intro/web/` 提供，支持 Range 拖动。
- 页面展示：全屏纯动画 + 原声，不叠加标题、logo、说明文字、进度条等界面元素；播完停在末帧，点击后进入博客主页。原先的左上角品牌标识与左下角动画名/说明文字属于博客自身的网页叠加层，已在前端移除；**视频与音轨内容本身未做剪辑或涂改**。

## 授权

- 素材授权：**CC BY-NC-ND 4.0**（署名—非商业性使用—禁止演绎），角色服饰与头饰设计版权归原作者所有，详见各 `web/*-LICENSE.md`、`web/*-CREDITS.md` 及原仓库说明。
- 允许：个人下载、本地使用、注明出处后原样分享；**不得商用，不得将改编后的素材公开发布**。
- 如需把本博客公开上线或商用，请先阅读原仓库授权并联系原作者取得许可，或替换为自己的视频素材。
