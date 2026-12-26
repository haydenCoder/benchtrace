// Bounded multi-file spectral comparison. Each entry reuses the accepted
// single-pair comparison; nothing here measures RF, calibrated volts,
// microphone signals or radio reception of any kind.
const MAX_COMPARISONS=4;

function acceptedPair(value,index){
 if(!value||typeof value.status!=='string'||!value.model) throw new TypeError(`Comparison ${index} must be an accepted single-pair comparison result.`);
 if(!Number.isInteger(value.binCount)||value.binCount<3||value.binCount>1025) throw new TypeError(`Comparison ${index} must carry bounded bin-count metadata.`);
 return value;
}

// Reduce up to four accepted comparison results into one bounded combined
// record. The per-pair values are unchanged; this adds only ordering,
// per-file summary rows and the shared disclaimers.
export function compareMultipleSpectra(accepted,comparisons){
 if(!Array.isArray(comparisons)||comparisons.length<1||comparisons.length>MAX_COMPARISONS) throw new RangeError(`Between 1 and ${MAX_COMPARISONS} comparison files are supported in this bounded profile; got ${Array.isArray(comparisons)?comparisons.length:'not a list'}.`);
 const rows=comparisons.map((pair,index)=>{
  const value=acceptedPair(pair,index);
  if(value.status==='computed'&&(!ArrayBuffer.isView(value.deltas)||value.deltas.length!==value.binCount)) throw new RangeError(`Comparison ${index} delta length must match its bin count.`);
  const worstMagnitude=value.maxPositiveDelta===null&&value.maxNegativeDelta===null?null
   :Math.max(value.maxPositiveDelta===null?-Infinity:Math.abs(value.maxPositiveDelta.deltaDb),
     value.maxNegativeDelta===null?-Infinity:Math.abs(value.maxNegativeDelta.deltaDb));
  const worst=value.status!=='computed'?null
   :worstMagnitude!==null&&(value.maxPositiveDelta!==null&&Math.abs(value.maxPositiveDelta.deltaDb)>=worstMagnitude)
     ?{bin:value.maxPositiveDelta.bin,frequencyHz:value.maxPositiveDelta.frequencyHz,magnitudeDb:worstMagnitude,sign:'positive'}
     :worstMagnitude!==null?{bin:value.maxNegativeDelta.bin,frequencyHz:value.maxNegativeDelta.frequencyHz,magnitudeDb:worstMagnitude,sign:'negative'}:null;
  return {comparisonIndex:index,pair:{...value,deltas:value.deltas?Array.from(value.deltas):null},status:value.status,
   comparisonFileName:null,worstBin:worst?.bin??null,worstFrequencyHz:worst?.frequencyHz??null,
   worstMagnitudeDb:worst?.magnitudeDb??null,worstSign:worst?.sign??null};
 });
 return {model:'bounded per-file relative-dB spectrum differences',status:'computed',
  binCount:rows[0].pair.binCount,acceptedPeakHz:accepted?.frequencyHz??null,comparisons:rows,
  requiresCalibrationForElectricalUnits:true,
  limitations:'Per-bin relative-dB differences against each of up to four comparison files, each referenced to its own plotted maximum; not calibrated voltage, RF power, propagation, interference or on-air evidence.'};
}

// One combined CSV with a comparison_file column and a worst-magnitude row
// per file, mirroring the bounded per-pair exporter's plain newlines.
export function serializeMultiComparisonCsv(multi){
 if(!multi||multi.model!=='bounded per-file relative-dB spectrum differences'||!Array.isArray(multi.comparisons)) throw new TypeError('A bounded combined multi-file comparison is required.');
 const fields=['comparison_index','comparison_file','bin','frequency_hz','delta_db','abs_delta_db','worst_bin','worst_frequency_hz','worst_magnitude_db','accepted_peak_hz','comparison_peak_hz','status'];
 const lines=[fields.join(',')];
 for(const row of multi.comparisons){
  const acceptedPeak=multi.acceptedPeakHz===null?'':multi.acceptedPeakHz.toFixed(6);
  const comparisonPeak=row.pair.comparisonPeakHz===null?'':row.pair.comparisonPeakHz.toFixed(6);
  const worstBin=row.worstBin===null?'':String(row.worstBin);
  const worstFrequency=row.worstFrequencyHz===null?'':row.worstFrequencyHz.toFixed(6);
  const worstMagnitude=row.worstMagnitudeDb===null?'':row.worstMagnitudeDb.toFixed(6);
  if(row.status!=='computed'){
   lines.push([row.comparisonIndex,row.comparisonFileName??'','','','','',worstBin,worstFrequency,worstMagnitude,acceptedPeak,comparisonPeak,row.status].join(','));
   continue;
  }
  let bin=0;
  for(const delta of row.pair.deltas){
   if(!Number.isFinite(delta)) throw new RangeError('CSV comparison deltas must remain finite.');
   lines.push([row.comparisonIndex,row.comparisonFileName??'',bin,(bin*row.pair.frequencyStepHz).toFixed(6),delta.toFixed(6),Math.abs(delta).toFixed(6),worstBin,worstFrequency,worstMagnitude,acceptedPeak,comparisonPeak,row.status].join(','));
   bin+=1;
  }
 }
 return lines.join('\n')+'\n';
}
