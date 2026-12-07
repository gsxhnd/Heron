# Web GUI 使用说明

> 管理界面在 `web/`，通过管理 API（默认 `:8080`）读取 Broker 状态并执行操作。集群相关页面尚未实现。

## 架构

| 组件 | 技术 |
|------|------|
| 框架 | React 19 + Vite |
| UI 库 | shadcn/ui + Tailwind CSS 4 |
| 路由 | TanStack Router |
| 图表 | Recharts |
| 状态管理 | Zustand |
| 国际化 | i18next（zh-CN / en-US） |

## 启动

```bash
cd web
npm install
npm run dev
```

浏览器打开 Vite 打印的地址（默认 `5173`）。需要 Node.js 20+。

## 连接 Broker

- 开发服务器把 `/api` 代理到 `127.0.0.1:8080`。Broker 部署在其他机器时，在「设置」里改管理 API 地址。
- `api.token`（或 `HERON_API_TOKEN`）配置了鉴权时，在「设置」里填写同一个值，浏览器会以 `?token=` 携带给 WebSocket（升级请求无法设置 `Authorization` 头）。
- 界面语言（简体中文 / English）与明暗主题在「设置」里切换。

## 页面

| 页面 | 功能 |
|------|------|
| 仪表盘 | 在线客户端/离线会话、主题/保留消息、消息速率与峰值、订阅数、运行时间、进程/主机 CPU 与内存趋势图，1m/5m 时间范围切换，热门主题 Top 10（按频率/订阅数切换）与最近通知 |
| 客户端 | 按 ID / 在线状态 / 协议版本筛选，列排序、每页条数、一键复制 ID、批量断开；详情页展示队列/飞行中消息统计并支持断开连接与清除会话 |
| 主题 | 搜索、仅保留消息过滤、全部展开/折叠、按主题累计消息与实时速率、保留载荷文本/Hex 切换与复制、命中订阅列表，支持向任意主题发布或清除保留消息 |
| 订阅 | 按客户端/主题搜索、QoS 筛选、分页，点击跳转客户端详情或主题树 |
| 规则 | 搜索与状态筛选、列表内直接启用/停用、动作徽章；表单模式与 JSON 模式双向切换编辑条件（always/sql/all/any）和动作（log/drop/reject/republish/webhook/transform） |
| 设置 | 管理 API 地址与 token、连接测试（含延迟）、Broker 信息（版本/存储/认证/ACL/监听器/限制）、外观语言与运行状态 |

## 数据推送

`GET /api/v1/events` WebSocket 每秒推送一次 `type: snapshot`（计数与速率）；基线之后的连接/断开以 `type: client` 事件推送。

## 相关代码

- `web/src/` 源码；`npm run lint`、`npm run typecheck`、`npm test`
- 组件按 shadcn 惯例添加：`npx shadcn@latest add <component>`
