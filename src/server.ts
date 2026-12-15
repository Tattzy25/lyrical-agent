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
