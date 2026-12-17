<script setup lang="ts">
const reportConversion = useReportConversion();
const signedUp = ref(false);

async function signUp() {
  // A conversion with no result: the route ties it to the session of the reader.
  signedUp.value = await reportConversion({ label: "signup" });
}
</script>

<template>
  <section>
    <h1>Search with feedback from the server</h1>
    <p>
      Type in the search box. A picked suggestion or result reports its click from the Nuxt server.
    </p>
    <button type="button" @click="signUp">Sign up</button>
    <p v-if="signedUp">The signup was reported.</p>
  </section>
</template>
