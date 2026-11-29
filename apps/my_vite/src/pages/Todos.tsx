// apps/my_vite/src/pages/Todos.tsx
import { API } from "@domo/config";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

export interface TodoItem {
  id: string;
  userId?: string;
  title: string;
  description?: string;
  isComplete: boolean;
}

type TodoFormValues = {
  title: string;
  description: string;
};

const EMPTY_FORM: TodoFormValues = {
  title: "",
  description: "",
};

function Todos() {
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [formState, setFormState] = useState<TodoFormValues>(EMPTY_FORM);

  // 1. Fetch Todos (GET /api/todos)
  const {
    data: todos = [],
    isLoading,
    isError,
    error,
  } = useQuery<TodoItem[]>({
    queryKey: ["todos"],
    queryFn: async () => {
      const res = await API.get("/todos");
      if (Array.isArray(res)) return res;
      if (res && typeof res === "object") {
        const record = res as { todos?: TodoItem[]; data?: TodoItem[] };
        if (Array.isArray(record.todos)) return record.todos;
        if (Array.isArray(record.data)) return record.data;
      }
      return [];
    },
  });

  // 2. Create Todo Mutation (POST /api/todos)
  const createMutation = useMutation({
    mutationFn: async (newTodo: TodoFormValues) => {
      await API.post("/todos", { ...newTodo, isComplete: false });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["todos"] });
      handleCloseModal();
    },
  });

  // 3. Update Todo / Toggle Completion Mutation (PUT /api/todos/{id})
  const updateMutation = useMutation({
    mutationFn: async (updated: TodoItem) => {
      await API.put(`/todos/${updated.id}`, updated);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["todos"] });
      handleCloseModal();
    },
  });

  // 4. Delete Todo Mutation (DELETE /api/todos/{id})
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await API.delete(`/todos/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["todos"] });
    },
  });

  function handleOpenCreate() {
    setEditingTodo(null);
    setFormState(EMPTY_FORM);
    setIsCreating(true);
  }

  function handleStartEdit(todo: TodoItem) {
    setIsCreating(false);
    setEditingTodo(todo);
    setFormState({
      title: todo.title ?? "",
      description: todo.description ?? "",
    });
  }

  function handleCloseModal() {
    setIsCreating(false);
    setEditingTodo(null);
    setFormState(EMPTY_FORM);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingTodo) {
      updateMutation.mutate({
        ...editingTodo,
        title: formState.title,
        description: formState.description,
      });
    } else {
      createMutation.mutate(formState);
    }
  }

  function handleToggleComplete(todo: TodoItem) {
    updateMutation.mutate({
      ...todo,
      isComplete: !todo.isComplete,
    });
  }

  function handleDelete(todo: TodoItem) {
    if (window.confirm(`Delete task "${todo.title}"?`)) {
      deleteMutation.mutate(todo.id);
    }
  }

  const isModalOpen = isCreating || editingTodo !== null;
  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <main className="container min-h-screen mx-auto px-4 py-20 space-y-8">
      {/* Header & New Todo Button */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col items-center">
          <h1 className="text-3xl font-bold text-dark-hard dark:text-dark-light">
            My Todos
          </h1>
          <p className="text-sm text-dark dark:text-dark-light mt-1">
            Manage your daily tasks, track completion, and add detailed
            descriptions.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-blue-500 self-start md:self-auto"
        >
          + Add Todo
        </button>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-lg bg-dark-hard p-6 text-dark-light shadow-xl border border-dark-soft space-y-4"
          >
            <h3 className="text-xl font-bold text-white">
              {editingTodo ? "Edit Todo" : "Create New Todo"}
            </h3>

            <div>
              <label
                htmlFor="todo-title"
                className="block text-xs mb-1 font-medium text-dark-light"
              >
                Title
              </label>
              <input
                id="todo-title"
                type="text"
                required
                placeholder="Task title..."
                value={formState.title}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, title: e.target.value }))
                }
                className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="todo-description"
                className="block text-xs mb-1 font-medium text-dark-light"
              >
                Description
              </label>
              <textarea
                id="todo-description"
                rows={4}
                placeholder="Add task details or notes..."
                value={formState.description}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, description: e.target.value }))
                }
                className="w-full rounded border border-dark-soft bg-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded border border-dark-soft px-4 py-2 text-sm hover:bg-white/10 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition"
              >
                {isSaving
                  ? "Saving..."
                  : editingTodo
                    ? "Save Changes"
                    : "Create Task"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Todo List Grid */}
      {isLoading && <p className="text-dark-soft">Loading todos...</p>}

      {isError && (
        <p className="text-red-500">
          {(error as { message?: string })?.message || "Failed to load todos."}
        </p>
      )}

      {!isLoading &&
        !isError &&
        (todos.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {todos.map((todo) => (
              <div
                key={todo.id}
                className={`flex flex-col justify-between rounded-lg border p-4 shadow transition ${
                  todo.isComplete
                    ? "border-green-500/30 bg-green-500/5 opacity-80"
                    : "border-dark-soft/30 bg-white/5"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      className={`font-semibold text-lg text-dark-hard dark:text-dark-light wrap-break-word ${
                        todo.isComplete ? "line-through text-dark-soft" : ""
                      }`}
                    >
                      {todo.title}
                    </h3>
                    <input
                      type="checkbox"
                      checked={todo.isComplete}
                      onChange={() => handleToggleComplete(todo)}
                      className="size-5 shrink-0 accent-blue-600 cursor-pointer mt-1"
                      title={
                        todo.isComplete ? "Mark incomplete" : "Mark complete"
                      }
                    />
                  </div>

                  {todo.description ? (
                    <p className="text-sm text-dark-hard/80 dark:text-dark-light/80 whitespace-pre-wrap">
                      {todo.description}
                    </p>
                  ) : (
                    <p className="text-xs italic text-dark-soft">
                      No description provided.
                    </p>
                  )}
                </div>

                <div className="flex justify-end space-x-2 border-t border-dark-soft/20 pt-3 mt-4">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(todo)}
                    className="rounded bg-blue-600/80 px-3 py-1 text-xs font-semibold text-white transition hover:bg-blue-600"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => handleDelete(todo)}
                    className="rounded bg-red-600/80 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-16 space-y-3">
            <p className="text-dark dark:text-dark-light">
              No todos found. Click "+ Add Todo" to create your first task.
            </p>
          </div>
        ))}
    </main>
  );
}

export { Todos };
