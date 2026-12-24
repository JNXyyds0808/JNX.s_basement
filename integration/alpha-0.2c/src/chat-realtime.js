const groupRoom = '00000000-0000-0000-0000-000000000001';

export function subscribeManagedChat(client, { viewer, room, wake, status }) {
  let closed = false;
  const channels = [];
  const prefix = JNX_LEGACY_CONTRACT ? 'jnx.release.' : 'jnx.chat.';
  const topics = new Set([prefix + 'room.' + groupRoom, prefix + 'room.' + room, prefix + 'inbox.' + viewer]);

  const start = (async () => {
    try {
      const { data } = await client.auth.getSession();
      if (!data.session || data.session.user.id !== viewer || closed) return;
      await client.realtime.setAuth(data.session.access_token);
      if (closed) return;
      for (const topic of topics) {
        const channel = client.channel(topic, { config: { private: true } });
        channels.push(channel);
        channel.on('broadcast', { event: 'wake' }, () => { if (!closed) wake(); });
        channel.subscribe((next) => {
          if (closed) return;
          if (next === 'SUBSCRIBED') wake();
          else if (next === 'CHANNEL_ERROR' || next === 'TIMED_OUT') {
            status('实时连接暂不可用，正在补齐消息');
          }
        });
      }
    } catch {
      if (!closed) status('实时连接暂不可用，正在补齐消息');
    }
  })();
  const retry = setInterval(() => { if (navigator.onLine && !closed) wake(); }, 8000);
  const reconnect = () => { if (!closed) wake(); };
  window.addEventListener('online', reconnect);
  return async () => {
    closed = true;
    clearInterval(retry);
    window.removeEventListener('online', reconnect);
    await start;
    await Promise.all(channels.map((channel) => client.removeChannel(channel)));
  };
}
