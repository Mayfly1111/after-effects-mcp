# After Effects MCP

Windows · v1.0.0 · 38 个工具 · MCP 标准输入输出（stdio）

在 After Effects 中制作合成、图层和关键帧动画，按指定时间预览画面，再保存工程或加入渲染队列。

[下载 Windows 安装包](https://github.com/Mayfly1111/after-effects-mcp/releases/tag/v1.0.0) · [安装指南](docs/安装指南.md) · [使用指南](docs/使用指南.md) · [中文 PDF 手册](安装与使用手册.pdf) · [工具参数](docs/tools.json)

| 《星轨》开场 | 中段 | 收尾 |
| --- | --- | --- |
| ![开场](examples/星轨-帧1.png) | ![中段](examples/星轨-帧2.png) | ![收尾](examples/星轨-帧3.png) |

## 可以做什么

- 用 `ae_create_comp` 在空白未保存工程中新建合成，保留返回的 `handle`。
- 用 `ae_keyframes` 编辑关键帧与缓动，用 `ae_motion` 添加淡入、滑动等动画。
- 先用 `ae_preflight` 和 `ae_preview` 检查效果。保存 AEP、加入队列和执行渲染是独立操作。

## 首次安装

1. 在 [Releases](https://github.com/Mayfly1111/after-effects-mcp/releases/tag/v1.0.0) 下载 `AfterEffects-MCP-1.0.0-Windows.zip`，完整解压到固定且可写的目录。也可以直接使用完整的仓库副本。
2. 准备 Windows PowerShell 5.1 和 Node.js，确保 `node --version` 能显示版本。本版在 Node.js 24 上测试，无需运行 `npm install`。
3. 双击 `Test-Offline.cmd`。看到 `PASS` 后双击 `Make-Config.cmd`，生成适合这台电脑的配置。
4. 在 Codex 中，将 `config/codex.local.toml` 里的服务段合并到 `%USERPROFILE%\.codex\config.toml`，然后重载客户端。已有同名服务时只更新该段。使用其他支持 `mcpServers` 的客户端时，请参照 `config/mcp.local.json`。
5. 打开 AE 23.0 或更新版本，完整字体检测需要 AE 24 或更新版本。在「编辑 → 首选项 → 脚本和表达式」中允许脚本写入文件和访问网络，再从「文件 → 脚本 → 运行脚本文件」打开 [server/Connect-AE.jsx](server/Connect-AE.jsx)。成功时通常没有弹窗。自动连接步骤见安装指南。
6. 运行 `Test-Connection.cmd`。确认 `connected` 为 `true`、`hostBuild` 为 `2`、`reloadNeeded` 为 `false`。

桌面操作需要已安装并授权的 After Effects。更换目录后请重新生成配置。[安装指南](docs/安装指南.md) 还介绍了故障排查与卸载步骤。

## 在客户端试用

**检查连接**

> 调用 ae_status 检查连接，再用 ae_project 和 ae_render_queue 读取工程概况与队列。不要新建合成或开始渲染。

**制作新作品**

> 在空白未保存工程中创建一个 6 秒、25 fps 的合成。让标题在第一秒从下方滑入，保留可编辑文字和关键帧。先给我看第 3 秒的预览。

## 运行示例

先保存手头工作并切换到空白未保存工程，再运行 `Demo-Star-Trails.cmd`。脚本将创建《星轨》合成、3 张预览帧和新的 AEP 文件，不会启动视频渲染。

示例输出位于 `server/renders/`。本机配置、个人素材、预览和通信文件已列入忽略规则。完整工具说明和调用参数见 [使用指南](docs/使用指南.md) 及 [tools.json](docs/tools.json)。
