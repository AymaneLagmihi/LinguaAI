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
  EXCEPTION
    WHEN unique_violation THEN
      RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
