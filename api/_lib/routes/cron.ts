import type { Handler } from '../http.js';
import { sendError, sendJson } from '../http.js';
import { hasValidSecret } from '../auth.js';
import { listAllMarkets, type MarketView } from '../chain.js';
import { getJson, setJson } from '../cache.js';
import { generateInsight, getInsight } from '../insights.js';
import { scoreMarket, type ScoreRecord, type Snapshot } from '../scoring.js';
import { sentimentFor } from './sentiment.js';
import { getDraft, makeDraft, proposeOnchain, saveDraft } from '../agent.js';

/**
 * Looks at markets that have closed but are not settled, drafts an outcome, and (when the rules allow)
 * posts it onchain as a proposal. A human resolver always approves. `?dry=1` skips the onchain step.
 */
export const agentCron: Handler = async ({ req, res, url }) => {
  if (!hasValidSecret(req)) return sendError(res, 401, 'Unauthorized');
  const dry = url.searchParams.get('dry') === '1';
  const started = Date.now();
  const all = await listAllMarkets(100);
  const waiting = all.filter((m) => m.status === 'closed' || m.status === 'locked');
  const report: { type: string; id: number; action: string; detail?: string }[] = [];

  for (const m of waiting.slice(0, 10)) {
    if (Date.now() - started > 22000) { report.push({ type: m.type, id: m.id, action: 'skipped', detail: 'time budget' }); continue; }
    const existing = await getDraft(m.type, m.id);
    // Events locked before their close date are waiting on a human: only draft after the closing time.
    if (m.status === 'locked' && new Date(m.closesAt).getTime() > Date.now()) { report.push({ type: m.type, id: m.id, action: 'skipped', detail: 'locked early, resolver handles it' }); continue; }
    if (existing && (existing.proposedTx || (Date.now() - new Date(existing.createdAt).getTime() < 55 * 60 * 1000 && existing.outcome !== 0))) {
      report.push({ type: m.type, id: m.id, action: 'kept', detail: existing.proposedTx ? 'already proposed' : 'recent draft' });
      continue;
    }
    const draft = await makeDraft(m);
    let detail = draft.needsReview ?? `outcome ${draft.outcome}`;
    if (draft.autoPropose && !dry && m.proposedOption !== draft.outcome) {
      const r = await proposeOnchain(m, draft.outcome);
      if (r.ok) { draft.proposedTx = r.tx; detail = `proposed outcome ${draft.outcome}`; }
      else { draft.needsReview = r.reason; detail = r.reason; }
    }
    await saveDraft(draft);
    report.push({ type: m.type, id: m.id, action: dry ? 'drafted (dry run)' : 'drafted', detail });
  }
  sendJson(res, 200, { checked: waiting.length, processed: report.length, report });
};

export const snapKey = (type: string, id: number) => `snap:${type}:${id}`;
export const scoreKey = (type: string, id: number) => `score:${type}:${id}`;
export const SCORE_INDEX = 'score:index';

async function recordSnapshot(m: MarketView): Promise<boolean> {
  const snaps = (await getJson<Snapshot[]>(snapKey(m.type, m.id))) ?? [];
  const last = snaps[snaps.length - 1];
  if (last && Date.now() - last.t < 50 * 60 * 1000) return false; // hourly cadence
  let sentiment: number | null = null;
  try { sentiment = (await sentimentFor(m)).score; } catch { /* sentiment is optional for a snapshot */ }
  const insight = await getInsight(m.type, m.id);
  snaps.push({ t: Date.now(), probs: m.impliedProbabilities, sentiment, lean: insight?.lean ?? null });
  await setJson(snapKey(m.type, m.id), snaps.slice(-300));
  return true;
}

async function scoreSettled(m: MarketView, index: string[]): Promise<boolean> {
  const k = `${m.type}:${m.id}`;
  if (index.includes(k) || m.winningOption === null) return false;
  const snaps = (await getJson<Snapshot[]>(snapKey(m.type, m.id))) ?? [];
  const closes = new Date(m.closesAt).getTime();
  const usable = snaps.filter((s) => s.t <= closes);
  const snapshot = usable[usable.length - 1];
  if (!snapshot || snapshot.probs.length !== m.labels.length) return false; // no honest forecast to score
  const rec = scoreMarket({ type: m.type, id: m.id, category: m.category, options: m.labels.length, winner: m.winningOption, snapshot });
  await setJson(scoreKey(m.type, m.id), rec);
  index.push(k);
  return true;
}

/** Hourly job: scores settled markets, records snapshots of open ones, then refreshes stale AI notes. */
export const refreshCron: Handler = async ({ req, res }) => {
  if (!hasValidSecret(req)) return sendError(res, 401, 'Unauthorized');
  const started = Date.now();
  const left = () => 24000 - (Date.now() - started);
  const all = await listAllMarkets(100);
  const open = all.filter((m) => m.status === 'open');
  const out = { markets: all.length, open: open.length, scored: 0, snapshots: 0, insights: 0, insightErrors: [] as string[] };

  const index = (await getJson<string[]>(SCORE_INDEX)) ?? [];
  for (const m of all.filter((x) => x.status === 'settled')) {
    if (await scoreSettled(m, index)) out.scored += 1;
  }
  if (out.scored) await setJson(SCORE_INDEX, index);

  for (const m of open) {
    if (left() < 12000) break;
    if (await recordSnapshot(m)) out.snapshots += 1;
  }

  const stale: MarketView[] = [];
  for (const m of open) {
    const cur = await getInsight(m.type, m.id);
    if (!cur || Date.now() - new Date(cur.generatedAt).getTime() > 55 * 60 * 1000) stale.push(m);
  }
  stale.sort((a, b) => b.totalPool - a.totalPool);
  for (let i = 0; i < stale.length && left() > 9000; i += 3) {
    const batch = await Promise.all(stale.slice(i, i + 3).map((m) => generateInsight(m)));
    for (const r of batch) {
      if (r.ok) out.insights += 1;
      else if (out.insightErrors.length < 3) out.insightErrors.push(r.reason);
    }
  }
  sendJson(res, 200, { ...out, ms: Date.now() - started, stillStale: Math.max(0, stale.length - out.insights) });
};
