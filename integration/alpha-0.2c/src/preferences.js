const prefix = 'jnx-alpha-02c:';
const memory = new Map();

export const scenes = {
  lake: { title: '湖畔观测站', file: 'alpine-base.webp' },
  canyon: { title: '峡谷庇护所', file: 'canyon-base.webp' },
  city: { title: '雨城高台', file: 'city-base.webp' },
};

export const modules = {
  code: 'AI 互动', archive: '写作档案', journal: '个人日志', community: 'JNX 社区',
  members: '成员', moments:'动态中心', activity: '最近更新', games: '小游戏', points: '积分中心',
  profile: '我的主页', settings: '基地设置',
  studio:'创作空间', practice:'Java 练习', contribute:'贡献中心', desk:'个人手记',
  pgn:'大颈街景', christmas:'圣诞庭院',
};
const defaultPins = ['code', 'archive', 'community', 'journal'];

function read(key) {
  if (memory.has(key)) return memory.get(key);
  try {
    return JSON.parse(localStorage.getItem(prefix + key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value));
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, value);
    return false;
  }
}

export function getAppearance() {
  const stored = read('appearance');
  return {
    environment: Object.hasOwn(scenes, stored?.environment) ? stored.environment : 'lake',
    night: stored?.night === true,
    still: stored?.still ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}
export const setAppearance = (appearance) => write('appearance', appearance);

export function getPins(userId) {
  const stored = userId ? read('pins:' + userId) : null;
  return Array.isArray(stored)
    ? [...new Set(stored)].filter((id) => Object.hasOwn(modules, id)).slice(0, 4)
    : defaultPins.slice();
}
export const setPins = (userId, pins) => write('pins:' + userId, pins);
