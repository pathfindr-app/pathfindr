const crypto = require('crypto');
const { db, user } = require('../server/game/database.cjs');
const rules = require('../server/game/rules.cjs');
const catalog = require('../server/game/catalog.json');
const challengeData = require('../data/challenges.json');

const activeCatalog = catalog.filter((e) => e.active !== false);
const challengeList = Array.isArray(challengeData?.challenges) ? challengeData.challenges : [];
const challengesBySlug = new Map(challengeList.map((c) => [c.slug, c]));
const cache = new Map();

const fail = (message, status = 400) => Object.assign(Error(message), { status });

function day() {
  return new Date().toISOString().slice(0, 10);
}

function clampLimit(raw, fallback = 50) {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(200, n));
}

async function promoted() {
  const key = 'daily-promotion:' + day();
  const client = db();
  let { data, error } = await client
    .from('custom_place_cache')
    .select('result')
    .eq('key', key)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const n = crypto.createHash('sha256').update('daily:' + day()).digest().readUInt32LE(0);
    const inserted = await client
      .from('custom_place_cache')
      .upsert(
        { key, result: activeCatalog[n % activeCatalog.length] },
        { onConflict: 'key', ignoreDuplicates: true }
      );
    if (inserted.error) throw inserted.error;
    ({ data, error } = await client
      .from('custom_place_cache')
      .select('result')
      .eq('key', key)
      .single());
    if (error) throw error;
  }
  const entry = catalog.find(
    (e) => e.version === data.result.version && e.slug === data.result.slug
  );
  if (!entry) throw Error('Daily map version unavailable');
  return entry;
}

function largestComponent(g) {
  const unseen = new Set(g.edges.keys());
  let best = [];
  while (unseen.size) {
    const start = unseen.values().next().value;
    unseen.delete(start);
    const q = [start];
    for (let i = 0; i < q.length; i++) {
      for (const e of g.edges.get(q[i]) || []) {
        if (unseen.delete(e.to)) q.push(e.to);
      }
    }
    if (q.length > best.length) best = q;
  }
  return best;
}

function nearestNode(g, ids, lat, lng) {
  const target = { lat, lng };
  let bestId = null;
  let bestDist = Infinity;
  for (const id of ids) {
    const n = g.nodes.get(id);
    if (!n) continue;
    const d = rules.distance(target, n);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

async function load(entry) {
  if (cache.has(entry.version)) return cache.get(entry.version);
  const r = await fetch('https://www.pathfindr.world' + entry.url, {
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error('Map package unavailable');
  const bytes = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== entry.version) {
    throw Error('Map package integrity failed');
  }
  const pack = JSON.parse(bytes);
  const g = rules.graph(pack);
  const largest = largestComponent(g);
  if (cache.size >= 3) cache.delete(cache.keys().next().value);
  const result = { pack, g, largest, solvedChallenges: new Map() };
  cache.set(entry.version, result);
  return result;
}

function resolveChallengeEndpoints(loaded, challenge) {
  if (loaded.solvedChallenges.has(challenge.slug)) {
    return loaded.solvedChallenges.get(challenge.slug);
  }
  const { g, largest } = loaded;
  const ids = largest.length ? largest : [...g.nodes.keys()];
  const startNode = nearestNode(g, ids, challenge.start[0], challenge.start[1]);
  const endNode = nearestNode(g, ids, challenge.end[0], challenge.end[1]);
  if (!startNode || !endNode || startNode === endNode) {
    throw Error('Challenge endpoints unavailable');
  }
  const optimal = rules.route(g, startNode, endNode);
  if (!optimal || !Number.isFinite(optimal.distance) || optimal.distance <= 0) {
    throw Error('Challenge route unavailable');
  }
  const resolved = { start: startNode, end: endNode, optimalMeters: optimal.distance };
  loaded.solvedChallenges.set(challenge.slug, resolved);
  return resolved;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const action = req.method === 'GET' ? req.query?.action : req.body?.action;

    if (req.method === 'GET' && action === 'daily') {
      const e = await promoted();
      return res.json({
        date: day(),
        place: { slug: e.slug, name: e.name, placeId: e.placeId, version: e.version },
      });
    }

    if (req.method === 'GET' && action === 'global_board') {
      const limit = clampLimit(req.query?.limit, 50);
      const { data, error } = await db().rpc('get_global_leaderboard', { p_limit: limit });
      if (error) throw Error('Global rankings unavailable');
      return res.json({ rows: data || [] });
    }

    if (req.method === 'GET' && action === 'challenge_board') {
      const slug = String(req.query?.slug || '').trim().toLowerCase();
      const challenge = challengesBySlug.get(slug);
      if (!challenge) throw fail('Unknown challenge');
      const limit = clampLimit(req.query?.limit, 50);
      const { data, error } = await db().rpc('get_challenge_board', {
        p_slug: challenge.slug,
        p_limit: limit,
      });
      if (error) throw Error('Challenge rankings unavailable');
      return res.json({ slug: challenge.slug, rows: data || [] });
    }

    const entry = catalog.find(
      (e) =>
        e.slug === (req.query?.slug || req.body?.slug) &&
        (!(req.query?.version || req.body?.version) ||
          e.version === (req.query?.version || req.body?.version))
    );

    if (req.method === 'GET' && action === 'board') {
      if (!entry) throw fail('Unknown prepared destination');
      const { data, error } = await db().rpc('get_ranked_place_board', {
        p_place: entry.placeId,
        p_version: entry.version,
        p_date: req.query?.daily === 'true' ? day() : null,
      });
      if (error) throw Error('Rankings unavailable');
      return res.json({
        place: entry.name,
        rules: 'Accuracy → time → collectibles',
        rows: data,
      });
    }

    if (req.method !== 'POST') throw fail('Method not allowed', 405);
    const u = await user(req);
    const b = req.body || {};

    if (action === 'challenge_submit') {
      const slug = String(b.slug || '').trim().toLowerCase();
      const challenge = challengesBySlug.get(slug);
      if (!challenge) throw fail('Unknown challenge');

      const cityEntry = catalog.find((e) => e.slug === challenge.cityId);
      if (!cityEntry) throw fail('Challenge city package unavailable');

      const since = new Date(Date.now() - 60000).toISOString();
      const { count, error: countError } = await db()
        .from('challenge_entries')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', u.id)
        .gte('completed_at', since);
      if (countError) throw Error('Challenge submission unavailable');
      if (count >= 12) {
        throw fail('Please wait before submitting another challenge run', 429);
      }

      const loaded = await load(cityEntry);
      const round = resolveChallengeEndpoints(loaded, challenge);

      let validated;
      try {
        validated = rules.validateRoute(loaded.g, round, b.route);
      } catch (err) {
        throw fail(err.message || 'Invalid route', 400);
      }

      const userMeters = validated.meters;
      const optimalMeters = round.optimalMeters;
      const accuracy = Math.max(
        0,
        Math.min(
          1000000,
          Math.floor((optimalMeters / Math.max(userMeters, optimalMeters)) * 1000000)
        )
      );
      const rawElapsed = Number(b.elapsedMs);
      const elapsedMs =
        Number.isFinite(rawElapsed) && rawElapsed >= 0
          ? Math.min(3600000, Math.round(rawElapsed))
          : 0;

      const { data: profile } = await db()
        .from('users')
        .select('username')
        .eq('id', u.id)
        .single();
      const username = String(profile?.username || 'Player').trim().slice(0, 60) || 'Player';

      const { error: insertError } = await db().from('challenge_entries').insert({
        challenge_slug: challenge.slug,
        city_id: challenge.cityId,
        user_id: u.id,
        username,
        accuracy,
        user_meters: userMeters,
        optimal_meters: optimalMeters,
        elapsed_ms: elapsedMs,
      });
      if (insertError) throw Error('Challenge submission unavailable');

      const { data: boardRows, error: boardError } = await db().rpc('get_challenge_board', {
        p_slug: challenge.slug,
        p_limit: 200,
      });
      if (boardError) throw Error('Challenge rankings unavailable');

      const allRows = boardRows || [];
      const myRow = allRows.find((r) => r.user_id === u.id);
      const rank = myRow ? Number(myRow.rank) : null;
      const totalPlayers = allRows.length;

      return res.json({
        ok: true,
        slug: challenge.slug,
        accuracy,
        userMeters,
        optimalMeters,
        rank,
        totalPlayers,
        rows: allRows.slice(0, 50),
      });
    }

    if (action === 'start') {
      if (!entry) throw fail('This place is not available for ranked play');
      if (b.daily) {
        const daily = await promoted();
        if (entry.slug !== daily.slug || entry.version !== daily.version) {
          throw fail('Choose today’s promoted destination');
        }
      }
      const since = new Date(Date.now() - 60000).toISOString();
      const { count, error: countError } = await db()
        .from('ranked_runs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', u.id)
        .gte('created_at', since);
      if (countError) throw Error('Ranked play unavailable');
      if (count >= 6) throw fail('Please wait before starting another ranked run', 429);
      const { data: profile } = await db()
        .from('users')
        .select('username')
        .eq('id', u.id)
        .single();
      const { data, error } = await db()
        .from('ranked_runs')
        .insert({
          user_id: u.id,
          place_id: entry.placeId,
          map_version: entry.version,
          username: String(profile?.username || 'Player').slice(0, 60),
          daily_date: b.daily ? day() : null,
          challenge: entry.rounds,
        })
        .select('id')
        .single();
      if (error) throw Error('Ranked play unavailable');
      return res.json({
        id: data.id,
        rounds: entry.rounds.map(({ start, end }) => ({ start, end })),
        version: entry.version,
      });
    }

    if (!/^[0-9a-f-]{36}$/.test(b.id || '')) throw fail('Invalid run');
    const { data: run, error } = await db()
      .from('ranked_runs')
      .select('*')
      .eq('id', b.id)
      .eq('user_id', u.id)
      .single();
    if (error || !run || run.invalidated || Date.now() - Date.parse(run.created_at) > 7200000) {
      throw fail('Ranked run expired');
    }
    const e = catalog.find((e) => e.placeId === run.place_id && e.version === run.map_version);
    if (!e) throw fail('Map version unavailable');

    if (action === 'begin') {
      if (run.rounds.some((r) => !r.scored)) throw fail('Finish the previous round first');
      if (run.completed_at || run.round_index >= 5 || Number(b.round) !== run.round_index + 1) {
        throw fail('Round sequence mismatch');
      }
      if (run.round_started_at) throw fail('Round already started');
      const { data, error } = await db()
        .from('ranked_runs')
        .update({ revision: run.revision + 1, round_started_at: new Date().toISOString() })
        .eq('id', run.id)
        .eq('revision', run.revision)
        .eq('round_index', run.round_index)
        .is('round_started_at', null)
        .select('id');
      if (error || !data.length) throw fail('Round already started');
      return res.json({ ok: true });
    }

    if (action === 'finish') {
      if (run.completed_at || !run.round_started_at || Number(b.round) !== run.round_index + 1) {
        throw fail('Round sequence mismatch');
      }
      const elapsed = Date.now() - Date.parse(run.round_started_at);
      if (elapsed < 1000 || elapsed > 1800000) throw fail('Invalid round time');
      if (b.assisted) throw fail('Assisted routes are not ranked');
      const { g } = await load(e);
      const round = e.rounds[run.round_index];
      const validated = rules.validateRoute(g, round, b.route);
      const rounds = [
        ...run.rounds,
        {
          meters: validated.meters,
          optimalMeters: round.optimalMeters,
          elapsedMs: elapsed,
          wire: b.route,
          claims: [],
          scored: false,
        },
      ];
      const { data, error } = await db()
        .from('ranked_runs')
        .update({
          revision: run.revision + 1,
          round_index: run.round_index + 1,
          round_started_at: null,
          rounds,
        })
        .eq('id', run.id)
        .eq('revision', run.revision)
        .eq('round_index', run.round_index)
        .eq('round_started_at', run.round_started_at)
        .select('id');
      if (error || !data.length) throw fail('Round already submitted');
      return res.json({ ok: true, elapsedMs: elapsed });
    }

    if (action === 'score') {
      const index = Number(b.round) - 1;
      const record = run.rounds[index];
      if (!record || index !== run.round_index - 1 || run.round_started_at || run.completed_at) {
        throw fail('Round sequence mismatch');
      }
      if (record.scored) return res.json({ ok: true });
      const { pack, g } = await load(e);
      const validated = rules.validateRoute(g, e.rounds[index], record.wire);
      const claims = rules.countPickups(pack, g, e.rounds[index], validated.points, b.collectibles || []);
      const rounds = run.rounds.map((r, i) => (i === index ? { ...r, claims, scored: true } : r));
      const complete = rounds.length === 5 && rounds.every((r) => r.scored);
      const update = { rounds, revision: run.revision + 1 };
      if (complete) {
        update.accuracy = Math.min(
          1000000,
          Math.floor(
            (rounds.reduce((n, r) => n + r.optimalMeters, 0) /
              rounds.reduce((n, r) => n + r.meters, 0)) *
              1000000
          )
        );
        update.elapsed_ms = rounds.reduce((n, r) => n + r.elapsedMs, 0);
        update.collectibles = new Set(rounds.flatMap((r) => r.claims)).size;
        update.completed_at = new Date().toISOString();
      }
      const { data, error } = await db()
        .from('ranked_runs')
        .update(update)
        .eq('id', run.id)
        .eq('revision', run.revision)
        .eq('round_index', run.round_index)
        .is('round_started_at', null)
        .is('completed_at', null)
        .select('id');
      if (error || !data.length) throw fail('Run already changed');
      return res.json({
        ok: true,
        complete,
        accuracy: update.accuracy,
        elapsedMs: update.elapsed_ms,
        collectibles: update.collectibles,
      });
    }

    throw fail('Unknown ranked action');
  } catch (e) {
    res.status(e.status || 503).json({
      error: e.status
        ? e.message
        : 'Ranked play is unavailable right now. Your practice result is still available.',
    });
  }
};
