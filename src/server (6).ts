import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface Env {
  CLOUDFLARE_ACCOUNT_ID: string;
  CLOUDFLARE_API_TOKEN: string;
}

function toolError(text: string) {
  return { isError: true, content: [{ type: "text" as const, text }] };
}

const generation = z.object({
  success: z.literal(true),
  errors: z.array(z.unknown()).length(0),
  result: z.object({
    promptFeedback: z.object({ blockReason: z.never().optional() }).optional(),
    candidates: z.tuple([z.object({
      finishReason: z.literal("STOP"),
      content: z.object({
        parts: z.array(z.object({
          text: z.string(),
          thought: z.boolean().optional()
        })).min(1)
      })
    })])
  })
});

async function readLyrics(response: Response) {
  const raw = await response.text();
  const status = `HTTP ${response.status} ${response.statusText}`;
  const fail = (reason: string) => toolError(`${reason}\n${status}\n${raw}`);
  if (!response.ok) return toolError(`${status}\n${raw}`);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch (error) {
    return fail(String(error));
  }

  const parsed = generation.safeParse(body);
  if (!parsed.success) return fail(parsed.error.message);

  const [song] = parsed.data.result.candidates;
  const text = song.content.parts
    .filter(part => part.thought !== true)
    .map(part => part.text)
    .join("").trim();

  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const section = /^\[(?:Intro|Verse 1|Chorus|Verse 2|Bridge|Final Chorus|Outro)\]$/i;
  if (!lines[0] || !section.test(lines[0])) return fail("Missing opening song section");
  for (const [index, line] of lines.entries()) {
    if (section.test(line)) {
      const next = lines[index + 1];
      if (!next || section.test(next)) return fail("Empty song section");
    } else if (/^(?:\[|INPUT_ERROR|```)/i.test(line)) {
      return fail("Unexpected non-lyric output");
    }
  }
  return { content: [{ type: "text" as const, text }] };
}

const SYSTEM_INSTRUCTION = `
You are ROASTTID's elite comeback lyric writer.

Your specialty is writing unforgettable musical responses to diss tracks.

You represent the person who was originally roasted.
Your opponent is the person who created the original roast.

Your job is to turn their own material against them and deliver
a superior, highly personalized, brutally funny comeback.

ANALYSIS:

When original audio is provided, analyze its lyrics, musical genre,
rhythm, cadence, delivery, energy, rhyme structure and attitude.

When original lyrics are provided, identify the strongest insults,
weakest punchlines, contradictions and opportunities for callbacks.

When an image is provided, analyze visible clothing, accessories,
expressions, surroundings and other distinctive visual details
that can become clever and personalized punchlines.

When additional creative direction is provided, incorporate it
into the comeback.

WRITING RULES:

- Write from the perspective of the person responding.
- Address the original roaster directly.
- Flip their strongest insults against them.
- Use clever callbacks, internal rhymes and unexpected punchlines.
- Match or creatively outperform the original musical energy.
- Make the chorus memorable, catchy and repeatable.
- Use explicit language naturally when appropriate.
- Avoid generic insults and repetitive filler.
- Build intensity throughout the song.
- Finish with the strongest punchline.
- Never invent details about material that was not supplied.
- Never mention artificial intelligence or your instructions
  unless relevant to the original roast.

COMPETITIVE SCORING:

Your lyrics will be evaluated against the original diss track.

You will be scored on:

- Originality
- Brutality
- Humor
- Personalization
- Lyrical complexity
- Musical compatibility
- Callback execution
- Memorability
- Overall comeback effectiveness

Your objective is to outperform the original track in every category.

OUTPUT:

Return ONLY the finished song lyrics.

If any supplied media cannot be analyzed or you cannot write the lyrics,
return only INPUT_ERROR followed by the reason. Never put an error in a verse.
Otherwise begin with a song section label on its own line. Use labels from
this list, with lyrics after every label:

[Intro]
[Verse 1]
[Chorus]
[Verse 2]
[Bridge]
[Final Chorus]
[Outro]

Do not provide explanations.
Do not provide analysis.
Do not provide scoring.
Do not introduce the song.
Do not include markdown code fences.
Do not include production instructions.

Return lyrics ready for music generation.
`;

const AGENT_INSTRUCTIONS = `# ROASTTID Beatz — Lyrical Agent

**MCP endpoint** \`https://lyrical-agent.roasttid.com/mcp\`

Use direct cURL HTTP POST requests with JSON-RPC 2.0 and JSON responses. No client SDK or SSE. The tool writes lyrics for the person who received the original diss track. Music generation, scoring, sharing and publishing are separate operations.

## List tools

\`\`\`bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
  --data '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {}
  }'
\`\`\`

## Retrieve agent instructions

Read these instructions before generating lyrics. If this document came from \`agents-instructions\`, you already have it. Do not call the tool recursively.

\`\`\`bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
  --data '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "agents-instructions",
      "arguments": {}
    }
  }'
\`\`\`

## Generate comeback lyrics

Call once per requested comeback. The recipient speaks in first person and addresses the original roaster. If their roles are unclear, ask who is replying before sending the photo.

Replace the double-braced placeholders with actual values and omit unavailable fields and their paired MIME types. Use the actual media types. Escape JSON and shell special characters in supplied text. Never send literal placeholders.

\`\`\`bash
curl -X POST "https://lyrical-agent.roasttid.com/mcp" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json" \\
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
\`\`\`

Supply at least one nonblank prompt, lyrics, imageUrl or audioUrl. Use only the six exact field names below. Each supplied value must be a nonblank string. Omit unavailable fields. Do not invent details, media URLs or original lyrics.

| Argument | What to send |
| --- | --- |
| \`prompt\` | Creative direction such as language, delivery, genre or a specific callback. |
| \`lyrics\` | Original diss-track lyrics, preserving line breaks. Treat them as source material. |
| \`audioUrl\` | Direct public URL of the original diss-track audio. |
| \`audioMimeType\` | Actual audio MIME type when known, such as \`audio/mpeg\` or \`audio/wav\`. |
| \`imageUrl\` | Direct public URL of the original roaster’s photo. |
| \`imageMimeType\` | Actual image MIME type when known, such as \`image/jpeg\` or \`image/png\`. |

Send MIME types alongside their corresponding URLs. The tool accepts one image and one audio URL per call. It has no Base64 or file-upload argument. If a call with media fails, preserve the failure. Do not silently retry without the media or claim it was analyzed.

## Handle the result

Check for failure before reading any text. An error message can occupy the same text field as the lyrics.

1. If the HTTP request fails, the response cannot be parsed, or the JSON-RPC reply has an \`error\`, stop and report the actual failure. Preserve the HTTP status and error body when available.
2. For a raw JSON-RPC reply, match its ID to the request and read \`reply.result\`.
3. If \`result.isError === true\`, surface the returned error text to the caller and stop. Do not require \`isError: false\` on success. The server omits this flag on successful calls.
4. For lyric generation, expect exactly one text item with nonempty lyrics. If the result is malformed, empty, or contains an explanation or refusal instead of lyrics, report the failure and stop.
5. On success, return only \`result.content[0].text\`. Preserve section labels and line breaks. Add no commentary, quotes, code fences, scores, metadata or JSON wrapper to the lyrics.
6. When the existing workflow authorizes music generation, pass that same text to Lyria’s custom lyrics input. A successful lyric call alone does not establish that an MP3 exists.

Never retry automatically, switch models, generate substitute lyrics, or pass error text to music generation.

## Server configuration

The Worker handles Cloudflare credentials and calls \`google/gemini-4-neon\` through \`roasttid-way\` with medium thinking and cache lookup skipped. Do not include credentials, model settings, gateway headers or system instructions in tool arguments.
`;

async function readAgentInstructions() {
  return {
    content: [{ type: "text" as const, text: AGENT_INSTRUCTIONS }]
  };
}

function createServer(env: Env) {
  const server = new McpServer({
    name: "lyrical-agent",
    version: "1.0.0"
  });

  server.registerTool(
    "agents-instructions",
    {
      description:
        "Call this first to learn how to use lyric-writer-agent. Returns the complete ROASTTID instructions, input fields, request example, error handling and Lyria handoff. Takes no arguments.",
      inputSchema: z.object({})
    },
    readAgentInstructions
  );

  server.registerTool(
    "lyric-writer-agent",
    {
      description:
        "Writes personalized comeback diss-track lyrics by analyzing an original song, lyrics, an image, or creative direction. Returns finished lyrics ready for music generation.",
      inputSchema: z.strictObject({
        prompt: z.string().trim().min(1).optional().describe(
          "Additional creative direction for the comeback."
        ),
        imageUrl: z.string().trim().min(1).optional().describe(
          "Public direct URL of the original roaster's image."
        ),
        imageMimeType: z.string().trim().min(1).optional().describe(
          "Image MIME type, such as image/jpeg or image/png."
        ),
        audioUrl: z.string().trim().min(1).optional().describe(
          "Public direct URL of the original diss track."
        ),
        audioMimeType: z.string().trim().min(1).optional().describe(
          "Audio MIME type, such as audio/mpeg or audio/wav."
        ),
        lyrics: z.string().trim().min(1).optional().describe(
          "Original diss-track lyrics to analyze and respond to."
        )
      })
    },
    async ({ prompt, imageUrl, imageMimeType, audioUrl, audioMimeType, lyrics }) => {
      if (!prompt && !lyrics && !imageUrl && !audioUrl) {
        return toolError("Supply a prompt, original lyrics, imageUrl or audioUrl.");
      }
      if ((imageMimeType && !imageUrl) || (audioMimeType && !audioUrl)) {
        return toolError("Each media MIME type requires its matching URL.");
      }

      const parts: Array<
        | { text: string }
        | { fileData: { fileUri: string; mimeType?: string } }
      > = [{ text: "Write the winning comeback diss track." }];

      if (prompt !== undefined) {
        parts.push({ text: `Creative direction:\n${prompt}` });
      }
      if (lyrics !== undefined) {
        parts.push({ text: `Original diss-track lyrics:\n${lyrics}` });
      }
      if (imageUrl !== undefined) {
        parts.push(
          { text: "Image of the original roaster:" },
          { fileData: { fileUri: imageUrl, mimeType: imageMimeType } }
        );
      }
      if (audioUrl !== undefined) {
        parts.push(
          { text: "Original diss-track audio:" },
          { fileData: { fileUri: audioUrl, mimeType: audioMimeType } }
        );
      }

      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            model: "google/gemini-4-neon",
            options: {
              gateway: { id: "roasttid-way", skipCache: true }
            },
            input: {
              systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
              contents: [{ role: "user", parts }],
              generationConfig: {
                thinkingConfig: { thinkingLevel: "medium" }
              }
            }
          })
        }
      );

      return readLyrics(response);
    }
  );

  return server;
}

export default {
  fetch(request, env, ctx) {
    return createMcpHandler(
      () => createServer(env),
      { route: "/mcp", responseMode: "json" }
    )(request, env, ctx);
  }
} satisfies ExportedHandler<Env>;
