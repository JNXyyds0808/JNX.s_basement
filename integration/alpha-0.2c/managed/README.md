# JNX Alpha 0.2d 托管隔离联调

Alpha 0.2a、0.2b 和 0.2c 已纳入本地整合分支的祖先历史。Alpha 0.2d 为同一个 UI 增加可切换的托管 Supabase 测试路径。托管模式直接使用 Supabase SDK 的 Auth、Storage 和 Realtime，仅在本机私有入口运行，不发布到 JNX Preview。

## 目标与前置设置

1. 指定已批准的独立测试项目。生产项目硬性拒绝，生产数据库和内容均不复制。准备 Supabase 新项目时，仅选择 Free 计划且实际报价为 $0 的项目。
2. 仅按合成账号预留清单开户。测试库开户触发器拒绝其他账号，所有预留条目在开户时消耗。正式接入前，在项目控制台关闭 Realtime 的 **Allow public access**。确认测试库为空，托管 Storage 开启。
3. 将项目引用和发布密钥通过进程配置分别设置为 JNX_STAGE_PROJECT_REF 和 JNX_STAGE_PUBLISHABLE_KEY。服务器端密钥仅由可选的 Auth Admin 脚本读取，存于受控环境变量 JNX_STAGE_SECRET_KEY。它从不进入浏览器 bundle、Git 或公开预览。
4. 执行以下命令，在本机私有目录生成 SQL，再仅对已批准的测试项目应用。SQL 按顺序装载 Alpha 0.2a 的安全公告契约、Alpha 0.2b 的账号资料与官方头像桶、Alpha 0.2c 的聊天数据契约和官方 Realtime 私密通道规则。

```sh
mkdir -p .local
node managed/assemble.mjs > .local/alpha-02d-staging.sql
```

5. 运行 node managed/fixture-sql.mjs，为合成 A、B、C 在环回库生成口令哈希，再仅向已通过隔离标记检查的测试库应用 .local/managed-fixtures.sql。预留的 UUID 与登录标识逐条绑定，并随开户消耗。真实口令只保存在 Git 忽略且权限为 0600 的本机文件。
6. 执行 npm run test:managed。运行 npm run start:managed 可从工作区的环回地址 127.0.0.1:55453 查看同一套 UI。正式测试前先确保不会接入公开预览链接。普通 npm start 保留上一轮环回模拟后端。托管 UI 启动后，用 node --env-file=.local/managed.env managed/ui-smoke.mjs 做跨页冒烟。

## 权限和验收

| 路径 | 通过标准 |
| --- | --- |
| Auth | 用大小写归一规则登录，Auth UUID 与 Profile 对应，令牌可刷新，退出后原刷新令牌失效。 |
| Profile | 成员本人可更新四个业务字段。跨账号更新零行，用户名、ID、创建时间不能改。访客无法读取 Profile。 |
| Storage | 本人路径可上传和更新。非本人路径无法上传、覆盖或删除。头像文件格式限制有效，公共 URL 查询正确，现用头像无法删除，解除引用可删除。 |
| Realtime | 成员 A、B 订阅私聊可收无正文的通知。C 自己的收件通道可用，目标私聊的私密订阅被拒绝。若项目还允许同名公开订阅，确认公开订阅拿不到成员刚收到的私密通知。数据库只向会话成员返回内容，非成员不能读写。 |

Realtime 广播仅发唤醒信号，消息仍走经 RLS 验权的增量读取。私密通道的权限可能在连接中缓存。用正式等价配置验证成员权限撤销、短时已连接订阅与刷新后的状态；由于通知无消息内容，数据接口可以继续独立阻断读取。官方 Storage 与 Profile 更新是两个请求，正式前仍需核对并发替换、清理及旧 URL 兼容。管理端密钥绕过 RLS，托管验收始终使用普通 Auth 账号。

测试故障时运行 [隔离暂停](pause.sql) 保留已存数据与读取，停止新资料、头像写入和聊天发送，再以 [隔离恢复](resume.sql) 恢复原权限。正式库使用独立的 [接入与回滚提案](../production/ROLLOUT.md)。两套 SQL 的适用范围不同。
