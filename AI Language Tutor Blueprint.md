# 🌐 LinguaAI — AI Language Tutor App
### Complete Project Blueprint: From Scratch to Deployment

> **Goal:** A mobile app where users practice a foreign language through real-time, spoken conversations with an AI tutor that corrects grammar and responds naturally.  
> **Platform:** iOS & Android (React Native / Expo)  
> **Status:** MVP Build

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Repository Structure](#3-repository-structure)
4. [Environment Variables](#4-environment-variables)
5. [Database Schema](#5-database-schema)
6. [Backend — Supabase Edge Function](#6-backend--supabase-edge-function)
7. [Frontend — React Native Screens](#7-frontend--react-native-screens)
8. [Audio Pipeline](#8-audio-pipeline)
9. [AI System Prompt](#9-ai-system-prompt)
10. [Development Phases](#10-development-phases)
11. [Running the Project Locally](#11-running-the-project-locally)
12. [Testing Strategy](#12-testing-strategy)
13. [Deployment](#13-deployment)
14. [Performance & Latency](#14-performance--latency)
15. [Roadmap — Post-MVP](#15-roadmap--post-mvp)

---

## 1. Project Overview

LinguaAI is a conversational language learning app powered by a full AI voice pipeline:

```
User speaks → STT (Deepgram) → LLM (GPT-4o) → TTS (ElevenLabs) → User hears
```

The AI acts as a native-speaking tutor. It responds naturally in the target language, and if the user makes a grammar or vocabulary mistake, it gently corrects them inline — without breaking the flow of conversation.

**Core user journey:**
1. Sign up → choose target language + proficiency level
2. Start a new conversation (choose a topic or free chat)
3. Press the mic button → speak → hear the AI respond
4. See grammar corrections appear subtly below your message
5. Keep talking until the session ends

---

## 2. Technology Stack

| Layer | Technology | Why |
|---|---|---|
| **Mobile Frontend** | React Native + Expo (managed workflow) | Cross-platform, simplifies audio/hardware access |
| **Auth + Database** | Supabase (PostgreSQL + Auth) | Instant backend, real-time, Row Level Security built in |
| **File Storage** | Supabase Storage | Store audio recordings if needed |
| **Serverless Logic** | Supabase Edge Functions (Deno/TypeScript) | API keys never touch the client |
| **LLM** | OpenAI GPT-4o | Best conversational quality, fast response times |
| **Speech-to-Text** | Deepgram Nova-2 | Industry-leading accuracy, ~300ms latency |
| **Text-to-Speech** | ElevenLabs | Most natural-sounding voices, multilingual |
| **Navigation** | React Navigation v6 | Stack + tab navigation |
| **State Management** | Zustand | Lightweight, no boilerplate |
| **Audio** | expo-av | Recording + playback on iOS and Android |

---

## 3. Repository Structure

```
lingua-ai/
├── app.json                          # Expo config
├── package.json
├── tsconfig.json
├── .env.example                      # Required env vars (never commit .env)
│
├── supabase/
│   ├── config.toml                   # Supabase local config
│   ├── migrations/
│   │   └── 001_initial_schema.sql    # All DB tables + RLS policies
│   └── functions/
│       └── converse/
│           └── index.ts              # The main Edge Function
│
├── src/
│   ├── lib/
│   │   ├── supabase.ts               # Supabase client singleton
│   │   └── store.ts                  # Zustand global store
│   │
│   ├── screens/
│   │   ├── Auth.tsx                  # Login / Sign-up
│   │   ├── Home.tsx                  # Dashboard + conversation list
│   │   ├── Conversation.tsx          # Core voice chat screen
│   │   └── Settings.tsx              # Language + level preferences
│   │
│   ├── components/
│   │   ├── MicButton.tsx             # Animated record button
│   │   ├── MessageBubble.tsx         # Chat bubble + correction card
│   │   ├── CorrectionCard.tsx        # Grammar correction display
│   │   └── LoadingIndicator.tsx      # "Thinking..." overlay
│   │
│   ├── navigation/
│   │   └── AppNavigator.tsx          # Stack + auth gate
│   │
│   ├── hooks/
│   │   ├── useAudioRecorder.ts       # Record/stop/upload logic
│   │   └── useConversation.ts        # Message fetching + state
│   │
│   └── types/
│       └── index.ts                  # TypeScript interfaces
│
└── assets/
    ├── icon.png
    └── splash.png
```

---

## 4. Environment Variables

Create a `.env` file at the project root. **Never commit this file.**

```bash
# .env.example

# Supabase (client-safe)
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# ⬇️ The following are set in Supabase Edge Function secrets only
# They are NEVER placed in the React Native app

OPENAI_API_KEY=sk-...
DEEPGRAM_API_KEY=...
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM   # Default: Rachel (English)
```

Set Edge Function secrets via Supabase CLI:
```bash
supabase secrets set OPENAI_API_KEY=sk-...
supabase secrets set DEEPGRAM_API_KEY=...
supabase secrets set ELEVENLABS_API_KEY=...
```

---

## 5. Database Schema

Run this migration in your Supabase dashboard or via CLI (`supabase db push`).

```sql
-- 001_initial_schema.sql

-- Extend Supabase auth with a profiles table
CREATE TABLE public.users (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email        TEXT NOT NULL,
  target_language    TEXT NOT NULL DEFAULT 'Spanish',
  proficiency_level  TEXT NOT NULL DEFAULT 'Beginner'
                     CHECK (proficiency_level IN ('Beginner', 'Intermediate', 'Advanced')),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Conversation sessions
CREATE TABLE public.conversations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  topic      TEXT NOT NULL DEFAULT 'Free conversation',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Individual messages within a conversation
CREATE TABLE public.messages (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id     UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  role                TEXT NOT NULL CHECK (role IN ('user', 'ai')),
  content             TEXT NOT NULL,
  grammar_correction  TEXT,           -- Nullable: only populated when AI finds an error
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- Row Level Security (RLS)
-- Users can only read/write their own data
-- ─────────────────────────────────────────────

ALTER TABLE public.users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages     ENABLE ROW LEVEL SECURITY;

-- users: own row only
CREATE POLICY "users_own_row" ON public.users
  USING (auth.uid() = id);

-- conversations: own conversations only
CREATE POLICY "conversations_own" ON public.conversations
  USING (auth.uid() = user_id);

-- messages: only messages in own conversations
CREATE POLICY "messages_own_conversations" ON public.messages
  USING (
    conversation_id IN (
      SELECT id FROM public.conversations WHERE user_id = auth.uid()
    )
  );

-- Auto-create user profile on sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

---

## 6. Backend — Supabase Edge Function

**File:** `supabase/functions/converse/index.ts`

This single function handles the entire voice pipeline:  
`audio → STT → LLM → TTS → response`

```typescript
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
  const transcript = dgData.results.channels[0].alternatives[0].transcript;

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
```

---

## 7. Frontend — React Native Screens

### `src/lib/supabase.ts`

```typescript
import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const supabase = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
    },
  }
);
```

### `src/screens/Auth.tsx`

```typescript
// Email/password sign-in and sign-up
// On successful auth → navigate to Home
// On first sign-up → users table row is auto-created via DB trigger
```

Key logic:
- Use `supabase.auth.signInWithPassword()` and `supabase.auth.signUp()`
- Listen to `supabase.auth.onAuthStateChange()` to auto-navigate
- Show validation errors inline (not as alerts)

### `src/screens/Home.tsx`

```typescript
// Greeting: "Ready to practice Spanish, [name]?"
// List past conversations from `conversations` table
// "Start New Conversation" button → modal to pick a topic
// Settings gear → navigate to Settings screen
```

Topics to offer (pre-set):
- Free conversation
- Ordering at a restaurant
- Asking for directions
- Shopping at the market
- Booking a hotel
- Talking about your family

### `src/screens/Conversation.tsx` — Core Screen

```typescript
// State:
// - messages: Message[]        — chat history
// - micState: 'idle' | 'recording' | 'processing'
// - isPlaying: boolean

// Layout:
// - ScrollView of MessageBubble components (auto-scroll to bottom)
// - CorrectionCard appears below user bubble when grammar_correction is set
// - MicButton at the bottom center
```

**Mic button states:**

| State | Visual | Label |
|---|---|---|
| `idle` | Blue mic icon | "Tap to speak" |
| `recording` | Pulsing red circle | "Listening…" |
| `processing` | Spinning indicator | "Thinking…" |

**On mic button press:**
1. Start recording (`expo-av`)
2. On second press (or 30s timeout): stop recording
3. Upload audio to Edge Function
4. Set state to `processing`
5. On response: decode `audio_base64` → play audio
6. Add AI message bubble to chat
7. Return to `idle`

### `src/screens/Settings.tsx`

```typescript
// Dropdowns:
//   Target Language: Spanish | French | Japanese | Arabic | Portuguese | Mandarin
//   Proficiency Level: Beginner | Intermediate | Advanced
//
// On save: UPDATE users SET target_language=..., proficiency_level=... WHERE id=auth.uid()
// Sign Out button: supabase.auth.signOut()
```

---

## 8. Audio Pipeline

### Recording (`src/hooks/useAudioRecorder.ts`)

```typescript
import { Audio } from "expo-av";

export const useAudioRecorder = () => {
  const [recording, setRecording] = useState<Audio.Recording | null>(null);

  const startRecording = async () => {
    await Audio.requestPermissionsAsync();
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true });

    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    setRecording(recording);
  };

  const stopRecording = async (): Promise<string | null> => {
    if (!recording) return null;
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    setRecording(null);
    return uri;
  };

  return { startRecording, stopRecording, isRecording: !!recording };
};
```

### Playback

```typescript
const playAudioFromBase64 = async (base64: string) => {
  const uri = `data:audio/mp3;base64,${base64}`;
  const { sound } = await Audio.Sound.createAsync({ uri });
  await sound.playAsync();
  sound.setOnPlaybackStatusUpdate((status) => {
    if (status.isLoaded && status.didJustFinish) {
      sound.unloadAsync();
      setMicState("idle");  // ready for next turn
    }
  });
};
```

### Uploading to Edge Function

```typescript
const callConverse = async (audioUri: string) => {
  const formData = new FormData();
  formData.append("audio", { uri: audioUri, name: "voice.m4a", type: "audio/m4a" } as any);
  formData.append("conversation_id", currentConversationId);
  formData.append("target_language", userProfile.target_language);
  formData.append("proficiency_level", userProfile.proficiency_level);

  const { data, error } = await supabase.functions.invoke("converse", {
    body: formData,
  });

  return data; // { transcript, ai_text, grammar_correction, audio_base64 }
};
```

---

## 9. AI System Prompt

The system prompt is the most important tuning surface. Keep iterating on it.

```
You are a friendly and encouraging language tutor helping a {LEVEL} student practice {LANGUAGE}.

RULES:
1. Always respond in {LANGUAGE}, even if the student writes in English.
2. Keep responses short: 2–4 sentences. Do not lecture.
3. If the student made a grammatical or vocabulary error:
   - First, respond naturally to what they said.
   - Then, on a new line, include EXACTLY: [Correction: {the corrected sentence}]
4. If the student's meaning was unclear, ask a clarifying follow-up question.
5. Be warm, patient, and consistently encouraging.
6. Never correct more than one mistake per turn — pick the most important one.
7. Occasionally introduce new vocabulary naturally in your response.

PERSONA:
You are a native speaker who has lived in the country your whole life. 
You love helping people learn your language and culture.
```

---

## 10. Development Phases

### ✅ Phase 1 — Foundation & Authentication

- [ ] Initialize Expo project: `npx create-expo-app lingua-ai --template blank-typescript`
- [ ] Install dependencies (see package.json below)
- [ ] Set up Supabase project at [supabase.com](https://supabase.com)
- [ ] Run SQL migration in Supabase dashboard
- [ ] Build Auth screen (login + sign-up)
- [ ] Confirm user profile auto-creates via DB trigger
- [ ] Set up React Navigation with auth gate

**Key packages to install:**
```bash
npx expo install expo-av @supabase/supabase-js @react-native-async-storage/async-storage
npm install @react-navigation/native @react-navigation/stack zustand
npx expo install react-native-screens react-native-safe-area-context
```

---

### ✅ Phase 2 — Text-Based AI

- [ ] Build chat UI (MessageBubble, ScrollView, text input)
- [ ] Create Supabase Edge Function (`supabase/functions/converse/index.ts`)
- [ ] Wire text input → Edge Function → render AI response
- [ ] Tune the system prompt for natural language teaching
- [ ] Display `grammar_correction` below user message if present
- [ ] Test: does the AI maintain context across messages?

---

### ✅ Phase 3 — Voice Integration

- [ ] Add microphone permissions in `app.json`:

```json
{
  "expo": {
    "plugins": [
      ["expo-av", { "microphonePermission": "Allow LinguaAI to use your microphone to practice speaking." }]
    ]
  }
}
```

- [ ] Implement `useAudioRecorder` hook
- [ ] Update Edge Function to accept audio (FormData) and call Deepgram
- [ ] Integrate ElevenLabs TTS into Edge Function
- [ ] Wire Conversation screen mic button to full pipeline
- [ ] Implement `playAudioFromBase64` and auto-playback on response
- [ ] Test full loop on a physical device (not simulator)

---

### ✅ Phase 4 — Polish & Deployment

- [ ] Add animated "Listening…" indicator (pulsing ring)
- [ ] Add "Thinking…" indicator (spinner + subtle overlay)
- [ ] Grammar correction card: subtle, non-intrusive styling
- [ ] Add 30-second recording timeout with automatic submission
- [ ] Handle edge cases: no speech detected, network error, API timeout
- [ ] Add conversation topic selector on Home screen
- [ ] Test on both iOS and Android physical devices
- [ ] Measure STT → LLM → TTS round-trip latency (target: < 4 seconds)
- [ ] App Store + Google Play submission

---

## 11. Running the Project Locally

### Prerequisites

- Node.js 18+
- Expo CLI: `npm install -g expo-cli`
- Supabase CLI: `brew install supabase/tap/supabase`
- An OpenAI, Deepgram, and ElevenLabs account

### Steps

```bash
# 1. Clone and install
git clone https://github.com/your-org/lingua-ai.git
cd lingua-ai
npm install

# 2. Set up environment
cp .env.example .env
# Fill in your Supabase URL + anon key in .env

# 3. Start Supabase locally (optional, or use hosted project)
supabase start
supabase db push  # runs migrations

# 4. Set Edge Function secrets
supabase secrets set OPENAI_API_KEY=sk-...
supabase secrets set DEEPGRAM_API_KEY=...
supabase secrets set ELEVENLABS_API_KEY=...

# 5. Deploy Edge Function
supabase functions deploy converse

# 6. Start the Expo dev server
npx expo start

# Scan QR code with Expo Go on your phone
# Or press 'i' for iOS simulator, 'a' for Android emulator
```

---

## 12. Testing Strategy

### Unit Tests
- Test `grammarCorrection` parsing logic (extract `[Correction: ...]` from LLM output)
- Test audio upload FormData construction
- Test Supabase query helpers

### Integration Tests
- Test Edge Function with a pre-recorded audio file
- Verify STT returns correct transcript
- Verify messages are saved to correct conversation

### Manual QA Checklist (Physical Device)
```
[ ] Sign up → profile created in DB
[ ] Start conversation → conversation row created
[ ] Speak → transcript appears in chat
[ ] AI responds in correct language
[ ] AI response audio plays automatically
[ ] Grammar correction appears (try making a deliberate mistake)
[ ] Mic returns to idle after AI finishes speaking
[ ] Change language in Settings → next conversation uses new language
[ ] Sign out → auth state cleared, redirected to login
[ ] Kill app + reopen → still logged in (session persisted)
```

---

## 13. Deployment

### iOS (App Store)

```bash
# Build for iOS
eas build --platform ios --profile production

# Submit to App Store Connect
eas submit --platform ios
```

Required in `app.json`:
```json
{
  "expo": {
    "ios": {
      "bundleIdentifier": "com.yourcompany.linguaai",
      "buildNumber": "1"
    }
  }
}
```

### Android (Google Play)

```bash
# Build for Android
eas build --platform android --profile production

# Submit to Google Play
eas submit --platform android
```

Required in `app.json`:
```json
{
  "expo": {
    "android": {
      "package": "com.yourcompany.linguaai",
      "versionCode": 1
    }
  }
}
```

### Supabase Edge Function (Production)

```bash
supabase functions deploy converse --project-ref your-project-ref
```

---

## 14. Performance & Latency

The target round-trip time (user stops speaking → AI audio starts playing) is **under 4 seconds**.

| Step | Target Latency | Service |
|---|---|---|
| Audio upload | ~200ms | React Native → Supabase Edge |
| Speech-to-Text | ~300ms | Deepgram Nova-2 |
| LLM response | ~1,500ms | GPT-4o |
| Text-to-Speech | ~800ms | ElevenLabs |
| Audio decode + play | ~100ms | expo-av |
| **Total** | **~3,000ms** | |

**Optimization tips:**
- Stream TTS audio (ElevenLabs supports streaming) — start playback before full audio arrives
- Cache the Supabase client — don't recreate it per-request
- Use Deepgram's WebSocket API for real-time STT (Phase 2 upgrade)
- Pre-warm Edge Functions by calling them periodically

---

## 15. Roadmap — Post-MVP

| Feature | Priority | Notes |
|---|---|---|
| Streaming audio (ElevenLabs) | High | Reduces perceived latency by 1–2s |
| Real-time STT (Deepgram WebSocket) | High | Near-instant transcription |
| Pronunciation scoring | Medium | Deepgram's `detect_language` + phoneme analysis |
| Vocabulary flashcard review | Medium | Pull common mistakes from `grammar_correction` column |
| Multiple AI personas / tutors | Medium | Different voices, teaching styles |
| Progress dashboard | Medium | Conversations per week, corrections over time |
| Offline mode | Low | Cache last conversation for review |
| Group conversation rooms | Low | Multiple learners with one AI tutor |
| Subscription / paywall | When ready | RevenueCat for in-app purchases |

---

## License

MIT — see `LICENSE` file.

---

*Last updated: March 2026 | Built with React Native, Supabase, OpenAI, Deepgram, ElevenLabs*
