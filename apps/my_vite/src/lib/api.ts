// apps/my_vite/src/lib/api.ts
export interface User {
  id: string;
  username: string;
  role?: string[];
}

export interface Todo {
  id: string;
  title: string;
  isComplete: boolean;
}

export interface ContactItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  category: string;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Request failed (${res.status})`);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  auth: {
    me: () => request<User>('/api/auth/user'),
    login: (data: { username: string; password: string }) =>
      request<User>('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
    register: (data: { username: string; password: string }) =>
      request<User>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  },
  todos: {
    list: () => request<Todo[]>('/api/todos'),
    create: (title: string) =>
      request<Todo>('/api/todos', {
        method: 'POST',
        body: JSON.stringify({ title, isComplete: false }),
      }),
    update: (todo: Todo) =>
      request<void>(`/api/todos/${todo.id}`, { method: 'PUT', body: JSON.stringify(todo) }),
    remove: (id: string) => request<void>(`/api/todos/${id}`, { method: 'DELETE' }),
  },
  contacts: {
    list: () => request<ContactItem[]>('/api/contacts'),
    create: (data: Omit<ContactItem, 'id'>) =>
      request<ContactItem>('/api/contacts', { method: 'POST', body: JSON.stringify(data) }),
    remove: (id: string) => request<void>(`/api/contacts/${id}`, { method: 'DELETE' }),
  },
};
