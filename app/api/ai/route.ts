import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { prompt, mode, action } = await req.json();

    if (!prompt?.trim()) {
      return NextResponse.json({ error: "Please type an idea first." }, { status: 400 });
    }

    if (action === "story") {
      if (!process.env.GROQ_API_KEY) {
        return NextResponse.json({
          scenes: [
            {
              narration: `Here is a quick look at ${prompt}.`,
              imagePrompt: `Cinematic wide shot of ${prompt}, dramatic lighting, high detail`,
            },
            {
              narration: `Every detail adds something interesting.`,
              imagePrompt: `Close up shot of ${prompt}, clear textures, natural light`,
            },
            {
              narration: `Now the main action happens.`,
              imagePrompt: `Dynamic scene of ${prompt}, warm colors, daylight`,
            },
            {
              narration: `That is the end of this short story.`,
              imagePrompt: `Calm ending scene of ${prompt}, soft warm light`,
            },
          ],
        });
      }

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                'Return valid JSON only with key "scenes" containing 4 objects, each with "narration" (short sentence under 18 words) and "imagePrompt" (detailed visual description, no text in image).',
            },
            {
              role: "user",
              content: `Make a 4-scene short video script about: ${prompt}`,
            },
          ],
          max_tokens: 500,
        }),
      });

      const data = await res.json();
      const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
      return NextResponse.json({ scenes: parsed.scenes || [] });
    }

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json({
        enhanced: `${prompt}, smooth camera movement, clear lighting, rich detail`,
      });
    }

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          {
            role: "system",
            content:
              "Make the user's video idea more detailed in one clear paragraph. Describe movement, lighting, and scene details. Return only the improved text.",
          },
          { role: "user", content: `Mode: ${mode}. Idea: ${prompt}` },
        ],
        max_tokens: 220,
      }),
    });

    const data = await res.json();
    return NextResponse.json({
      enhanced: data?.choices?.[0]?.message?.content?.trim() || prompt,
    });
  } catch {
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
