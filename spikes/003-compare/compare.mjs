// Bounded spectral comparison of two already-accepted analyses. Both inputs
// stay synthetic PCM-derived power spectra; nothing here measures RF,
// calibrated volts, microphone signals or radio reception.
const MIN_BINS=3,MAX_BINS=1025;
// Presentations cap the plotted dynamic range at -100 dB, matching the
// existing spectrum plot floor; comparisons never exceed that window.
const FLOOR_DB=-100;
// Differences below this are floating-point residue, not claimed extremes.
const EPSILON_DB=1e-9;

function asPowerList(spectrum,name){
 if(!spectrum||!spectrum.powers||!Number.isInteger(spectrum.powers.length)) throw new TypeError(`A computed power spectrum is required for the ${name} file.`);
 if(spectrum.powers.length<MIN_BINS||spectrum.powers.length>MAX_BINS) throw new RangeError(`Compared spectra must contain between 3 and 1025 power entries; got ${spectrum.powers.length} for the ${name} file.`);
 return spectrum.powers;
}

function relativeDb(powers){
 let reference=0;
 for(const power of powers){
  if(!Number.isFinite(power)||power<0) throw new RangeError('Spectral powers must be finite and nonnegative.');
  if(power>reference)reference=power;
 }
 if(reference<=0)return null;
 return power=>power<=0?FLOOR_DB:Math.max(FLOOR_DB,10*Math.log10(power/reference));
}

// Per-bin relative-dB difference, each file referenced to its own plotted
// maximum so pure amplitude changes do not dominate. Bin counts and
// frequency-bin widths must agree; every accepted bin is compared.
export function compareSpectra(accepted,comparison){
 const acceptedPowers=asPowerList(accepted,'accepted'),comparisonPowers=asPowerList(comparison,'comparison');
 if(acceptedPowers.length!==comparisonPowers.length) throw new RangeError('Compared spectra must have equal bin counts.');
 for(const [name,spectrum] of [['accepted',accepted],['comparison',comparison]]){
  if(!Number.isFinite(spectrum.frequencyStepHz)||spectrum.frequencyStepHz<=0) throw new RangeError(`A positive frequency-bin width is required for the ${name} spectrum.`);
 }
 if(accepted.frequencyStepHz!==comparison.frequencyStepHz) throw new RangeError('Compared spectra must share one frequency-bin width.');
 if(Number.isFinite(accepted.sampleRateHz)&&Number.isFinite(comparison.sampleRateHz)&&accepted.sampleRateHz!==comparison.sampleRateHz) throw new RangeError('Compared spectra must come from the same sample rate.');
 const toDb=relativeDb(acceptedPowers),comparisonToDb=relativeDb(comparisonPowers);
 if(!toDb||!comparisonToDb) return {model:'bounded relative-dB spectrum difference',status:'insufficient-signal-energy',
  binCount:acceptedPowers.length,deltas:null,maxPositiveDelta:null,maxNegativeDelta:null,floorDb:FLOOR_DB,
  reason:'At least one file has no measurable non-DC spectrum, so no per-bin difference is claimed.',
  sampleRateHz:accepted.sampleRateHz,frequencyStepHz:accepted.frequencyStepHz,
  acceptedPeakHz:accepted.frequencyHz??null,comparisonPeakHz:comparison.frequencyHz??null,
  requiresCalibrationForElectricalUnits:true,
  limitations:'Per-bin relative-dB differences between two synthetic PCM spectra, each referenced to its own plotted maximum; not calibrated voltage, RF power, propagation or on-air evidence.'};
 const deltas=new Float64Array(acceptedPowers.length);
 let positive=null,negative=null;
 for(let bin=0;bin<acceptedPowers.length;bin+=1){
  const delta=Math.max(FLOOR_DB,Math.min(-FLOOR_DB,toDb(acceptedPowers[bin])-comparisonToDb(comparisonPowers[bin])));
  deltas[bin]=delta;
  // Bin 0 is the mean-subtraction residue, so like the existing peak choice
  // it never becomes a claimed difference extreme; sub-noise deltas stay unclaimed.
  if(bin>0&&delta>EPSILON_DB&&(positive===null||delta>positive.deltaDb))positive={bin,frequencyHz:bin*accepted.frequencyStepHz,deltaDb:delta};
  if(bin>0&&delta<-EPSILON_DB&&(negative===null||delta<negative.deltaDb))negative={bin,frequencyHz:bin*accepted.frequencyStepHz,deltaDb:delta};
 }
 return {model:'bounded relative-dB spectrum difference',status:'computed',
  binCount:acceptedPowers.length,deltas,maxPositiveDelta:positive,maxNegativeDelta:negative,floorDb:FLOOR_DB,
  reason:null,sampleRateHz:accepted.sampleRateHz,frequencyStepHz:accepted.frequencyStepHz,
  acceptedPeakHz:accepted.frequencyHz??null,comparisonPeakHz:comparison.frequencyHz??null,
  requiresCalibrationForElectricalUnits:true,
  limitations:'Per-bin relative-dB differences between two synthetic PCM spectra, each referenced to its own plotted maximum; not calibrated voltage, RF power, propagation or on-air evidence.'};
}

// Bounded first-frames PCM sample difference for the two accepted files.
// Plain per-sample subtraction on the shorter overlap, capped by maxFrames;
// it is a numeric sample comparison, not physical interference or audio mixing.
export function compareTraces(accepted,comparison,maxFrames=256){
 if(!accepted||!Number.isInteger(accepted.length)||!comparison||!Number.isInteger(comparison.length)) throw new TypeError('Two accepted PCM sample arrays are required.');
 if(!Number.isInteger(maxFrames)||maxFrames<2||maxFrames>4096) throw new RangeError('Trace comparison must use between 2 and 4096 frames.');
 const count=Math.min(accepted.length,comparison.length,maxFrames);
 if(count<2) throw new RangeError('At least two overlapping frames are required for a trace comparison.');
 const deltas=new Float64Array(count);
 let positive=null,negative=null;
 for(let frame=0;frame<count;frame+=1){
  const delta=accepted[frame]-comparison[frame];
  if(!Number.isFinite(delta)) throw new RangeError('Trace samples must remain finite.');
  deltas[frame]=delta;
  if(positive===null||delta>positive.delta)positive={frame,delta};
  if(negative===null||delta<negative.delta)negative={frame,delta};
 }
 return {model:'bounded first-frames PCM sample difference',status:'computed',frameCount:count,deltas,
  maxPositiveDelta:positive.delta>0?positive:null,maxNegativeDelta:negative.delta<0?negative:null,
  sampleDifferencePlot:[negative.delta,positive.delta],
  limitations:'Per-frame sample subtraction over a bounded frame count; not calibrated audio mixing, interference measurement or physical interaction.'};
}
