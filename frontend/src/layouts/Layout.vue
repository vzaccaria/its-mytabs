<script setup lang="ts">
import { useRoute } from "vue-router";
import { computed, ref } from "vue";
const route = useRoute();

// @ts-ignore
const version = ref(appVersion);
const hideFooter = computed(() => route.meta?.hideFooter);
</script>

<template>
    <div class="app-shell">
        <!-- Add :key to disable vue router re-use the same component -->
        <router-view :key="route.fullPath" />

        <footer v-if="!hideFooter">
            It's MyTabs
            <span class="version">{{ version }}</span>
            <a href="https://github.com/louislam/its-mytabs" target="_blank">GitHub</a>
        </footer>

        <wa-toast id="app-toast" placement="bottom-end"></wa-toast>
    </div>
</template>

<style scoped>
footer {
    text-align: center;
    font-size: 0.9rem;
    color: var(--wa-color-text-quiet);
    margin-block: var(--wa-space-3xl);

    .version {
        margin-inline-end: var(--wa-space-m);
    }

    a {
        color: inherit;
    }
}
</style>
