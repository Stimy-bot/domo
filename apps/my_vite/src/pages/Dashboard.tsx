// apps/my_vite/src/pages/Dashboard.tsx
import { useCurrentUser } from '@domo/hooks';
import { UserCard } from '@domo/reusableComponents';
import type { ComponentProps } from 'react';

type User = {
	id?: string | number;
	name?: string;
	fullName?: string;
	email?: string;
	[key: string]: unknown;
};

type CurrentUserData = {
	user?: User | null;
	currentUser?: User | null;
	users?: User[];
};

function Dashboard() {
	const currentUserResult = useCurrentUser() as User | CurrentUserData | null;
	const result = currentUserResult as CurrentUserData | null;
	const currentUser = result?.currentUser ?? result?.user ?? (result as User | null);
	const users = Array.isArray(result?.users) ? result.users : [];

	return (
		<main>
			<section aria-labelledby="current-user-heading">
				<h1 id="current-user-heading">Current user</h1>
				{currentUser ? (
					<div>
						<p>{currentUser.name ?? currentUser.fullName ?? 'User'}</p>
						{currentUser.email && <p>{currentUser.email}</p>}
					</div>
				) : (
					<p>Current user information is unavailable.</p>
				)}
			</section>

			<section aria-labelledby="users-heading">
				<h2 id="users-heading">All users</h2>
				{users.length ? (
					<div>
						{users.map((user, index) => (
							<UserCard
								key={user.id ?? user.email ?? index}
								user={user as unknown as ComponentProps<typeof UserCard>['user']}
							/>
						))}
					</div>
				) : (
					<p>No users are available.</p>
				)}
			</section>
		</main>
	);
}

export { Dashboard };
