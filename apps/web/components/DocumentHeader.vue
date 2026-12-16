<script setup lang="ts">
import finaLogo from '~/assets/brand/fina-logo.png';
import finaName from '~/assets/brand/fina-name.png';
</script>

<template>
  <header class="border-b-2 border-slate-900 pb-3">
    <div class="flex flex-col items-start gap-1">
      <img :src="finaLogo" alt="FINA" class="h-12 w-auto" />
      <img
        :src="finaName"
        alt="Fina Deposit Taking Microfinance institution Co., Ltd"
        class="h-8 w-auto max-w-full"
      />
    </div>
  </header>
</template>
