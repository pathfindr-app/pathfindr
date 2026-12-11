const crypto = require('crypto');
const { db, user } = require('../server/game/database.cjs');
const entitlements = require('../server/game/entitlements.json');

const CATEGORIES = new Set(['city', 'route', 'feature', 'bug']);
const STATUSES = new Set(['open', 'planned', 'shipped', 'archived']);

function cleanText(raw, maxLen) {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function getVoterHash(req, authUser) {
  const salt = process.env.SUGGESTIONS_HASH_SALT || process.env.SUPABASE_URL || 'pathfindr-suggestions-v1';
  const rawId = authUser?.id
    ? `u:${authUser.id}`
    : `ip:${getClientIp(req)}|cid:${cleanText(req.headers['x-client-id'] || req.body?.clientId || '', 64)}`;
  return crypto.createHash('sha256').update(`${salt}:${rawId}`).digest('hex').slice(0, 32);
}

async function optionalUser(req) {
  if (!req.headers?.authorization) return null;
  try {
    return await user(req);
  } catch {
    return null;
  }
}

function isAdminUser(u) {
  if (!u?.email || !u.email_confirmed_at) return false;
  return Array.isArray(entitlements.adminEmails) &&
    entitlements.adminEmails.includes(String(u.email).toLowerCase());
}

module.exports = async (req, res) => {
  try {
    const client = db();
    const authUser = await optionalUser(req);
    const voterHash = getVoterHash(req, authUser);

    if (req.method === 'GET') {
      const category = cleanText(req.query?.category || 'all', 20).toLowerCase();
      const sort = cleanText(req.query?.sort || 'top', 16).toLowerCase();
      const limit = Math.max(1, Math.min(80, Number.parseInt(req.query?.limit, 10) || 40));

      let query = client
        .from('community_suggestions')
        .select('id,category,title,details,city_name,author_handle,status,upvotes,created_at')
        .neq('status', 'archived');

      if (CATEGORIES.has(category)) {
        query = query.eq('category', category);
      }

      if (sort === 'new') {
        query = query.order('created_at', { ascending: false });
      } else {
        query = query.order('upvotes', { ascending: false }).order('created_at', { ascending: false });
      }

      const { data: items, error } = await query.limit(limit);
      if (error) throw error;

      const ids = (items || []).map((r) => r.id);
      let votedSet = new Set();
      if (ids.length) {
        const { data: votes } = await client
          .from('community_suggestion_votes')
          .select('suggestion_id')
          .eq('voter_hash', voterHash)
          .in('suggestion_id', ids);
        votedSet = new Set((votes || []).map((v) => v.suggestion_id));
      }

      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        items: (items || []).map((item) => ({ ...item, voted: votedSet.has(item.id) })),
        isAdmin: isAdminUser(authUser),
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const body = req.body || {};
    const action = cleanText(body.action || 'submit', 20).toLowerCase();

    if (action === 'submit') {
      // Silent honeypot for bots
      if (cleanText(body.website || body.hp || '', 40)) {
        return res.status(200).json({ ok: true, item: null });
      }

      const category = cleanText(body.category || 'city', 20).toLowerCase();
      if (!CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'Please choose a valid category.' });
      }

      const title = cleanText(body.title, 120);
      if (title.length < 2) {
        return res.status(400).json({ error: 'Please enter a short title (at least 2 characters).' });
      }

      const details = cleanText(body.details, 600);
      const city_name = cleanText(body.city_name || body.cityName || '', 100);
      let author_handle = cleanText(body.author_handle || body.authorHandle || '', 60);
      const author_contact = cleanText(body.author_contact || body.authorContact || '', 120);

      // Avoid exposing raw email addresses as public handle
      if (author_handle.includes('@')) {
        author_handle = author_handle.split('@')[0].slice(0, 30);
      }

      // Rate limit: max 6 suggestions per hour per visitor
      const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
      const { count: recentCount, error: countErr } = await client
        .from('community_suggestions')
        .select('id', { count: 'exact', head: true })
        .eq('voter_hash', voterHash)
        .gte('created_at', oneHourAgo);

      if (!countErr && (recentCount || 0) >= 6 && !isAdminUser(authUser)) {
        return res.status(429).json({ error: 'You have submitted several ideas recently. Please try again in a bit!' });
      }

      const { data: created, error: insErr } = await client
        .from('community_suggestions')
        .insert({
          category,
          title,
          details,
          city_name,
          author_handle,
          author_contact,
          user_id: authUser?.id || null,
          status: 'open',
          upvotes: 1,
          voter_hash: voterHash,
        })
        .select('id,category,title,details,city_name,author_handle,status,upvotes,created_at')
        .single();

      if (insErr) throw insErr;

      // Record author's initial upvote
      await client
        .from('community_suggestion_votes')
        .upsert({ suggestion_id: created.id, voter_hash: voterHash }, { onConflict: 'suggestion_id,voter_hash' });

      return res.status(201).json({ ok: true, item: { ...created, voted: true } });
    }

    if (action === 'upvote') {
      const id = cleanText(body.id, 64);
      if (!/^[0-9a-f-]{32,36}$/i.test(id)) {
        return res.status(400).json({ error: 'Invalid suggestion id.' });
      }

      const { data: existing } = await client
        .from('community_suggestion_votes')
        .select('suggestion_id')
        .eq('suggestion_id', id)
        .eq('voter_hash', voterHash)
        .maybeSingle();

      let voted;
      if (existing) {
        await client
          .from('community_suggestion_votes')
          .delete()
          .eq('suggestion_id', id)
          .eq('voter_hash', voterHash);
        voted = false;
      } else {
        const { error: voteErr } = await client
          .from('community_suggestion_votes')
          .insert({ suggestion_id: id, voter_hash: voterHash });
        if (voteErr && voteErr.code !== '23505') throw voteErr;
        voted = true;
      }

      const { count } = await client
        .from('community_suggestion_votes')
        .select('suggestion_id', { count: 'exact', head: true })
        .eq('suggestion_id', id);

      const upvotes = Math.max(0, Number(count) || 0);
      await client
        .from('community_suggestions')
        .update({ upvotes })
        .eq('id', id);

      return res.json({ ok: true, id, upvotes, voted });
    }

    if (action === 'status') {
      if (!isAdminUser(authUser)) {
        return res.status(403).json({ error: 'Admin access required.' });
      }
      const id = cleanText(body.id, 64);
      const status = cleanText(body.status, 20).toLowerCase();
      if (!STATUSES.has(status)) return res.status(400).json({ error: 'Invalid status.' });

      const { data: updated, error: upErr } = await client
        .from('community_suggestions')
        .update({ status })
        .eq('id', id)
        .select('id,status')
        .single();
      if (upErr) throw upErr;
      return res.json({ ok: true, item: updated });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err) {
    console.error('[api/suggestions]', err);
    return res.status(err.status || 500).json({ error: err.message || 'Suggestions unavailable right now.' });
  }
};
