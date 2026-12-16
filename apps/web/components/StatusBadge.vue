<script setup lang="ts">
import type { IssueStatus } from '~/types';

defineProps<{ status: IssueStatus }>();
</script>

<template>
  <UBadge
    :color="STATUS_META[status].color"
    variant="subtle"
    :icon="STATUS_META[status].icon"
    :label="STATUS_META[status].label"
    size="sm"
  />
</template>
