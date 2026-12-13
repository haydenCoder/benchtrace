import test from 'node:test';
import assert from 'node:assert/strict';
import * as wave from './wave.mjs';

test('spectral centroid excludes DC and weights positive bin frequencies by power', () => {
 const result=wave.summarizeSpectrumPowers(Float64Array.from([400,2,2]),{frequencyStepHz:100});
 assert.equal(result.spectralCentroidHz,150);
 assert.equal(result.dominantFrequencyHz,100);
 assert.equal(result.dominantBin,1);
 assert.equal(result.dominantPower,2);
 assert.equal(result.nonDcPower,4);
 assert.equal(result.status,'computed');
});
