// apps/my_vite/src/pages/AdminUsers.tsx
import { API } from '@domo/config';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

interface AdminUserItem {
  id: string;
  fullName: string;
  email: string;
  bio: string;
  role: string[];
}

function AdminUsers() {
  const queryClient = useQueryClient();

  const { data: users = [], isLoading } = useQuery<AdminUserItem[]>({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const res = await API.get('/users');
      return Array.isArray(res) ? res : [];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (userId: string) => {
      await API.delete(`/admin/users/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  return (
    <main className='max-w-4xl h-screen mx-auto px-4 py-20 space-y-6'>
      <h1 className='text-3xl font-bold text-dark-hard dark:text-dark-light'>
        Admin: User Management
      </h1>
      {isLoading ? (
        <p>Loading users...</p>
      ) : (
        <div className='space-y-3'>
          {users.map((u) => (
            <div key={u.id} className='flex items-center justify-between p-4 border rounded-lg'>
              <div>
                <p className='font-semibold text-dark-hard dark:text-dark-light'>
                  Name: {u.fullName}
                </p>
                <p className='text-xs text-dark-hard dark:text-dark-light'>Email: {u.email}</p>
                <p className='text-xs text-dark-hard dark:text-dark-light'>
                  Roles: {u.role.join(', ')}
                </p>
              </div>
              <button
                type='button'
                onClick={() => {
                  if (window.confirm(`Delete ${u.email} and all their todos/contacts?`)) {
                    deleteMutation.mutate(u.id);
                  }
                }}
                className='bg-red-600 text-white px-3 py-1 rounded text-xs'
              >
                Delete User
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export { AdminUsers };
