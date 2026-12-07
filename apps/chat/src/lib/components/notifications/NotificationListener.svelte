<!--
  Owns the live notification listener and the foreground-push handler for the
  signed-in user. Renders nothing. Mounted once by the root layout so it keeps
  running on every screen, whichever header that screen shows.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '$lib/i18n';
	import { pushToast } from '$lib/stores/notifications';
	import { subscribeToNotifications } from '$lib/notifications';
	import { getPermission, onForegroundMessage } from '$lib/push';
	import type { NotificationType } from '@freedi/shared-types';

	let { uid, seed = [] }: { uid: string; seed?: NotificationType[] } = $props();

	onMount(() => {
		const stopList = subscribeToNotifications(uid, seed);

		// If push was already granted in a previous session, surface foreground
		// messages as toasts even before the user opens the center.
		let stopFg: (() => void) | undefined;
		if (getPermission() === 'granted') {
			void onForegroundMessage((payload) => {
				pushToast({
					title: payload.notification?.title ?? $t('New activity'),
					body: payload.notification?.body ?? '',
					targetPath: payload.data?.url,
				});
			}).then((fn) => (stopFg = fn));
		}

		return () => {
			stopList();
			stopFg?.();
		};
	});
</script>
