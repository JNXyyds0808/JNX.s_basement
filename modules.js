// 名称、排序和归属只在这里编辑。置顶和历史链接使用稳定的 id。
const moduleGroups = [
  {
    id: 'create', label: '创作与记录', art: 'folio', accent: '#efd1a9',
    modules: [
      { id: 'ai', title: 'AI 互动', description: '代码与学习', keywords: 'Code Lab Java', icon: 'ai', tone: 'code', route: 'ai/', art: 'neural', action: '进入中心' },
      { id: 'archive', title: '写作档案', description: '收藏、检索与重读', keywords: 'JNX 蒋文涛 寻味之旅', icon: 'book_2', tone: 'archive', route: 'archive.html', art: 'folio', action: '翻阅档案' },
      { id: 'pgn', title: '大颈街景', description: '探索街道与建筑', keywords:'Project Great Neck PGN 大颈镇 地图 街景 照片', icon:'location', tone:'code', route:'pgn/', art:'pgn', action:'探索地图' },
      { id: 'studio', title: '创作空间', description: '作品与创作记录', icon:'journal', tone:'journal', route:'hub/', art: 'studio', action: '进入空间' },
      { id: 'practice', title: 'Java 练习', description: '单步调试与复测', icon:'terminal', tone:'code', route:'hub/#lab', art: 'practice', action: '开始练习' },
      { id: 'journal', title: '个人日志', description: '收录当下的想法', icon: 'journal', tone: 'journal', route: 'legacy.html?tool=journal', art: 'journal', action: '查看日志' },
    ],
  },
  {
    id: 'connect', label: '交流与社区', art: 'dialogue', accent: '#efb9bc',
    modules: [
      { id: 'community', title: 'JNX 社区', description: '对话与日常分享', keywords: '聊天 群聊 私聊', icon: 'chat_bubble', tone: 'community', route: 'chat/', art: 'dialogue', action: '进入社区' },
      { id: 'moments', title: '动态中心', description: '分享近况与照片', keywords: '朋友圈 评论 点赞', icon: 'image', tone: 'community', route: 'moments/', art: 'moments', action: '浏览动态' },
      { id: 'members', title: '成员', description: '浏览基地成员', icon: 'group', tone: 'community', route: 'members.html', art: 'members', action: '查看成员' },
      { id: 'contribute', title: '贡献中心', description: '反馈与共同任务', icon:'edit', tone:'community', route:'hub/#contribute', art: 'contribute', action: '参与贡献' },
      { id: 'activity', title: '最近更新', description: '作品与活动', keywords:'最近动态 工具', icon:'clock', tone:'code', route:'hub/#updates', art: 'activity', action: '查看更新' },
    ],
  },
  {
    id: 'life', label: '日常与工具', art: 'precision', accent: '#a6d4d1',
    modules: [
      { id: 'profile', title: '我的主页', description: '个人资料与简介', icon: 'person', tone: 'community', route: 'profile/', art: 'profile', action: '访问主页' },
      { id: 'settings', title: '基地设置', description: '场景和界面偏好', icon: 'graphic_eq', tone: 'code', route: 'settings/', art: 'settings', action: '调整偏好' },
      { id: 'desk', title: '个人手记', description: '书签和练习记录', icon:'book', tone:'journal', route:'hub/#desk', art: 'desk', action: '打开手记' },
      { id: 'games', title: '小游戏', description: '木鱼与数字游戏', icon: 'games', tone: 'journal', route: 'legacy.html?tool=games', art: 'games', action: '挑选游戏' },
      { id: 'christmas', title: '圣诞庭院', description: '树灯与雪夜留言', keywords:'Christmas 圣诞树', icon:'home', tone:'journal', route:'christmas/', art:'christmas', action:'进入庭院' },
      { id: 'points', title: '积分中心', description: '任务与积分商店', keywords: '贡献 日常 活跃度 奖励 宝箱', icon: 'points', tone: 'archive', route: 'points/', art: 'points', action: '查看积分' },
    ],
  },
];

const environments = {
  lake: { title: '湖畔观测站', dusk: '山间暮色', night: '湖畔深夜', file: 'alpine' },
  canyon: { title: '峡谷庇护所', dusk: '峡谷余晖', night: '峡谷静夜', file: 'canyon' },
  city: { title: '雨城高台', dusk: '雨城暮色', night: '雨城夜色', file: 'city' },
};
for (const scene of Object.values(environments)) {
  scene.image = Jnx.route('assets/' + scene.file + '-base.webp');
  scene.largeImage = Jnx.route('assets/' + scene.file + '-uhd.webp');
  scene.thumbnail = Jnx.route('assets/' + scene.file + '-thumb.webp');
}
