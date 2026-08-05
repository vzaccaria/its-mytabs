<script setup lang="ts">
import type { LibraryTab } from "../library.ts";

defineProps<{
    tab: LibraryTab;
    active: boolean;
}>();

const emit = defineEmits<{
    rename: [tab: LibraryTab];
    move: [tab: LibraryTab];
}>();
</script>

<template>
    <div class="library-tab-row" :class="{ active }">
        <router-link :to="`/tab/${tab.id}`" class="tab-link" :title="tab.title">
            <font-awesome-icon icon="file" />
            <span>{{ tab.title }}</span>
        </router-link>
        <div class="row-actions">
            <button type="button" @click="emit('rename', tab)" :aria-label="`Rename ${tab.title}`" title="Rename tab">Rename</button>
            <button type="button" @click="emit('move', tab)" :aria-label="`Move ${tab.title}`" title="Move tab">Move</button>
        </div>
    </div>
</template>

<style scoped lang="scss">
.library-tab-row {
    display: flex;
    align-items: center;
    min-width: 0;
    border-radius: 0.35rem;
    position: relative;

    &:hover,
    &:focus-within,
    &.active {
        background: rgba(128, 128, 128, 0.16);
    }

    &.active .tab-link {
        color: var(--bs-primary-text-emphasis);
        font-weight: 600;
    }
}

.tab-link {
    display: flex;
    gap: 0.45rem;
    align-items: center;
    min-width: 0;
    flex: 1;
    padding: 0.35rem 0.45rem;
    color: inherit;
    text-decoration: none;

    span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}

.row-actions {
    position: absolute;
    top: 50%;
    right: 0.2rem;
    display: flex;
    gap: 0.2rem;
    padding: 0.1rem 0.2rem;
    transform: translateY(-50%);
    background: var(--bs-tertiary-bg);
    border-radius: 0.25rem;
    opacity: 0;
    pointer-events: none;

    .library-tab-row:hover &,
    .library-tab-row:focus-within & {
        opacity: 1;
        pointer-events: auto;
    }

    button {
        border: 0;
        padding: 0.2rem;
        background: transparent;
        color: var(--bs-secondary-color);
        font-size: 0.7rem;

        &:hover,
        &:focus {
            color: var(--bs-emphasis-color);
        }
    }
}
</style>
