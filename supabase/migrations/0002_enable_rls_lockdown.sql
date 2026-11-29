-- Lock down Supabase PostgREST by enabling RLS with no public policies
-- and revoking direct anon/authenticated table privileges across all 10 tables.
-- Server-side Next.js access connects via DATABASE_URL (privileged Postgres role).

ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_changes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.cohorts,
  public.cohort_unlocks,
  public.people,
  public.task_edits,
  public.settings,
  public.completions,
  public.events,
  public.payments,
  public.audit,
  public.membership_changes
FROM anon, authenticated;
