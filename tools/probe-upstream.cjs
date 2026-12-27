#!/usr/bin/env node
'use strict';
// Live contract check against the upstream data source. No dependencies.
//   node tools/probe-upstream.cjs
// Exit code: 0 all checks pass, 1 a check failed, 2 the API could not be used.
// It only prints counts, section names and domains, never video titles.
const Core = require('../js/core.js');

const results = [];
function check(name, ok, detail) {
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  — ' + detail : ''));
}
async function fetchText(url, ms) {
  const resp = await fetch(url, { signal: AbortSignal.timeout(ms || 15000) });
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  return resp.text();
}

(async () => {
  const tabs = await Core.apiGet('sp/getNewTabList');
  check('getNewTabList 返回分区数据', !!tabs && Array.isArray(tabs.plateList));

  const plates = Core.platesFromTabs(tabs);
  check('三个受支持分区齐全', plates.length === Core.DEFAULT_PLATES.length,
    plates.map(p => p.id + ' ' + p.name + ' ' + p.path).join(' | '));

  const publish = (tabs.publishPage || []).find(p => p.publishName && p.publishName.indexOf('防走丢') !== -1);
  check('publishPage 含防走丢入口', !!publish, publish && publish.publishUrl);

  let sample = null, samplePlate = null;
  for (const plate of plates) {
    const labelsData = await Core.apiGet('sp/getPlateLabelList', { plateId: plate.id });
    const labels = (labelsData.plateCenter && labelsData.plateCenter.plateLabelList) || [];
    check(plate.name + ' 分类非空', labels.length > 0, labels.length + ' 个');
    if (!labels.length) continue;

    const list = await Core.apiGet('sp/getLabelVideoList', {
      plateId: plate.id, labelId: labels[0].exploreLabelId, page: 1, size: 25
    });
    const videos = (list && list.videoList) || [];
    check(plate.name + ' 列表非空', videos.length > 0, videos.length + ' 条');
    if (!videos.length) continue;

    const firstLines = Core.videoLines(videos[0]);
    check(plate.name + ' 首条有播放地址', firstLines.length > 0, firstLines.length + ' 路');
    check(plate.name + ' 播放地址无 HTML 实体残留',
      firstLines.length > 0 && firstLines.every(u => /^https?:\/\//.test(u) && !/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/i.test(u)),
      '已解码后再交给播放器');
    if (!sample) { sample = videos[0]; samplePlate = plate; }
  }

  if (sample) {
    const detail = await Core.apiGet('sp/getVideoDetail', { plateId: samplePlate.id, videoId: sample.videoId });
    const vd = detail && detail.videoDetail;
    check('getVideoDetail 返回详情', !!vd, vd ? Core.videoLines(vd).length + ' 路播放地址' : 'videoDetail 为空');
  }

  const plateId = plates.length ? plates[0].id : 22;
  const search = await Core.apiGet('sp/getSearchList', { plateId, searchName: '测试', page: 1, size: 30 });
  check('getSearchList 返回结果', !!(search && search.videoList && search.videoList.length),
    search && search.videoList ? search.videoList.length + ' 条，total ' + search.total : '');
  const empty = await Core.apiGet('sp/getSearchList', { plateId, searchName: '', page: 1, size: 30 });
  check('空关键词返回空列表', !!(empty && Array.isArray(empty.videoList) && !empty.videoList.length));

  const hot = await Core.apiGet('sp/getSearchWord', {});
  const hotList = (hot && hot.hotSearchList) || [];
  check('getSearchWord 返回热搜', hotList.length > 0, hotList.length + ' 条');

  // The publication page still encrypts its addresses with CryptoJS + aesKey.
  const pageUrl = Core.getConfig().publishPage;
  try {
    const html = await fetchText(pageUrl);
    const src = (html.match(/<script[^>]+src=["']([^"']*aes\.js)["']/) || [])[1] || 'js/aes.js';
    const js = await fetchText(new URL(src, pageUrl).href);
    const key = (js.match(/aesKey\s*=\s*["']([^"']+)["']/) || [])[1];
    check('发布页 aes.js 仍有密钥', !!key, key ? '已读取' : '未找到 aesKey');
    const entries = [...js.matchAll(/url:\s*'([^']+)'[\s\S]{0,300}?name:\s*'([^']*)'/g)]
      .map(m => ({ url: m[1], name: m[2].replace(/<[^>]+>/g, '') }))
      .filter(e => e.name.indexOf('中文大全') !== -1);
    check('发布页含中文大全条目', entries.length > 0, entries.length + ' 条');
    if (key && entries.length) {
      const hosts = [];
      for (const entry of entries) {
        try { hosts.push(new URL(await Core.aesCryptoJsDecrypt(entry.url, key)).host); } catch (e) {}
      }
      check('中文大全地址可解密', hosts.length === entries.length, hosts.join(', '));
    }
  } catch (e) {
    check('发布页可访问', false, e.message);
  }

  const failed = results.filter(ok => !ok).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' 项通过');
  process.exitCode = failed ? 1 : 0;
})().catch(e => {
  console.error('无法完成探测：' + ((e && e.message) || e));
  process.exitCode = 2;
});
