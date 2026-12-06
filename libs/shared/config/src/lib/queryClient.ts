// libs/shared/config/src/lib/queryClient.ts
import { QueryClient, useQuery } from '@tanstack/react-query';
import { API } from './apiClient';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

export default queryClient;

// A function to fetch the user profile / role using your configured Axios client
const fetchUserRole = async () => {
  // Calls your ASP.NET backend endpoint: GET /api/auth/me (or /api/users/me)
  const data = await API.get('/auth/user');
  return data;
};

// Custom hook for accessing the user role / session
export const useUserRole = () => {
  const {
    data: user,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['userRole'],
    queryFn: fetchUserRole,
    retry: 0,
    staleTime: 300000, // 5 minutes
    refetchOnWindowFocus: false, // Prevents 401 spam when switching tabs
    retryOnMount: false,
  });

  // Extract roles safely from your ASP.NET AppUser response structure
  const role = (user as { role?: string[] })?.role ?? [];

  return { user, role, error, isLoading };
};

export { queryClient };
