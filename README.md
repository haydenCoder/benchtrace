# Benchtrace

A static browser workbench for inspecting bounded integer-PCM WAV files. It reads measurement files supplied by the user; it is not a microphone capture app or a radio receiver.

## Current status

Research prototype 0.3.0. The core and browser workflows have been exercised with deterministic synthetic fixtures. This is not a claim of a completed ten-hour project, calibrated instrument performance, radio reception, or approved reward hours.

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

`npm run probe` regenerates the deterministic sample and displays its computed measurements. `npm test` currently runs ten node:test cases covering valid chunk handling, PCM formats, measurements, spectrum behavior, stereo channel selection, bounded correlation, constant-signal rejection, and invalid input.

The live-page checks used real Chromium file selection, computed SVG output, an actual CSV download, invalid-file recovery, stereo-delay comparison, the correct selected-channel waveform, actual CSV/JSON downloads with 512-point correlation data, invalid lag/WAV recovery, and desktop/mobile layouts. Captures are in `docs/images/`; real downloads are retained under `docs/evidence/`. These browser checks are not included in the ten core unit-test count.

## Boundaries

This profile supports 16-byte or 18-byte PCM `fmt ` chunks, one data chunk, sample rates from 1 Hz to 384 kHz, and up to 256 RIFF chunks. It does not support arbitrary WAVE extensible/float/24-bit encodings. Protocol and parser limits are implementation bounds, not instrument specifications.

Stereo alignment is bounded sample correlation, not microphone time-of-arrival, calibrated instrument delay, or RF phase. Its millisecond value is a conversion using the file sample rate. The numeric samples are not volts, dBm, a calibrated amplitude trace, or antenna measurements. A dominant DFT bin is not exact frequency estimation for arbitrary signals. Waveform viewing is a short bounded view, not long-duration streaming. The prototype has no autosave, backend, radio control, microphone access, or offline-install/service-worker promise. A choice between channels is supported only after a valid PCM file has been parsed; the selector is disabled and hidden for mono input. Refresh resets unsaved state.

## Reference and provenance

- [McGill University's WAVE format reference](https://mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html) informed RIFF chunk order, little-endian fields, and chunk padding; the implementation deliberately reads chunks rather than assuming a standard header length.
- Development and review were tool-assisted. The numerical and browser claims here describe actual repository code and executed verification, not a purported hardware trial or AI-detector result.
