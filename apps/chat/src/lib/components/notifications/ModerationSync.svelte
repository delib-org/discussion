<!--
  Loads the signed-in user's blocked list once, so blocked people's messages are
  hidden on every screen. Renders nothing.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { blockedUsers, loadBlockedUsers } from '$lib/stores/moderation';

	onMount(() => {
		void loadBlockedUsers();

		return () => blockedUsers.set(new Set());
	});
</script>
