import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weakPassphrase } from '../src/core/vault.ts';
import { membersDigest } from '../src/core/identity.ts';

test('obvious passphrases are refused, long phrases are not', () => {
  for (const weak of ['aaaaaaaaaaaa', '123456789012', 'abcdefghijkl', 'qwertyuiop12', 'senha1senha1', 'abcabcabcabc', '210987654321', 'xyz zyx xyz zyx']) {
    assert.equal(weakPassphrase(weak), true, weak);
  }
  for (const ok of ['cavalo bateria grampo correto', 'luz verde no fim da rua 42', 'Minha tia gosta de jazz']) {
    assert.equal(weakPassphrase(ok), false, ok);
  }
});

test('member list digest ignores order and repeats, changes with the members', async () => {
  const a = 'a'.repeat(52);
  const b = 'b'.repeat(52);
  const c = 'c'.repeat(52);
  assert.equal(await membersDigest([a, b, c]), await membersDigest([c, a, b, a]));
  assert.notEqual(await membersDigest([a, b]), await membersDigest([a, b, c]));
});
