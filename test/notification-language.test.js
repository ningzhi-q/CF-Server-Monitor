import assert from 'node:assert/strict';
import test from 'node:test';
import { buildResourceAlertNotificationPayloads, evaluateTrafficAlert, sendNotification } from '../src/services/notification.js';
import { clearSiteSettingsCache, normalizeNotificationLanguage } from '../src/utils/settings.js';
import { getNotificationMessages } from '../src/services/notificationMessages.js';
import { NOTIFICATION_LANGUAGE_CODES } from '../src/shared/languages.js';

const netInAlert = [{
  server: { name: 'web-1' },
  alert: { metrics: [{ metric: 'netIn', threshold: 1000, current: 5000000, triggerValue: 5000000 }] }
}];

test('notification language defaults to Chinese for missing or unknown values', () => {
  assert.equal(normalizeNotificationLanguage(undefined), 'zh');
  assert.equal(normalizeNotificationLanguage('ko'), 'zh');
  assert.equal(normalizeNotificationLanguage(' ES '), 'es');
});

test('notification language accepts every registered code and keeps its canonical casing', () => {
  for (const code of NOTIFICATION_LANGUAGE_CODES) {
    assert.equal(normalizeNotificationLanguage(code), code);
    assert.equal(normalizeNotificationLanguage(code.toLowerCase()), code);
  }
  assert.equal(normalizeNotificationLanguage('zh-tw'), 'zh-TW');
});

test('every notification language has a complete message set', () => {
  const eventKeys = ['notification', 'offline', 'recovered', 'resourceAlert', 'resourceRecovered', 'trafficAlert', 'expiring', 'renewed', 'test'];
  for (const code of NOTIFICATION_LANGUAGE_CODES) {
    const messages = getNotificationMessages({ notification_language: code });
    assert.ok(messages, `missing messages for ${code}`);
    for (const key of eventKeys) {
      assert.equal(typeof messages.events[key], 'string', `${code}.events.${key}`);
      assert.ok(messages.events[key].length > 0, `${code}.events.${key} is empty`);
    }
    for (const key of ['netIn', 'netOut', 'netTotal']) {
      assert.ok(messages.metrics[key].length > 0, `${code}.metrics.${key} is empty`);
    }
    for (const key of ['invalidTime', 'noReport', 'testMessage']) {
      assert.ok(messages[key].length > 0, `${code}.${key} is empty`);
    }
    assert.match(messages.lastReport('10:00'), /10:00/);
    assert.match(messages.renewedUntil('2026-01-01'), /2026-01-01/);
    assert.match(messages.daysLeft(3), /3/);
    assert.match(messages.trafficUsed({ usedGb: 90, limitGb: 100, percent: 90, threshold: 80 }), /90/);
  }
});

test('resource alert payloads keep Chinese text when no language is configured', () => {
  const [payload] = buildResourceAlertNotificationPayloads(netInAlert, [], {});
  assert.equal(payload.context.event, '资源负载告警');
  assert.equal(payload.msg, 'web-1  下行网速 40.0 Mbps');
});

test('resource alert payloads are rendered in Spanish', () => {
  const [alert, recovered] = buildResourceAlertNotificationPayloads(netInAlert, netInAlert, { notification_language: 'es' });
  assert.equal(alert.context.event, 'Alerta de carga de recursos');
  assert.equal(alert.context.emoji, '❌');
  assert.equal(alert.msg, 'web-1  Velocidad de descarga 40.0 Mbps');
  assert.equal(recovered.context.event, 'Carga de recursos normalizada');
  assert.equal(recovered.context.emoji, '✅');
});

test('monthly traffic alert sends a Spanish Telegram message', async () => {
  clearSiteSettingsCache();
  const siteSettings = {
    jwt_secret: 'a'.repeat(64),
    tg_bot_token: '123:abc',
    tg_chat_id: '42',
    traffic_alert_threshold: '80',
    notification_language: 'es'
  };
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() {
          return sql.includes("key = 'site_options'") ? { value: JSON.stringify(siteSettings) } : null;
        },
        async all() { return { results: [] }; },
        async run() { return { success: true, meta: { changes: 1 } }; }
      };
    }
  };
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), body: JSON.parse(options.body) });
    return { ok: true, async text() { return ''; }, async json() { return { ok: true }; } };
  };
  try {
    await evaluateTrafficAlert(
      { DB: db },
      { id: 'srv-1', name: 'Box', traffic_limit: '100', traffic_calc_type: 'total', traffic_alert_percent: null, traffic_alert_state: null },
      { net_rx_monthly: 90 * 1024 ** 3, net_tx_monthly: 0 }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /api\.telegram\.org\/bot123:abc\/sendMessage/);
  assert.equal(requests[0].body.chat_id, '42');
  assert.match(requests[0].body.text, /Alerta de tráfico mensual/);
  assert.match(requests[0].body.text, /Box  Usados 90\.0 GB de 100 GB este mes \(90\.0% ≥ 80%\)/);
  assert.doesNotMatch(requests[0].body.text, /[一-鿿]/);
});

test('Feishu cards render custom title and group variables without changing legacy message', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return new Response('{"ok":true}');
  });
  const settings = {
    tg_bot_token: 'https://open.feishu.cn/open-apis/bot/v2/hook/test',
    notification_title: '{{emoji}} 我的监控 · {{event}} · {{group}}',
    notification_template: '{{title}}\n{{group}}|{{groups}}|{{server_group}}\n{{grouped_message}}\n原文: {{message}}'
  };
  await sendNotification(settings, '🇸🇬新加坡50M\nBox', {
    event: '节点恢复通知', emoji: '✅', clients: ['🇸🇬新加坡50M', 'Box'],
    servers: [{ server_group: '亚洲' }, { server_group: '欧洲' }, { server_group: '亚洲' }],
    groupedMessage: '【亚洲】🇸🇬新加坡50M\n【欧洲】Box'
  });
  const card = requests[0].card;
  assert.equal(card.header.title.content, '✅ 我的监控 · 节点恢复通知 · 亚洲, 欧洲');
  assert.equal(card.header.title.tag, 'plain_text');
  assert.equal(card.body.elements[0].content,
    '✅ 我的监控 · 节点恢复通知 · 亚洲, 欧洲\n亚洲, 欧洲|亚洲, 欧洲|亚洲, 欧洲\n【亚洲】🇸🇬新加坡50M\n【欧洲】Box\n原文: 🇸🇬新加坡50M\nBox');

  for (const title of [undefined, '', '   ']) {
    await sendNotification({ ...settings, notification_title: title, notification_template: '{{group}}|{{grouped_message}}' }, '测试消息');
    assert.equal(requests.at(-1).card.header.title.content, '💌 Cloudflare Server Monitor');
    assert.equal(requests.at(-1).card.body.elements[0].content, '|测试消息');
  }
});

test('resource rows retain their own groups even when server names match', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return new Response('{"ok":true}');
  });
  const nodes = ['亚洲', '欧洲', ''].map((group, index) => ({
    ...netInAlert[0], server: { id: `node-${index}`, name: 'web-1', server_group: group }
  }));
  const settings = { tg_bot_token: 'token', tg_chat_id: 'chat', notification_template: '{{group}}\n{{grouped_message}}' };
  for (const payload of buildResourceAlertNotificationPayloads(nodes, nodes, settings)) {
    await sendNotification(settings, payload.msg, payload.context);
  }
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.text, '亚洲, 欧洲\n【亚洲】web-1  下行网速 40.0 Mbps\n【欧洲】web-1  下行网速 40.0 Mbps\nweb-1  下行网速 40.0 Mbps');
  }
});

test('monthly traffic alerts carry the owning server group into templates', async t => {
  clearSiteSettingsCache();
  t.after(clearSiteSettingsCache);
  const siteSettings = {
    jwt_secret: 'a'.repeat(64), tg_bot_token: 'token', tg_chat_id: 'chat',
    traffic_alert_threshold: '80', notification_template: '{{group}}\n{{grouped_message}}'
  };
  const db = { prepare(sql) { return {
    bind() { return this; },
    async first() { return sql.includes("key = 'site_options'") ? { value: JSON.stringify(siteSettings) } : null; },
    async all() { return { results: [] }; },
    async run() { return { success: true, meta: { changes: 1 } }; }
  }; } };
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return new Response('{"ok":true}');
  });
  await evaluateTrafficAlert({ DB: db }, {
    id: 'server-1', name: 'Box', server_group: '亚洲', traffic_limit: '100', traffic_calc_type: 'total'
  }, { net_rx_monthly: 90 * 1024 ** 3, net_tx_monthly: 0 });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].text, '亚洲\n【亚洲】Box  本月已用 90.0 GB / 限额 100 GB（90.0% ≥ 80%）');
});
