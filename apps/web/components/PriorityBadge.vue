<script setup lang="ts">
import type { Priority } from '~/types';

defineProps<{ priority: Priority }>();
</script>

<template>
  <UBadge
    :color="PRIORITY_META[priority].color"
    variant="subtle"
    :icon="PRIORITY_META[priority].icon"
    :label="PRIORITY_META[priority].label"
    size="sm"
  />
</template>
