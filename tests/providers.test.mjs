import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalWeatherAt, terrainAt, weatherAt} from '../radar.js';

test('provider adapters use documented parameters and validated terrain samples', async () => {
  const original = fetch;
  const seen = [];
  globalThis.fetch = async input => {
    const url = new URL(input);
    seen.push(url);
    switch (url.pathname) {
      case '/v1/elevation': return Response.json({elevation:[100,120,80,100,100]});
      case '/v1/archive': return Response.json({daily:{time:['2025-02-01']}});
      case '/v1/forecast': return Response.json({daily:{time:['2026-04-01']}});
      default: throw new Error('Unexpected request');
    }
  };
  try {
    assert.equal((await terrainAt([49,8])).aspect,180);
    assert.equal(seen[0].searchParams.get('latitude').split(',').length,5);
    await historicalWeatherAt([49,8],2025);
    assert.equal(seen[1].searchParams.get('end_date'),'2025-06-30');
    await weatherAt([49,8]);
    assert.equal(seen[2].searchParams.get('past_days'),'30');
    assert.match(seen[2].searchParams.get('hourly'),/soil_temperature_6cm/);
    await assert.rejects(historicalWeatherAt([49,8],1939),RangeError);
    globalThis.fetch = async () => new Response(null,{status:503});
    await assert.rejects(weatherAt([49,8]),/503/);
  } finally { globalThis.fetch = original; }
});
