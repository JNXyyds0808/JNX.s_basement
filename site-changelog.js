(() => {
  const entries = [
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.7",text:"漫画新增整页阅读，最低可缩至 30%。大颈地图默认道路蓝、建筑黄，支持为两者分别选择黄、绿、蓝。街景投稿与 Drive 批次的复核意见改为选填。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.6",text:"大颈街景投稿复核通过后，拍到的建筑和路段会自动点亮，之前通过的投稿也计入。Drive 归档可由 Dot 批量登记，站主复核后生效。地图只展示覆盖情况，原图和拍摄站位保持私有。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.5",text:"街角征集周开放至美东时间 2027 年 1 月 2 日结束。按成功投稿日计算，首批有效投稿复核通过后自动奖励 10 积分，每人每天一次。站主自审不发分，地图覆盖单独确认。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.4",text:"首页「特别企划」加入大颈街景地图。登录后可按站位分批提交街景或店面原图，在「我的投稿」查看进度或撤稿。七天积分活动尚未开始。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.3",text:"管理模式新增消息提醒，集中查看新注册成员、待验收的贡献和待审核的现实奖励兑换。积分规则与兑换开关保持不变。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.2",text:"分类页加入主题插画，宝箱支持拖动吸边和展开。系统邮箱汇总每次更新。游客只需用户名即可加入，请在设置中及时设置密码。"},
    {date:"2026-12-27",title:"JNX 2.0 Alpha 0.5.1",text:"新增动态中心、私人备注、日常活跃宝箱和积分商店。首页可集中编辑置顶，模块按来路返回，Code Lab 基础额度继续免费。"},
    {date:"2026-12-26",title:"漫画选图与页序确认",text:"可从系统文件选择器中的 Google Drive 导入。上传前支持预览、按点选顺序排页和文件名排序，失败后可从原页继续。"},
    {date:"2026-12-26",title:"管理模式与 Code Lab",text:"站主从首页进入独立管理主页，日常只显示已发布内容。Code Lab 使用新版界面，支持直接返回首页。"},
    {date:"2026-12-26",title:"JNX 2.0 Alpha 0.5 正式上线",text:"创作空间支持管理作品和漫画。贡献、双人接力与新积分账本联动，初始每日上限 34 分，旧积分单独保留。Code Lab 新增本地单步练习与复测。首页分类可以横向浏览，成员目录支持最近活跃排序。"},
    {date:"2026-12-25",title:"JNX 2.0 Alpha 0.3.1",text:"三套高清动态环境、主题置顶与分类目录正式上线。写作档案按作者和系列浏览，成员目录支持搜索、最近活动与私聊。Code Lab 迁入 AI 互动，保留旧版入口。"},
    {
      date: "2026-12-24",
      title: "JNX 2.0 Alpha 0.2 正式上线",
      text: "正式网址默认进入新版数字基地。新版接入统一账号、聊天、个人资料与设置，支持历史消息翻页、头像编辑、首页场景与置顶偏好。旧版基地和原有功能继续可访问，现有账号与数据保留。",
    },
    {
      date: "2026-10-16",
      title: "JNX Code Lab 上线与学习工作台升级",
      text: "新增 Java AI 辅助学习功能，支持题目解析、代码分析、快速生成、中文/英文切换和不同讲解深度；升级为学习工作台界面，支持连续追问并仅向 AI 提供最近 3 轮对话上下文。每条 AI 回答可预览并确认分享到 JNX 群聊，分享卡片展示原始问题、AI 回答和备注。",
    },
    {
      date: "2026-10-16",
      title: "Code Lab 次数与积分兑换",
      text: "加入每日免费调用额度、剩余次数提示及 API 成本提醒；积分商店新增 25 积分兑换 1 次额外 AI 调用（48 小时有效），管理员账号不受每日次数限制。修复群聊分享卡片未正确显示的问题。",
    },
    {
      date: "2026-09-19",
      title: "概率数字游戏升级",
      text: "扩展概率数字词条与稀有度计分，加入特殊数字、片段重复、上坡/下坡、全单数/全双数等规则；完整计算 0–999999 共 100 万种结果的积分分布，抽取结果现在可显示精确 Top 百分比，并修复数字游戏抽取无响应的问题。",
    },
    {
      date: "2026-09-08",
      title: "文章档案与主页整合",
      text: "新增写作档案入口，并让 Archive 与 JNX 主站共用 Supabase 登录状态；主页加入写作档案快捷卡片与菜单入口。",
    },
    {
      date: "2026-09-08",
      title: "档案搜索优化",
      text: "重新调整 Archive 搜索逻辑：标题、地点和关键词匹配优先于正文匹配，并改进多关键词检索与结果排序。",
    },
    {
      date: "2026-09-08",
      title: "iPad 首页显示修复",
      text: "修复 iPad 横屏下“你好，我是 JNX.”被拆成两行的问题；保持原有字号，不再通过缩小标题来解决布局，并更新资源版本号以避免 Safari 继续使用旧缓存。",
    },
    {
      date: "2026-09-08",
      title: "档案访问权限加强",
      text: "收紧写作档案数据库权限：匿名用户无法读取，已登录用户仅保留读取权限。",
    },
    {
      date: "2026-08-26",
      title: "积分中心",
      text: "加入积分系统与每日任务：每日登录 +10、发送 3 条消息 +20、点击木鱼 10 次 +15、在线 10 分钟 +15。任务完成后会弹出提示，可手动领取积分；积分中心显示总积分与今日任务进度，为之后的积分商店做准备。",
    },
    {
      date: "2026-08-26",
      title: "成员与个人主页",
      text: "新增独立成员功能。可以查看网站成员的头像、Display Name、用户名、个性签名和在线状态；点击成员先进入 Profile，再通过 Chat 按钮直接发起私聊，同时保留聊天中的成员列表。",
    },
    {
      date: "2026-08-26",
      title: "手机聊天与木鱼修复",
      text: "修复手机端更新日志/公告入口覆盖聊天发送按钮的问题；清理木鱼小游戏重复的“摸头模式”控件，避免挡住右上角关闭按钮。",
    },
    {
      date: "2026-08-25",
      title: "个人主页升级",
      text: "升级 Profile：加入头像、Display Name、用户名和个性签名展示；Settings 新增头像上传与个性签名编辑，并加入后台上次在线时间记录。",
    },
    {
      date: "2026-08-25",
      title: "iPad 首页布局调整",
      text: "针对 iPad 首页继续优化布局，撤回过度压缩卡片的方案，改为让首页标题尽量保持单行显示，为六张功能卡片留出更多空间。",
    },
    {
      date: "2026-08-25",
      title: "网站稳定性修复",
      text: "修复首页逐渐无法点击甚至浏览器卡住的问题，移除高频全页面 DOM 监听，让首页、聊天和私信未读功能更加稳定。",
    },
    {
      date: "2026-08-25",
      title: "私信未读提示",
      text: "恢复首页聊天卡片的未读红点，并将未读数量同步调整为约 3 秒一次。私信消息本身仍使用实时推送。",
    },
    {
      date: "2026-08-25",
      title: "网站更新日志",
      text: "加入网站更新日志入口，用来记录 JNX 的重要功能更新和修复。",
    },
    {
      date: "2026-08-24",
      title: "首页 Dashboard",
      text: "重新整理首页功能卡片、左侧功能菜单，以及最近在做什么入口。",
    },
    {
      date: "2026-08-24",
      title: "深浅色模式",
      text: "加入深浅色切换，并针对手机、iPad 和电脑端调整界面颜色与弹窗显示。",
    },
    {
      date: "2026-08-24",
      title: "最近在做什么",
      text: "加入动态展示、查看全部动态以及评论区功能。",
    },
  ];
  function init() {
    if (document.getElementById("jnxChangelogButton")) return;
    const style = document.createElement("style");
    style.textContent = `
#jnxChangelogButton {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 250;
  width: 46px;
  height: 46px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  background: rgba(20, 18, 32, 0.9);
  color: #fff;
  font-size: 20px;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);
}
#jnxChangelogButton:hover {
  transform: translateY(-1px);
}
#jnxChangelogModal {
  position: fixed;
  inset: 0;
  z-index: 32000;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  background: rgba(0, 0, 0, 0.62);
  backdrop-filter: blur(6px);
}
#jnxChangelogModal.open {
  display: flex;
}
#jnxChangelogBox {
  position: relative;
  width: min(680px, 94vw);
  max-height: min(82dvh, 760px);
  overflow-y: auto;
  padding: 28px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 22px;
  background: #171526;
  color: #fff;
  box-sizing: border-box;
  overscroll-behavior: contain;
}
#jnxChangelogClose {
  position: absolute;
  right: 14px;
  top: 12px;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 22px;
  cursor: pointer;
}
#jnxChangelogBox h2 {
  margin: 0 44px 6px 0;
  font-size: 26px;
}
#jnxChangelogBox > p {
  margin: 0 0 22px;
  color: #aaa;
  font-size: 13px;
}
.jnxLogEntry {
  padding: 15px 16px;
  margin-bottom: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.045);
}
.jnxLogEntry h3 {
  margin: 0 0 7px;
  font-size: 16px;
}
.jnxLogEntry p {
  margin: 0 0 8px;
  line-height: 1.6;
  font-size: 13px;
}
.jnxLogEntry small {
  color: #999;
  font-size: 11px;
}
html.jnxLight #jnxChangelogButton {
  background: #fff;
  color: #31274f;
  border-color: rgba(100, 75, 180, 0.22);
}
html.jnxLight #jnxChangelogBox {
  background: #fff;
  color: #242130;
  border-color: rgba(100, 75, 180, 0.2);
}
html.jnxLight #jnxChangelogBox > p,
html.jnxLight .jnxLogEntry small {
  color: #716a80;
}
html.jnxLight .jnxLogEntry {
  background: #f8f6ff;
  border-color: rgba(100, 75, 180, 0.18);
}
html.jnxLight #jnxChangelogClose {
  background: #eee9fa;
  color: #31274f;
  border-color: rgba(100, 75, 180, 0.28);
}
@media (min-width: 601px) and (max-width: 1100px) {
  .jnxGrid {
    margin-top: 34px !important;
    gap: 12px !important;
  }
  .jnxCard {
    min-height: 82px !important;
    padding: 14px !important;
  }
  .jnxIcon {
    font-size: 22px !important;
    margin-bottom: 6px !important;
  }
  .jnxTitle {
    font-size: 14px !important;
  }
  .jnxDesc {
    font-size: 11px !important;
  }
}
@media (max-width: 600px) {
  #jnxChangelogButton {
    right: 12px;
    bottom: 12px;
    width: 44px;
    height: 44px;
  }
  #jnxChangelogModal {
    padding: 8px;
  }
  #jnxChangelogBox {
    width: 100%;
    max-height: 90dvh;
    padding: 22px 16px;
    border-radius: 19px;
  }
}
`;
    document.head.appendChild(style);
    const button = document.createElement("button");
    button.id = "jnxChangelogButton";
    button.textContent = "📋";
    button.title = "网站更新日志";
    button.setAttribute("aria-label", "网站更新日志");
    const modal = document.createElement("div");
    modal.id = "jnxChangelogModal";
    const box = document.createElement("section");
    box.id = "jnxChangelogBox";
    const close = document.createElement("button");
    close.id = "jnxChangelogClose";
    close.textContent = "×";
    box.innerHTML =
      '<h2>网站更新日志</h2><p>这里记录 JNX 网站之前做过的重要更新。</p><div id="jnxChangelogList"></div>';
    box.appendChild(close);
    modal.appendChild(box);
    document.body.appendChild(button);
    document.body.appendChild(modal);
    const list = box.querySelector("#jnxChangelogList");
    list.innerHTML = entries
      .map(
        (e) =>
          `<article class="jnxLogEntry"><h3>${e.title}</h3><p>${e.text}</p><small>${e.date}</small></article>`,
      )
      .join("");
    const closeModal = () => modal.classList.remove("open");
    button.onclick = () => modal.classList.add("open");
    close.onclick = closeModal;
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
