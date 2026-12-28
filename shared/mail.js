/* One public release note per version. Prepend each new release here on the release date.
 * Only static product information belongs here. Read receipts stay in this browser. */
(()=>{
  'use strict';
  const releases=[
    {
      version:'0.5.7',date:'2026-12-27',title:'横屏读整页漫画，给街景换颜色',
      sections:[
        ['漫画阅读','横屏看不全一页时，点顶部「整页」。也可以用减号缩小到 30%，点中间的百分比恢复适宽。'],
        ['点亮颜色','地图上默认蓝色代表已收录的道路，黄色代表已收录的建筑。在地图工具或图例里打开「点亮颜色」，可以分别选黄、绿、蓝。偏好只保存在当前浏览器。']
      ],
      links:[['漫画馆','hub/#comics'],['探索地图','pgn/']]
    },
    {
      version:'0.5.6',date:'2026-12-27',title:'你拍到的街角，在地图上亮起来了',
      sections:[
        ['看看新颜色','打开大颈地图，选「有照片」查看已收录的建筑和路段。此前通过复核的投稿也会点亮。亮度仍由三维验收决定。'],
        ['点亮哪里','投稿时请选中照片里实际拍到的建筑和路段。复核通过后，地图只展示这些地点的覆盖情况，原图、站位和镜头方向保持私有。撤稿后，仍有其他有效照片的地点会继续点亮。'],
        ['已有照片','Dot 可把私有 Drive 中的照片与地图地点批量关联，站主复核后生效。无需重传原图，批量登记不发放活动积分。']
      ],
      links:[['探索地图','pgn/'],['活动说明','events/']]
    },
    {
      version:'0.5.5',date:'2026-12-27',title:'街角征集周 · 每天一份 10 分奖励',
      sections:[
        ['活动时间','美东时间 12 月 27 日上线起至 2027 年 1 月 2 日结束。打开大颈地图，选中拍到的建筑或路段，点「为这里投稿」，再标出你站的位置。'],
        ['怎样获得积分','按照片成功提交的美东日期计算，每天首批通过站主复核的有效投稿自动获得 10 积分。晚几天复核也有效。同日多投、撤稿重投不会叠加，站主自审不发分。奖励不占每日 34 分贡献额度。'],
        ['核对奖励','在「我的投稿」查看编号，再到「积分中心 → 积分明细」查找街角征集周记录。复核通过表示归档完成，地图覆盖和三维验收另行确认。']
      ],
      links:[['活动说明','events/'],['照片投稿','pgn/'],['积分中心','points/']]
    },
    {
      version:'0.5.4',date:'2026-12-27',title:'在地图上，记录你熟悉的街角',
      sections:[
        ['大颈街景计划','从首页「特别企划」进入地图，搜街名，点选拍到的路段或建筑。登录后，点「为这里投稿」，标出拍摄站位。方向可以留空，也能逐张补充。圣诞庭院仍在模块目录里。'],
        ['原图投稿','同一站位的照片可以一起交，每批最多 12 张 JPG、PNG 或 WebP，每张不超过 12 MiB。请避开人脸、车牌和私人区域。欢迎选拍店面细节，室内照片须事先取得拍摄及提供给项目使用的许可。'],
        ['归档与撤稿','原图可能带有定位信息。照片和站位仅供项目内部使用，归档助手 Dot 整理至私有 Drive 后由站主复核。可在地图「我的投稿」查看进度或撤稿。撤稿会停止站内访问，已归档和下载的副本由站主另行核对清理。'],
        ['征集周','七天积分活动尚未开始。当前投稿不发放活动积分，也不会自动改变地图进度。']
      ],
      links:[['探索地图','pgn/'],['活动说明','events/']]
    },
    {
      version:'0.5.3',date:'2026-12-27',title:'贡献提交后，站主会收到提醒',
      sections:[
        ['贡献验收','建议、问题反馈和测试记录进入待验收状态后，站主可以从管理消息直接打开。双人接力仍需同伴先确认。你可以在贡献中心查看处理结果。'],
        ['现实奖励','本次只增加申请提醒，没有开放新的兑换项目。后续如有商品上架，兑换仍需站主逐笔确认。']
      ],
      links:[['查看我的贡献','hub/#contribute']]
    },
    {
      version:'0.5.2',date:'2026-12-27',title:'会移动的宝箱与站内来信',
      sections:[
        ['首页','拖动宝箱松手，它会贴到最近的屏幕边缘。点宝箱查看积分，点下方的展开按钮打开系统邮箱或活动中心。活动中心暂时没有活动。'],
        ['模块目录','在分类旁点「展开更多」，就能看到每个模块的主题插画。想把它放在首页，先点置顶区下方的「编辑」。'],
        ['动态','点赞名单优先显示你为成员设置的备注。备注只对你可见。服务器尚未提供名单时，动态仍显示点赞数。'],
        ['游客注册','新用户只需填写用户名即可注册并登录。请在「设置」里设好密码后再退出或换设备。未设密码时，登录状态一旦丢失，就无法用空密码重新登录。'],
        ['系统邮箱','今后每次网站更新都会在这里留下一封带日期的来信。已读状态按账号保存在当前浏览器。']
      ],
      links:[['查看动态','moments/'],['账号设置','settings/#account']]
    },
    {
      version:'0.5.1',date:'2026-12-27',title:'动态、私人备注与活跃宝箱',archive:true,
      sections:[
        ['动态中心','每人每天最多发两条图文动态，每条可配 1 至 9 张图片。点进成员主页可以查看他的动态，也可以设置私人备注。聊天提及仍使用原用户名。'],
        ['积分中心','累计在线 15 分钟、发送 3 条消息和发布 1 条动态均可获得活跃度。达到 9 和 17 点可开日宝箱，周累计达到 117 点可领周礼包。过期前未领的达标奖励会自动补发。'],
        ['Code Lab','优先使用免费额度。额外次数需自行确认兑换，消耗的是旧积分。']
      ],
      links:[['查看任务','points/'],['成员目录','members.html']]
    },
    {
      version:'0.5',date:'2026-12-26',title:'创作空间、贡献与 Java 练习',archive:true,
      sections:[
        ['创作空间','可在漫画阅读和 Java 练习中保存个人手记。站主从首页进入管理模式，平时和其他成员一样浏览。'],
        ['贡献中心','提交反馈或参加双人接力，经复核采纳后获得贡献积分。旧积分、游戏分与贡献积分分别记录。'],
        ['学习','在 AI 互动中打开 Java 单步练习，观察变量变化、定位错误。练习只支持部分 Java 语法，不额外消耗 AI 额度。']
      ],
      links:[['创作空间','hub/'],['参与贡献','hub/#contribute'],['Java 练习','hub/#lab']]
    },
    {
      version:'0.3.1',date:'2026-12-25',title:'双作者档案与成员目录',archive:true,
      sections:[
        ['写作档案','按作者选择作品分类，再进入相应的阅读页面。旧文章和阅读入口继续保留。'],
        ['成员目录','输入成员名称查找对方，打开个人主页后可发起私聊。最近活动时间仅供参考，不能据此确认对方此刻在线。']
      ],
      links:[['写作档案','archive.html'],['成员目录','members.html']]
    },
    {
      version:'0.2',date:'2026-12-24',title:'欢迎回到 JNX 2.0',archive:true,
      sections:[
        ['个人空间','新版首页沿用原有账号。在「设置」里可以更换头像、编辑个人资料、切换场景或调整置顶顺序。'],
        ['聊天','打开群聊可看到最新消息，向上翻阅可以加载历史。私聊和之前的 Code Lab 分享仍可查看。']
      ],
      links:[['外观设置','settings/#appearance'],['进入聊天','chat/']]
    }
  ];
  const prefix='jnx-mail:read:v1:';
  // One flag per release avoids one tab overwriting an independent read in another.
  const memory=new Set();
  const key=(userId,version)=>prefix+userId+':'+version;
  const notify=()=>document.dispatchEvent(new Event('jnx:mail'));
  function isUnread(userId,letter){
    if(!userId||letter.archive)return false;
    const flag=key(userId,letter.version);
    if(memory.has(flag))return false;
    try{return localStorage.getItem(flag)!=='1'}catch{return true}
  }
  const unread=userId=>releases.filter(letter=>isUnread(userId,letter)).length;
  function markRead(userId,version){
    const session=window.Jnx?.account();
    if(session?.status!=='ready'||!userId||userId!==session.userId)return;
    let changed=false;
    for(const letter of releases){
      if((version&&letter.version!==version)||!isUnread(userId,letter))continue;
      const flag=key(userId,letter.version);
      try{localStorage.setItem(flag,'1')}catch{memory.add(flag)}
      changed=true;
    }
    if(changed)notify();
  }
  window.JnxMail=Object.freeze({releases,isUnread,unread,markRead});
  addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))notify()});
  addEventListener('pageshow',notify);
})();
