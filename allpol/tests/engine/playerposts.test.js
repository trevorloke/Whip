// The player's free posts count (engine/playerposts.js): the engine reads them from the save's forum records at the
// end of the turn, members answer them by name and quote them, and they move small capped things the ledger names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld } from './_helpers.js';

test('a party-forum post on Algoma is answered, quoted, and recorded in the wrap ledger', async () => {
  const g = await game({ seed: 13 });
  const w = await getWorld();
  const s = g.state, me = s.player.id;
  const tid = `pt-party_forum-${s.week}-algoma`;
  s.ui = { posts: {}, threads: {} };
  s.ui.threads[tid] = { id: tid, board: 'party_forum', title: 'Algoma Steel and the Sault', starter: me, week: s.week };
  s.ui.posts[tid] = [{ id: 'p_algoma', author: me, week: s.week, day: 2, time: '20:00', kind: 'post', board: 'party_forum', threadTitle: 'Algoma Steel and the Sault', body: ['The rolling mill at Algoma Steel employs four thousand people in Sault Ste. Marie. If it closes, the whole north shore of Lake Superior goes with it. The party should say plainly that it will back a loan guarantee before Christmas.'] }];
  const wrap = await g.endWeek();
  const st = g.state;
  const forum = st.press.forum[s.week] || [];
  const answers = forum.filter((x) => x.playerPost && x.postId === 'p_algoma');
  assert.ok(answers.length >= 2, `members answer the post (${answers.length})`);
  assert.ok(answers.some((x) => /Algoma Steel employs four thousand people|whole north shore of Lake Superior|loan guarantee before Christmas/.test(x.text) && x.text.includes(st.player.name)), 'a reply quotes the post and names the player');
  assert.ok(answers.every((x) => x.board === 'party_forum' && w.npcs[x.npcId]?.party === st.player.party), 'on the party forum, by the party');
  // the answers are in the player's own thread too
  assert.ok((st.ui.posts[tid] || []).some((x) => x.author !== me && x.forumSlot), 'answered in place');
  // a recorded effect, named in the wrap ledger
  const reasons = (wrap.ledger || []).flatMap((e) => e.reasons.map((r) => `${e.label}: ${r.label}`));
  assert.ok(reasons.some((r) => /Your post: "Algoma Steel and the Sault"/.test(r)), reasons.join('\n'));
  assert.ok(wrap.playerPosts?.[0]?.fx?.length >= 1);
  // the engine recorded the applause and the people who answered; the post is not read twice
  assert.ok(st.playerPosts.answered.p_algoma.length >= 2 && st.playerPosts.applause.p_algoma);
  g.nextWeek();
  const w2 = await g.endWeek();
  assert.ok(!(w2.playerPosts || []).length, 'read once');
});
