# dsh-kimi-usage

一个 DeepSeek Harness 本地插件包（Profile Bundle）：读取当前 dsh 配置的 Kimi Coding
API key，查询 Kimi Coding 限额用量，并在 dsh 网页**侧栏底部**（设置旁的图标区）放一个
仪表盘图标；点击弹出弹窗，用计量条展示 **5 小时限额** 和 **周限额**。

与动态 Cordis 插件不同，本包挂载在 web profile 的组合里，**每次启动 dsh 自动加载**。

## 结构

- `package.json` — 声明 `dsh.bundle.patch`（组合补丁）与 `dsh.client`（浏览器半入口）。
- `cordis.patch.yml` — 向 profile 组合插入 `kimi-usage` 行。
- `lib/index.js` — Host 半（ESM）：
  1. 从 settings 读 `llm-pi-ai.providers.kimi-coding.apiKeyEnv`（缺省 `KIMI_CODING_API_KEY`）；
  2. 用 `credentials` 服务解析 API key（每次调用实时解析，不缓存）；
  3. `fetch https://api.kimi.com/coding/v1/usages`；
  4. 通过 `webServer` 暴露 `GET /api/kimi-usage/usages`（仅回环地址可访问）。
- `lib/client.js` — 浏览器半（ModuleLoader IIFE）：注册 `sidebar.footer.action`
  图标与 `shell.overlay` 弹窗，计量条按使用率变色（<60% 蓝 / 60–85% 橙 / ≥85% 红），
  支持手动刷新。

## 安装

本包已发布到 npm（[`dsh-kimi-usage`](https://www.npmjs.com/package/dsh-kimi-usage)），
直接用 dsh 的插件命令安装即可：

```sh
dsh plugin --profile web add dsh-kimi-usage
```

安装后重启 `dsh web` 生效。

## 更新

```sh
dsh plugin --profile web update dsh-kimi-usage
```

然后重启 `dsh web`。

## 本地开发

修改本目录源码后，以本地路径重装并重启 `dsh web`：

```sh
dsh plugin --profile web add /path/to/dsh-kimi-usage
```
