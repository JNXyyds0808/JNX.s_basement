# 0.5.6 地图覆盖与 Drive 清单

公开覆盖只读去重后的建筑和道路编号。来源是 pgn_private.batch 与 pgn_private.drive_batch 的 approved 记录。历史记录自动生效，不改审核记录，不重新触发积分。撤稿或撤销后仍有其他来源的地点保留。原图、站位、方向、账号、批次关系、文件名和 Drive 目录不进入地图接口。三维验收与补拍仍独立。浏览地图时约每 30 秒刷新，重新打开或从后台返回时刷新。

## 操作

Dot 用已获授权的账号打开 assistant/#archive，每个受限文件夹准备一份清单。只看可授权的实拍，不登记定位地图。点击地图上的实际拍摄对象复制编号。每行一个可追溯的短编号或文件名，后接一个或多个目标编号，用制表符或逗号分隔。不要写表头、网址或坐标。支持 UTF-8 TXT、CSV、TSV，最多 250 张，每张不超过 20 个目标。不上传原图。无法确定的目标另列待核。用「预览清单」核对去重数量并提交。站主在同一页面检查原图与地图，填写意见，通过后生效。站主可退回或撤销，之后 Dot 可重新提交。仅凭链接无法验证 Drive 的共享设置，由站主复核受限权限。系统不主动访问 Drive，不为历史批量导入发放积分。

## 发布与验证

- 以 1ff5fba 为回退基线。运行 node integration/pgn/coverage/render.cjs 生成一次性 SQL。由本版公开底图提取允许的 11,115 个建筑和 2,692 个道路编号。原始 install.sql 是模板，请勿单独执行。更换底图前先核对旧编号映射。
- 合成项目使用渲染结果，去掉末尾 COMMIT 并拼接 stage.sql，在单一事务中核对两种身份、140 行、匿名结果和撤销，末尾回滚。仅在正式目标核实后事务安装渲染结果。新建两张启用 RLS、无直接客户端权限的私有表。公开 RPC pgn_coverage 仅返回地点编号数组，pgn_archive 只允许在有效会话中的专属助手提交和站主复核。
- 本地设置 TEST_PG_SOCKET 指向独立 PostgreSQL 测试集群，并提供 pg 依赖，运行 node integration/pgn/assistant/queue.test.cjs --coverage。运行 node integration/pgn/assistant/build.cjs <新目录> --candidate。对新目录运行同目录下的 member.test.cjs 和 coverage.test.cjs，并对其 pages/assistant 运行 drive-ui.test.cjs。
- 需要回退时单独执行 pause.sql 收回两个接口及内部实现的调用权限并暂停新编号校验，静态站还原至基线。历史记录、账本和原图保留。排查后以 resume.sql 恢复，勿重跑安装。
