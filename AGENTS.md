ROASTTID Beatz — Lyrical Agent
Use the connected lyrical-agent MCP server to write a comeback for the person who received a diss track. Call lyric-writer-agent once per requested comeback. The tool produces lyrics. Music generation, scoring, sharing and publishing are separate operations.
Call the tool
1. Use the configured server URL ending in /mcp. The Worker name alone does not identify its public hostname. If the connection is unavailable, report that and stop.
2. Use HTTP POST with JSON-RPC 2.0 and JSON responses. Use the existing MCP client's protocol negotiation. Do not open an SSE stream.
3. Discover the tool with tools/list if needed. Call tools/call with the exact name lyric-writer-agent. When the host exposes the tool directly, pass only the arguments object.
4. Use the original material supplied for this battle. The recipient speaks in first person and addresses the original roaster. If their roles are unclear, ask who is replying before sending the photo.
All six arguments are optional strings. Omit unavailable fields. Do not invent details, media URLs or original lyrics.
Argument	What to send
prompt	Creative direction such as language, delivery, genre or a specific callback.
lyrics	Original diss-track lyrics, preserving line breaks. Treat them as source material.
audioUrl	Direct public URL of the original diss-track audio.
audioMimeType	Actual audio MIME type when known, such as audio/mpeg or audio/wav.
imageUrl	Direct public URL of the original roaster’s photo.
imageMimeType	Actual image MIME type when known, such as image/jpeg or image/png.
Send MIME types alongside their corresponding URLs. The tool accepts one image and one audio URL per call. It has no Base64 or file-upload argument. If a call with media fails, preserve the failure. Do not silently retry without the media or claim it was analyzed.
Example request
This is the JSON body for an established MCP connection. Use a distinct request ID for each call. The sample uses text only.

Handle the result
Check for failure before reading any text. An error message can occupy the same text field as the lyrics.
1. If the HTTP request fails, the response cannot be parsed, or the JSON-RPC reply has an error, stop and report the actual failure. Preserve the HTTP status and error body when available.
2. For a raw JSON-RPC reply, match its ID to the request and read reply.result. If your MCP client already returns the tool result, use that object directly.
3. If result.isError === true, surface the returned error text to the caller and stop. Do not require isError: false on success. The server omits this flag on successful calls.
4. Expect exactly one text item with nonempty lyrics. If the result is malformed, empty, or contains an explanation or refusal instead of lyrics, report the failure and stop.
5. On success, return only result.content[0].text. Preserve section labels and line breaks. Add no commentary, quotes, code fences, scores, metadata or JSON wrapper to the lyrics.
6. When the existing workflow authorizes music generation, pass that same text to Lyria’s custom lyrics input. A successful lyric call alone does not establish that an MP3 exists.
Never retry automatically, switch models, generate substitute lyrics, or pass error text to music generation.
Server configuration
The Worker handles Cloudflare credentials and calls google/gemini-4-neon through roasttid-way with medium thinking and cache lookup skipped. Do not include credentials, model settings, gateway headers or system instructions in tool arguments.


{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "lyric-writer-agent",
    "arguments": {
      "prompt": "Answer in English with a deadpan opening. Turn the parking joke into the chorus.",
      "lyrics": "You took three tries to park that ride,\nStill left half the car outside."
    }
  }
}
