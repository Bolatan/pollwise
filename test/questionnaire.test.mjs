import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQuestionnaire, questionnaireInput, manualQuestionnaire } from '../lib/questionnaire.js';

const objective = 'Measure customer satisfaction with mobile banking in Nigeria.';
const goodResponse = () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '1. How satisfied are you?' }, finish_reason: 'stop' }] }) });
const forbiddenFetch = async () => assert.fail('An external AI provider must not be called');

test('validates objective and mode before provider selection', async () => {
  for (const body of [null, {}, { objective: {} }, { objective: '  ' }, { objective: 'a'.repeat(2001) }, { objective, mode: 'openai' }]) {
    assert.throws(() => questionnaireInput(body));
  }
  assert.deepEqual(questionnaireInput({ objective: '  ' + objective + ' ' }), { objective, mode: 'ai' });
  await assert.rejects(generateQuestionnaire({ objective: '' }, { env: {}, fetcher: forbiddenFetch }));
});

test('Groq defaults to GPT-OSS-20B with a bounded request and existing draft contract', async () => {
  let calls = 0;
  const result = await generateQuestionnaire({ objective }, {
    env: { GROQ_API_KEY: 'groq-test', OPENAI_API_KEY: 'not-selected' },
    fetcher: async (url, request) => {
      calls++;
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
      assert.equal(request.headers.Authorization, 'Bearer groq-test');
      assert.equal(request.method, 'POST');
      assert.ok(request.signal instanceof AbortSignal);
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'openai/gpt-oss-20b');
      assert.equal(body.reasoning_effort, 'low');
      assert.equal(body.max_completion_tokens, 2048);
      assert.equal(body.messages[1].content, objective);
      return goodResponse();
    }
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { draft: '1. How satisfied are you?', source: 'groq', model: 'openai/gpt-oss-20b', fallback: false });
});

test('configured Groq alternative model is used without GPT-OSS-specific reasoning settings', async () => {
  const result = await generateQuestionnaire({ objective }, {
    env: { AI_PROVIDER: 'GROQ', GROQ_API_KEY: 'test', GROQ_MODEL: 'custom-model' },
    fetcher: async (_, request) => {
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'custom-model');
      assert.equal(body.reasoning_effort, undefined);
      return goodResponse();
    }
  });
  assert.equal(result.model, 'custom-model');
});

test('OpenAI is available only via an explicit server configuration', async () => {
  const env = { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'openai-test', OPENAI_MODEL: 'gpt-4o-mini', GROQ_API_KEY: 'not-selected' };
  const result = await generateQuestionnaire({ objective }, {
    env, fetcher: async (url, request) => {
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      assert.equal(request.headers.Authorization, 'Bearer openai-test');
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'gpt-4o-mini');
      assert.equal(body.max_tokens, 800);
      assert.equal(body.reasoning_effort, undefined);
      return goodResponse();
    }
  });
  assert.equal(result.source, 'openai');
  let calls = 0;
  const noGroq = await generateQuestionnaire({ objective }, { env: { OPENAI_API_KEY: 'not-selected' }, fetcher: async () => { calls++; return goodResponse(); } });
  assert.equal(noGroq.source, 'manual');
  assert.equal(noGroq.reason, 'not_configured');
  assert.equal(calls, 0);
});

test('manual choice and server manual mode need no provider call', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return goodResponse(); };
  const manual = await generateQuestionnaire({ objective, mode: 'manual' }, { env: { GROQ_API_KEY: 'test' }, fetcher });
  assert.deepEqual(manual, { draft: manualQuestionnaire(objective), source: 'manual', fallback: false, reason: 'requested' });
  assert.match(manual.draft, /consent/i);
  assert.ok(manual.draft.includes(objective));
  const manualOnly = await generateQuestionnaire({ objective }, { env: { AI_PROVIDER: 'manual', GROQ_API_KEY: 'test' }, fetcher });
  assert.equal(manualOnly.source, 'manual');
  assert.equal(manualOnly.reason, 'manual_configured');
  assert.equal(calls, 0);
});

test('invalid configuration and user-supplied provider overrides never trigger external calls', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return goodResponse(); };
  const bad = await generateQuestionnaire({ objective }, { env: { AI_PROVIDER: 'constructor' }, fetcher });
  assert.equal(bad.reason, 'invalid_provider');
  const missing = await generateQuestionnaire({ objective, provider: 'openai', apiKey: 'user-input' }, { env: {}, fetcher });
  assert.equal(missing.reason, 'not_configured');
  assert.equal(calls, 0);
});

test('rate limits, provider errors, timeout/network failures and incomplete responses fall back without leaking provider errors or calling OpenAI', async () => {
  const cases = [
    [async () => ({ ok: false, status: 429 }), 'rate_limit'],
    [async () => ({ ok: false, status: 401 }), 'provider_unavailable'],
    [async () => ({ ok: false, status: 503 }), 'provider_unavailable'],
    [async () => { throw new Error('sensitive upstream response'); }, 'provider_unavailable'],
    [async () => { throw new DOMException('timed out', 'TimeoutError'); }, 'provider_unavailable'],
    [async () => ({ ok: true, json: async () => { throw new Error('bad JSON'); } }), 'provider_unavailable'],
    [async () => ({ ok: true, json: async () => ({ choices: [] }) }), 'incomplete_response'],
    [async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '   ' } }] }) }), 'incomplete_response'],
    [async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'partial' }, finish_reason: 'length' }] }) }), 'incomplete_response']
  ];
  for (const [respond, reason] of cases) {
    let calls = 0;
    const result = await generateQuestionnaire({ objective }, {
      env: { GROQ_API_KEY: 'secret-groq', OPENAI_API_KEY: 'secret-openai' },
      fetcher: async (url) => {
        calls++;
        assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
        return respond();
      }
    });
    assert.equal(calls, 1);
    assert.equal(result.reason, reason);
    assert.equal(result.source, 'manual');
    assert.equal(result.fallback, true);
    assert.equal(result.draft, manualQuestionnaire(objective));
    assert.doesNotMatch(JSON.stringify(result), /secret-groq|secret-openai|sensitive upstream response/);
  }
});
