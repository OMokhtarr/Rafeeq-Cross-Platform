import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, test } from 'node:test';
import { publish, readGradle, readNotes } from './play-release.mjs';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const LIVE = { name: '15 (1.0)', versionCodes: ['15'], status: 'completed' };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** Stands in for Google: records every call, and answers like Play does. */
function fakePlay({ uploadedCode = 16, failOn } = {}) {
  const calls = [];
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    const path = String(url).replace(/^https:\/\/[^/]+/, '').replace('/androidpublisher/v3/applications/com.app', '');
    const call = `${method} ${path}`;
    calls.push({ call, body });
    if (failOn && call.includes(failOn)) return new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 403 });
    const answer = path === '/token' ? { access_token: 't' }
      : path === '/edits' ? { id: 'e1' }
      : path.endsWith('/tracks') ? { tracks: [{ track: 'alpha', releases: [LIVE] }, { track: 'production' }] }
      : path.includes('/bundles') ? { versionCode: uploadedCode }
      : {};
    return new Response(JSON.stringify(answer));
  };
  return calls;
}

const run = (over = {}) =>
  publish({
    key: { client_email: 'a@b', private_key: privateKey }, packageName: 'com.app', versionCode: '16', name: '16 (1.0)',
    releaseNotes: [{ language: 'en-US', text: 'Hi' }], bundle: Buffer.from('aab'), track: 'alpha', draft: false,
    confirm: async () => true, ...over,
  });
const names = (calls) => calls.map((c) => c.call);
const committed = (calls) => names(calls).some((c) => c.includes(':commit'));

const NOTES = '# Notes\r\n\r\n## 1.0 (versionCode 16) — today\r\n\r\n**Release name:** `16 (1.0)`\r\n\r\n```\r\n<en-US>\r\n• One\r\n• Two\r\n</en-US>\r\n<ar>\r\n• واحد\r\n</ar>\r\n```\r\n\r\n## 1.0 (versionCode 1) — old\r\n';

test('reads the version from build.gradle', () => {
  assert.deepEqual(readGradle('  applicationId "com.app"\n  versionCode 16\n'), { packageName: 'com.app', versionCode: '16' });
});

test('reads the notes of the right build', () => {
  assert.deepEqual(readNotes(NOTES, '16'), {
    name: '16 (1.0)',
    releaseNotes: [{ language: 'en-US', text: '• One\n• Two' }, { language: 'ar', text: '• واحد' }],
  });
  assert.throws(() => readNotes(NOTES, '17'), /no section for versionCode 17/);
  assert.throws(() => readNotes(NOTES, '1'), /no release name/);
});

test("refuses notes over Play's limit", () => {
  assert.throws(() => readNotes(NOTES.replace('• One', 'x'.repeat(600)), '16'), /en-US notes are \d+ characters/);
});

test('uploads, sets the track, then commits', async () => {
  const calls = fakePlay();
  assert.equal(await run(), true);
  assert.deepEqual(names(calls), [
    'POST /token', 'POST /edits', 'GET /edits/e1/tracks', 'POST /upload/edits/e1/bundles?uploadType=media',
    'PUT /edits/e1/tracks/alpha', 'POST /edits/e1:validate', 'POST /edits/e1:commit',
  ]);
  assert.deepEqual(JSON.parse(calls[4].body), {
    track: 'alpha',
    releases: [{ name: '16 (1.0)', versionCodes: ['16'], status: 'completed', releaseNotes: [{ language: 'en-US', text: 'Hi' }] }],
  });
});

test('a draft keeps the live release', async () => {
  const calls = fakePlay();
  await run({ draft: true });
  assert.deepEqual(JSON.parse(calls[4].body).releases.map((r) => [r.versionCodes[0], r.status]), [['15', 'completed'], ['16', 'draft']]);
});

test('uploads nothing when the answer is no', async () => {
  const calls = fakePlay();
  assert.equal(await run({ confirm: async () => false }), false);
  assert.ok(!names(calls).some((c) => c.includes('/upload')));
  assert.equal(names(calls).at(-1), 'DELETE /edits/e1');
});

for (const [what, play, over, error] of [
  ['the bundle is another build', { uploadedCode: 15 }, {}, /bundle is build 15, not 16/],
  ['the track does not exist', {}, { track: 'beta' }, /This app has: alpha, production/],
  ['Google refuses', { failOn: ':validate' }, {}, /403\): nope/],
]) {
  test(`publishes nothing when ${what}`, async () => {
    const calls = fakePlay(play);
    await assert.rejects(run(over), error);
    assert.ok(!committed(calls));
    assert.equal(names(calls).at(-1), 'DELETE /edits/e1');
  });
}

test('a failed commit says to check Play Console', async () => {
  fakePlay({ failOn: ':commit' });
  await assert.rejects(run(), /check Play Console/);
});
