import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECTOR_TOOL_KEYS, EMPTY_LAYER_LABEL, INSPECTOR_DEFAULTS, MODEL_QUOTA,
  addObject, emptyScene, fovForFocal, layerCount, nextLightName,
  quotaLabel, selectObject, usedModelQuota, type SceneObject,
} from './scene.ts';

const obj = (id: string, kind: SceneObject['kind'], name = id): SceneObject => ({
  id, kind, name, position: { x: 0, y: 0, z: 0 }, rotationY: 0,
});

test('tool key badges are select W / navigate Q / move G / rotate R', () => {
  assert.deepEqual(DIRECTOR_TOOL_KEYS.map((t) => [t.label, t.key]), [
    ['选择', 'W'], ['导航', 'Q'], ['移动', 'G'], ['旋转', 'R'],
  ]);
});

test('inspector defaults match measured values', () => {
  assert.equal(INSPECTOR_DEFAULTS.person.heightM, 1.7);
  assert.equal(INSPECTOR_DEFAULTS.camera.focalMm, 50);
  assert.equal(INSPECTOR_DEFAULTS.light.intensity, 1);
  assert.equal(INSPECTOR_DEFAULTS.light.beamDeg, 45);
  assert.equal(INSPECTOR_DEFAULTS.model.scale, 1);
  assert.equal(INSPECTOR_DEFAULTS.model.uniformScale, true);
});

test('focal FOV only at measured anchors, unmeasured returns null', () => {
  assert.equal(fovForFocal(50), 24.4);
  assert.equal(fovForFocal(85), 16.1);
  assert.equal(fovForFocal(35), null);
});

test('adding selects the new object and adds one undo step each', () => {
  const a = addObject(emptyScene, obj('p1', 'person'));
  assert.equal(a.scene.selectedId, 'p1');
  assert.equal(a.scene.undoSteps, 1);
  assert.deepEqual(a.event, { type: 'ObjectPlaced', id: 'p1', kind: 'person' });
  const b = addObject(a.scene, obj('c1', 'camera'));
  assert.equal(b.scene.selectedId, 'c1');
  assert.equal(b.scene.undoSteps, 2);
  assert.equal(layerCount(b.scene), 2);
});

test('model quota counts only models, label shows used/200', () => {
  let scene = emptyScene;
  scene = addObject(scene, obj('p1', 'person')).scene;
  scene = addObject(scene, obj('m1', 'model')).scene;
  scene = addObject(scene, obj('l1', 'light')).scene;
  assert.equal(usedModelQuota(scene), 1);
  assert.equal(quotaLabel(scene), '已使用 1/200');
  assert.equal(MODEL_QUOTA, 200);
});

test('quota exhaustion and duplicate ids throw instead of dropping', () => {
  let scene = emptyScene;
  for (let i = 0; i < MODEL_QUOTA; i++) {
    scene = addObject(scene, obj(`m${i}`, 'model')).scene;
  }
  assert.throws(() => addObject(scene, obj('m-extra', 'model')), /quota/);
  // Non-model objects are not blocked by the model quota.
  assert.equal(addObject(scene, obj('p1', 'person')).scene.selectedId, 'p1');
  assert.throws(() => addObject(scene, obj('m0', 'model')), /duplicate/);
});

test('light naming starts at 主光1 and increments', () => {
  assert.equal(nextLightName(emptyScene), '主光1');
  const scene = addObject(emptyScene, obj('l1', 'light', '主光1')).scene;
  assert.equal(nextLightName(scene), '主光2');
});

test('select switches selection, unknown id throws, empty label measured', () => {
  let scene = addObject(emptyScene, obj('p1', 'person')).scene;
  scene = addObject(scene, obj('c1', 'camera')).scene;
  const picked = selectObject(scene, 'p1');
  assert.equal(picked.scene.selectedId, 'p1');
  assert.deepEqual(picked.event, { type: 'ObjectSelected', id: 'p1' });
  assert.throws(() => selectObject(scene, 'nope'), /unknown/);
  assert.equal(EMPTY_LAYER_LABEL, '当前场景暂无内容');
});
