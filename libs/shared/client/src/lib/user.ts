// libs/shared/client/src/lib/user.ts
import { API } from '@domo/config';
import type { GetUsersData, Role, User } from '@domo/types';
import type { QueryFunctionContext } from '@tanstack/react-query';

export const getUser = async () => API.get('/auth/me');

type UserUpdateData = Partial<User> & {
  password?: string;
  confirmPassword?: string;
};

export const update = async (id: string, data: UserUpdateData): Promise<User> => {
  const { password, confirmPassword, ...updateFields } = data;

  if (password || confirmPassword) {
    if (password !== confirmPassword) {
      throw new Error('Passwords do not match');
    }
    (updateFields as Record<string, unknown>).password = password;
  }

  // Matches ASP.NET Core: usersGroup.MapPut("/{id}", ...) under /api/users
  const response = await API.put(`/users/${id}`, updateFields);
  return response.data;
};

export const deleteAccount = async (userId: string) => {
  const response = await API.delete<User>(`/admin/users/${userId}`);
  return response.data;
};

export async function fetchUserByRole(role: Role) {
  const response = await API.get<{ role: Role }>(`/users/role/${role}`);
  return response.data;
}

export async function fetchCurrentUser(): Promise<User> {
  const response = await API.get<User>('/auth/me', { withCredentials: true }).catch((err) => {
    if (err.response?.status === 401) {
      const e: any = new Error('Unauthorized');
      e.status = 401;
      throw e;
    }
    throw err;
  });

  if (!response.data) throw new Error('Server returned no user data');
  return response.data;
}

export async function fetchUserById({
  queryKey,
}: QueryFunctionContext<['userById', string]>): Promise<User> {
  const [userId] = queryKey;
  const response = await API.get<User>(`/users/${userId}`);
  return response.data;
}

export async function toggleUserStatus(userId: string, isActive: boolean): Promise<User> {
  const response = await API.put<User>(`/users/${userId}`, { isActive });
  return response.data;
}

export const getUsers = async (data?: GetUsersData) => {
  return API.get('/users', { params: data });
};

export const getCurrentUser = async (): Promise<User> => {
  const response = await API.get<User>('/auth/me');
  return response.data;
};
