// Bounded PCM WAV reading. RIFF layout follows McGill University's WAVE reference.
export const MAX_WAV_BYTES = 2 * 1024 * 1024;

function asView(input) {
  if (input instanceof ArrayBuffer) return new DataView(input);
  if (ArrayBuffer.isView(input)) return new DataView(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError('WAV input must be an ArrayBuffer or byte array.');
}
function ascii(view, offset, length) {
  return String.fromCharCode(...Array.from({length}, (_, i) => view.getUint8(offset + i)));
}
function boundedSamples(values) {
  if (!values || !Number.isInteger(values.length) || values.length === 0) throw new TypeError('At least one sample is required.');
  for (const sample of values) if (!Number.isFinite(sample)) throw new RangeError('Every sample must be finite.');
  return values;
}

export function parseWav(input, {maxBytes = MAX_WAV_BYTES} = {}) {
  const view = asView(input);
  if (view.byteLength > maxBytes) throw new RangeError(`WAV input is larger than ${maxBytes} bytes.`);
  if (view.byteLength < 12) throw new TypeError('RIFF WAV input is too short.');
  if (ascii(view, 0, 4) !== 'RIFF' || ascii(view, 8, 4) !== 'WAVE') throw new TypeError('Expected a RIFF/WAVE file.');
  if (view.getUint32(4, true) + 8 !== view.byteLength) throw new TypeError('The RIFF size does not match the bounded input.');
  let offset = 12, fmt = null, data = null, chunks = 0;
  while (offset < view.byteLength) {
    if (++chunks > 256) throw new RangeError('Too many RIFF chunks for this bounded WAV profile.');
    if (offset + 8 > view.byteLength) throw new RangeError('A chunk header is truncated.');
    const id = ascii(view, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + size;
    if (end > view.byteLength || end + (size % 2) > view.byteLength) {
      if (id === 'data') throw new RangeError('The data chunk extends beyond the input.');
      throw new RangeError('A RIFF chunk is truncated or has an invalid length.');
    }
    if (id === 'fmt ') {
      if (fmt) throw new TypeError('Duplicate fmt chunks are not supported.');
      if (size < 16) throw new TypeError('The fmt chunk is too short.');
      if (size !== 16 && size !== 18) throw new TypeError('This bounded profile supports only 16-byte or 18-byte PCM fmt chunks.');
      const encoding = view.getUint16(start, true);
      if (encoding !== 1) throw new TypeError('Only integer PCM WAV files are supported in this profile.');
      const channels = view.getUint16(start + 2, true);
      const sampleRateHz = view.getUint32(start + 4, true);
      const byteRate = view.getUint32(start + 8, true);
      const blockAlign = view.getUint16(start + 12, true);
      const bitsPerSample = view.getUint16(start + 14, true);
      if (channels !== 1 && channels !== 2) throw new TypeError('This bounded profile supports mono or stereo PCM only.');
      if (bitsPerSample !== 8 && bitsPerSample !== 16) throw new TypeError('Only 8-bit and 16-bit integer PCM samples are supported.');
      if (sampleRateHz < 1 || sampleRateHz > 384000) throw new RangeError('Sample rate must be between 1 and 384000 Hz in this profile.');
      if (blockAlign !== channels * (bitsPerSample / 8) || byteRate !== sampleRateHz * blockAlign) {
        throw new TypeError('PCM block alignment and byte rate are inconsistent.');
      }
      if (size === 18 && view.getUint16(start + 16, true) !== 0) throw new TypeError('Unsupported PCM extension data.');
      fmt = {channels, sampleRateHz, blockAlign, bitsPerSample};
    } else if (id === 'data') {
      if (!fmt) throw new TypeError('A fmt chunk is required before sample data.');
      if (data) throw new TypeError('Multiple data chunks are not supported in this profile.');
      if (size === 0 || size % fmt.blockAlign !== 0) throw new TypeError('Sample data is empty or incomplete for the declared block alignment.');
      data = {start, size};
    }
    offset = end + (size % 2);
  }
  if (!fmt || !data) throw new TypeError('The WAV must contain both fmt and data chunks.');
  const frameCount = data.size / fmt.blockAlign;
  if (frameCount > 2_000_000) throw new RangeError('Too many frames for the bounded waveform profile.');
  const channels = Array.from({length: fmt.channels}, () => new Float64Array(frameCount));
  for (let frame = 0; frame < frameCount; frame++) {
    const base = data.start + frame * fmt.blockAlign;
    for (let channel = 0; channel < fmt.channels; channel++) {
      const at = base + channel * (fmt.bitsPerSample / 8);
      channels[channel][frame] = fmt.bitsPerSample === 8
        ? (view.getUint8(at) - 128) / 128
        : view.getInt16(at, true) / 32768;
    }
  }
  return {...fmt, frameCount, channels, fileBytes: view.byteLength};
}

export function measureSamples(samples) {
  boundedSamples(samples);
  let sum = 0, squares = 0, peak = 0;
  for (const sample of samples) {
    sum += sample;
    squares += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  return {count: samples.length, mean: sum / samples.length, rms: Math.sqrt(squares / samples.length), peak};
}

export function analyseChannel(parsed, channelIndex, options = {}) {
  if (!parsed || !Array.isArray(parsed.channels)) throw new TypeError('A parsed PCM WAV with separated channels is required.');
  if (!Number.isInteger(channelIndex) || channelIndex < 0 || channelIndex >= parsed.channels.length) {
    throw new RangeError('Channel index must identify an available channel.');
  }
  const samples=parsed.channels[channelIndex];
  return {channelIndex,samples,sampleRateHz:parsed.sampleRateHz,
    measurements:measureSamples(samples),
    spectrum:analyseSpectrum(samples,{...options,sampleRateHz:parsed.sampleRateHz})};
}

export function analyseSpectrum(samples, {sampleRateHz, maxSamples = 2048} = {}) {
  boundedSamples(samples);
  if (samples.length < 2) throw new RangeError('At least two samples are required for a spectrum.');
  if (!Number.isFinite(sampleRateHz) || sampleRateHz <= 0) throw new RangeError('A positive sample rate is required.');
  if (!Number.isInteger(maxSamples) || maxSamples < 2) throw new RangeError('maxSamples must be an integer of at least two.');
  const capped = Math.min(samples.length, maxSamples, 2048);
  const count = 2 ** Math.floor(Math.log2(capped));
  const {mean} = measureSamples(samples);
  const powers = new Float64Array(count / 2 + 1);
  for (let bin = 0; bin <= count / 2; bin++) {
    let real = 0, imaginary = 0;
    for (let index = 0; index < count; index++) {
      const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * index / (count - 1));
      const sample = (samples[index] - mean) * weight;
      const theta = 2 * Math.PI * bin * index / count;
      real += sample * Math.cos(theta);
      imaginary -= sample * Math.sin(theta);
    }
    powers[bin] = real * real + imaginary * imaginary;
  }
  let bin = 1;
  for (let index = 2; index < powers.length; index++) if (powers[index] > powers[bin]) bin = index;
  return {analyzedCount: count, totalCount: samples.length, inputOffset: 0,
    transform: 'direct DFT with Hann window, DC excluded from peak choice', powers,
    sampleRateHz, frequencyStepHz: sampleRateHz / count, bin,
    frequencyHz: bin * sampleRateHz / count};
}


// Bounded sample-delay comparison for the two separated stereo channels.
// Positive lag means that the right channel appears later in sample order.
export function compareChannels(parsed,{maxLag=64,maxSamples=2048}={}) {
 if(!parsed||!Array.isArray(parsed.channels)||parsed.channels.length!==2)throw new TypeError('Bounded comparison requires two separated stereo channels.');
 if(!Number.isFinite(parsed.sampleRateHz)||parsed.sampleRateHz<=0)throw new RangeError('A positive sample rate is required for stereo comparison.');
 if(!Number.isInteger(maxSamples)||maxSamples<4||maxSamples>2048)throw new RangeError('Comparison samples must be an integer from 4 to 2048.');
 if(!Number.isInteger(maxLag)||maxLag<1||maxLag>512)throw new RangeError('Maximum lag must be an integer from 1 to 512 frames.');
 const [rawLeft,rawRight]=parsed.channels;
 if(!rawLeft||!rawRight||rawLeft.length!==rawRight.length)throw new TypeError('Stereo channels must have equal frame counts.');
 boundedSamples(rawLeft);boundedSamples(rawRight);
 if(rawLeft.length<4)throw new RangeError('At least four frames are required for stereo comparison.');
 const available=Math.min(rawLeft.length,maxSamples),lagLimit=Math.min(maxLag,available-2);
 const left=rawLeft.subarray?rawLeft.subarray(0,available):rawLeft.slice(0,available);
 const right=rawRight.subarray?rawRight.subarray(0,available):rawRight.slice(0,available);
 const scores=[];
 let best=null;
 for(let lag=-lagLimit;lag<=lagLimit;lag++){
  const leftStart=Math.max(0,-lag),rightStart=leftStart+lag,count=available-Math.abs(lag);
  // Online covariance keeps a truly constant channel at zero variance instead
  // of turning a rounded mean-subtraction residue into a correlation.
  let leftMean=left[leftStart],rightMean=right[rightStart],correlated=0,leftEnergy=0,rightEnergy=0;
  for(let i=1;i<count;i++){
   const l=left[leftStart+i],r=right[rightStart+i];
   const deltaLeft=l-leftMean,deltaRight=r-rightMean;
   leftMean+=deltaLeft/(i+1);rightMean+=deltaRight/(i+1);
   correlated+=deltaLeft*(r-rightMean);
   leftEnergy+=deltaLeft*(l-leftMean);rightEnergy+=deltaRight*(r-rightMean);
  }
  const denominator=Math.sqrt(leftEnergy*rightEnergy);
  const correlation=denominator>0&&Number.isFinite(denominator)?Math.max(-1,Math.min(1,correlated/denominator)):null;
  const score={lag,correlation,overlapCount:count};
  scores.push(score);
  if(correlation!==null&&(best===null||correlation>best.correlation+1e-12||(Math.abs(correlation-best.correlation)<=1e-12&&(Math.abs(lag)<Math.abs(best.lag)||(Math.abs(lag)===Math.abs(best.lag)&&lag<best.lag)))))best=score;
 }
 return {model:'mean-subtracted normalized cross-correlation on bounded overlapping frames',
  status:best?'computed':'insufficient-signal-energy',inputOffset:0,analysedSamples:available,
  maxLag:lagLimit,requestedMaxLag:maxLag,scores,
  lagSamples:best?.lag??null,lagSeconds:best?best.lag/parsed.sampleRateHz:null,
  correlation:best?.correlation??null,overlapCount:best?.overlapCount??null,
  sampleRateHz:parsed.sampleRateHz,
  positiveLagMeaning:'right channel is later in sample order',
  tieBreak:'greater correlation, then smaller absolute lag, then smaller signed lag'};
}
