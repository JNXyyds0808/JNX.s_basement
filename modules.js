// 名称、排序和归属只在这里编辑。置顶和历史链接使用稳定的 id。
const moduleGroups = [
  {
    id: 'create', label: '创作与记录', art: 'folio', accent: '#efd1a9',
    modules: [
      { id: 'ai', title: 'AI 互动', description: '代码与学习', keywords: 'Code Lab Java', icon: 'ai', tone: 'code', route: 'ai/', art: 'neural', action: '进入中心' },
      { id: 'archive', title: '写作档案', description: '收藏、检索与重读', keywords: 'JNX 蒋文涛 寻味之旅', icon: 'book_2', tone: 'archive', route: 'archive.html', art: 'folio', action: '翻阅档案' },
      { id: 'studio', title: '创作空间', description: '新作品与个人创作', icon:'journal', tone:'journal', route:'hub/' },
      { id: 'practice', title: 'Java 练习', description: '单步调试与复测', icon:'terminal', tone:'code', route:'hub/#lab' },
      { id: 'journal', title: '个人日志', description: '收录当下的想法', icon: 'journal', tone: 'journal', route: 'legacy.html' },
    ],
  },
  {
    id: 'connect', label: '交流与社区', art: 'dialogue', accent: '#efb9bc',
    modules: [
      { id: 'community', title: 'JNX 社区', description: '对话与日常分享', keywords: '聊天 群聊 私聊', icon: 'chat_bubble', tone: 'community', route: 'chat/', art: 'dialogue', action: '进入社区' },
      { id: 'members', title: '成员', description: '浏览基地成员', icon: 'group', tone: 'community', route: 'members.html' },
      { id: 'contribute', title: '贡献中心', description: '反馈与共同任务', icon:'edit', tone:'community', route:'hub/#contribute' },
      { id: 'activity', title: '最近更新', description: '作品、活动与工具', keywords:'最近动态', icon:'clock', tone:'code', route:'hub/#updates' },
    ],
  },
  {
    id: 'life', label: '日常与工具', art: 'precision', accent: '#a6d4d1',
    modules: [
      { id: 'profile', title: '我的主页', description: '个人资料与简介', icon: 'person', tone: 'community', route: 'profile/' },
      { id: 'settings', title: '基地设置', description: '场景和界面偏好', icon: 'graphic_eq', tone: 'code', route: 'settings/' },
      { id: 'desk', title: '个人手记', description: '书签和练习记录', icon:'book', tone:'journal', route:'hub/#desk' },
      { id: 'games', title: '小游戏', description: '木鱼与数字游戏', icon: 'games', tone: 'journal', route: 'legacy.html' },
      { id: 'points', title: '积分中心', description: '贡献、积分与奖励', icon: 'points', tone: 'archive', route: 'hub/#points' },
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
