# 通知标题与节点分组

本轮为内置管理端通知设置新增 `notification_title`。飞书交互卡片顶部标题使用此字段，钉钉等既有读取标题的渠道也会使用渲染结果。默认值仍是 `💌 Cloudflare Server Monitor`；缺失、非法类型、空字符串或纯空白值恢复默认。现有 Telegram 正文、SMTP 邮件主题等渠道行为保持原规则。

标题可填写固定文字，或使用 `{{emoji}}`、`{{event}}`、`{{group}}`、`{{client}}`、`{{time}}` 等事件变量。正文及自定义 Webhook 的 `{{title}}` 引用渲染后的标题。标题先渲染，不递归引用自身。

标题配置纳入站点设置读取、保存、部分更新、管理端当前表单的发送测试及设置导入导出，不需要数据库结构迁移。

## 分组变量

- `{{group}}`、`{{groups}}`、`{{server_group}}`：本次涉及的非空分组去重后以 `, ` 连接。只涉及一个分组时就是该分组名。
- `{{grouped_message}}`：逐行在节点详情前增加 `【节点所属分组】`。无分组不增加前缀，原详情中的最后上报时间、指标值、到期日期等完整保留。
- `{{message}}`：保留已有格式，避免升级后改变用户自定义模板。

推荐需要分组的多节点通知使用：

```text
{{emoji}}【CF Server Monitor】{{event}}

{{grouped_message}}

{{time}}
```

分组直接从通知涉及的节点 `server_group` 读取，不额外请求，不按节点名称猜测。适用于离线、上线恢复、资源负载告警与恢复、月流量、到期提醒、自动续费。资源告警按节点 ID 聚合，同名但不同组的节点不再合并。分块长度计入分组前缀。

测试通知没有对应真实节点，分组变量为空，`{{grouped_message}}` 返回测试消息原文。

## 本地验证

- `npm run test:all`：239 项主测试、Agent 配置检查、6 项历史查询测试通过。
- `npm run build:frontend`：管理端生产构建通过。
- `wrangler deploy --dry-run --outdir <仓库外临时目录>`：Worker 打包通过，未执行部署。
- `git diff --check`：通过。

专项覆盖飞书标题与变量渲染、旧设置默认标题、真实保存/回读/部分更新、导入导出往返、未保存表单发送测试、多个分组/无分组/同名节点，以及离线、恢复、资源、流量、到期和续费详情。

正式部署沿用主题项目 `docs/deployment.md` 中记录的 GitHub PR → main → Cloudflare Workers Builds `cf-server-monitor/production` 流程；生产成功以合并提交对应的 `Workers Builds: cf-server-monitor` 检查为准。
