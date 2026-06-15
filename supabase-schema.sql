-- ══════════════════════════════════════════════════
--   Interpretree 口译成长树 — Supabase 数据库 Schema
--   在 Supabase SQL Editor 中执行此脚本
-- ══════════════════════════════════════════════════

-- ── 1. 用户进度表（主表）──
CREATE TABLE IF NOT EXISTS public.user_progress (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  tree_level INTEGER DEFAULT 0,
  tree_growth INTEGER DEFAULT 0,
  practice_count INTEGER DEFAULT 0,
  total_practice_count INTEGER DEFAULT 0,
  ability_profile JSONB DEFAULT '{"completeness":70,"accuracy":70,"fluency":70,"delivery":70,"terminology":70}'::jsonb,
  last_practice_date DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_progress_user_id ON public.user_progress(user_id);

-- ── 2. 练习记录表 ──
CREATE TABLE IF NOT EXISTS public.practice_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode VARCHAR(20) NOT NULL,
  material TEXT,
  score INTEGER,
  issue TEXT,
  ai_feedback TEXT,
  provider VARCHAR(30) DEFAULT 'minimax',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_practice_records_user_id ON public.practice_records(user_id);
CREATE INDEX IF NOT EXISTS idx_practice_records_created_at ON public.practice_records(created_at);

-- ── 3. AI 反馈历史表 ──
CREATE TABLE IF NOT EXISTS public.ai_feedback_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode VARCHAR(20) NOT NULL,
  source_text TEXT,
  student_text TEXT,
  ai_reply TEXT,
  score INTEGER,
  provider VARCHAR(30) DEFAULT 'minimax',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_feedback_history_user_id ON public.ai_feedback_history(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_feedback_history_created_at ON public.ai_feedback_history(created_at);

-- ── 4. 今日练习推荐表 ──
CREATE TABLE IF NOT EXISTS public.today_exercises (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise_data JSONB DEFAULT '{}'::jsonb,
  last_exercise_date DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_today_exercises_user_id ON public.today_exercises(user_id);

-- ── 5. Row Level Security (RLS) 策略 ──

ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_feedback_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.today_exercises ENABLE ROW LEVEL SECURITY;

-- 用户只能读写自己的数据
CREATE POLICY "Users can read own progress" ON public.user_progress
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own progress" ON public.user_progress
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own progress" ON public.user_progress
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can read own records" ON public.practice_records
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own records" ON public.practice_records
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own feedback" ON public.ai_feedback_history
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own feedback" ON public.ai_feedback_history
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own exercises" ON public.today_exercises
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own exercises" ON public.today_exercises
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own exercises" ON public.today_exercises
  FOR UPDATE USING (auth.uid() = user_id);

-- ── 6. Auth 邮箱验证码登录配置说明 ──
-- 
-- ⚠️ 重要：在 Supabase Dashboard 中完成以下配置：
--
-- ① 进入 Authentication → Providers → Email
--    ✅ 启用 "Email" provider
--    ✅ 勾选 "Allow users to sign up with email"
--    ✅ 勾选 "Enable OTP for email authentication"
--
-- ② 进入 Authentication → URL Configuration
--    Site URL: 填入你的网站地址（如 https://interpretree-stitch-site.vercel.app）
--    Redirect URLs: 填入相同的地址
--
-- ③ （可选）进入 Database → Replication
--    启用 auth schema 的 Realtime，以便实时同步登录状态
--
-- 完成以上配置后，用户就可以通过邮箱 + 验证码方式登录了！
