import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marker, stagePublicConfig, stageTarget, verifyStage } from './target.mjs';

test('managed staging rejects missing, production, arbitrary URL, unrecognized marker and server key', async () => {
  const ref = 'abcdefghijklmnopqrst';
  assert.throws(() => stageTarget({}));
  assert.throws(() => stageTarget({ JNX_STAGE_PROJECT_REF: 'qdehfgjifhtczkrpuadl' }));
  assert.throws(() => stageTarget({ JNX_STAGE_PROJECT_REF: 'https://wrong.example' }));
  assert.throws(() => stagePublicConfig({ JNX_STAGE_PROJECT_REF: ref, JNX_STAGE_PUBLISHABLE_KEY: 'sb_secret_placeholder' }));
  assert.deepEqual(stagePublicConfig({ JNX_STAGE_PROJECT_REF: ref, JNX_STAGE_PUBLISHABLE_KEY: 'sb_publishable_placeholder' }),
    { ref, url: 'https://abcdefghijklmnopqrst.supabase.co', key: 'sb_publishable_placeholder' });
  await assert.rejects(verifyStage({ rpc: async () => ({ data: 'different-project' }) }));
  await verifyStage({ rpc: async () => ({ data: marker }) });
});
