# JNX × Project Great Neck · 私有联调

从 Alpha 0.5.3 的 `a3c4d2c` 分出。地图取自 PGN-MAP-01 的交接包 v1.0。底图为原始 GeoJSON 的无损 gzip，解压后的 SHA-256 为 `1ffc82788d417608629caacceb4e6fe7a22be716896139a2ce98ddb20e6d2eca`。地图和车站示意图的数据来源、许可及下载见 `pgn/sources.html`。插图建筑高度仅为装饰。重做首页插图可运行 `node integration/pgn/cover.cjs`。

## 三种运行方式

- 主站候选仅提供 `pgn/` 只读地图，`pgn/state.json` 为空，未接正式进度。首页特别企划和「创作与记录」进入地图，活动中心可看规则。圣诞庭院仍在目录和活动页。候选沿用 `integration/alpha-0.5.2/build.cjs`，该构建器仍标注历史版本的发布基线。此分支未发布，未改系统信和更新日志。发布前需用届时实际 main 作为基线重新生成清单。
- 浏览器预演由 `build-preview.cjs` 单独生成，只开放相关页面。首页、活动和地图不加载主站账号或积分服务。脚本只复制白名单文件，图片与字体中的 WebP、WOFF2 通过链接复用本地仓库。页面中的模拟身份和积分仅用于演示流程，不提供身份安全保证。离开地图或刷新即清空本页试放、投稿和审核数据。
- 回环服务使用 `preview.py`、`sandbox.py` 和 `http.js`，仅监听 127.0.0.1。每个三小时测试会话有两个可切换的合成角色。SQLite 存放于 Linux 临时内存盘，停服即销毁。服务端校验角色、来源、大小、位置、对象及重试编号。原图在内存中解码，写入的是重新编码的 JPEG 核查图，最长边 1600 像素。该服务不能作为正式 PGN 后端部署。

## 启动与验证

在仓库根目录运行。需 Node 22、Chromium、仓库内 Playwright 依赖。回环 API 另需 Python 3.11+ 和交接包 `readonly/requirements-server.txt` 所列依赖，含 Pillow、pillow-heif、FastAPI、Starlette、httpx、python-multipart 及 uvicorn。仅使用合成图片。

```sh
out=$(mktemp -d)
node integration/pgn/build-preview.cjs "$out/pgn-review"
python3 -m http.server 5191 --bind 127.0.0.1 --directory "$out"
# 在另一终端运行
node integration/pgn/walkthrough.test.cjs http://127.0.0.1:5191/pgn-review/ 390
python3 -B integration/pgn/sandbox_test.py -v
python3 -B integration/pgn/preview.py
# 在另一终端运行
node integration/pgn/walkthrough.test.cjs http://127.0.0.1:5190/ 1180
```

浏览器预演打开 `pgn/?id=B-3BB83D6C7D&show=example`，点击插图放大，或从文件选择器试放照片。最多试放八个地点，每处一张，不进入核查、计分或公开分享。若设备已将 Drive 加入文件选择器，可从中选择单张或批量图片。试放与投稿分开。投稿页还可关联单张 Drive 原图链接，只向作者提供返回入口，权限继续由 Drive 控制。链接本身不能生成核查图。没有申请 Drive OAuth、自动同步或调整权限。浏览器能否显示 HEIC 取决于系统解码能力。

投稿演练可直接使用测试色卡。标记站位和覆盖对象后提交，在记录中切换审核员，完成核查再回到成员查看奖励。核查通过的地点能打开核查图。分享位置仅带公开地图视角和地点 ID。撤稿清除核查图、站位、关联和说明，按剩余有效投稿计算覆盖，不重复发奖。核查照片不会改变三维验收状态。

模拟时钟从 2026-12-27 12:00 UTC 开始，活动窗口 12 月 27 日至 1 月 2 日共七个 UTC 自然日。按提交日结算，过期后仍可复核期内提交的照片。首次通过加 10，每个测试成员每天最多一次。独立测试账本不改变站内 34 分上限，也不决定正式活动是否计入该上限。

## 正式接入前

1. 由站主与 PGN 明确正式时间、时区、奖励与每日上限的关系、撤稿与违规追回规则。正式积分必须由可信服务核发，按活动、成员和投稿日唯一入账，并与现有账本对账。
2. 确定 PGN 服务托管方、账号交接和审核名单，做到服务端验权、停权失效、禁止自审及跨会话越权测试。生产不可携带预演身份切换。
3. 约定预览图私有存储、访问范围、撤稿及备份删除时限。原图可由作者本地或私有 Drive 保留，若交接给 PGN 需单独确认授权、保管和费用。移除 EXIF 不会遮挡画面中的人脸和车牌，需人工复核。公开地图仅聚合进度。文件夹自动同步、大图长期托管和三维审核暂未实施。
4. 只读候选的回退为恢复之前的静态站点版本 `a3c4d2c`，无需数据库回滚。私有预演可撤下独立路径并停止回环服务。未改动正式站、数据库、DNS 或云存储。
