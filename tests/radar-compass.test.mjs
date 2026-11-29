import assert from 'node:assert/strict';
import test from 'node:test';
import {compassHeading} from '../radar-compass.js';

test('compass converts absolute and Safari readings to screen-relative headings', () => {
  assert.equal(compassHeading({absolute:true,alpha:270}),90);
  assert.equal(compassHeading({type:'deviceorientationabsolute',alpha:90},90),0);
  assert.equal(compassHeading({webkitCompassHeading:20},-90),290);
  assert.equal(compassHeading({webkitCompassHeading:360}),0);
});

test('relative, absent and invalid sensor readings leave the north fallback in place', () => {
  assert.equal(compassHeading({absolute:false,alpha:90}),null);
  assert.equal(compassHeading({absolute:true,alpha:null}),null);
  assert.equal(compassHeading({webkitCompassHeading:90,webkitCompassAccuracy:-1}),null);
});
