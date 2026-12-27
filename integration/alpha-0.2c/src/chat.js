import { subscribeManagedChat } from './chat-realtime.js';
import { avatarSource } from './profile.js';

const group = '00000000-0000-0000-0000-000000000001';
const get = (id) => document.getElementById(id);
const narrow = matchMedia('(max-width: 650px)');
const orderId = (a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
const orderMessage = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0) || orderId(a.id, b.id);
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function node(tag, classname, content) {
  const result = document.createElement(tag);
  if (classname) result.className = classname;
  if (content !== undefined) result.textContent = content;
  return result;
}
function action(text, click, classname = 'chat-action') {
  const button = node('button', classname, text);
  button.type = 'button';
  button.onclick = click;
  return button;
}
function profileLink(person, content) {
  const link = node('a', '', content);
  link.href = window.Jnx?.journey?.link('profile/?from=chat&member='+encodeURIComponent(person.id)) || JNX_MOUNT + '/profile/?from=chat&member=' + encodeURIComponent(person.id);
  return link;
}

export function mountChat(client, session) {
  const app = get('app');
  const sidebar = get('conversation-list');
  const log = get('message-log');
  const scroll = get('message-scroll');
  const input = get('message-input');
  const send = get('send-button');
  const feedback = get('feedback');
  const dialog = get('dialog');
  const dialogBody = get('dialog-body');
  const members = new Map();
  let aliases={};
  const filterButtons = [...app.querySelectorAll('[data-filter]')];
  const roster = () => [...members.values()].filter((person) => person.id !== session.userId);
  let rooms = [];
  let room = group;
  let roomView;
  let selection = 0;
  let disposed = false;
  let disconnect;
  let chosenFilter = 'all';
  let attempted;
  let sending = false;
  let eventNumber = 0;
  let managedTransition = Promise.resolve();
  const unsubscribe = [];

  async function rpc(name, args) {
    const { data, error } = await client.rpc((JNX_LEGACY_CONTRACT ? 'jnx2_chat_' : 'jnx_chat_') + name, args);
    if (error) throw error;
    return data;
  }

  function setStatus(message) {
    if (!disposed) feedback.textContent = message;
  }
  function bind(target, event, handler) {
    target.addEventListener(event, handler);
    unsubscribe.push(() => target.removeEventListener(event, handler));
  }
  function initials(person) {
    const icon = node('span', 'avatar tone-lilac', [...(person.display_name || person.username || 'J')][0]);
    const source = avatarSource(person);
    if (source) {
      const image = node('img');
      image.src = source;
      image.alt = '';
      image.width = 28;
      image.height = 28;
      image.addEventListener('error', () => image.remove(), { once: true });
      icon.replaceChildren(image);
    }
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function renderRooms() {
    const query = get('conversation-search').value.trim().toLowerCase();
    const summary = rooms.reduce((total, item) => total + item.unread, 0);
    get('unread-summary').textContent = summary ? `${summary > 99 ? '99+' : summary} 条未读` : '暂无未读';
    get('unread-filter-count').textContent = summary ? ' · ' + (summary > 99 ? '99+' : summary) : '';
    const list = node('ul', 'room-list');
    for (const item of rooms) {
      if (!aliases[item.peer]?.toLowerCase().includes(query) && !item.title.toLowerCase().includes(query) && !members.get(item.peer)?.username.includes(query)) continue;
      if (chosenFilter === 'unread' && !item.unread || chosenFilter === 'mentions' && !item.mentions) continue;
      const button = action('', () => openRoom(item.id), 'room-button');
      button.dataset.room = item.id;
      button.setAttribute('aria-current', String(item.id === room));
      const avatar = item.peer && members.has(item.peer)
        ? initials(members.get(item.peer)) : node('span', 'room-avatar', item.peer ? '私' : '#');
      const copy = node('span', 'room-copy');
      copy.append(node('span', 'room-name', aliases[item.peer]||item.title), node('span', 'room-preview', item.preview || '暂无消息'));
      const meta = node('span', 'room-meta');
      if (item.unread) meta.append(node('span', 'unread-badge', String(Math.min(item.unread, 99))));
      if (item.mentions) meta.append(node('span', 'mention-badge', '@'));
      button.append(avatar, copy, meta);
      const row = node('li');
      row.append(button);
      list.append(row);
    }
    sidebar.replaceChildren(list);
  }

  function participants() {
    const peer = rooms.find((entry) => entry.id === room)?.peer;
    return room === group ? roster() : members.has(peer) ? [members.get(peer)] : [];
  }
  function memberRows(people, start = false) {
    return people.map((person) => {
      const row = node('div', 'chat-member');
      row.append(profileLink(person, aliases[person.id]||person.display_name || person.username));
      if (start) row.append(action('发消息', async () => {
        try {
          const id = await rpc('open_dm', { p_peer: person.id });
          if (disposed) return;
          rooms = await rpc('rooms', {});
          dialog.close();
          openRoom(id);
        } catch { setStatus('暂时无法发起私聊'); }
      }));
      return row;
    });
  }

  function renderDetails() {
    const detail = get('details');
    const title = node('header', 'details-header');
    const heading = node('h2', '', '会话成员');
    heading.id = 'details-title';
    title.append(heading);
    detail.replaceChildren(title, ...memberRows(participants()));
  }
  function rowMarkup(message) {
    const item = node('article', 'message' + (message.sender_id === session.userId ? ' own' : '') + (message.mentioned ? ' mention' : ''));
    item.dataset.message = message.id;
    const person = members.get(message.sender_id) ?? { id: message.sender_id, display_name: message.display_name, avatar_url: '' };
    const link = profileLink(person);
    link.className = 'avatar-button';
    link.setAttribute('aria-label', '查看' + (message.display_name || '成员') + '的资料');
    link.append(initials(person));
    const body = node('div', 'message-body');
    const meta = node('div', 'message-meta');
    const time = node('time', '', clock.format(new Date(message.at)));
    time.dateTime = message.at;
    meta.append(node('strong', '', aliases[message.sender_id]||message.display_name), time);
    body.append(meta);
    if (message.share) {
      const card = node('details', 'message-bubble share-card');
      if (roomView.expanded.has(message.id)) card.open = true;
      card.ontoggle = () => card.open ? roomView?.expanded.add(message.id) : roomView?.expanded.delete(message.id);
      card.append(node('summary', '', 'Code Lab 分享 · AI 生成内容'),
        node('p', '', message.share.question), node('pre', '', message.share.answer));
      if (message.share.note) card.append(node('p', '', message.share.note));
      body.append(card);
    } else if (/^\[JNX_CODE_LAB_SHARE:\d+\]$/.test(message.content)) {
      body.append(node('p', 'message-bubble', 'Code Lab 分享暂时无法加载'));
    } else {
      const text = node('p', 'message-bubble');
      for (const part of message.content.split(/(@[a-z0-9_.-]{3,20})/gi)) {
        text.append(part.startsWith('@') ? node('span', 'mention-text', part) : document.createTextNode(part));
      }
      body.append(text);
    }
    item.append(link, body);
    return item;
  }
  function atEnd() {
    return scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 75;
  }
  function isReading() {
    return !document.hidden && (!narrow.matches || app.dataset.mobileView === 'thread') &&
      !get('thread-search').value.trim() && atEnd();
  }
  function markRead() {
    const view = roomView;
    if (!view?.loaded || !isReading() || view.marking || orderId(view.readTail, view.read) <= 0) return;
    const id = view.readTail;
    view.marking = true;
    rpc('mark_read', { p_room: view.id, p_id: id }).then(() => { view.read = id; }, () => {})
      .finally(() => {
        view.marking = false;
        if (view === roomView && orderId(view.readTail, id) > 0) markRead();
      });
  }
  function drawMessages({ history = false, bottom = false } = {}) {
    if (!roomView) return;
    const previousHeight = scroll.scrollHeight;
    const previousTop = scroll.scrollTop;
    const filter = get('thread-search').value.trim().toLowerCase();
    const ordered = [...roomView.rows.values()].sort(orderMessage);
    const shown = filter
      ? ordered.filter((row) => [row.content, aliases[row.sender_id], row.display_name, row.share?.question, row.share?.answer]
        .some((field) => field?.toLowerCase().includes(filter))) : ordered;
    const controls = [];
    if (roomView.more && !filter) {
      const load = action(roomView.loadingHistory ? '正在加载…' : '加载更早的消息', loadHistory);
      load.id = 'chat-history';
      load.disabled = roomView.loadingHistory;
      controls.push(load);
    }
    get('search-count').textContent = filter ? `已加载消息中找到 ${shown.length} 条` : '';
    const empty = node('p', 'message-empty', !roomView.loaded ? '正在加载消息…' : filter ? '无匹配消息' : '还没有消息');
    log.replaceChildren(...controls, ...(shown.length ? shown.map(rowMarkup) : [empty]));
    if (bottom) scroll.scrollTop = scroll.scrollHeight;
    else if (history) scroll.scrollTop = previousTop + (scroll.scrollHeight - previousHeight);
    else scroll.scrollTop = previousTop;
    markRead();
  }

  function updateSend() {
    send.disabled = !roomView?.loaded || sending || !input.value.trim();
  }
  async function loadHistory() {
    const view = roomView;
    if (!view?.more || view.loadingHistory) return;
    view.loadingHistory = true;
    get('chat-history').disabled = true;
    try {
      const result = await rpc('history', { p_room: view.id, p_before: view.oldest.at, p_before_id: view.oldest.id });
      if (view !== roomView) return;
      result.items.forEach((row) => view.rows.set(row.id, row));
      view.oldest = result.items[0] ?? view.oldest;
      view.more = result.more;
    } catch { setStatus('无法加载较早的消息，请重试。'); }
    finally {
      view.loadingHistory = false;
      if (view === roomView) drawMessages({ history: true });
    }
  }

  function followManaged(view) {
    let stopped = false;
    let close;
    let pending = false;
    let running = false;
    async function catchUp() {
      pending = true;
      if (stopped || running) return;
      running = true;
      try {
        while (pending && !stopped && view === roomView) {
          pending = false;
          const rows = await rpc('delta', { p_room: view.id, p_after: view.cursor });
          if (stopped || view !== roomView) break;
          if (rows.length) {
            const bottom = atEnd();
            for (const row of rows) {
              view.rows.set(row.id, row);
              if (orderId(row.id, view.readTail) > 0) view.readTail = row.id;
            }
            view.cursor = rows.at(-1).cursor ?? rows.at(-1).id;
            drawMessages({ bottom });
            pending ||= rows.length === 41;
          }
          const updatedRooms = await rpc('rooms', {});
          if (stopped || view !== roomView) break;
          rooms = updatedRooms;
          eventNumber += 1;
          renderRooms();
          renderDetails();
          setStatus('');
        }
      } catch (error) {
        if (stopped || view !== roomView) return;
        if (error.code === '42501') {
          view.rows.clear();
          view.more = false;
          view.loaded = false;
          drawMessages();
          updateSend();
          setStatus('该会话已不可访问');
        } else {
          setStatus('连接暂时中断，正在补齐消息');
        }
      } finally {
        running = false;
      }
    }
    managedTransition = managedTransition.then(() => {
      if (!stopped) close = subscribeManagedChat(client, {
        room: view.id, viewer: session.userId, wake: catchUp, status: setStatus,
      });
    }).catch(() => setStatus('无法建立实时连接，请刷新后重试'));
    return () => {
      stopped = true;
      managedTransition = managedTransition.then(() => close?.()).catch(() => {});
    };
  }

  function follow(view) {
    const lifetime = new AbortController();
    let connection;
    let retry;
    function reconnect() {
      clearTimeout(retry);
      connection?.abort();
      if (lifetime.signal.aborted || !navigator.onLine) {
        if (!lifetime.signal.aborted) setStatus('离线，联网后会自动补齐消息');
        return;
      }
      connection = new AbortController();
      run(connection.signal);
    }
    async function run(signal) {
      try {
        const { data } = await client.auth.getSession();
        if (!data.session || signal.aborted) return;
        const query = new URLSearchParams({ room: view.id, after: view.cursor });
        const response = await fetch(JNX_MOUNT + '/chat/events?' + query, {
          headers: { Authorization: 'Bearer ' + data.session.access_token }, signal,
        });
        if (response.status === 403) {
          view.rows.clear();
          view.loaded = false;
          view.more = false;
          drawMessages();
          updateSend();
          setStatus('该会话已不可访问');
          return;
        }
        if (!response.ok) throw new Error('stream request failed');
        let buffer = '';
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        try {
          while (!signal.aborted) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += value;
            let split;
            while ((split = buffer.indexOf('\n\n')) !== -1) {
              const frame = buffer.slice(0, split);
              buffer = buffer.slice(split + 2);
              if (signal.aborted || roomView !== view || !frame.startsWith('data: ')) continue;
              const event = JSON.parse(frame.slice(6));
              if (event.type === 'ready') setStatus('');
              if (event.type === 'rooms') {
                rooms = event.value; eventNumber += 1; renderRooms(); renderDetails();
              }
              if (event.type === 'messages') {
                const bottom = atEnd();
                for (const row of event.value) {
                  view.rows.set(row.id, row);
                  if (orderId(row.id, view.cursor) > 0) view.cursor = row.id;
                  if (orderId(row.id, view.readTail) > 0) view.readTail = row.id;
                }
                drawMessages({ bottom });
              }
            }
          }
        } finally { reader.releaseLock(); }
      } catch {
        if (!signal.aborted) setStatus('正在重新连接，消息会自动补齐');
      }
      if (!signal.aborted && !lifetime.signal.aborted) {
        setStatus('正在重新连接，消息会自动补齐');
        retry = setTimeout(reconnect, 1300);
      }
    }
    window.addEventListener('offline', reconnect);
    window.addEventListener('online', reconnect);
    reconnect();
    return () => {
      lifetime.abort();
      connection?.abort();
      clearTimeout(retry);
      window.removeEventListener('offline', reconnect);
      window.removeEventListener('online', reconnect);
    };
  }

  async function openRoom(id, reveal = true) {
    const request = ++selection;
    disconnect?.();
    room = id;
    input.value = '';
    attempted = null;
    get('thread-search').value = '';
    get('mention-options').hidden = true;
    get('mention-toggle').setAttribute('aria-expanded', 'false');
    if (reveal) {
      app.dataset.mobileView = 'thread';
      if (JNX_RELEASED) {
        const address=new URL(location.href);
        address.searchParams.set('room',id);
        history.replaceState(history.state,'',address);
      }
    }
    const selected = rooms.find((item) => item.id === id);
    get('thread-title').textContent = aliases[selected?.peer] ?? selected?.title ?? (id === group ? 'JNX 社区' : '私聊');
    get('thread-subtitle').textContent = id === group ? '群聊' : '私人会话';
    get('thread-avatar').replaceChildren(node('span', 'room-avatar', id === group ? '#' : '私'));
    get('composer-context').textContent = id === group ? '群聊' : '私聊';
    const view = { id, loaded: false, rows: new Map(), expanded: new Set(), cursor: '0', readTail: '0', read: '0' };
    roomView = view;
    renderRooms();
    renderDetails();
    updateSend();
    drawMessages();
    try {
      const latest = await rpc('history', { p_room: id });
      if (request !== selection) return;
      latest.items.forEach((row) => view.rows.set(row.id, row));
      view.oldest = latest.items[0];
      view.more = latest.more;
      view.cursor = latest.cursor;
      view.readTail = latest.read_id ?? latest.cursor;
      view.loaded = true;
      updateSend();
      drawMessages({ bottom: true });
      disconnect = JNX_MANAGED_SUPABASE ? followManaged(view) : follow(view);
    } catch {
      if (request !== selection) return;
      log.replaceChildren(action('重试加载会话', () => openRoom(id)));
      setStatus('该会话暂时无法读取');
    }
  }
  bind(input, 'input', updateSend);
  bind(input, 'keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229 && !matchMedia('(pointer: coarse)').matches) {
      event.preventDefault();
      if (!send.disabled) get('composer').requestSubmit();
    }
  });
  bind(get('composer'), 'submit', async (event) => {
    event.preventDefault();
    const content = input.value.trim();
    if (send.disabled || !content || sending) return;
    const snapshot = roomView;
    if (!attempted || attempted.room !== room || attempted.content !== content) attempted = { room, content, nonce: crypto.randomUUID() };
    const message = attempted;
    sending = true;
    updateSend();
    try {
      await rpc('send', { p_room: message.room, p_content: message.content, p_nonce: message.nonce });
      if (snapshot === roomView) {
        if (input.value.trim() === content) input.value = '';
        attempted = null;
      }
    } catch {
      if (snapshot === roomView) setStatus('未能确认发送，可保留原内容重试');
    } finally { sending = false; updateSend(); }
  });
  bind(get('new-chat'), 'click', () => {
    get('dialog-title').textContent = '发起私聊';
    dialogBody.replaceChildren(...memberRows(roster(), true));
    dialog.showModal();
  });
  bind(get('dialog-close'), 'click', () => dialog.close());
  bind(get('details-toggle'), 'click', () => {
    if (matchMedia('(max-width: 1050px)').matches) {
      get('dialog-title').textContent = '会话成员';
      dialogBody.replaceChildren(...memberRows(participants()));
      dialog.showModal();
    } else {
      const hidden = app.dataset.details === 'hidden';
      app.dataset.details = hidden ? 'visible' : 'hidden';
      get('details-toggle').setAttribute('aria-expanded', String(hidden));
    }
  });
  bind(get('mention-toggle'), 'click', () => {
    const box = get('mention-options');
    box.hidden = !box.hidden;
    get('mention-toggle').setAttribute('aria-expanded', String(!box.hidden));
    if (box.hidden) return;
    box.replaceChildren(...participants().map((person) => action('@' + person.username, () => {
      const start = input.selectionStart;
      const prefix = input.value.slice(0, start);
      input.setRangeText((prefix && !/\s$/.test(prefix) ? ' ' : '') + '@' + person.username + ' ', start, input.selectionEnd, 'end');
      input.focus();
      box.hidden = true;
      get('mention-toggle').setAttribute('aria-expanded', 'false');
      updateSend();
    })));
  });
  bind(get('thread-search-toggle'), 'click', () => {
    get('thread-search-bar').hidden = !get('thread-search-bar').hidden;
    get('thread-search-toggle').setAttribute('aria-expanded', String(!get('thread-search-bar').hidden));
    if (!get('thread-search-bar').hidden) get('thread-search').focus();
  });
  bind(get('thread-search-close'), 'click', () => {
    get('thread-search').value = '';
    get('thread-search-bar').hidden = true;
    get('thread-search-toggle').setAttribute('aria-expanded', 'false');
    drawMessages();
  });
  bind(get('thread-search'), 'input', () => drawMessages());
  bind(get('conversation-search'), 'input', renderRooms);
  for (const button of filterButtons) bind(button, 'click', () => {
    chosenFilter = button.dataset.filter;
    for (const item of filterButtons) item.setAttribute('aria-pressed', String(item === button));
    renderRooms();
  });
  bind(get('back-to-list'), 'click', () => { app.dataset.mobileView = 'list'; get('conversation-title').focus(); });
  bind(scroll, 'scroll', markRead);
  bind(document, 'visibilitychange', markRead);

  app.dataset.mobileView = narrow.matches ? 'list' : 'thread';
  get('own-name').textContent = session.profile?.display_name || '已登录';
  openRoom(group, false);
  const initial = eventNumber;
  Promise.all([client.from('profiles').select('id,username,display_name,avatar_url').order('username').limit(100), rpc('rooms', {}), JNX_RELEASED?client.rpc('jnx06_api',{op:'aliases',body:{}}):null])
    .then(([profiles, list,personal]) => {
      if (disposed) return;
      aliases=personal?.data?.names||{};
      for (const person of profiles.data ?? []) members.set(person.id, person);
      if (eventNumber === initial) rooms = list;
      const requested=new URLSearchParams(location.search).get('room');
      if(requested && rooms.some(r=>String(r.id)===requested) && selection===1){
        openRoom(rooms.find(r=>String(r.id)===requested).id);
      }
      renderRooms();
      renderDetails();
      if (roomView?.loaded && Object.keys(aliases).length) drawMessages();
    }, () => { if (!disposed) setStatus('暂时无法读取会话列表'); });

  return {
    dispose() {
      disposed = true;
      ++selection;
      disconnect?.();
      for (const off of unsubscribe) off();
      if (dialog.open) dialog.close();
      sidebar.replaceChildren(); log.replaceChildren(); input.value = '';
      get('details').replaceChildren(); dialogBody.replaceChildren(); get('mention-options').replaceChildren();
      feedback.textContent = '';
      roomView = null;
    },
  };
}
