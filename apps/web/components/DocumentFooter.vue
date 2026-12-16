<script setup lang="ts">
import footerCurve from '~/assets/brand/footer-curve.svg';
</script>

<template>
  <footer class="relative mt-8 overflow-hidden text-[10px] leading-relaxed print:break-inside-avoid">
    <img :src="footerCurve" alt="" aria-hidden="true" class="absolute inset-0 h-full w-full object-cover" />
    <div class="relative flex min-h-24 flex-col items-end justify-between gap-2 px-4 py-3 text-right">
      <div class="text-[#01183c]">
        <p>ສຳນັກງານຕັ້ງຢູ່ຖະໜົນ ກຳແພງເມືອງ, ບ້ານ:ໂພນທັນ, ເມືອງ ໄຊເສດຖາ, ນະຄອນຫລວງວຽງຈັນ<br />
          Khamphengmeuang Rd., Phonthan Village, Saysettha District, Vientiane Capital</p>
      </div>
      <p class="text-[9px] tracking-wide text-white/70">Strictly Private &amp; Confidential</p>
    </div>
  </footer>
</template>
