import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { DECISION, GEMINI_DEFAULT_MODEL, CONSULTATION_PREFIX, geminiArgs, askGemini, discoverAgy, ROUTES, FALLBACK, LUNA_ROUTER, parseArgs, selectRoute, routingPrompt, triage, chooseMode, jevQuestions, KINDS } from '../scripts/router.mjs';

// Fake Codex run: writes `reply` to the -o file the router passes.
const fakeRun = (reply, status = 0) => (_cmd, args) => {
  writeFileSync(args[args.indexOf('-o') + 1], reply);
  return { status };
};
// Fake Jev response with the given features.
const fakeJev = ({ kind, difficulty, stakes, done = 0, decision = 0, kc = 0.9, dc = 0.9 }, status = 200) => async (url, init) => {
  assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
  assert.match(init.headers.Authorization, /^Bearer /);
  return { ok: status === 200, status, json: async () => ({ answers: {
    kind: { choice: kind, confidence: kc }, difficulty: { score: difficulty, confidence: dc }, stakes: { score: stakes }, clear_done: { noul: done }, decision: { noul: decision } } }) };
};
const noLuna = () => { throw new Error('Luna must not be called'); };
const T = (kind, difficulty, stakes, extra = {}) => { const { reasons, mode, adviser, ...r } = triage({ kind, difficulty, stakes, ...extra }); return r; };

test('routing table is a strict cost-efficiency frontier', () => {
  for (let i = 1; i < ROUTES.length; i++) {
    assert.ok(ROUTES[i].cost > ROUTES[i - 1].cost, 'ROUTES must be ordered by cost');
    assert.ok(ROUTES[i].score > ROUTES[i - 1].score, `${ROUTES[i].model}/${ROUTES[i].effort} is dominated`);
  }
});

test('difficulty picks the start; Luna only for checkable work', () => {
  assert.deepEqual(T('mechanical', 0.4, 0.3), { model: 'gpt-6-luna', effort: 'low' });
  assert.deepEqual(T('language', 1.4, 0.5), { model: 'gpt-6-luna', effort: 'medium' });
  assert.deepEqual(T('language', 3, 0.5), { model: 'gpt-6.1-sol', effort: 'high' });
  assert.deepEqual(T('knowledge', 0.5, 0.5), { model: 'gpt-6.1-sol', effort: 'low' }); // Luna hallucinates
  assert.deepEqual(T('coding', 2, 1), { model: 'gpt-6.1-sol', effort: 'medium' });
  assert.deepEqual(T('reasoning', 3.8, 0.8), { model: 'gpt-6.1-sol', effort: 'xhigh' });
});

test('stakes set a floor, like emergency triage', () => {
  assert.deepEqual(T('mechanical', 0.2, 2), { model: 'gpt-6.1-sol', effort: 'high' });     // e.g. ~/.ssh cleanup
  assert.deepEqual(T('coding', 3.8, 2), { model: 'gpt-6.1-sol', effort: 'xhigh' });       // floor never lowers
  assert.deepEqual(T('coding', 1, 2.9), { model: 'gpt-6.1-sol', effort: 'max' });
  assert.deepEqual(T('security', 1, 2.9), { model: 'gpt-6-astra', effort: 'max' });       // account compromise
  assert.match(triage({ kind: 'security', difficulty: 1, stakes: 2.9 }).reasons.join(), /stakes 2\.9/);
});

test('an unsure classifier gets the default, but the stakes floor still applies', () => {
  assert.deepEqual(T('mechanical', 0.2, 0.2, { kindConfidence: 0.3 }), FALLBACK);
  assert.deepEqual(T('security', 1, 2.9, { kindConfidence: 0.3 }), { model: 'gpt-6-astra', effort: 'max' });
});

test('Jev routing: one HTTP call, no Codex quota', async () => {
  const r = await selectRoute(parseArgs(['task']), null,
    { env: { TYPESAFE_API_KEY: 'k' }, fetchFn: fakeJev({ kind: 'security', difficulty: 2, stakes: 2.9 }), run: noLuna });
  assert.equal(r.source, 'jev');
  assert.deepEqual([r.model, r.effort], ['gpt-6-astra', 'max']);
});

test('Jev failure visibly falls back to Luna', async () => {
  const r = await selectRoute(parseArgs(['task']), ['codex'],
    { env: { TYPESAFE_API_KEY: 'k' }, fetchFn: fakeJev({}, 401), run: fakeRun('{"kind":"coding","difficulty":2,"stakes":1}') });
  assert.equal(r.source, 'luna');
  assert.match(r.warning, /HTTP 401/);
  assert.deepEqual([r.model, r.effort], ['gpt-6.1-sol', 'medium']);
});

test('without a key, Luna classifies at the cheapest pair', async () => {
  let args;
  const run = (c, a) => { args = a; return fakeRun('{"kind":"mechanical","difficulty":0,"stakes":0}')(c, a); };
  const r = await selectRoute(parseArgs(['task']), ['codex'], { env: {}, run });
  assert.equal(r.source, 'luna');
  assert.equal(args[args.indexOf('-m') + 1], LUNA_ROUTER.model);
  assert.deepEqual([r.model, r.effort], ['gpt-6-luna', 'low']);
});

test('malformed classifier output falls back; routing failure throws', async () => {
  const bad = await selectRoute(parseArgs(['task']), ['codex'], { env: {}, run: fakeRun('nonsense') });
  assert.equal(bad.source, 'fallback');
  await assert.rejects(selectRoute(parseArgs(['task']), ['codex'], { env: {}, run: fakeRun('', 1) }), /Routing failed/);
});

test('explicit choice is respected, with a warning when off the frontier', async () => {
  const on = await selectRoute(parseArgs(['--model', 'gpt-6.1-sol', '--effort', 'max', 'x']), null);
  assert.equal(on.source, 'explicit');
  assert.equal(on.warning, undefined);
  const off = await selectRoute(parseArgs(['--model', 'gpt-6-astra', '--effort', 'high', 'x']), null);
  assert.match(off.warning, /off the cost-efficiency frontier/);
});

test('Luna prompt and Jev questions share the same features', () => {
  const p = routingPrompt('task');
  for (const k of Object.keys(KINDS)) assert.match(p, new RegExp(`- ${k}:`));
  assert.deepEqual(Object.keys(jevQuestions()), ['kind', 'difficulty', 'stakes', 'clear_done', 'decision']);
  assert.throws(() => parseArgs(['--router', 'gpt', 'x']), /jev or luna/);
});

test('SKILL.md table matches ROUTES', () => {
  const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8');
  for (const r of ROUTES) assert.ok(skill.includes(`${r.model} / ${r.effort}`), `${r.model} / ${r.effort} missing in SKILL.md`);
});

test('mode: plan for vague hard work, goal only with a checkable finish line, never in an emergency', () => {
  assert.equal(chooseMode({ difficulty: 0.5, stakes: 0.2, clearDone: 0.9 }), 'normal');          // small task
  assert.equal(chooseMode({ difficulty: 3, stakes: 1, clearDone: 0.1 }), 'plan');                // "design the architecture"
  assert.equal(chooseMode({ difficulty: 2.5, stakes: 1, clearDone: 0.88 }), 'goal');             // "...until pytest passes"
  assert.equal(chooseMode({ difficulty: 2.5, stakes: 2, clearDone: 0.88 }), 'plan-then-goal');   // high stakes: review the plan
  assert.equal(chooseMode({ difficulty: 3, stakes: 2.9, clearDone: 0.9 }), 'normal');            // emergency: stay hands-on
});

test('Jev clear_done reaches the mode', async () => {
  const r = await selectRoute(parseArgs(['task']), null,
    { env: { TYPESAFE_API_KEY: 'k' }, fetchFn: fakeJev({ kind: 'coding', difficulty: 2.6, stakes: 1, done: 0.9 }), run: noLuna });
  assert.equal(r.mode, 'goal');
});


test('decision never changes GPT model, effort or mode across the routing grid', () => {
  for (const kind of Object.keys(KINDS)) for (const difficulty of [0.4, 1.4, 2.2, 3, 3.8]) {
    for (const stakes of [0.3, 1.7, 2.9]) for (const clearDone of [0, 0.9]) {
      const pick = decision => {
        const { model, effort, mode } = triage({ kind, difficulty, stakes, clearDone, decision });
        return { model, effort, mode };
      };
      assert.deepEqual(pick(0.95), pick(0));
    }
  }
});

test('Gemini advises on complex decisions except small tasks and emergencies', () => {
  const advise = extra => triage({ kind: 'security', decision: 0.9, difficulty: 3, stakes: 1, ...extra });
  assert.equal(DECISION, 0.7);
  assert.equal(advise({}).adviser, 'gemini');
  assert.match(advise({}).reasons.join(), /complex decision → Gemini independent plan/);
  assert.equal(advise({ decision: DECISION, difficulty: 2 }).adviser, 'gemini');
  for (const extra of [{ difficulty: 1 }, { stakes: 2.9 }, { stakes: 2.5 }, { decision: 0.3 }, { decision: undefined }]) {
    assert.equal(advise(extra).adviser, null);
  }
});

test('Jev noul and Luna boolean decision reach the adviser recommendation', async () => {
  const jev = await selectRoute(parseArgs(['task']), null, { env: { TYPESAFE_API_KEY: 'k' },
    fetchFn: fakeJev({ kind: 'coding', difficulty: 3, stakes: 1, decision: 0.9 }), run: noLuna });
  assert.equal(jev.adviser, 'gemini');
  const luna = await selectRoute(parseArgs(['task']), ['codex'], { env: {}, run: (cmd, args) => {
    const schema = JSON.parse(readFileSync(args[args.indexOf('--output-schema') + 1], 'utf8'));
    assert.ok(schema.required.includes('decision'));
    assert.deepEqual(schema.properties.decision, { type: 'boolean' });
    return fakeRun(JSON.stringify({ kind: 'coding', difficulty: 3, stakes: 1, decision: true }))(cmd, args);
  } });
  assert.equal(luna.adviser, 'gemini');
  assert.equal(luna.features.decision, 1);
});

test('Gemini args enforce read-only consultation and plan mode', () => {
  assert.equal(CONSULTATION_PREFIX, 'This is a read-only consultation, not an implementation task. Do NOT create an implementation plan or any artifact, do not modify any files, and do not ask for approval. Answer directly and completely in your reply.\n\n');
  assert.equal(GEMINI_DEFAULT_MODEL, 'gemini-4-neon-high');
  const args = geminiArgs('task', GEMINI_DEFAULT_MODEL);
  assert.deepEqual(args, ['-p', CONSULTATION_PREFIX + 'task', '--output-format', 'json', '--mode', 'plan', '--model', GEMINI_DEFAULT_MODEL, '--print-timeout', '10m']);
  assert.ok(!args.includes('--disable-slash-commands'));
});

test('askGemini parses prefixed JSON and scrubs credentials without mutating the environment', () => {
  const env = { TYPESAFE_API_KEY: 'jev', OPENAI_API_KEY: 'openai', SOME_TOKEN: 'token', PASSWORD: 'pw',
    PASSWD: 'pw', CREDENTIAL: 'cred', secret: 'secret', GEMINI_API_KEY: 'gemini', GOOGLE_TOKEN: 'google', PATH: 'bin' };
  const result = askGemini('task', { agy: 'agy', cwd: 'work', env, run: (cmd, args, options) => {
    assert.equal(cmd, 'agy');
    assert.deepEqual(args, geminiArgs('task', GEMINI_DEFAULT_MODEL));
    assert.deepEqual(options, { cwd: 'work', env: { GEMINI_API_KEY: 'gemini', GOOGLE_TOKEN: 'google', PATH: 'bin' },
      input: '', encoding: 'utf8', timeout: 12 * 60 * 1000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, shell: false });
    return { status: 0, stdout: 'Starting consultation\n' + JSON.stringify({ status: 'SUCCESS', response: 'Independent advice',
      conversation_id: 'session-1', usage: { total: 42 }, denied_actions: ['write'] }) };
  } });
  assert.deepEqual(result, { model: GEMINI_DEFAULT_MODEL, response: 'Independent advice', status: 'SUCCESS',
    conversationId: 'session-1', usage: { total: 42 }, deniedActions: ['write'] });
  assert.equal(env.TYPESAFE_API_KEY, 'jev');
  const defaults = askGemini('task', { agy: 'agy', run: () => ({ status: 0,
    stdout: '{"status":"SUCCESS","response":"advice","denied_actions":{}}' }) });
  assert.equal(defaults.conversationId, null);
  assert.deepEqual(defaults.usage, {});
  assert.deepEqual(defaults.deniedActions, []);
});

test('askGemini rejects failures, invalid models and oversized tasks', () => {
  for (const [r, expected] of [
    [{ status: 1, stdout: '{"status":"SUCCESS","response":"advice"}' }, /exit 1.*SUCCESS/],
    [{ status: 0, stdout: '{"status":"ERROR","error":"denied"}' }, /exit 0.*ERROR.*denied/],
    [{ status: 0, stdout: '{"status":"SUCCESS","response":"  "}' }, /failed/],
    [{ status: 1, stderr: 'authentication required' }, /run agy once in a terminal to sign in/],
    [{ status: 1, stdout: 'not signed in' }, /sign in/],
    [{ status: null, error: { code: 'ETIMEDOUT' } }, /timed out/],
    [{ status: 0, stdout: 'invalid JSON' }, /failed/],
  ]) assert.throws(() => askGemini('private task', { agy: 'agy', run: () => r }), expected);
  assert.throws(() => askGemini('private task', { agy: 'agy', run: () => ({ status: 1,
    stdout: '{"status":"ERROR","error":"private task"}' }) }), e => !e.message.includes('private task'));
  const noRun = () => assert.fail('must validate before spawning');
  assert.throws(() => askGemini('task', { model: 'gpt-6-luna', run: noRun }), /Unsupported Gemini model/);
  assert.throws(() => askGemini('x'.repeat(28001 - CONSULTATION_PREFIX.length), { run: noRun }), /28000/);
});

test('discoverAgy honors override, Windows install, PATH, and Unix fallback', () => {
  assert.equal(discoverAgy({ AGY_BIN: './custom-agy' }, 'win32', () => false), resolve('./custom-agy'));
  const local = join('local', 'agy', 'bin', 'agy.exe');
  assert.equal(discoverAgy({ LOCALAPPDATA: 'local', PATH: 'one;two' }, 'win32', p => p === local), local);
  const pathExe = join('two', 'agy.exe');
  assert.equal(discoverAgy({ PATH: 'one;two' }, 'win32', p => p === pathExe), pathExe);
  assert.equal(discoverAgy({ PATH: 'one:two' }, 'linux', p => p === join('two', 'agy')), join('two', 'agy'));
  const fallback = join(homedir(), '.local', 'bin', 'agy');
  assert.equal(discoverAgy({}, 'linux', p => p === fallback), fallback);
  assert.throws(() => discoverAgy({}, 'win32', () => false), /Antigravity CLI \(agy\) not found/);
});

test('Gemini CLI flags enforce exclusivity and permit JSON consultation', () => {
  for (const args of [['--route'], ['--model', 'gpt-6-luna'], ['--effort', 'high'], ['--doctor'], ['--models']]) {
    assert.throws(() => parseArgs(['--gemini', ...args, 'task']), /--gemini is incompatible with/);
  }
  assert.throws(() => parseArgs(['--gemini-model', 'gemini-4-neon-high', 'task']), /--gemini-model requires --gemini/);
  assert.throws(() => parseArgs(['--json', 'task']), /--json requires --route or --gemini/);
  const o = parseArgs(['--gemini', '--json', '--gemini-model', 'gemini-4-neon-xhigh', 'task']);
  assert.equal(o.gemini, true);
  assert.equal(o.json, true);
  assert.equal(o.task, 'task');
  assert.equal(o['gemini-model'], 'gemini-4-neon-xhigh');
});
