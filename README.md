# Benchtrace

A static browser workbench for inspecting bounded integer-PCM WAV files. It reads measurement files supplied by the user; it is not a microphone capture app or a radio receiver.

## Current status

Research prototype 0.5.0. The core and browser workflows have been exercised with deterministic synthetic fixtures. This is not a claim of a completed ten-hour project, calibrated instrument performance, radio reception, or approved reward hours.

## 0.4.0 temporal analysis

Hann-windowed temporal windows use a 512-frame radix-2 FFT, verified against the direct Hann DFT. RMS and mean use actual samples only; zero padding is explicit and is not treated as measured data. The UI offers 1, 2, 4, 8, 16 or 32 windows, while the bounded core accepts 1–64. Coverage is reported explicitly, including an intentionally partial one-window view.

The `changing-tone-stereo.wav` fixture spans 1,024 frames with two 512-frame regions. Left changes from 1000 to 1500 Hz and right from 500 to 750 Hz. At 31.25 Hz temporal bin spacing, the peak bins are 32/48 and 16/24 respectively. Whole-record analysis is a separate 1,024-frame DFT, so the selected right channel reports 500 Hz at bin 32. All data is synthetic integer PCM, not measured RF.

`benchtrace.prototype.4` exports temporal analysis and the selected channel. The real 42,548-byte JSON and 35,140-byte temporal CSV were checked bin-for-bin. The CSV has 514 data rows plus a header. A literal-line-separator defect was reproduced, fixed and downloaded again. Spectral and heat-map colour scales are labelled relative dB—not calibrated volts, dBm, field strength, microphone phase or RF occupancy.

## 0.5.0 spectral summaries and portable output

For each accepted temporal window, the summary reports the existing dominant non-DC bin and a power-weighted centroid: `sum(f_i * P_i) / sum(P_i)` across non-DC bins. The centroid uses the actual FFT powers and sample-rate-derived frequencies. Peaks and centroid are in Hz; dominant power and power sums are computed DFT quantities, not calibrated watts.

Insufficient-energy windows return an explicit status and null peak/centroid rather than inventing a tone. Existing frame coverage, real-sample RMS/statistics, zero padding and permitted window bounds remain unchanged. Silent-window CSV peak/centroid fields are blank.

The new `benchtrace-channel-N-spectral-window-summary.csv` download is emitted from the accepted temporal analysis. The JSON schema is `benchtrace.prototype.5`, with selected channel index 1 represented visibly and in exports as channel 2. Its `spectralSummary` object sits alongside the existing `windowAnalysis`, spectrum, measurements and bounded alignment data. The actual right-channel download has two rows with 500/750 Hz peaks and centroids. The retained 401-byte summary CSV and 44,769-byte report are in `docs/evidence/`, not synthetic hand-written export evidence.

Temporal measurements become labelled record cards at 640 px and below; the original wide table remains above 640 px. At 390 px the table frame is 329 client / 329 scroll pixels, with all five fields labelled and visible. The longer 0 dB explanation is ordinary HTML text rather than a crowded SVG caption. A bounded correlation maximum is labelled **Best bounded lag**. Even a weak numerical peak is not presented as a detected physical delay. The visible **Overlap frame pairs at the peak** is **1,006** for the changing-tone stereo fixture, with correlation approximately **0.00926527**. It is only a bounded numerical comparison, not physical time or RF phase.

`npm test` currently runs **20 cases** across numerical core behavior, UI wiring/serialization and responsive/bounded-value presentation. Browser verification covers right-channel 500/750 Hz summaries, a real summary CSV download, known synthetic sample delay, invalid-file retention and five widths. Screenshots are `docs/images/spectral-summary-desktop.png`, `spectral-summary-mobile.png` and `spectral-summary-panel.png`. `docs/evidence/spectral-summary-verification.json` records the actual DOM/export values. External focused/full-image visual analysis timed out; the record does not claim unavailable independent visual approval.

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

Open `http://localhost:8000/` and use **Open the software-test tone** or **Open the 3-sample-delay test** or select your own supported file. Serve over HTTP because the application imports ES modules; opening `index.html` with a `file://` URL is not the supported launch procedure.

`npm run probe` regenerates the deterministic sample and displays its computed measurements. `npm test` currently runs 20 node:test cases covering valid chunk handling, PCM formats, measurements, spectrum behavior, stereo channel selection, bounded correlation, constant-signal rejection, and invalid input.

The live-page checks used real Chromium file selection, computed SVG output, an actual CSV download, invalid-file recovery, stereo-delay comparison, the correct selected-channel waveform, actual CSV/JSON downloads with 512-point correlation data, invalid lag/WAV recovery, and desktop/mobile layouts. Captures are in `docs/images/`; real downloads are retained under `docs/evidence/`. These browser checks are not included in the 20-test command; it also covers temporal transitions, partial-window/DC boundaries, and direct-DFT equivalence.

## Boundaries

This profile supports 16-byte or 18-byte PCM `fmt ` chunks, one data chunk, sample rates from 1 Hz to 384 kHz, and up to 256 RIFF chunks. It does not support arbitrary WAVE extensible/float/24-bit encodings. Protocol and parser limits are implementation bounds, not instrument specifications.

Stereo alignment is bounded sample correlation, not microphone time-of-arrival, calibrated instrument delay, or RF phase. Its millisecond value is a conversion using the file sample rate. The numeric samples are not volts, dBm, a calibrated amplitude trace, or antenna measurements. A dominant DFT bin is not exact frequency estimation for arbitrary signals. Waveform viewing is a short bounded view, not long-duration streaming. The prototype has no autosave, backend, radio control, microphone access, or offline-install/service-worker promise. A choice between channels is supported only after a valid PCM file has been parsed; the selector is disabled and hidden for mono input. Refresh resets unsaved state.

## Reference and provenance

- [McGill University's WAVE format reference](https://mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html) informed RIFF chunk order, little-endian fields, and chunk padding; the implementation deliberately reads chunks rather than assuming a standard header length.
- Development and review were tool-assisted. The numerical and browser claims here describe actual repository code and executed verification, not a purported hardware trial or AI-detector result.
