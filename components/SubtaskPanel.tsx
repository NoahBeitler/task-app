"use client";

import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/hooks/use-toast";

// One step of a task, as stored in the "subtasks" table (migration 9).
interface Subtask {
  subtask_id: string;
  task_id: string;
  title: string;
  position: number;
  completed: boolean;
  created_by_ai: boolean;
}

const BREAKDOWN_ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/break-down-task`;

export default function SubtaskPanel({ taskId }: { taskId: string }) {
  const { session } = useAuth();
  const { toast } = useToast();
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [loading, setLoading] = useState(false);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );

  // Load this task's steps.
  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from("subtasks")
        .select("*")
        .eq("task_id", taskId)
        .order("position", { ascending: true });
      if (error) {
        console.error("Error loading subtasks:", error.message);
        return;
      }
      setSubtasks(data ?? []);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  // Ask the Edge Function to have OpenAI break the task into steps.
  const breakDown = async () => {
    if (!session?.access_token) return;
    try {
      setLoading(true);
      const response = await fetch(BREAKDOWN_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ task_id: taskId }),
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      setSubtasks(data.subtasks);
      toast({
        title: "✨ Task broken down",
        description: `${data.subtasks.length} steps added`,
      });
    } catch (error: any) {
      toast({
        title: "❌ Breakdown failed",
        description: error.message || "Could not break down the task",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Tick or untick a step.
  const toggle = async (subtask: Subtask, completed: boolean) => {
    setSubtasks((current) =>
      current.map((s) =>
        s.subtask_id === subtask.subtask_id ? { ...s, completed } : s
      )
    );
    const { error } = await supabase
      .from("subtasks")
      .update({ completed })
      .eq("subtask_id", subtask.subtask_id);
    if (error) {
      // Put the checkbox back if saving failed.
      setSubtasks((current) =>
        current.map((s) =>
          s.subtask_id === subtask.subtask_id
            ? { ...s, completed: !completed }
            : s
        )
      );
      toast({
        title: "❌ Could not save",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const done = subtasks.filter((s) => s.completed).length;

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex items-center justify-between">
        <Label>
          Steps{" "}
          {subtasks.length > 0 && (
            <span className="text-sm font-normal text-gray-500">
              ({done} of {subtasks.length} done)
            </span>
          )}
        </Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={breakDown}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {subtasks.length > 0 ? "Redo with AI" : "Break down with AI"}
        </Button>
      </div>

      {subtasks.length === 0 ? (
        <p className="text-sm text-gray-500">
          No steps yet. Let AI split this task into small steps.
        </p>
      ) : (
        <ul className="space-y-2">
          {subtasks.map((subtask) => (
            <li key={subtask.subtask_id} className="flex items-center space-x-2">
              <Checkbox
                checked={subtask.completed}
                onCheckedChange={(checked) =>
                  toggle(subtask, checked as boolean)
                }
              />
              <span
                className={
                  subtask.completed ? "text-gray-400 line-through" : ""
                }
              >
                {subtask.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
