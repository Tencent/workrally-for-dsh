import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveDerived } from '../src/client/format.js';
import { hasRecipeByPrompt, loadRecipes, normalizeRecipe, removeRecipe, upsertRecipe } from '../src/client/recipes.js';
import { buildTrayPrompt, MAX_TRAY_ITEMS, TRAY_MODES } from '../src/client/stagingTray.js';
import { compileFullWorkflowPrompt, compileStepPrompt, parseImportedWorkflows } from '../src/client/workflowData.js';

test('片库衍生谱系 resolveDerived：按地址与素材编号识别下游，按时间正序排列且忽略自身', () => {
  const items = [
    { id: 'a0', assetId: 'asset-0', url: 'https://cdn.workrally.qq.com/0.png', src: '/file/0', mediaType: 'image', at: '2026-12-01T10:00:00Z', sources: [] },
    { id: 'a2', assetId: 'asset-2', url: 'https://cdn.workrally.qq.com/2.mp4', src: '', mediaType: 'video', prompt: '视频衍生', at: '2026-12-01T10:20:00Z', sources: [{ asset_id: 'asset-0' }] },
    { id: 'a1', assetId: 'asset-1', url: 'https://cdn.workrally.qq.com/1.png', src: '/file/1', mediaType: 'image', prompt: '重绘图片', at: '2026-12-01T10:10:00Z', sources: ['https://cdn.workrally.qq.com/0.png'] },
  ];
  const derived = resolveDerived(items[0], items);
  assert.deepEqual(derived.map(d => d.itemId), ['a1', 'a2']);
  assert.equal(derived[0].src, '/file/1');
  assert.equal(derived[1].mediaType, 'video');
  assert.deepEqual(resolveDerived(items[1], items), []);
});

test('工作流 JSON 导入与节点关联素材编译', () => {
  const badJson = parseImportedWorkflows('{not-valid');
  assert.equal(badJson.workflows.length, 0);
  assert.match(badJson.error, /JSON 格式/);

  const single = parseImportedWorkflows(JSON.stringify({
    name: '赛博预告片',
    topic: '霓虹雨夜',
    steps: [
      {
        title: '角色设定图',
        kind: 'image',
        note: '定妆图已生成',
        assets: [{ id: 'a1', title: '女主定妆', url: 'https://cdn.workrally.qq.com/role.png', mediaType: 'image', source: 'library' }],
        prompt: '为{{topic}}绘制主角。',
      },
      {
        title: '生成动态视频',
        kind: 'video',
        prompt: '把定妆图转为动态镜头。',
      },
    ],
  }));
  assert.equal(single.error, '');
  assert.equal(single.workflows.length, 1);
  assert.equal(single.workflows[0].steps[0].assets.length, 1);

  const stepPrompt = compileStepPrompt(single.workflows[0], single.workflows[0].steps[1].id);
  assert.match(stepPrompt, /关联素材：女主定妆/);
  assert.match(stepPrompt, /定妆图已生成/);

  const fullPrompt = compileFullWorkflowPrompt(single.workflows[0]);
  assert.match(fullPrompt, /关联参考素材：女主定妆/);
});

test('提示词配方收藏夹：校验、去重保存、加载与删除', () => {
  assert.equal(normalizeRecipe({ prompt: '   ' }), null);

  const first = upsertRecipe([], { title: '港风霓虹', prompt: '35mm 胶片，雨夜霓虹', tags: '港风, 胶片, 港风', modality: 'image' });
  assert.equal(first.updated, false);
  assert.deepEqual(first.item.tags, ['港风', '胶片']);
  assert.equal(hasRecipeByPrompt(first.list, '35mm 胶片，雨夜霓虹'), true);

  // 同提示词触发去重更新而不重复追加
  const dup = upsertRecipe(first.list, { title: '港风霓虹 Pro', prompt: '35mm 胶片，雨夜霓虹', tags: ['电影感'], modality: 'image' });
  assert.equal(dup.updated, true);
  assert.equal(dup.list.length, 1);
  assert.equal(dup.list[0].title, '港风霓虹 Pro');

  const reloaded = loadRecipes(JSON.stringify(dup.list));
  assert.equal(reloaded.length, 1);
  assert.deepEqual(removeRecipe(reloaded, reloaded[0].id), []);
  assert.deepEqual(loadRecipes('corrupt{'), []);
});

test('多图创作篮：模式定义、结构化提示词拼装与外链/附件标识', () => {
  assert.equal(MAX_TRAY_ITEMS, 4);
  assert.equal(TRAY_MODES.length, 3);
  assert.equal(buildTrayPrompt({ items: [] }), '');

  const prompt = buildTrayPrompt({
    items: [
      { id: 'shot:a0', title: '角色主视图', attachSrc: '/workrally/file/a0' },
      { id: 'plaza:s1', title: '敦煌背景', url: 'https://zenvideo.gtimg.com/bg.png', attachSrc: '' },
    ],
    mode: 'first-last',
    note: '保持人物服装不变，镜推缓慢放大',
    lang: 'zh',
  });
  assert.match(prompt, /首尾帧/);
  assert.match(prompt, /参考 1：角色主视图 \[已附图片\]/);
  assert.match(prompt, /参考 2：敦煌背景 — https:\/\/zenvideo\.gtimg\.com\/bg\.png/);
  assert.match(prompt, /保持人物服装不变/);
});
