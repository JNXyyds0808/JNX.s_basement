# JNX 2.0 Alpha 0.2a

独立分支 `alpha/0.2a` 的本机集成环境。它验证统一会话和两项旧版安全补丁。首页、聊天、资料及设置测试路由共用同一个认证入口和登录状态，资料页接入本人只读资料。Alpha 0.1 的公开预览继续使用冻结快照。 [Alpha 0.1 固定地址](https://jnx-preview-public.stripedcustard8.chatgpt.site/alpha/v0.1/)

## 运行

需要 Node.js 及 npm、Docker Compose、可用的 Alpha 0.1 Preview 源码目录，以及执行浏览器测试时的 Chromium。后端镜像固定摘要，前端依赖固定在 lockfile。默认从当前工作区的 Preview 仓库读取六个静态文件，按冻结清单校验。其他位置使用 `JNX_ALPHA_BASELINE=/绝对路径/到/jnx-preview-public` 指定，程序仅从该目录读取。

在本目录执行以下命令。本机服务会生成自己的数据库凭据、Auth 签名和合成账号，凭据写在 Git 忽略的 `.local/` 内。

```sh
npm ci
npm run backend:start
npm start
```

应用服务仅监听 `127.0.0.1:55423`，Supabase Auth 和 PostgREST 上游分别监听环回端口 55424 和 55425，数据库端口仅在 Docker 网络内可见。运行第二个终端完成合成账号种子和测试。

```sh
npm run seed
npm test
```

测试使用 `.local/accounts.json` 中刚生成的普通成员与管理员，重复运行 seed 会生成一对新的合成账号。Chromium 不在 `/usr/bin/chromium` 时通过 `JNX_CHROMIUM` 指定。后端配置和现有数据卷关联。保留 `.local/backend.json` 可继续使用同一个本地数据卷。停止后端并保留数据时，使用 `docker compose --env-file .local/backend.env down`。

日常迭代只验证受影响的流程和必要的冒烟项。认证、权限或数据库变更补跑对应的隔离或回滚项，可用 `node --test --test-name-pattern='名称' tests/permissions.test.mjs` 选择。

隔离环境运行的是固定版本的 Supabase Auth、PostgREST 和 PostgreSQL 17，启动脚本装载最小 Auth helper 和针对本次权限路径的合成表。它不包含完整的 Supabase 托管栈、生产策略或实际数据。路由和脚本不调用正式站、生产 Supabase 或 Code Lab 模型。服务不接公开预览。 [执行结果及上线条件](RESULTS.md)

## 数据库变更方案

1. **上线前核对。** 按未来单独获准的范围读取最新脱敏结构。核对 `site_updates` 的列、主键默认值或序列权限、表与列授权、全部策略、拥有者、角色继承，以及调用该表的触发器、视图、RPC 和服务端写入路径。检查生产是否已存在同名 schema、函数或策略，并确认公开读取和评论路径仍应保留。将实际定义在受控测试库重放。
2. **候选补丁。** 把公告管理员登记为经确认的 Auth 用户 UUID。允许浏览器查询本人的公告管理能力，写入以数据库许可为准。普通认证账号所继承的旧宽松策略再与新的限制性策略取交集。写入列收窄至旧页面用到的 `title`、`content`、`updated_at`。明确受信任后台使用的角色与审计记录。只有获准后才可单独取候选 SQL 补丁并调整到实际契约，合成环境的启动迁移不可复制到生产。 [候选补丁](supabase/migrations/20261224173829_secure_site_updates.sql)
3. **先联调再切换。** 在私有测试环境登记合成管理员，运行权限矩阵、旧版按钮联调及回滚演练。未来审批通过后，生产变更建议先核对管理员 UUID 和后台通道，由受控迁移事务安装权限并登记管理员，再发布旧版安全渲染补丁和能力按钮。复核公告读取、评论对应及管理员写入。由于旧榜单读取同一张资料表，先验证旧版安全渲染已生效，再开启会写入同一套正式资料的新版 Profile 功能。
4. **安全回滚。** 应用版本可以单独回退。若数据库写入行为异常，先暂停前端的公告操作并执行限制性暂停补丁，立即停用普通和管理员的公告写入，保留读权限和现有公告。暂停时能力 RPC 返回 false，同时保留原有安全策略。排障确认安全策略和列授权仍在后，执行恢复脚本并重新验证权限矩阵。整个过程不恢复历史上的开放策略。若实际问题超出暂停写入可处理的范围，保留现场并按审批过的备份恢复流程处理，避免回退其它业务数据。 [暂停写入](database/pause-site-updates-writes.sql) · [恢复写入](database/resume-site-updates-writes.sql)

PostgREST 在 RLS 限制 UPDATE 时可能返回 HTTP 成功但零行变更。调用方检查返回行和原数据，不能仅凭状态码认定编辑成功。回滚测试同时检查了返回及公告内容。
