-- Migration 9: AI task breakdown.
-- New table "subtasks": the steps OpenAI suggests for a task (and that the user ticks off).
-- New column "tasks.ai_breakdown_at": when the AI last broke this task into steps.

create table public.subtasks (
  subtask_id uuid default gen_random_uuid() primary key,
  -- The task this step belongs to. Deleting the task deletes its steps.
  task_id uuid not null references public.tasks(task_id) on delete cascade,
  -- The owner, copied from the task so Row Level Security can check it cheaply.
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  -- Order of the step within its task (1 = first).
  position integer not null default 0,
  completed boolean not null default false,
  -- true when OpenAI wrote the step.
  created_by_ai boolean not null default false,
  created_at timestamp with time zone default timezone('utc'::text, now())
);

-- Security: users can only see and change their own steps.
alter table public.subtasks enable row level security;

create policy "Users can CRUD own subtasks"
on public.subtasks for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- List a task's steps in order, quickly.
create index idx_subtasks_task_position
on public.subtasks(task_id, position);

-- When the AI last broke the task down (null = never).
alter table public.tasks
  add column ai_breakdown_at timestamp with time zone;
