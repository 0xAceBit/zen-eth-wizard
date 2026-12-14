import { Contract, formatEther } from 'ethers';
import type { Handler } from '../http.js';
import { sendError, sendJson } from '../http.js';
import { hasValidSecret } from '../auth.js';
import { aiConfigured, aiJson } from '../ai.js';
import { getJson, hasRedis, setJson } from '../cache.js';
import { getProvider } from '../chain.js';
import { agentKeyValid, agentWallet } from '../agent.js';
import { EVENTS_ADDRESS, MARKETS_ADDRESS, SITE_URL } from '../config.js';

const set = (name: string) => Boolean(process.env[name]);

/** Secret-protected configuration check. Reports what is set and working, never the values. */
export const statusHandler: Handler = async ({ req, res }) => {
  if (!hasValidSecret(req)) return sendError(res, 401, 'Unauthorized. Send Authorization: Bearer <CRON_SECRET>. CRON_SECRET must be at least 16 characters.');

  const env = {
    AI_BASE_URL: set('AI_BASE_URL'), AI_API_KEY: set('AI_API_KEY'), AI_MODEL: set('AI_MODEL'),
    CRON_SECRET: true, AGENT_PRIVATE_KEY_present: set('AGENT_PRIVATE_KEY'), AGENT_PRIVATE_KEY_valid_format: agentKeyValid(),
    vercelEnv: process.env.VERCEL_ENV ?? 'local',
    // Names only, never values: helps spot a typo or a variable that isn't enabled for this environment.
    envNamesSeen: Object.keys(process.env).filter((k) => /REDIS|KV_|UPSTASH|OPENAI|ANTHROPIC|OPENROUTER|GROQ|GEMINI|LLM|^AI_|MODEL|API_KEY/i.test(k)).sort(),
    redisConfigured: hasRedis, VITE_MARKETS_ADDRESS: set('VITE_MARKETS_ADDRESS'), VITE_EVENTS_ADDRESS: set('VITE_EVENTS_ADDRESS'),
    siteUrl: SITE_URL || null,
  };

  let redis: { ok: boolean; detail?: string } = { ok: false, detail: 'not configured' };
  if (hasRedis) {
    try {
      await setJson('status:ping', { t: Date.now() }, 60);
      redis = { ok: Boolean(await getJson('status:ping')) };
    } catch (e) { redis = { ok: false, detail: e instanceof Error ? e.message.slice(0, 100) : 'failed' }; }
  }

  let ai: { ok: boolean; detail?: string } = { ok: false, detail: 'not configured' };
  if (aiConfigured()) {
    const r = await aiJson('Reply with the JSON object {"ok": true}.', 'ping', (raw) => (raw && (raw as { ok?: unknown }).ok === true ? true : null));
    ai = r.ok ? { ok: true } : { ok: false, detail: r.reason };
  }

  let chain: Record<string, unknown> = {};
  try {
    const provider = getProvider();
    const net = await provider.getNetwork();
    chain = { chainId: Number(net.chainId), block: await provider.getBlockNumber() };
    const wallet = agentWallet();
    if (wallet) {
      const abi = ['function agent() view returns (address)'];
      const [p, e, bal] = await Promise.all([
        new Contract(MARKETS_ADDRESS, abi, provider).agent(),
        new Contract(EVENTS_ADDRESS, abi, provider).agent(),
        provider.getBalance(wallet.address),
      ]);
      chain = {
        ...chain,
        agentAddress: wallet.address,
        agentBalanceZkLTC: formatEther(bal),
        agentSetOnPriceMarkets: String(p).toLowerCase() === wallet.address.toLowerCase(),
        agentSetOnEventMarkets: String(e).toLowerCase() === wallet.address.toLowerCase(),
      };
    }
  } catch (e) { chain = { ...chain, error: e instanceof Error ? e.message.slice(0, 100) : 'rpc failed' }; }

  sendJson(res, 200, { env, redis, ai, chain });
};
