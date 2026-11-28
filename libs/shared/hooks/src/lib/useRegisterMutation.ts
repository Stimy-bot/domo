// libs/shared/hooks/src/lib/useRegisterMutation.ts
import { register } from '@domo/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

export function useRegisterMutation() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (credentials: Parameters<typeof register>[0]) => {
      const data = await register(credentials);
      return data;
    },
    onSuccess: (data) => {
      // Safely check if data and data.user exist before writing to query cache
      if (data?.user) {
        queryClient.setQueryData(['auth-user'], data.user);
      }
      navigate('/dashboard', { replace: true });
    },
    onError: (error: unknown) => {
      console.error('Registration failed:', error);
    },
  });
}
