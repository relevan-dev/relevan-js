<script setup lang="ts">
import type { SearchResponse } from "@relevan-dev/vue";

const route = useRoute();
const query = computed(() => (typeof route.query.q === "string" ? route.query.q : ""));

// The search runs on the server while the page renders, through the route of the module.
const { data } = await useFetch<SearchResponse>("/api/relevan/search", {
  method: "POST",
  body: computed(() => ({ query: query.value, size: 10 })),
  immediate: query.value.length > 0,
  watch: [query],
});
</script>

<template>
  <section>
    <h1>Results for “{{ query }}”</h1>
    <RelevanResults v-if="data" :response="data" snippet-field="description">
      <template #empty>No results.</template>
    </RelevanResults>
    <form method="post" action="/api/checkout">
      <input type="hidden" name="productId" :value="data?.results[0]?.id ?? ''" />
      <button type="submit" :disabled="!data?.results.length">Buy the first result</button>
    </form>
  </section>
</template>
