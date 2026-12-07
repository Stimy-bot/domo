// apps/my_start/src/routes/dashboard.tsx
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { useTRPC } from '../integrations/trpc/react';
import { getAvatar, getUsers, type UserDTO } from '../lib/auth-server-func';

export const Route = createFileRoute('/dashboard')({
  component: RouteComponent,
  loader: async () => {
    const [users, avatar] = await Promise.all([getUsers(), getAvatar().catch(() => null)]);

    if (!users) {
      throw redirect({ to: '/' });
    }

    return {
      users,
      avatar,
    };
  },
});

function RouteComponent() {
  const { users, avatar } = Route.useLoaderData();
  const queryClient = useQueryClient();

  // Track which user ID is currently being edited
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [bioText, setBioText] = useState<string>('');

  const trpc = useTRPC();
  const { data: userNameFromTRPC } = useQuery({
    ...trpc.people.currentUserName.queryOptions(),
  });

  // Mutation to update user bio via .NET API
  const updateBioMutation = useMutation({
    mutationFn: async ({ userId, bio }: { userId: string; bio: string }) => {
      const res = await fetch(`http://localhost:5000/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ bio }),
      });
      if (!res.ok) throw new Error('Failed to update bio');
      return res.json();
    },
    onSuccess: () => {
      // Invalidate queries or refresh data after successful edit
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setEditingUserId(null);
    },
  });

  const handleEditClick = (user: UserDTO) => {
    setEditingUserId(user.id);
    setBioText(user.bio ?? '');
  };

  const handleSave = (userId: string) => {
    updateBioMutation.mutate({ userId, bio: bioText });
  };

  return (
    <div className='flex flex-col items-center justify-center gap-6 p-6 max-w-4xl mx-auto'>
      <h1 className='text-4xl font-bold'>Dashboard</h1>

      {userNameFromTRPC && (
        <p className='text-lg'>User Name from TRPC: {JSON.stringify(userNameFromTRPC)}</p>
      )}

      {/* Database Users Section */}
      <div className='flex flex-col w-full mt-6'>
        <h2 className='text-2xl font-semibold mb-4 text-center'>Database Users ({users.length})</h2>
        {users.length === 0 ? (
          <div className='rounded-lg border border-slate-200 dark:border-slate-800 p-6 text-center text-gray-500 bg-white dark:bg-slate-900 shadow-sm'>
            No users found in database.
          </div>
        ) : (
          <div className='grid grid-cols-1 gap-3'>
            {users.map((user: UserDTO) => {
              const isEditing = editingUserId === user.id;

              return (
                <div
                  key={user.id}
                  className='rounded-lg border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all hover:shadow-md'
                >
                  <div className='flex items-center space-x-3'>
                    <div className='w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center font-semibold text-slate-600 dark:text-slate-300'>
                      {avatar ? (
                        <img src={avatar} alt='Avatar' className='w-full h-full object-cover' />
                      ) : user.name ? (
                        user.name.charAt(0).toUpperCase()
                      ) : (
                        '?'
                      )}
                    </div>
                    <div>
                      <p className='font-medium text-slate-900 dark:text-slate-100'>{user.name}</p>
                      <p className='text-sm text-gray-500 dark:text-gray-400'>{user.email}</p>
                    </div>
                  </div>

                  {/* Bio Display or Inline Edit Form */}
                  <div className='w-full sm:w-auto flex items-center gap-2'>
                    {isEditing ? (
                      <div className='flex items-center gap-2 w-full sm:w-auto'>
                        <input
                          type='text'
                          value={bioText}
                          onChange={(e) => setBioText(e.target.value)}
                          className='px-2 py-1 text-sm rounded border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500'
                          placeholder='Enter new bio...'
                        />
                        <button
                          type='button'
                          onClick={() => handleSave(user.id)}
                          disabled={updateBioMutation.isPending}
                          className='px-3 py-1 text-xs font-medium bg-indigo-600 text-white rounded hover:bg-indigo-700 transition'
                        >
                          {updateBioMutation.isPending ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type='button'
                          onClick={() => setEditingUserId(null)}
                          className='px-3 py-1 text-xs font-medium bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded hover:bg-slate-300 transition'
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className='flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end'>
                        <span className='text-xs font-mono px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 max-w-xs truncate'>
                          {user.bio ? user.bio : 'No bio'}
                        </span>
                        <button
                          onClick={() => handleEditClick(user)}
                          type='button'
                          className='text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium'
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
