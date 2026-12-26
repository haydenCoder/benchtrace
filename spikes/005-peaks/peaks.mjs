// Bounded spectral peak table for the already-accepted analysis. Every value
// is sample arithmetic on the existing Hann DFT powers; nothing here measures
// RF, radio reception, calibrated voltage, microphone capture or on-air timing.
const MIN_BINS=3,MAX_BINS=1025;
const MIN_PEAKS=1,MAX_PEAKS=20;
// Sub-noise residue never becomes a claimed peak; this matches the 1e-18
// power threshold the 0.5 spectral summary already uses.
const POWER_THRESHOLD=1e-18;

function asAcceptedSpectrum(spectrum){
 if(!spectrum||!spectrum.powers||!Number.isInteger(spectrum.powers.length)) throw new TypeError('A computed power spectrum is required for the peak table.');
 if(spectrum.powers.length<MIN_BINS||spectrum.powers.length>MAX_BINS) throw new RangeError(`The peak table accepts between 3 and 1025 power entries; got ${spectrum.powers.length}.`);
 for(const power of spectrum.powers){
  if(!Number.isFinite(power)||power<0) throw new RangeError('Spectral powers must be finite and nonnegative.');
 }
 if(!Number.isFinite(spectrum.frequencyStepHz)||spectrum.frequencyStepHz<=0) throw new RangeError('A positive frequency-bin width is required for the peak table.');
 if(!Number.isInteger(spectrum.bin)||spectrum.bin<1||spectrum.bin>=spectrum.powers.length) throw new RangeError('The accepted spectrum must carry its non-DC peak bin metadata.');
 return spectrum;
}

function asPeakLimit(value){
 if(!Number.isInteger(value)||value<MIN_PEAKS||value>MAX_PEAKS) throw new RangeError(`Peak count must be an integer from ${MIN_PEAKS} to ${MAX_PEAKS}.`);
 return value;
}

// Rank only non-DC bins above the shared residue threshold, strongest first.
// Ties keep the smaller bin index so the table is deterministic; equal powers
// are equal sample arithmetic, not a physical precedence of frequencies.
function rankedBins(powers){
 const bins=[];
 for(let bin=1;bin<powers.length;bin+=1){
  const power=powers[bin];
  if(power>POWER_THRESHOLD)bins.push(bin);
 }
 bins.sort((a,b)=>powers[b]-powers[a]||a-b);
 return bins;
}

export function analyseSpectralPeaks(spectrum,{peakCount=5}={}){
 const accepted=asAcceptedSpectrum(spectrum);
 const limit=asPeakLimit(peakCount);
 const referencePower=accepted.powers[accepted.bin];
 if(!(referencePower>POWER_THRESHOLD)){
  return {model:'bounded spectral peak table',status:'insufficient-signal-energy',
   requestedPeakCount:limit,peakCount:0,peaks:[],binCount:accepted.powers.length,
   sampleRateHz:accepted.sampleRateHz??null,frequencyStepHz:accepted.frequencyStepHz,
   peakBin:null,peakFrequencyHz:null,referencePowerDb:null,powerThreshold:POWER_THRESHOLD,
   reason:'The accepted spectrum has no measurable non-DC peak, so no peak rows are claimed.',
   requiresCalibrationForElectricalUnits:true,
   limitations:'Per-bin normalized power and relative dB from the accepted synthetic PCM spectrum; not calibrated voltage, RF power, radio reception, microphone capture or on-air evidence.'};
 }
 const referenceDb=10*Math.log10(referencePower);
 const peaks=rankedBins(accepted.powers).slice(0,limit).map((bin,index)=>({
  rank:index+1,bin,frequencyHz:bin*accepted.frequencyStepHz,power:accepted.powers[bin],
  normalizedPower:accepted.powers[bin]/referencePower,
  relativeDb:10*Math.log10(accepted.powers[bin]/referencePower),
 }));
 return {model:'bounded spectral peak table',status:'computed',
  requestedPeakCount:limit,peakCount:peaks.length,peaks,binCount:accepted.powers.length,
  sampleRateHz:accepted.sampleRateHz??null,frequencyStepHz:accepted.frequencyStepHz,
  peakBin:accepted.bin,peakFrequencyHz:accepted.frequencyHz??null,referencePowerDb:referenceDb,powerThreshold:POWER_THRESHOLD,
  reason:null,requiresCalibrationForElectricalUnits:true,
  limitations:'Per-bin normalized power and relative dB from the accepted synthetic PCM spectrum; not calibrated voltage, RF power, radio reception, microphone capture or on-air evidence.'};
}

// Real CSV download: one header plus one row per claimed peak, plain LF
// newlines like the other bounded exporters. Blank fields for status-only
// results keep the file honest about what was computed.
export function serializeSpectralPeaksCsv(peaks){
 if(!peaks||peaks.model!=='bounded spectral peak table'||!Array.isArray(peaks.peaks)) throw new TypeError('A bounded calculated spectral peak table is required.');
 if(!Number.isFinite(peaks.frequencyStepHz)||peaks.frequencyStepHz<=0) throw new RangeError('CSV peak table requires a positive frequency-bin width.');
 const fields=['rank','bin','frequency_hz','power_normalized_adc_squared','normalized_power','relative_db','peak_bin','peak_frequency_hz','status'];
 const lines=[fields.join(',')];
 if(peaks.status!=='computed')return lines.join('\n')+'\n';
 for(const peak of peaks.peaks){
  if(!Number.isInteger(peak.bin)||peak.bin<1) throw new RangeError('CSV peak rows require bounded positive bin indices.');
  if(![peak.power,peak.normalizedPower,peak.relativeDb,peak.frequencyHz].every(Number.isFinite)) throw new RangeError('CSV peak rows require finite computed values.');
  lines.push([peak.rank,peak.bin,peak.frequencyHz.toFixed(6),peak.power.toFixed(12),peak.normalizedPower.toFixed(9),peak.relativeDb.toFixed(6),peaks.peakBin,peaks.peakFrequencyHz.toFixed(6),peaks.status].join(','));
 }
 return lines.join('\n')+'\n';
}
