import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLinuxGoInstallCommand } from '../src/frontend/utils/installCommand.js';

test('新增服务器和详情页共用 CFSM Go Agent Linux 安装命令', () => {
  const command = buildLinuxGoInstallCommand({
    serverId: 'c1f71b0b-5498-44b0-9af7-3cd8d12ae7c7',
    secret: 'xMJ6ssVK5xG|j',
    workerUrl: 'https://tz.lq.wiki/update',
    autoUpdate: true
  });

  assert.equal(
    command,
    "curl -fsSL 'https://raw.githubusercontent.com/ningzhi-q/cfsm-agent/main/install.sh' | sh -s -- install -id='c1f71b0b-5498-44b0-9af7-3cd8d12ae7c7' -secret='xMJ6ssVK5xG|j' -url='https://tz.lq.wiki/update' -auto_update=1"
  );
  assert.doesNotMatch(command, /tz\.lq\.wiki\/install\.sh/);
  assert.match(command, /cfsm-agent\/main\/install\.sh/);
  assert.match(command, /-auto_update=1/);
});

test('共享安装命令生成器保留代理、版本、UA 和 Shell 转义', () => {
  const command = buildLinuxGoInstallCommand({
    serverId: 'node-1',
    secret: "secret'with|chars",
    workerUrl: 'https://example.com/update',
    autoUpdate: false,
    userAgent: 'custom agent',
    proxy: 'https://proxy.example/',
    version: 'v1.2.3'
  });

  assert.match(command, /https:\/\/proxy\.example\/https:\/\/raw\.githubusercontent\.com\/ningzhi-q\/cfsm-agent\/main\/install\.sh/);
  assert.match(command, /--install-version='v1\.2\.3'/);
  assert.match(command, /-auto_update=0/);
  assert.match(command, /-ua='custom agent'/);
  assert.match(command, /-secret='secret.*with\|chars'/);
});
