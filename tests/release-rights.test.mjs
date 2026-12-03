import test from 'node:test';
import assert from 'node:assert/strict';
import {bfnLandscapesApproved,esriImageryApproved,isEditorialImageShown} from '../release-rights.js';
import {loadBoundaries} from '../region-tools.js';

test('unapproved media are withheld and established Commons and original entries remain available', async t => {
  const fetch = t.mock.method(globalThis,'fetch',async () => { throw Error('Unexpected request'); });
  assert.equal(esriImageryApproved,false);
  assert.equal(bfnLandscapesApproved,false);
  assert.deepEqual(await loadBoundaries(),{features:[]});
  assert.equal(fetch.mock.callCount(),0);
  assert.equal(isEditorialImageShown('bilder/begleitpflanzen/oak/eiche.jpg'),false);
  assert.equal(isEditorialImageShown('bilder/commons-zeigerpflanzen/butterbur/Pestwurz-am-Johannisbach.jpg'),true);
  assert.equal(isEditorialImageShown('photos/1746.jpg'),true);
});
