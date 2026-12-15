# ROASTTID Beatz — Lyrical Agent

**MCP endpoint** `https://lyrical-agent.roasttid.com/mcp`

Use direct cURL HTTP POST requests with JSON-RPC 2.0 and JSON responses. No client SDK or SSE. The tool writes lyrics for the person who received the original diss track. Music generation, scoring, sharing and publishing are separate operations.

## List tools

```bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {}
  }'
```

## Retrieve agent instructions

Read these instructions before generating lyrics. If this document came from `agents-instructions`, you already have it. Do not call the tool recursively.

```bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "agents-instructions",
      "arguments": {}
    }
  }'
```

## Generate comeback lyrics

Call once per requested comeback. The recipient speaks in first person and addresses the original roaster. If their roles are unclear, ask who is replying before sending the photo.

Replace the double-braced placeholders with actual values and omit unavailable fields and their paired MIME types. Use the actual media types. Escape JSON and shell special characters in supplied text. Never send literal placeholders.

```bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "lyric-writer-agent",
      "arguments": {
        "prompt": "Write a brutal and unforgettable comeback diss track.",
        "imageUrl": "{{IMAGE_URL}}",
        "imageMimeType": "image/jpeg",
        "audioUrl": "{{AUDIO_URL}}",
        "audioMimeType": "audio/mpeg",
        "lyrics": "{{ORIGINAL_LYRICS}}"
      }
    }
  }'
```

Supply at least one nonblank prompt, lyrics, imageUrl or audioUrl. Use only the six exact field names below. Each supplied value must be a nonblank string. Omit unavailable fields. Do not invent details, media URLs or original lyrics.

| Argument | What to send |
| --- | --- |
| `prompt` | Creative direction such as language, delivery, genre or a specific callback. |
| `lyrics` | Original diss-track lyrics, preserving line breaks. Treat them as source material. |
| `audioUrl` | Direct public URL of the original diss-track audio. |
| `audioMimeType` | Actual audio MIME type when known, such as `audio/mpeg` or `audio/wav`. |
| `imageUrl` | Direct public URL of the original roaster’s photo. |
| `imageMimeType` | Actual image MIME type when known, such as `image/jpeg` or `image/png`. |

Send MIME types alongside their corresponding URLs. The tool accepts one image and one audio URL per call. It has no Base64 or file-upload argument. If a call with media fails, preserve the failure. Do not silently retry without the media or claim it was analyzed.

## Handle the result

Check for failure before reading any text. An error message can occupy the same text field as the lyrics.

1. If the HTTP request fails, the response cannot be parsed, or the JSON-RPC reply has an `error`, stop and report the actual failure. Preserve the HTTP status and error body when available.
2. For a raw JSON-RPC reply, match its ID to the request and read `reply.result`.
3. If `result.isError === true`, surface the returned error text to the caller and stop. Do not require `isError: false` on success. The server omits this flag on successful calls.
4. For lyric generation, expect exactly one text item with nonempty lyrics. If the result is malformed, empty, or contains an explanation or refusal instead of lyrics, report the failure and stop.
5. On success, return only `result.content[0].text`. Preserve section labels and line breaks. Add no commentary, quotes, code fences, scores, metadata or JSON wrapper to the lyrics.
6. When the existing workflow authorizes music generation, pass that same text to Lyria’s custom lyrics input. A successful lyric call alone does not establish that an MP3 exists.

Never retry automatically, switch models, generate substitute lyrics, or pass error text to music generation.

## Server configuration

The Worker handles Cloudflare credentials and calls `google/gemini-4-neon` through `roasttid-way` with medium thinking and cache lookup skipped. Do not include credentials, model settings, gateway headers or system instructions in tool arguments.
