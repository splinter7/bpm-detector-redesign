# Simple beat detection application

This is a simple beat detection application that analyzes audio files and outputs the BPM (beats per minute) of the track. It includes a **CLI**, a **web frontend** (client-side or optional server analysis), and is ready to deploy on **Vercel**.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

## Usage

### Web app (recommended)

Run the frontend locally:

```bash
npm run dev
```

Then open http://localhost:5173. Drop or select an audio file; BPM is computed in your browser (nothing is uploaded unless you enable “Analyze on server”). For server analysis, files must be under 4 MB.

### CLI

Run from source (no build step):

```bash
npm start -- <path-to-audio-file>
```

Or build and run the bundled CLI:

```bash
npm run transpile
node dist/bundled.js <path-to-audio-file>
```

### Examples

```bash
npm start -- sample.mp3
npm start -- ./music/song.wav
```

## Deploy on Vercel

1. Push the repo to GitHub and import the project in [Vercel](https://vercel.com).
2. Use the default build settings (build command: `npm run build`, output: `build`).
3. Deploy. The site will serve the static frontend and the `/api/detect-bpm` serverless endpoint for optional server-side BPM (max 4 MB upload).

## Supported formats

MP3, WAV, WebM, OGG, FLAC, and other formats supported by the Web Audio API.

## Notes

- For accurate BPM, use a clip with a clear beat (at least a few seconds).
- Client-side analysis keeps your audio on your device; server analysis sends the file to the API and is limited to 4 MB on Vercel.
