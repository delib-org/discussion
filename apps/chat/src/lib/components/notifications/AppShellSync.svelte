<!--
  Keeps the device in step with the signed-in user's notifications. Renders
  nothing. Mounted once by the root layout for signed-in users.
   - App-icon badge = unread count (native app shell, or an installed PWA that
     supports the Badging API).
   - Native app shell only: open the right screen when a push is tapped, and
     keep the device's push token registered on the server.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { unreadCount } from '$lib/stores/notifications';
	import { initNativePush, setAppBadge } from '$lib/native';
	import { registerPushToken } from '$lib/push';

	$effect(() => {
		void setAppBadge($unreadCount);
	});

	onMount(() => {
		let stop: (() => void) | undefined;
		let disposed = false;

		void initNativePush({
			onOpen: (path) => void goto(path),
			onToken: (token) => void registerPushToken(token),
		}).then((cleanup) => {
			if (disposed) cleanup();
			else stop = cleanup;
		});

		return () => {
			disposed = true;
			stop?.();
			// Signed out (or switched user): don't leave a stale count on the icon.
			void setAppBadge(0);
		};
	});
</script>
