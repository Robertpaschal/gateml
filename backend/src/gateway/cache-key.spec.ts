import { buildResponseCacheKey } from './cache-key';

const req = { model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'hi' }] };

describe('buildResponseCacheKey', () => {
  it('gives different keys to different customers for the same request', () => {
    const a = buildResponseCacheKey(req, 'user_a');
    const b = buildResponseCacheKey(req, 'user_b');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a).not.toBe(b);
  });

  it('gives the same customer the same key for the same request', () => {
    expect(buildResponseCacheKey(req, 'user_a')).toBe(buildResponseCacheKey({ ...req }, 'user_a'));
  });

  it('uses the v2 namespace so entries written before per-customer keys are never read', () => {
    expect(buildResponseCacheKey(req, 'user_a')).toMatch(/^gateml:resp:v2:user_a:[0-9a-f]{64}$/);
  });

  it('changes when anything that shapes the answer changes', () => {
    const base = buildResponseCacheKey(req, 'u');
    expect(buildResponseCacheKey({ ...req, model: 'gpt-4o' }, 'u')).not.toBe(base);
    expect(buildResponseCacheKey({ ...req, max_tokens: 10 }, 'u')).not.toBe(base);
    expect(buildResponseCacheKey({ ...req, messages: [{ role: 'user', content: 'hello' }] }, 'u')).not.toBe(base);
  });

  it('does not cache streaming or non-zero temperature requests', () => {
    expect(buildResponseCacheKey({ ...req, stream: true }, 'u')).toBeNull();
    expect(buildResponseCacheKey({ ...req, temperature: 0.7 }, 'u')).toBeNull();
    expect(buildResponseCacheKey({ ...req, temperature: 0 }, 'u')).not.toBeNull();
  });
});
