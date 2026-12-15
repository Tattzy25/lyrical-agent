import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

interface Env {
  CLOUDFLARE_ACCOUNT_ID: string;
  CLOUDFLARE_API_TOKEN: string;
}

interface GeminiResponse {
  success: boolean;
  errors: {
    code: number;
    message: string;
  }[];
  result: {
    candidates: {
      finishReason: string;
      content: {
        parts: {
          text: string;
          thought?: boolean;
        }[];
      };
    }[];
    promptFeedback?: {
      blockReason?: string;
    };
  };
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

Use appropriate song structure labels such as:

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

function createServer(env: Env) {
  const server = new McpServer({
    name: "lyrical-agent",
    version: "1.0.0"
  });

  server.registerTool(
    "lyric-writer-agent",
    {
      description:
        "Writes personalized comeback diss-track lyrics by analyzing an original song, lyrics, an image, or creative direction. Returns finished lyrics ready for music generation.",

      inputSchema: z.object({
        prompt: z.string().optional().describe(
          "Additional creative direction for the comeback."
        ),

        imageUrl: z.string().optional().describe(
          "Public direct URL of the original roaster's image."
        ),

        imageMimeType: z.string().optional().describe(
          "Image MIME type, such as image/jpeg or image/png."
        ),

        audioUrl: z.string().optional().describe(
          "Public direct URL of the original diss track."
        ),

        audioMimeType: z.string().optional().describe(
          "Audio MIME type, such as audio/mpeg or audio/wav."
        ),

        lyrics: z.string().optional().describe(
          "Original diss-track lyrics to analyze and respond to."
        )
      })
    },

    async ({
      prompt,
      imageUrl,
      imageMimeType,
      audioUrl,
      audioMimeType,
      lyrics
    }) => {
      const parts: Array<
        | { text: string }
        | {
            fileData: {
              fileUri: string;
              mimeType?: string;
            };
          }
      > = [
        {
          text: "Write the winning comeback diss track."
        }
      ];

      if (prompt !== undefined) {
        parts.push({
          text: `Creative direction:\n${prompt}`
        });
      }

      if (lyrics !== undefined) {
        parts.push({
          text: `Original diss-track lyrics:\n${lyrics}`
        });
      }

      if (imageUrl !== undefined) {
        parts.push(
          {
            text: "Image of the original roaster:"
          },
          {
            fileData: {
              fileUri: imageUrl,
              mimeType: imageMimeType
            }
          }
        );
      }

      if (audioUrl !== undefined) {
        parts.push(
          {
            text: "Original diss-track audio:"
          },
          {
            fileData: {
              fileUri: audioUrl,
              mimeType: audioMimeType
            }
          }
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
              gateway: {
                id: "roasttid-way",
                skipCache: true
              }
            },

            input: {
              systemInstruction: {
                parts: [
                  {
                    text: SYSTEM_INSTRUCTION
                  }
                ]
              },

              contents: [
                {
                  role: "user",
                  parts
                }
              ],

              generationConfig: {
                thinkingConfig: {
                  thinkingLevel: "medium"
                }
              }
            }
          })
        }
      );

      const raw = await response.text();

      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status} ${response.statusText}\n${raw}`
        );
      }

      let data: GeminiResponse;

      try {
        data = JSON.parse(raw);
      } catch (error) {
        throw new Error(
          `${String(error)}\n${raw}`,
          { cause: error }
        );
      }

      if (
        !data ||
        data.success !== true ||
        !Array.isArray(data.errors) ||
        data.errors.length > 0 ||
        !data.result
      ) {
        throw new Error(`Cloudflare response failure\n${raw}`);
      }

      if (data.result.promptFeedback?.blockReason) {
        throw new Error(`Gemini blocked generation\n${raw}`);
      }

      if (
        !Array.isArray(data.result.candidates) ||
        data.result.candidates.length !== 1
      ) {
        throw new Error(`Unexpected Gemini candidates\n${raw}`);
      }

      const candidate = data.result.candidates[0];

      if (!candidate || candidate.finishReason !== "STOP") {
        throw new Error(`Incomplete Gemini generation\n${raw}`);
      }

      if (
        !candidate.content ||
        !Array.isArray(candidate.content.parts) ||
        candidate.content.parts.length === 0
      ) {
        throw new Error(`Missing Gemini content\n${raw}`);
      }

      let generatedLyrics = "";

      for (const part of candidate.content.parts) {
        if (!part || typeof part.text !== "string") {
          throw new Error(`Invalid Gemini response part\n${raw}`);
        }

        if (
          part.thought !== undefined &&
          typeof part.thought !== "boolean"
        ) {
          throw new Error(`Invalid Gemini thought field\n${raw}`);
        }

        if (part.thought === true) {
          continue;
        }

        generatedLyrics += part.text;
      }

      if (!generatedLyrics.trim()) {
        throw new Error(`Empty lyrics returned by Gemini\n${raw}`);
      }

      return {
        content: [
          {
            type: "text" as const,
            text: generatedLyrics.trim()
          }
        ]
      };
    }
  );

  return server;
}

export default {
  fetch(request, env, ctx) {
    return createMcpHandler(
      () => createServer(env),
      {
        route: "/mcp",
        responseMode: "json"
      }
    )(request, env, ctx);
  }
} satisfies ExportedHandler<Env>;
