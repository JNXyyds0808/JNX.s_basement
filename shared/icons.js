// Small, self-contained line icons. No icon font or network request.
const iconPaths = {
  ai: '<path d="M4 12c0-8 5-9 10-3s7 7 7 3-3-8-8-2-9 7-9 2Zm8-8v1m0 14v1"/>',
  journal: '<path d="M4 5h9M4 10h7M4 15h4M4 20h12m-5-4 1-4 7-7 3 3-7 7Z"/>',
  points: '<circle cx="12" cy="12" r="9"/><path d="m12 7 4 5-4 5-4-5Z"/>',
  games: '<path d="M7 6h10c3 0 5 12 3 13-2 1-4-4-6-4h-4c-2 0-4 5-6 4S4 6 7 6Zm1 3v4m-2-2h4m5-1h1m1 2h1"/>',

  back: '<path d="m14 6-6 6 6 6M8 12h12"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
  home: '<path d="m3 10 9-7 9 7v10H3ZM9 20v-7h6v7"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m0-15a3 3 0 0 1 0 6m3 3a6 6 0 0 1 3 5v1"/>',
  edit: '<path d="m4 15 11-11a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1ZM13 6l5 5"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="8" cy="18" r="2" fill="currentColor" stroke="none"/>',
  chat: '<path d="M4 4h16v12H9l-5 4Z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/>',
  palette: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 7l5 5-5 5"/>',
  pin: '<path d="m8 3 8 0-1 7 4 4H5l4-4ZM12 14v7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  book: '<path d="M5 4h14v16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 12h14M7 8h8"/>',
  location: '<path d="M18 9c0 5-6 11-6 11S6 14 6 9a6 6 0 1 1 12 0Z"/><circle cx="12" cy="9" r="2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  up: '<path d="m6 14 6-6 6 6M12 8v12"/>',
  down: '<path d="m6 10 6 6 6-6M12 4v12"/>',
  code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 12v2a2 2 0 0 0 4 0v-2a8 8 0 1 0-4 7"/>',
  forum: '<path d="M3 3h14v11H8l-5 4Zm14 5h4v13l-4-3h-5v-4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 8 4 4-4 4m6 0h4"/>',
};
const iconAliases = {
  add:'plus',alternate_email:'at',arrow_back:'back',arrow_outward:'arrow',arrow_upward:'up',arrow_downward:'down',
  chat_bubble:'chat',group:'people',space_dashboard:'grid',send:'up',
  book_2:'book',notes:'book',graphic_eq:'settings',person:'user',
};

function lineIcon(name) {
  const shape = iconPaths[iconAliases[name] ?? name];
  if (!shape) throw Error('Unknown icon: ' + name);
  return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + shape + '</svg>';
}

function setIcon(element, name) {
  element.innerHTML = lineIcon(name);
}
