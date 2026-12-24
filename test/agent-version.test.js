import assert from 'node:assert/strict';
import test from 'node:test';
import { isAgentVersionCurrentOrNewer } from '../src/frontend/utils/agentVersion.js';

test('Agent 版本高于后台参考版本时显示为当前版本', () => {
  assert.equal(isAgentVersionCurrentOrNewer('1.3.8', 'v1.2.0'), true);
  assert.equal(isAgentVersionCurrentOrNewer('v1.2.0', '1.2.0'), true);
  assert.equal(isAgentVersionCurrentOrNewer('1.1.9', '1.2.0'), false);
});

test('无法解析的版本只在字符串完全一致时通过', () => {
  assert.equal(isAgentVersionCurrentOrNewer('dev', 'dev'), true);
  assert.equal(isAgentVersionCurrentOrNewer('dev', '1.2.0'), false);
});
