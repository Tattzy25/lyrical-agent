              systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
              contents: [{ role: "user", parts }],
              generationConfig: {
                thinkingConfig: { thinkingLevel: "medium" }
              }
            }
          })
        }
      );

      const raw = await response.text();

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}\n${raw}`);
      }

      let data: GeminiResponse;
      try {
        data = JSON.parse(raw);
      } catch (error) {
        throw new Error(`${String(error)}\n${raw}`, { cause: error });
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
        if (part.thought !== undefined && typeof part.thought !== "boolean") {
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
        content: [{ type: "text" as const, text: generatedLyrics.trim() }]
      };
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
