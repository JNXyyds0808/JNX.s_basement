export const profileColumns = 'id, username, display_name, bio, avatar_url';
const acceptedTypes = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export function readProfile(client, id) {
  return client.from('profiles').select(profileColumns).eq('id', id).maybeSingle();
}

export function updateText(client, id, name, bio) {
  return client.from('profiles').update({ display_name: name.trim(), bio: bio.trim() })
    .eq('id', id).select(profileColumns).maybeSingle();
}

export function avatarSource(profile) {
  const prefix = JNX_AVATAR_ORIGIN + '/storage/v1/object/public/avatars/' + profile.id + '/';
  const value = profile.avatar_url;
  if (!value?.startsWith(prefix)) return '';
  const filename = value.slice(prefix.length);
  const allowed = JNX_LEGACY_CONTRACT
    ? /^(?:[0-9a-f-]{36}|avatar)\.(?:jpe?g|png|webp|gif)(?:\?v=\d+)?$/i
    : /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
  return allowed.test(filename)
    ? (JNX_MANAGED_SUPABASE ? value : location.origin + value.slice(JNX_AVATAR_ORIGIN.length)) : '';
}

export async function updateAvatar(client, profile, file) {
  const extension = acceptedTypes[file?.type];
  if (!extension || file.size === 0 || file.size > 5 * 1024 * 1024) {
    return { message: '请选择 5 MB 以内的 PNG、JPG、WebP 或 GIF。' };
  }
  const path = profile.id + '/' + crypto.randomUUID() + '.' + extension;
  const bucket = client.storage.from('avatars');
  const { error } = await bucket.upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (error) return { message: '头像上传失败，请确认图片格式后重试。' };
  const { data: { publicUrl: localUrl } } = bucket.getPublicUrl(path);
  const publicUrl = JNX_AVATAR_ORIGIN + new URL(localUrl).pathname;
  let request = client.from('profiles').update({ avatar_url: publicUrl }).eq('id', profile.id);
  request = profile.avatar_url === null ? request.is('avatar_url', null) : request.eq('avatar_url', profile.avatar_url);
  const result = await request.select(profileColumns).maybeSingle();
  if (result.data) return { profile: result.data };
  if ((!result.error && !result.data) || (result.status >= 400 && result.status < 500)) {
    await bucket.remove([path]);
    return { message: '资料未更新，原头像保留。请刷新资料后重试。' };
  }
  // A lost response does not prove that the database rejected the update.
  const current = await readProfile(client, profile.id);
  if (current.data?.avatar_url === publicUrl) return { profile: current.data };
  return { message: '暂时无法确认头像是否保存。请刷新资料后再试。' };
}
