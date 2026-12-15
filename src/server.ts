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
    async ({ prompt, imageUrl, imageMimeType, audioUrl, audioMimeType, lyrics }) => {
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

      const raw = await response.text();
      const failure = () => ({
        isError: true,
        content: [{ type: "text" as const, text: `HTTP ${response.status} ${response.statusText}\n${raw}` }]
      });

      if (!response.ok) return failure();

      const data: GeminiResponse = JSON.parse(raw);
      const song = data?.result?.candidates?.[0];

      if (!data?.success || data.errors?.length || data.result?.promptFeedback?.blockReason ||
          song?.finishReason !== "STOP") return failure();

      let text = "";
      for (const part of song.content.parts) {
        if (part.thought === true) continue;
        if (typeof part.text !== "string") return failure();
        text += part.text;
      }

      if (!text.trim()) return failure();
      return { content: [{ type: "text" as const, text: text.trim() }] };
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
