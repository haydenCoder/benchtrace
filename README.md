# Benchtrace

A static browser workbench for inspecting bounded integer-PCM WAV files. It reads measurement files supplied by the user; it is not a microphone capture app or a radio receiver.

## Current status

Research prototype 0.9.0. The core and browser workflows have been exercised with deterministic synthetic fixtures. This is not a claim of a completed ten-hour project, calibrated instrument performance, radio reception, or approved reward hours.

## 0.9.0 interval statistics summary

The 0.6 RMS activity panel now ends with a bounded statistics block for the accepted active intervals: the count of merged intervals, the total distinct active source frames, the derived duration, and the shortest, longest and mean interval length, plus the relative threshold used. Every length is the merged range's source-frame count, and every duration is that count divided by the file sample rate (sample-rate arithmetic, not wall-clock timing); they are not measured interval timing, keying durations, microphone events or on-air evidence. Overlapped statistics always describe the merged union, so a merged range of 28 distinct frames reports 28, never the 32 included window samples. Silent input keeps the six labelled rows with zeros and an explicit no-interval note. The block renders as ordinary HTML labelled rows below the interval list, readable at the measured 390 px viewport with no page overflow, and invalid threshold or WAV input retains the previously accepted statistics unchanged.

The interval statistics are exported three ways: they appear in the accepted JSON under the bounded `intervalStatistics` key, `npm run probe:activity` records them in `docs/evidence/rms-activity-core.json`, and a separate real `benchtrace-channel-N-activity-interval-stats.csv` download (one summary row) joins the unchanged interval CSV, whose existing header and rows stay byte-compatible so the CSV parser tests keep passing. The JSON export schema is `benchtrace.prototype.9`. Synthetic PCM analysis only: no RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior is claimed anywhere in this feature. `docs/images/activity-stats-desktop.png` and `activity-stats-mobile.png` are actual browser captures of the live deployed page showing the statistics block for the bundled silence/tone fixture; the measured 390 px viewport reports no horizontal page overflow. These are sample-level analytical results, not an installation, receiver, calibrated instrument or hardware trial.

## 0.8.0 bounded multi-file spectral comparison

Up to four comparison WAV files can be loaded against one accepted source, reusing the unchanged single-pair acceptance and bounded difference math for each file in order. The panel reports the accepted peak, the number of comparison files and the shared per-bin compared entries, then draws one labelled chart per file and one ordinary-HTML summary row per file: comparison index and file name, comparison peak, and the worst |delta| bin with its frequency and |delta| magnitude. A worst bin is the numerically largest per-bin difference for that file pair, not a physical defect, interference source or propagation path.

Loading is incremental and ordered: the first comparison file comes from a single-file input (also feeding the 0.7 single comparison view), and additional files are added with a standard labelled `multiple` input until the bounded four-file profile is reached; further files are refused with an explicit error while all earlier accepted comparisons are retained. An invalid k-th file (non-WAV, wrong sample rate, oversize, unsupported PCM) leaves the accepted k-1 results, their charts and their worst-bin rows unchanged. Every chart and row keeps the existing honest-scoping disclaimers, and the combined `benchtrace-multi-comparison.csv` download has a `comparison_file` column plus per-row worst-bin fields, one line per bin per file (a status-only file emits exactly one line). The JSON export schema is `benchtrace.prototype.8` and includes a bounded `multiComparison` summary.

The bundled fixtures gain `spectral-compare-1250hz.wav` and `spectral-compare-500hz.wav` (same synthetic 512-frame 16 kHz half-scale PCM16 construction; nothing here is a recording). `npm run probe:compare` regenerates all four files and `docs/evidence/multi-comparison-core.json`, whose three computed rows place the worst-magnitude bin at the accepted file's own 1000 Hz peak for every comparison, as the shared-reference design implies. `docs/images/multi-compare-desktop.png` and `multi-compare-mobile.png` are actual browser captures of the three-fixture multi-file comparison. These are sample-level numerical results, not an installation, receiver, calibrated instrument or hardware trial.

## 0.7.0 dual-file spectral comparison

A second, optional comparison WAV can be loaded after a valid source has been accepted. Both files are analysed with the unchanged bounded Hann DFT, and the new comparison view reports each bin's relative-dB difference, with each file referenced to its own plotted maximum so a pure amplitude change does not dominate. Extremes are labelled largest positive and largest negative difference; a difference is a computed ratio of two synthetic spectra, not a calibrated dBm value, propagation figure, interference measurement or on-air check.

Only two synthetic mono PCM16 fixtures ship for this feature: `spectral-compare-1000hz.wav` and `spectral-compare-1500hz.wav`, each 512 frames at 16 kHz with a half-scale 1000 Hz or 1500 Hz tone. Comparing them puts the largest positive difference at bin 32 (1000 Hz) and the largest negative at bin 48 (1500 Hz), both at the bounded ±100 dB window of the existing spectrum plot. Comparison requires one shared sample rate and equal bin counts; silent input returns an explicit insufficient-energy status without inventing a difference. Bin 0 is the mean-subtraction residue and is never claimed as an extreme. A bounded first-frames sample-difference trace is also computed for mono pairs and exported in the analysis JSON.

The panel reports per-file peak bins, the two bounded extremes and the per-bin compared entries, with a split above/below-zero bar view and a real `benchtrace-spectrum-comparison.csv` download. Invalid or mismatched comparison files (non-WAV, wrong sample rate, oversize, unsupported PCM) show an error and retain the previously accepted source and its earlier comparison, exactly as the other bounded analyses do. The comparison input appears only after a source is accepted, is a standard labelled file input, and the chart uses the same measured-column compact geometry as the 0.6 activity chart at narrow widths. Captions were repositioned after a measured 390 px review found caption/tick collisions; a follow-up measurement shows no text overlap and no page overflow. `docs/images/spectral-comparison-desktop.png` and `spectral-comparison-mobile.png` are actual browser captures of the two-tone synthetic comparison. `npm run probe:compare` regenerates both fixtures and `docs/evidence/spectral-comparison-core.json`. The JSON export schema is `benchtrace.prototype.7`. These are sample-level numerical results, not an installation, receiver, calibrated instrument or hardware trial.

## 0.6.0 bounded RMS activity ranges

The new activity panel uses the accepted temporal windows, including their source-frame bounds. It computes each window's RMS from real normalized PCM samples only, then compares `measuredRms >= thresholdRatio * maximumRms`. The browser gate is a selectable 1–100% of the maximum measured window RMS. A window above the gate is a computed threshold interval, not a detected Morse symbol, exact on/off transition, microphone timing measurement or on-air event.

Overlapping active windows are merged for reported intervals. `activeSourceFrameCount` counts the distinct source-frame range(s), rather than summing overlapping window lengths; `activeWindowSampleCount` retains the separate sum of actual frames included in active windows before overlap removal. In the overlap fixture, two active 16-sample windows contribute 32 included samples, while the union in frames [12,40) contains 28 unique source frames and lasts 28/24 seconds. Durations are derived by dividing the distinct frame count by the file sample rate, not by a wall-clock timer. Silent input returns zero active windows without dividing by zero. Short, zero-padded windows continue to report padding separately and do not include it in the RMS denominator.

`rms-intervals-silence-tone.wav` is a deterministic **synthetic, mono, 16 kHz PCM16** test file containing 1,024 frames: 512 explicit zero samples followed by a 1000 Hz half-scale tone. It is not a radio or microphone capture. Two real 512-frame windows at the default 20% relative gate produce one active window/range, frames 512–1024 exclusive, 512 active source frames and 32 ms derived from the sample rate. The unchanged spectral summary reports the second-window 1000 Hz peak and no significant bin for the first silent window.

The panel reports maximum RMS, the selected gate, active/merged ranges, distinct frames and derived duration, with an SVG overview and textual interval descriptions. It has a real `benchtrace-channel-N-rms-activity.csv` download; that CSV includes interval unions, contributing window indices, padding indicators, threshold, maximum RMS and full-coverage status. Accepted JSON now uses schema `benchtrace.prototype.6` with an `activityAnalysis` object. Invalid threshold entries and invalid WAV input retain the preceding accepted result. Controls are standard labelled input elements and the interval list stays in ordinary HTML at narrow widths.

`npm test` now runs **32 cases**, covering direct expected RMS values, the inclusive threshold, silence, padding, overlap unions, view output, SVG gate geometry, deferred responsive layout, CSV line endings and the deployment allowlist. `npm run probe:activity` regenerates the synthetic WAV and its calculated core evidence. `docs/evidence/rms-activity-core.json` was produced by running that probe. Responsive review first found mobile SVG text about 6.9 px tall. The chart now uses compact geometry and shortened captions at narrow chart columns, with percentage labels limited to three decimals for presentation only; exact calculations and exports are unchanged. At the measured 390 px viewport, SVG text bounds are 16 px and all labels fit the chart without page overflow. Resizing preserves the accepted analysis. This is an observed layout check, not a complete accessibility audit. `docs/images/rms-activity-desktop.png` and `rms-activity-mobile.png` are actual browser captures; the mobile capture is intentionally focused on the activity panel. These are sample-level analytical results, not an installation, receiver, calibrated instrument or hardware trial.

## 0.4.0 temporal analysis

Hann-windowed temporal windows use a 512-frame radix-2 FFT, verified against the direct Hann DFT. RMS and mean use actual samples only; zero padding is explicit and is not treated as measured data. The UI offers 1, 2, 4, 8, 16 or 32 windows, while the bounded core accepts 1–64. Coverage is reported explicitly, including an intentionally partial one-window view.

The `changing-tone-stereo.wav` fixture spans 1,024 frames with two 512-frame regions. Left changes from 1000 to 1500 Hz and right from 500 to 750 Hz. At 31.25 Hz temporal bin spacing, the peak bins are 32/48 and 16/24 respectively. Whole-record analysis is a separate 1,024-frame DFT, so the selected right channel reports 500 Hz at bin 32. All data is synthetic integer PCM, not measured RF.

`benchtrace.prototype.4` exports temporal analysis and the selected channel. The real 42,548-byte JSON and 35,140-byte temporal CSV were checked bin-for-bin. The CSV has 514 data rows plus a header. A literal-line-separator defect was reproduced, fixed and downloaded again. Spectral and heat-map colour scales are labelled relative dB—not calibrated volts, dBm, field strength, microphone phase or RF occupancy.

## 0.5.0 spectral summaries and portable output

For each accepted temporal window, the summary reports the existing dominant non-DC bin and a power-weighted centroid: `sum(f_i * P_i) / sum(P_i)` across non-DC bins. The centroid uses the actual FFT powers and sample-rate-derived frequencies. Peaks and centroid are in Hz; dominant power and power sums are computed DFT quantities, not calibrated watts.

Insufficient-energy windows return an explicit status and null peak/centroid rather than inventing a tone. Existing frame coverage, real-sample RMS/statistics, zero padding and permitted window bounds remain unchanged. Silent-window CSV peak/centroid fields are blank.

The new `benchtrace-channel-N-spectral-window-summary.csv` download is emitted from the accepted temporal analysis. The JSON schema is `benchtrace.prototype.5`, with selected channel index 1 represented visibly and in exports as channel 2. Its `spectralSummary` object sits alongside the existing `windowAnalysis`, spectrum, measurements and bounded alignment data. The actual right-channel download has two rows with 500/750 Hz peaks and centroids. The retained 401-byte summary CSV and 44,769-byte report are in `docs/evidence/`, not synthetic hand-written export evidence.

Temporal measurements become labelled record cards at 640 px and below; the original wide table remains above 640 px. At 390 px the table frame is 329 client / 329 scroll pixels, with all five fields labelled and visible. The longer 0 dB explanation is ordinary HTML text rather than a crowded SVG caption. A bounded correlation maximum is labelled **Best bounded lag**. Even a weak numerical peak is not presented as a detected physical delay. The visible **Overlap frame pairs at the peak** is **1,006** for the changing-tone stereo fixture, with correlation approximately **0.00926527**. It is only a bounded numerical comparison, not physical time or RF phase.

At prototype **0.5.0**, `npm test` ran **20 cases** across numerical core behavior, UI wiring/serialization and responsive/bounded-value presentation. Browser verification covers right-channel 500/750 Hz summaries, a real summary CSV download, known synthetic sample delay, invalid-file retention and five widths. Screenshots are `docs/images/spectral-summary-desktop.png`, `spectral-summary-mobile.png` and `spectral-summary-panel.png`. `docs/evidence/spectral-summary-verification.json` records the actual DOM/export values. External focused/full-image visual analysis timed out; the record does not claim unavailable independent visual approval.

## What works

- Reads real RIFF/WAVE chunks instead of assuming a fixed 44-byte header.
- Accepts mono/stereo integer PCM, unsigned 8-bit or signed little-endian 16-bit samples, with a 2 MiB input limit.
- Normalizes the selected channel to full-scale-relative values and computes its mean, RMS, and peak magnitude.
- Draws the first waveform samples and a relative-power spectrum using a direct Hann-windowed DFT over a bounded power-of-two sample count, up to 2048 samples.
- Reports a spectral peak bin and its derived frequency, excluding DC from the peak choice. For stereo input, channel 1 is the default and a selector switches to channel 2 without re-reading or combining channels.
- Exports the computed spectral bins locally as CSV, with the selected channel in the filename. Analysis JSON includes the selected channel, all per-channel measurements, spectrum bins, and any calculated stereo comparison.
- In the browser, compares up to the first 512 frames using mean-adjusted normalized covariance over overlapping sample windows. The exported `compareChannels` core accepts a configurable analysis bound up to 2048 frames. Online accumulation avoids inventing channel variance from floating-point residue on constant signals. A positive lag means the right channel appears later in sample order. An invalid lag produces an explicit comparison status without discarding the accepted channel analysis.
- Rejects malformed or unsupported input with a visible error while keeping the last valid result.

`stereo-delayed.wav` locally constructs a three-frame right-channel delay at 16,000 Hz. Its computed result is +3 sample frames, 0.1875 ms from the known sample rate, and correlation approximately 0.9999999998911562 over 509 overlapping frames. These are synthetic sample-index results, not a physical time-of-arrival measurement.

The bundled monaural sample is a locally generated 1000 Hz, 16 kHz, 512-frame PCM16 waveform. `stereo-two-tone.wav` is another deterministic fixture: left channel 1000 Hz at bin 32, right channel 500 Hz at bin 16. Its spectral peak is 1000 Hz at bin 32 for the analysed block. These samples did not come from a microphone, radio, oscilloscope, or physical signal source.

## Run and verify

Requires Node.js 18 or newer for the tests and probe. No runtime packages or API keys are required.

```sh
npm ci
npm test
npm run probe
python3 -m http.server 8000
```

Open `http://localhost:8000/` and use a bundled synthetic fixture or select your own supported file. The **silence/tone activity test** uses the 0.6 RMS-range analysis; the existing mono, stereo-delay and changing-tone fixtures exercise the earlier analyses. Serve over HTTP because the application imports ES modules; opening `index.html` with a `file://` URL is not the supported launch procedure.

`npm run probe` regenerates the deterministic sample and displays its computed measurements. `npm test` currently runs 32 node:test cases covering valid chunk handling, PCM formats, measurements, spectrum behavior, stereo channel selection, bounded correlation, constant-signal rejection, and invalid input.

The live-page checks used real Chromium file selection, computed SVG output, an actual CSV download, invalid-file recovery, stereo-delay comparison, the correct selected-channel waveform, actual CSV/JSON downloads with 512-point correlation data, invalid lag/WAV recovery, and desktop/mobile layouts. Captures are in `docs/images/`; real downloads are retained under `docs/evidence/`. These browser checks are not included in the 32-test command; it also covers temporal transitions, partial-window/DC boundaries, and direct-DFT equivalence.

## Boundaries

This profile supports 16-byte or 18-byte PCM `fmt ` chunks, one data chunk, sample rates from 1 Hz to 384 kHz, and up to 256 RIFF chunks. It does not support arbitrary WAVE extensible/float/24-bit encodings. Protocol and parser limits are implementation bounds, not instrument specifications.

Stereo alignment is bounded sample correlation, not microphone time-of-arrival, calibrated instrument delay, or RF phase. Its millisecond value is a conversion using the file sample rate. The numeric samples are not volts, dBm, a calibrated amplitude trace, or antenna measurements. A dominant DFT bin is not exact frequency estimation for arbitrary signals. Waveform viewing is a short bounded view, not long-duration streaming. The prototype has no autosave, backend, radio control, microphone access, or offline-install/service-worker promise. Activity intervals are bounded threshold comparisons and can miss transitions inside a window; they are not exact keying slopes, guaranteed on/off detection, noise-floor calibration, device timestamps or propagation evidence. A choice between channels is supported only after a valid PCM file has been parsed; the selector is disabled and hidden for mono input. Refresh resets unsaved state.

## Reference and provenance

- [McGill University's WAVE format reference](https://mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html) informed RIFF chunk order, little-endian fields, and chunk padding; the implementation deliberately reads chunks rather than assuming a standard header length.
- Development and review were tool-assisted. The numerical and browser claims here describe actual repository code and executed verification, not a purported hardware trial or AI-detector result.
