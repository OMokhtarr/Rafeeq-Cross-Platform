/**
 * Creates the Google Play release for the bundle that was just built, with its name and notes from RELEASE-NOTES.md.
 *
 *   npm run play:release                    closed testing; shows the release and asks before publishing
 *   npm run play:release -- --check         only checks the version, bundle and notes; sends nothing
 *   npm run play:release -- --draft         leaves the release as a draft to finish in Play Console
 *   npm run play:release -- --track NAME    another track (the default, alpha, is Play's first closed testing track)
 *
 * It needs a service account key in android/play-service-account.json: see "Releasing from the command line" in
 * PLAY-CONSOLE-PREP.md.
 */
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE = 'android/app/build/outputs/bundle/release/app-release.aab';
const KEY = 'android/play-service-account.json';
const API = 'https://androidpublisher.googleapis.com';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

// Play's own limits.
const MAX_NAME = 50;
const MAX_NOTES = 500;

/** The app id and version in android/app/build.gradle. */
export function readGradle(text) {
  const packageName = text.match(/^\s*applicationId\s+"([^"]+)"/m)?.[1];
  const versionCode = text.match(/^\s*versionCode\s+(\d+)/m)?.[1];
  if (!packageName || !versionCode) throw new Error('No applicationId or versionCode found in android/app/build.gradle.');
  return { packageName, versionCode };
}

/** The release name and each language's notes for one build, from RELEASE-NOTES.md. */
export function readNotes(markdown, versionCode) {
  const section = markdown
    .replace(/\r\n/g, '\n')
    .split(/^(?=## )/m)
    .find((s) => s.split('\n')[0].includes(`(versionCode ${versionCode})`));
  if (!section) throw new Error(`RELEASE-NOTES.md has no section for versionCode ${versionCode}.`);

  const name = section.match(/^\*\*Release name:\*\* `([^`]+)`/m)?.[1];
  if (!name) throw new Error(`The versionCode ${versionCode} notes have no release name.`);
  if (name.length > MAX_NAME) throw new Error(`The release name is ${name.length} characters; Play allows ${MAX_NAME}.`);

  const releaseNotes = [...section.matchAll(/^<([\w-]+)>\n([\s\S]*?)\n<\/\1>$/gm)].map(([, language, text]) => ({ language, text }));
  if (!releaseNotes.length) throw new Error(`The versionCode ${versionCode} section has no notes, like <en-US>…</en-US>.`);
  for (const { language, text } of releaseNotes) {
    if (text.length > MAX_NOTES) throw new Error(`The ${language} notes are ${text.length} characters; Play allows ${MAX_NOTES}.`);
  }
  return { name, releaseNotes };
}

async function send(url, options) {
  const res = await fetch(url, options);
  const text = await res.text();
  let body = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    // Not JSON (a proxy's error page, say): the status below says enough.
  }
  if (!res.ok) throw new Error(`Google refused (${res.status}): ${body.error?.message ?? body.error_description ?? res.statusText}`);
  return body;
}

/** Trades the service account's key for an access token that lasts an hour. */
async function accessToken(key) {
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: key.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: TOKEN_URL, iat: now, exp: now + 3600 };
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` });
  return (await send(TOKEN_URL, { method: 'POST', body })).access_token;
}

/**
 * Makes the release on one track. Everything happens in a Play "edit", which changes nothing until it's committed; if
 * any step fails, or [confirm] says no, the edit is thrown away. [confirm] gets the track's current releases.
 * Returns whether the release was made.
 */
export async function publish({ key, packageName, versionCode, name, releaseNotes, bundle, track, draft, confirm }) {
  const headers = { Authorization: `Bearer ${await accessToken(key)}` };
  const app = `/androidpublisher/v3/applications/${packageName}/edits`;
  const json = (body) => ({ headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const { id } = await send(`${API}${app}`, { method: 'POST', ...json({}) });
  const edit = `${API}${app}/${id}`;
  let committing = false;
  try {
    const { tracks = [] } = await send(`${edit}/tracks`, { headers });
    const current = tracks.find((t) => t.track === track);
    if (!current) throw new Error(`There is no "${track}" track. This app has: ${tracks.map((t) => t.track).join(', ')}.`);
    if (!(await confirm(current.releases ?? []))) {
      await send(edit, { method: 'DELETE', headers });
      return false;
    }

    const uploaded = await send(`${API}/upload${app}/${id}/bundles?uploadType=media`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/octet-stream' },
      body: bundle,
    });
    if (String(uploaded.versionCode) !== versionCode) {
      throw new Error(`The bundle is build ${uploaded.versionCode}, not ${versionCode}. Build it again: npm run android:build.`);
    }

    const release = { name, versionCodes: [versionCode], status: draft ? 'draft' : 'completed', releaseNotes };
    // The list sent replaces the track's: a draft goes beside the live release, a full release takes its place.
    const kept = draft ? (current.releases ?? []).filter((r) => r.status !== 'draft') : [];
    await send(`${edit}/tracks/${encodeURIComponent(track)}`, { method: 'PUT', ...json({ track, releases: [...kept, release] }) });
    await send(`${edit}:validate`, { method: 'POST', headers });
    committing = true;
    await send(`${edit}:commit`, { method: 'POST', headers });
    return true;
  } catch (e) {
    if (committing) throw new Error(`${e.message}\nThis was the last step, so check Play Console to see whether the release is there.`);
    await send(edit, { method: 'DELETE', headers }).catch(() => {}); // An abandoned edit expires by itself.
    throw e;
  }
}

/** When the app's code last changed in git, in ms; 0 when git can't say. */
function lastChange() {
  try {
    const paths = ['src', 'public', 'package-lock.json', 'capacitor.config.ts', 'android/app/src', 'android/app/build.gradle'];
    return Number(execFileSync('git', ['log', '-1', '--format=%ct', '--', ...paths], { cwd: ROOT, encoding: 'utf8' })) * 1000;
  } catch {
    return 0;
  }
}

async function main() {
  const { values: args } = parseArgs({
    options: { check: { type: 'boolean' }, draft: { type: 'boolean' }, track: { type: 'string', default: 'alpha' } },
  });
  const read = (path) => readFileSync(join(ROOT, path), 'utf8');

  const { packageName, versionCode } = readGradle(read('android/app/build.gradle'));
  const { name, releaseNotes } = readNotes(read('RELEASE-NOTES.md'), versionCode);
  if (!existsSync(join(ROOT, BUNDLE))) throw new Error('There is no release bundle yet. Build it: npm run android:build.');
  const built = statSync(join(ROOT, BUNDLE)).mtime;

  console.log(`\n${name}  (${packageName}, versionCode ${versionCode})`);
  console.log(`Track:  ${args.track}${args.draft ? ', as a draft' : ''}`);
  console.log(`Bundle: built ${built.toLocaleString()}`);
  if (built.getTime() < lastChange()) console.log('        WARNING: the app has commits newer than this bundle. Build again to include them.');
  for (const { language, text } of releaseNotes) console.log(`\n${language} (${text.length}/${MAX_NOTES})\n${text}`);
  console.log();

  if (args.check) return console.log('Checked. Nothing was sent to Google Play.');
  if (!existsSync(join(ROOT, KEY))) {
    throw new Error(`There is no ${KEY}. Set it up once: "Releasing from the command line" in PLAY-CONSOLE-PREP.md.`);
  }

  const confirm = async (releases) => {
    const now = releases.map((r) => `${r.name ?? r.versionCodes?.join(', ')} (${r.status})`).join(', ');
    console.log(`On ${args.track} now: ${now || 'nothing'}`);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(args.draft ? 'Create this draft? (y/N) ' : 'Publish this? It cannot be undone. (y/N) ');
    rl.close();
    const yes = /^y(es)?$/i.test(answer.trim());
    if (yes) console.log('Uploading…');
    return yes;
  };
  const made = await publish({
    key: JSON.parse(read(KEY)),
    packageName,
    versionCode,
    name,
    releaseNotes,
    bundle: readFileSync(join(ROOT, BUNDLE)),
    track: args.track,
    draft: args.draft,
    confirm,
  });
  if (!made) console.log('Stopped. Nothing was published.');
  else if (args.draft) console.log(`Done: ${name} is a draft on ${args.track}. Finish it in Play Console.`);
  else console.log(`Done: ${name} was sent to ${args.track}. Google may review it before testers get it.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`\n${e.message}`);
    process.exitCode = 1;
  });
}
