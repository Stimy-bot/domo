// apps/my_vite/src/pages/Dashboard.tsx
import { API } from '@domo/config';
import { type User, useAuthStore } from '@domo/state';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

type DashboardUser = User & {
  profilePictureUrl?: string;
  name?: string;
};

function Dashboard() {
  const currentUser = useAuthStore((s) => s.user) as DashboardUser | null;

  const {
    data: users = [],
    isLoading,
    isError,
    error,
  } = useQuery<DashboardUser[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const res = await API.get('/users');
      if (Array.isArray(res)) return res;
      if (res && typeof res === 'object') {
        const record = res as { users?: DashboardUser[]; data?: DashboardUser[] };
        if (Array.isArray(record.users)) return record.users;
        if (Array.isArray(record.data)) return record.data;
      }
      return [];
    },
  });

  const getInitials = (name?: string) =>
    name
      ? name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2)
      : 'U';

  return (
    <main className='container min-h-screen mx-auto px-4 py-20 space-y-8'>
      <section aria-labelledby='current-user-heading' className='flex flex-col items-center'>
        <h1
          id='current-user-heading'
          className='text-2xl text-center font-bold text-dark-hard dark:text-dark-light'
        >
          Current user
        </h1>

        {currentUser ? (
          <div className='mt-4 flex flex-col items-center space-y-2'>
            {currentUser.profilePictureUrl ? (
              <img
                src={currentUser.profilePictureUrl}
                alt={currentUser.fullName}
                className='size-20 rounded-full object-cover border-2 border-dark-light shadow'
              />
            ) : (
              <div className='size-20 rounded-full bg-dark-soft text-white flex items-center justify-center text-2xl font-bold shadow'>
                {getInitials(currentUser.fullName)}
              </div>
            )}

            <p className='text-4xl font-medium text-center text-dark-hard dark:text-dark-light'>
              {currentUser.fullName}
            </p>
            <p className='font-medium text-center text-dark-hard dark:text-dark-light'>
              {currentUser.email}
            </p>
            <Link
              to='/profile'
              className='px-4 py-2 rounded bg-green-500 text-dark-hard dark:text-dark-light hover:bg-green-600'
            >
              Update Profile
            </Link>
          </div>
        ) : (
          <p className='mt-2 text-center'>Current user information is unavailable.</p>
        )}
      </section>

      <section aria-labelledby='users-heading'>
        <h2
          id='users-heading'
          className='text-xl font-semibold mb-4 text-dark-hard dark:text-dark-light'
        >
          All users ({users.length})
        </h2>

        {isLoading && <p>Loading users...</p>}

        {isError && (
          <p className='text-red-500'>
            {(error as { message?: string })?.message || 'Failed to load users.'}
          </p>
        )}

        {!isLoading &&
          !isError &&
          (users.length > 0 ? (
            <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
              {users.map((user, index) => {
                const displayName = user.fullName ?? user.name ?? 'User';
                return (
                  <div
                    key={user.id ?? user.email ?? index}
                    className='flex items-center space-x-4 rounded-lg border border-dark-soft/30 bg-white/5 p-4 shadow'
                  >
                    {user.profilePictureUrl ? (
                      <img
                        src={user.profilePictureUrl}
                        alt={displayName}
                        className='size-12 rounded-full object-cover'
                      />
                    ) : (
                      <div className='size-12 rounded-full bg-dark-soft text-white flex items-center justify-center font-bold'>
                        {getInitials(displayName)}
                      </div>
                    )}
                    <div className='min-w-0 flex-1'>
                      <p className='truncate font-semibold text-dark-hard dark:text-dark-light'>
                        {displayName}
                      </p>
                      <p className='truncate text-sm dark:text-dark-light'>
                        <em>
                          <strong>Email:</strong>
                        </em>{' '}
                        {user.email}
                      </p>
                      <p className='mt-1 wrap-break-word text-sm dark:text-dark-light'>
                        <em>
                          <strong>Bio:</strong>
                        </em>{' '}
                        {user.bio}
                      </p>
                      {user.role?.length > 0 && (
                        <p className='mt-1 text-xs uppercase tracking-wide text-blue-400'>
                          {user.role.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p>No users are available.</p>
          ))}
      </section>
    </main>
  );
}

export { Dashboard };
