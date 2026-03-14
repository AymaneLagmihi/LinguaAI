import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const OPENAI_KEY      = Deno.env.get("OPENAI_API_KEY")!;
const DEEPGRAM_KEY    = Deno.env.get("DEEPGRAM_API_KEY")!;
const ELEVENLABS_KEY  = Deno.env.get("ELEVENLABS_API_KEY")!;
const ELEVENLABS_VOICE = Deno.env.get("ELEVENLABS_VOICE_ID") ?? "21m00Tcm4TlvDq8ikWAM";

serve(async (req) => {
  // ── 1. Parse incoming form data ──────────────────────────────────────────
  const formData = await req.formData();
  const audioFile       = formData.get("audio") as File;
  const conversationId  = formData.get("conversation_id") as string;
  const targetLanguage  = formData.get("target_language") as string ?? "Spanish";
  const proficiencyLevel = formData.get("proficiency_level") as string ?? "Beginner";

  // ── 2. Speech-to-Text via Deepgram Nova-2 ────────────────────────────────
  const dgResponse = await fetch(
    "https://api.deepgram.com/v1/listen?model=nova-2&language=auto",
    {
      method: "POST",
      headers: {
        "Authorization": `Token ${DEEPGRAM_KEY}`,
        "Content-Type": audioFile.type,
      },
      body: await audioFile.arrayBuffer(),
    }
  );
  const dgData = await dgResponse.json();
  const transcript = dgData.results?.channels?.[0]?.alternatives?.[0]?.transcript;

  if (!transcript?.trim()) {
    return new Response(JSON.stringify({ error: "No speech detected" }), { status: 400 });
  }

  // ── 3. Save user message to Supabase ─────────────────────────────────────
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  await supabase.from("messages").insert({
    conversation_id: conversationId,
    role: "user",
    content: transcript,
  });

  // ── 4. Fetch last 10 messages for context ────────────────────────────────
  const { data: recentMessages } = await supabase
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(10);

  const history = (recentMessages ?? []).reverse().map((m) => ({
    role: m.role === "ai" ? "assistant" : "user",
    content: m.content,
  }));

  // ── 5. Call GPT-4o ───────────────────────────────────────────────────────
  const systemPrompt = `You are a friendly and encouraging language tutor helping a 
${proficiencyLevel} student practice ${targetLanguage}.

Your rules:
1. Respond naturally to what the student said, continuing the conversation in ${targetLanguage}.
2. If the student made a grammar or vocabulary mistake, gently correct it at the END of your 
   response using this EXACT format on a new line: [Correction: {corrected sentence}]
3. Keep responses short (2-4 sentences) to maintain a conversational pace.
4. If the student writes in English, gently encourage them to try in ${targetLanguage}.
5. Be warm, patient, and encouraging at all times.`;

  const llmResponse = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENAI_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        ...history,
      ],
      max_tokens: 300,
      temperature: 0.7,
    }),
  });

  const llmData = await llmResponse.json();
  const fullResponse = llmData.choices[0].message.content as string;

  // ── 6. Parse correction from response ────────────────────────────────────
  const correctionMatch = fullResponse.match(/\[Correction:\s*(.+?)\]/s);
  const grammarCorrection = correctionMatch ? correctionMatch[1].trim() : null;
  const aiText = fullResponse.replace(/\[Correction:.*?\]/s, "").trim();

  // ── 7. Text-to-Speech via ElevenLabs ─────────────────────────────────────
  const ttsResponse = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": ELEVENLABS_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: aiText,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    }
  );

  const audioBuffer = await ttsResponse.arrayBuffer();
  const audioBase64 = btoa(String.fromCharCode(...new Uint8Array(audioBuffer)));

  // ── 8. Save AI message to Supabase ───────────────────────────────────────
  await supabase.from("messages").insert({
    conversation_id: conversationId,
    role: "ai",
    content: aiText,
    grammar_correction: grammarCorrection,
  });

  // ── 9. Return response to client ─────────────────────────────────────────
  return new Response(
    JSON.stringify({
      transcript,
      ai_text: aiText,
      grammar_correction: grammarCorrection,
      audio_base64: audioBase64,
    }),
    { headers: { "Content-Type": "application/json" } }
  );
});
