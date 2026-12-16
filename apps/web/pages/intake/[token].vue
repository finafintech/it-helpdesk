<script setup lang="ts">
const route = useRoute();
await navigateTo(`/share/${String(route.params.token)}`, { replace: true });
</script>

<template>
  <div />
</template>
