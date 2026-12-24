const productionRef = 'qdehfgjifhtczkrpuadl';
export const marker = 'jnx-alpha-02-synthetic-v1';

export function stageTarget(env = process.env) {
  const ref = env.JNX_STAGE_PROJECT_REF;
  if (!/^[a-z]{20}$/.test(ref ?? '') || ref === productionRef) {
    throw new Error('Provide the approved independent JNX_STAGE_PROJECT_REF. The production project is blocked.');
  }
  return { ref, url: `https://${ref}.supabase.co` };
}

export function stagePublicConfig(env = process.env) {
  const target = stageTarget(env);
  const key = env.JNX_STAGE_PUBLISHABLE_KEY;
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '')) {
    throw new Error('A staging sb_publishable_ key is required. Server keys are rejected here.');
  }
  return { ...target, key };
}

export async function verifyStage(client) {
  const { data, error } = await client.rpc('jnx_alpha_stage_target');
  if (error || data !== marker) {
    throw new Error('Staging identity marker was unavailable. No fixture data will be written.');
  }
}
