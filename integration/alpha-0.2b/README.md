# JNX 2.0 Alpha 0.2b

独立分支 `alpha/0.2b` 在本机接入 Profile 和 Settings。复用 Alpha 0.1 的场景素材、主页与资料页样式、导航和置顶 ID。只启用本轮接入的功能。 [冻结视觉基线](https://jnx-preview-public.stripedcustard8.chatgpt.site/alpha/v0.1/) · [生产只读核对及实测结果](RESULTS.md)

## 本机运行

需要 Node.js、npm、Docker Compose，以及位于同一工作区的 JNX Preview 源码目录。不同布局使用 `JNX_ALPHA_BASELINE=/绝对路径/到/jnx-preview-public`。前端启动时校验复用素材与 Alpha 0.1 冻结清单一致。浏览器冒烟需要 Chromium，默认使用 `/usr/bin/chromium`，可用 `JNX_CHROMIUM` 指定。

```sh
npm ci
npm run backend:start
npm start
```

应用仅监听 `127.0.0.1:55433`。Auth 和 PostgREST 使用环回端口 55434、55435，PostgreSQL 保持在 Docker 网络内。使用独立的 `jnx-alpha-02b` 数据卷及凭据。停止后端并保留数据用 `docker compose --env-file .local/backend.env down`。

在另一个终端执行以下命令，创建合成成员和管理员。私有凭据在 Git 忽略的 `.local/` 下。

```sh
npm run seed
npm test
```

`npm test` 仅运行本轮权限与回滚用例和一条移动宽度浏览器流程。Alpha 0.2a 的上轮回归另有 `npm run test:baseline`，按受影响范围选用。

## 资料、存储与偏好

- Profile 用 Auth UUID 读取资料，普通成员和管理员均可读成员公开字段，只能写本人显示名称、签名和头像。数据库的列授权同时阻止修改用户名或 UUID。
- 头像保留 Supabase SDK 的调用形态。隔离环境通过 PostgREST 和 RLS 在本机 PostgreSQL 持久化图片，验证 5 MB 限制、文件类型、账号目录、公开读取及跨账号写入。完整 Storage 镜像受本机磁盘限制，正式 Storage HTTP、生产桶权限实际行为和缓存仍需在获准的私有环境联调。
- 上传采用独立文件名，资料引用更新前保留当前头像。更新明确被拒绝时尝试清除新上传的未引用图片。网络结果不明确时保留文件并读取当前资料，在确认前不删除。已引用对象受外键保护，保留已替换的旧头像用于恢复。旧头像的保留周期待确认。
- 外观场景、昼夜及暂停属于设备偏好。置顶按账号 ID 保存在当前浏览器，支持添加、移除和排序，首页最多显示四项。它们使用独立的本机键。账号切换时不导入模拟数据，也不写数据库。

## 隔离回滚与后续上线

在本机应用 [暂停资料写入](database/pause-profile-writes.sql) 后，资料新写入和新头像上传被阻止，已有资料及头像仍可读，未引用上传仍可由本人清理。解除暂停用 [恢复资料写入](database/resume-profile-writes.sql)。两个脚本专用于本轮隔离环境，并以合成账号验收。

正式上线前须复核现有 Profile 列授权、旧版最近活跃写入等兼容要求，验证受管 Storage 的实际桶策略和前端回滚。准备生产适用的权限变更时使用正式表结构，严禁套用合成头像表。Alpha 0.2a 的公告安全补丁仍仅在开发分支，生产宽松策略尚在。新版共用正式资料之前也要确认旧木鱼榜单的昵称渲染补丁已生效。生产操作需要独立审批。
