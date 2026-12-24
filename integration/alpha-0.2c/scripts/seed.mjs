import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { credentials, localClient, runSQL } from './local.mjs';

const { serviceKey } = credentials();
const authAdmin = localClient(serviceKey).auth.admin;
const accounts = {};
// New fixture accounts on every run. Tests only use the private credentials file.
const suffix = randomBytes(4).toString('hex');
for (const role of ['member', 'admin', 'outsider']) {
  const username = `fx-${role}-${suffix}`;
  const password = randomBytes(24).toString('base64url');
  const { data, error } = await authAdmin.createUser({
    email: `${username}@jnx.local`, password, email_confirm: true, user_metadata: { username },
  });
  if (error) throw new Error(`Synthetic account creation failed (${error.code ?? error.status}).`);
  const id = data.user.id;
  const displayName = { member: '合成成员', admin: '合成管理员', outsider: '合成旁观者' }[role];
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid synthetic user ID.');
  runSQL(`insert into public.profiles (id, username, display_name)
    values ('${id}', '${username}', '${displayName}');`);
  if (role === 'admin') {
    runSQL(`insert into jnx_security.announcement_admins (user_id) values ('${id}');`);
  }
  accounts[role] = { username, password, id, displayName };
}
const a = accounts.member.id;
const b = accounts.admin.id;
runSQL(`
  begin;
  select pg_advisory_xact_lock(284522, 1);
  insert into jnx_chat.shares(id,user_id,question,answer,note)
    select coalesce(max(id),0)+1,'${a}','合成 Java 问答','代码示例 <tag>','本地测试，无 AI 调用' from jnx_chat.shares;
  insert into jnx_chat.messages(room_id,sender_id,content,created_at,nonce)
    select '00000000-0000-0000-0000-000000000001','${a}',
      '合成历史 '||n, '2026-01-01 00:00:00+00'::timestamptz + (n/3)*interval '1 second',gen_random_uuid()
    from generate_series(1,245) as n order by n;
  insert into jnx_chat.messages(room_id,sender_id,content,created_at,nonce)
    select '00000000-0000-0000-0000-000000000001','${a}','[JNX_CODE_LAB_SHARE:'||id||']',
      '2026-01-01 00:02:00+00',gen_random_uuid() from jnx_chat.shares where user_id='${a}';
  insert into jnx_chat.rooms(member_a,member_b) values(least('${a}'::uuid,'${b}'::uuid),greatest('${a}'::uuid,'${b}'::uuid));
  notify jnx_chat_events, '';
  commit;
`);
const dir = new URL('../.local/', import.meta.url);
mkdirSync(dir, { mode: 0o700, recursive: true });
writeFileSync(new URL('accounts.json', dir), JSON.stringify(accounts), { mode: 0o600 });
console.log('Created three synthetic accounts and seeded group history, a share and a private room.');
