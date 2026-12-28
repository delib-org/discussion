import type { User } from '@freedi/shared-types';
import type { SessionUser } from './writeActions';

/**
 * Who wrote or voted, as stored next to what they wrote. Never with the email
 * address: whoever may read a statement reads this too.
 */
export function publicUser(user: SessionUser): User {
	return {
		uid: user.uid,
		displayName: user.displayName ?? 'Anonymous',
		photoURL: user.photoURL,
		isAnonymous: false,
	};
}
