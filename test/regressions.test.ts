/** Bugs found in the 2026-11-12 review, each pinned down by a test. All names and data are made up. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from '../src/db.ts';
import { Accounts } from '../src/accounts.ts';
import { applyItem } from '../src/intake/inbox.ts';
import { processReel } from '../src/pipeline.ts';
import { connectGmaps, ensureGmapsTables } from '../src/sync/savedListRunner.ts';
import { chooseCandidate, guessReplaced } from '../src/review/actions.ts';
import { inCountry } from '../src/resolve/resolver.ts';
import { nameSimilarity } from '../src/util/text.ts';
import { extractClues } from '../src/extract/clues.ts';
import { tmpDir } from './support.ts';

const session = { cookies: [{ name: 'SID', value: 'x', domain: '.google.com', path: '/', expires: -1, httpOnly: true, secure: true, sameSite: 'Lax' }], origins: [] };
const share = (s: Store, id: string, code: string, cid: number) => applyItem(s, { id, row: 0, kind: 'share', received_at: '2026-11-12T08:00:00Z', shared_at: '2026-11-12T08:00:00Z', text: `https://www.instagram.com/reel/${code}/` }, { collectionId: cid, userId: null }).reelKey!;
const people = (s: Store) => {
  const acc = new Accounts(s);
  const a = acc.upsertUser({ sub: 'g-a', email: 'a@example.com', name: 'Alice', picture: null } as any), b = acc.upsertUser({ sub: 'g-b', email: 'b@example.com', name: 'Bob', picture: null } as any);
  return { acc, a, b, col: acc.createCollection(a.id, 'Trips') };
};

test('a Reel in a collection other than the first still gets its caption looked up (namespaced key)', async () => {
  const s = new Store(':memory:');
  const key = share(s, 'i1', 'ABCDE', 2);
  assert.match(key, /^c2\/ig:/);
  let asked = 0;
  const deps: any = { store: s, workDir: tmpDir('rg'), resolve: { geocoder: { search: async () => [] } }, oembed: async () => { asked++; return { ok: true, source: 'oembed', caption: 'no place here' }; } };
  await processReel(deps, s.getReel(key)!);
  assert.equal(asked, 1);
  assert.equal(JSON.parse(s.getReel(key)!.capabilities_json!).url, 'ok');
});

test('"service unavailable" retries count up to the limit instead of repeating forever', async () => {
  const s = new Store(':memory:');
  const key = share(s, 'i1', 'TRAIL', 1);
  const area = { ref: 'osm:relation:1', name: 'Example Valley', displayName: 'Example Valley, Nowhere', lat: 10, lon: 10, category: 'park', isArea: false, isRoute: false, names: [], bbox: [9.9, 10.1, 9.9, 10.1] };
  const deps: any = { store: s, workDir: tmpDir('rg'), oembed: async () => ({ ok: true, source: 'oembed', caption: 'Hike in Example Valley\n📍 Sample Ridge Trail' }),
    resolve: { geocoder: { search: async (q: string) => (/Valley/.test(q) && !/Ridge/.test(q) ? [area] : []) }, routes: { findRoutes: async () => { throw Object.assign(new Error('overpass busy'), { name: 'NetworkError' }); }, routeGeometry: async () => null, waysGeometry: async () => null, trailheadNear: async () => null } } };
  const seen: number[] = [];
  for (let i = 0; i < 8; i++) { const r = s.getReel(key)!; const o = await processReel(deps, r); seen.push(s.getReel(key)!.attempts); if (o.status !== 'error') break; }
  // Five retries with a growing counter, then it parks in the Review Queue (before the fix: 1,1,1,… forever).
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 0]);
  assert.equal(s.getReel(key)!.status, 'needs_review');
});

test('Google Maps list session ends when its member leaves, is removed, or deletes the account; a new collection never inherits it', () => {
  const dir = tmpDir('rg-gm');
  const s = new Store(path.join(dir, 'db.sqlite')); ensureGmapsTables(s);
  const { acc, a, b, col } = people(s);
  acc.acceptInvitation(b.id, acc.createInvitation(a.id, col.id));
  const file = () => (s.db.prepare('SELECT state_file f FROM gmaps_destinations ORDER BY id DESC LIMIT 1').get() as any).f as string;
  const live = () => s.db.prepare('SELECT COUNT(*) n FROM gmaps_destinations WHERE disconnected_at IS NULL').get() as any;

  connectGmaps(s, dir, { collectionId: col.id, userId: b.id, state: session });
  const f1 = file(); assert.ok(fs.existsSync(f1));
  acc.leaveCollection(b.id, col.id);
  assert.equal(live().n, 0, 'the leaving member\'s Google session is disconnected'); assert.equal(fs.existsSync(f1), false);

  connectGmaps(s, dir, { collectionId: col.id, userId: a.id, state: session });
  const f2 = file();
  const r = acc.deleteAccount(a.id);
  assert.equal(r.deleted, 1);
  for (const f of new Set([f2])) fs.rmSync(f, { force: true }); // the server removes the files deleteAccount reports
  assert.equal((s.db.prepare('SELECT COUNT(*) n FROM gmaps_destinations').get() as any).n, 0);
  assert.equal(s.getKv(`gmaps:cutoff:${col.id}`), undefined);
  // The next collection may get the same id: it must start with nothing.
  const c = acc.upsertUser({ sub: 'g-c', email: 'c@example.com', name: 'Cara', picture: null } as any);
  const col2 = acc.createCollection(c.id, 'New');
  assert.equal((s.db.prepare('SELECT COUNT(*) n FROM gmaps_destinations WHERE collection_id=?').get(col2.id) as any).n, 0);
});

test('an invitation cannot be used again by a member who was removed', () => {
  const s = new Store(':memory:');
  const { acc, a, b, col } = people(s);
  const code = acc.createInvitation(a.id, col.id);
  acc.acceptInvitation(b.id, code);
  assert.equal(acc.acceptInvitation(b.id, code), col.id, 'opening the link again while a member is harmless');
  acc.removeMember(a.id, col.id, b.id);
  assert.throws(() => acc.acceptInvitation(b.id, code), /not valid|already used/);
});

test('Review Queue: replacing a pin also clears that pin\'s own open questions, so the Reel does not stay stuck', async () => {
  const s = new Store(':memory:');
  const key = share(s, 'i1', 'REPL', 1);
  s.upsertPlace({ place_id: 'osm:node:1', name: 'Sample Diner', category: 'restaurant', kind: 'point', lat: 10, lon: 10, geometry_json: null, trailhead_json: null, confidence: 'confirmed', source: 'OpenStreetMap', address: null, google_place_id: null } as any);
  s.linkReelPlace({ reel_key: key, place_id: 'osm:node:1', cue: null, cue_source: null, role: 'featured', decided_by: 'auto' });
  const c = (ref: string, name: string, extra: Record<string, unknown> = {}) => ({ ref, name, displayName: name, lat: 10.2, lon: 10.2, category: 'restaurant', isArea: false, isRoute: false, names: [], ...extra });
  s.replaceCandidates(key, [c('osm:node:2', 'Example Bistro', { clueText: 'Example Bistro' }), c('gplace:L1', 'Sample Diner (listing)', { replacesPlaceId: 'osm:node:1', googlePlaceId: 'L1', clueText: 'Which Google Maps listing is Sample Diner?' })] as any);
  s.setReelResult(key, { status: 'needs_review', reason: 'open' });
  await chooseCandidate(s, { geocoder: { search: async () => [] } } as any, key, 0, { replace: 'osm:node:1' });
  assert.deepEqual((s.linksForReel(key) as any[]).map((l) => l.place_id), ['osm:node:2']);
  assert.deepEqual(s.candidatesFor(key), []);
  assert.equal(s.getReel(key)!.status, 'resolved');
});

test('Review Queue: an option for another place the Reel lists is pre-selected as an addition, not as a replacement of the only pin', () => {
  const s = new Store(':memory:');
  const key = share(s, 'i1', 'TWO', 1);
  s.upsertPlace({ place_id: 'osm:node:1', name: 'Sample Diner', category: 'restaurant', kind: 'point', lat: 10, lon: 10, geometry_json: null, trailhead_json: null, confidence: 'confirmed', source: 'OpenStreetMap', address: null, google_place_id: null } as any);
  s.linkReelPlace({ reel_key: key, place_id: 'osm:node:1', cue: null, cue_source: null, role: 'featured', decided_by: 'auto' });
  s.setReelResult(key, { status: 'needs_review', reason: 'open', evidence: { clues: [{ text: 'Sample Diner', explicit: true, kind: 'place' }, { text: 'Example Bistro', explicit: true, kind: 'place' }] } });
  const far = { ref: 'osm:node:2', name: 'Example Bistro Uptown', lat: 10.5, lon: 10.5, names: [], clueText: 'Example Bistro' } as any;
  assert.equal(guessReplaced(s, key, far), null);
  // A place you searched yourself (not one of the Reel's own listed names) still replaces the only pin by default.
  assert.equal(guessReplaced(s, key, { ...far, clueText: 'my own search' }), 'osm:node:1');
});

test('a Google listing named in Japanese with part of the name in Latin becomes an Approximate pin on that listing, with a question', async () => {
  const { resolveReel } = await import('../src/resolve/resolver.ts');
  const area = { ref: 'osm:relation:5', name: 'Namba', displayName: 'Namba, Osaka, Japan', lat: 34.666, lon: 135.501, category: 'area' as const, isArea: true, isRoute: false, names: [], bbox: [34.65, 34.68, 135.49, 135.51] as [number, number, number, number] };
  const listing = { ref: 'gplace:G1', googlePlaceId: 'G1', name: '見本焼肉 難波店Wagyu Samplero', displayName: '見本焼肉 難波店Wagyu Samplero, Namba, Osaka, Japan', lat: 34.667, lon: 135.502, category: 'restaurant' as const, isArea: false, isRoute: false, names: [] };
  const deps: any = { geocoder: { search: async (q: string) => (/^Namba$/.test(q) ? [area] : []) }, google: async () => [listing] };
  const r = await resolveReel([{ source: 'caption', text: '📍 Mihon Samplero, Namba (@samplero.osaka)' }], deps);
  assert.deepEqual(r.links.map((l) => [l.place.google_place_id, l.place.confidence]), [['G1', 'approximate']]);
  assert.equal(r.status, 'needs_review');
  assert.ok(r.reviewCandidates.some((c) => c.confirmsApproxPlaceId), 'the Review Queue offers a one-tap confirmation');
  // No shared identifying word: stays an open question, no pin.
  const no = await resolveReel([{ source: 'caption', text: '📍 Other Bistro, Namba' }], deps);
  assert.deepEqual(no.links, []);
});

test('country names in different spellings are the same country; short CJK names match and are extracted', () => {
  assert.ok(inCountry('1 Example St, Springfield, IL 62701, USA', 'United States'));
  assert.ok(inCountry('Example Tower, London, UK', 'United Kingdom'));
  assert.ok(inCountry('日本、〒100-0001 東京都千代田区', 'Japan'));
  assert.equal(inCountry('Museum of Sample, Austin, Texas', 'US'), false, '"us" inside a word is not the country');
  assert.equal(inCountry('Example Platz, Wien, Austria', 'Australia'), false);
  assert.ok(nameSimilarity('見本山', '見本山 Mount Example') >= 0.8);
  const names = (text: string) => extractClues([{ source: 'caption', text }]).clues.map((c) => c.text);
  assert.deepEqual(names('📍 京都'), ['京都']);
  // An Instagram handle after the name is not the area (it made the search fail, and the pin came out approximate).
  const c = extractClues([{ source: 'caption', text: '📍 Example Grill, Namba (@examplegrill.osaka)\n7 min from the station' }]).clues;
  assert.deepEqual(c.filter((x) => x.kind !== 'area').map((x) => [x.text, x.area]), [['Example Grill', 'Namba']]);
  assert.ok(!c.some((x) => x.text.includes('@')));
  assert.deepEqual(names('1. 見本寺\n2. 例示神社'), ['見本寺', '例示神社']);
});

// Seen live 2026-11-14 (made-up names here): "📍<name>, <mall> <city>" — Google listed the burger restaurant inside the
// mall as "<name> - <city>", but two streets with exactly the name 4 km away were preferred for their exact name, fell
// outside the mall, and the pin became an AI estimate. Later, "<name>, <city>" alone found only the street.
test('a listing inside the named mall beats same-named streets outside it; "Name - City" counts as the name', async () => {
  const { resolveReel } = await import('../src/resolve/resolver.ts');
  const mall = { ref: 'osm:way:1', name: 'Sample Mall - Haifa', displayName: 'Sample Mall - Haifa, Haifa, Israel', lat: 32.7896, lon: 34.965, category: 'mall' as const, isArea: false, isRoute: false, names: ['קניון דוגמה חיפה'], bbox: [32.7892, 32.7901, 34.9635, 34.9667] as [number, number, number, number] };
  const street = (id: number, lat: number) => ({ ref: `osm:way:${id}`, name: 'Burgeron', displayName: 'Burgeron, Downtown, Haifa, Israel', lat, lon: 35.0, category: 'other' as const, isArea: false, isRoute: false, names: ['Burgeron', 'בורגרון'] });
  const listing = { ref: 'gplace:G1', googlePlaceId: 'G1', name: 'בורגרון - חיפה', displayName: 'בורגרון - חיפה, בקניון דוגמה, Example St 4, Haifa, Israel', lat: 32.7895, lon: 34.9655, category: 'restaurant' as const, isArea: false, isRoute: false, names: ['בורגרון - חיפה'], types: ['hamburger_restaurant', 'restaurant'] };
  const deps: any = { geocoder: { search: async (q: string) => (q === 'קניון דוגמה חיפה' ? [mall] : q === 'בורגרון' ? [street(2, 32.8168), street(3, 32.8184)] : []) }, google: async () => [listing] };
  const r = await resolveReel([{ source: 'caption', text: 'וואו איזה המבורגר!!\n📍בורגרון, קניון דוגמה חיפה @burgeron.il' }], deps);
  assert.deepEqual(r.links.map((l) => [l.place.google_place_id, l.place.confidence]), [['G1', 'confirmed']]);
  assert.equal(r.status, 'resolved');

  // The later Google lookup for a pin that is still an estimate: the bare name finds the street; the kind of place or
  // the local-script name finds the restaurant.
  const { matchListing } = await import('../src/geo/googleMatch.ts');
  const gStreet = { ...listing, ref: 'gplace:S1', googlePlaceId: 'S1', name: 'Burgeron Street', displayName: 'Burgeron Street, Burgeron St, Haifa, Israel', category: 'other' as const, lat: 32.8168, lon: 35.0, types: ['route'] };
  const asked: string[] = [];
  const search = async (q: string) => { asked.push(q); return /restaurant|בורגרון/.test(q) ? [listing] : [gStreet]; };
  const pin = { name: 'Burgeron', category: 'restaurant' as const, lat: 32.7922, lon: 34.9896, confidence: 'approximate', source: 'OpenAI estimate from the picture (±1 km, unverified)', country: 'Israel', locality: 'Haifa' };
  const m = await matchListing({ ...pin, aliases: ['בורגרון'] }, search);
  assert.equal(m.status, 'matched'); assert.equal((m as any).cand.googlePlaceId, 'G1');
  assert.equal(asked[0], 'Burgeron, Haifa, Israel');
  // Without the local-script name, the kind of place alone ("Burgeron restaurant") is enough here too.
  asked.length = 0;
  const m2 = await matchListing({ ...pin, aliases: [] }, async (q) => { asked.push(q); return /restaurant/.test(q) ? [{ ...listing, name: 'Burgeron - Haifa', names: ['Burgeron - Haifa'] }] : [gStreet]; });
  assert.equal(m2.status, 'matched'); assert.ok(asked.includes('Burgeron restaurant, Haifa, Israel'));
});
