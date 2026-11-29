-- ==================================================
-- Shareable Read-Only Research Briefs Migration
-- ==================================================

CREATE TABLE IF NOT EXISTS public.shared_briefs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
    share_token TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    include_graph BOOLEAN NOT NULL DEFAULT true,
    include_activity BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    passcode_hash TEXT,
    max_views INTEGER,
    view_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_shared_briefs_token
    ON public.shared_briefs(share_token)
    WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_shared_briefs_task_active
    ON public.shared_briefs(task_id)
    WHERE is_active = true;

ALTER TABLE public.shared_briefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their own shared briefs" ON public.shared_briefs;
CREATE POLICY "Users can manage their own shared briefs"
    ON public.shared_briefs FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
