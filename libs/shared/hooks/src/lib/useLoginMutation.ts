import { API } from '@domo/config';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

type LoginCredentials = {
  email: string;
  password: string;
};

type AuthResponse = {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string[];
  };
  accessToken: string;
  refreshToken: string;
};

export function useLoginMutation() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation<AuthResponse, Error, LoginCredentials>({
    mutationFn: async (credentials) => {
      // Your custom API instance handles baseURL, headers, and withCredentials: true automatically
      const data = await API.post<AuthResponse>('/auth/login', credentials);
      return data as unknown as AuthResponse;
    },
    onSuccess: (data) => {
      // Populate the React Query cache with the returned user profile immediately
      queryClient.setQueryData(['auth-user'], data.user);

      // Navigate to your protected dashboard or home view
      navigate('/dashboard', { replace: true });
    },
    onError: (error: unknown) => {
      console.error('Login mutation error:', error);
    },
  });
}
