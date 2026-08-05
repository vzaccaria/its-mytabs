<script setup lang="ts">
import { ref } from "vue";
import LibraryTabRow from "./LibraryTabRow.vue";
import type { LibraryFolder, LibraryFolderNode, LibraryTab } from "../library.ts";

const props = defineProps<{
    node: LibraryFolderNode;
    activeTabId: string | null;
}>();

const emit = defineEmits<{
    create: [parentId: string];
    renameFolder: [folder: LibraryFolder];
    moveFolder: [folder: LibraryFolder];
    deleteFolder: [folder: LibraryFolder];
    renameTab: [tab: LibraryTab];
    moveTab: [tab: LibraryTab];
}>();

const expanded = ref(true);
</script>

<template>
    <li class="folder-node">
        <div class="folder-row">
            <button
                type="button"
                class="folder-toggle"
                :aria-expanded="expanded"
                :aria-label="`${expanded ? 'Collapse' : 'Expand'} ${props.node.name}`"
                @click="expanded = !expanded"
            >
                <span aria-hidden="true" class="toggle-mark">{{ expanded ? "−" : "+" }}</span>
                <font-awesome-icon icon="folder" />
                <span class="folder-name">{{ props.node.name }}</span>
            </button>
            <div class="folder-actions">
                <button type="button" @click="emit('create', props.node.id)" :aria-label="`Create subfolder in ${props.node.name}`">Add</button>
                <button type="button" @click="emit('renameFolder', props.node)" :aria-label="`Rename ${props.node.name}`">Rename</button>
                <button type="button" @click="emit('moveFolder', props.node)" :aria-label="`Move ${props.node.name}`">Move</button>
                <button type="button" @click="emit('deleteFolder', props.node)" :aria-label="`Delete ${props.node.name}`">Delete</button>
            </div>
        </div>

        <ul v-if="expanded" class="folder-children">
            <FolderTreeItem
                v-for="folder in props.node.folders"
                :key="folder.id"
                :node="folder"
                :active-tab-id="activeTabId"
                @create="emit('create', $event)"
                @rename-folder="emit('renameFolder', $event)"
                @move-folder="emit('moveFolder', $event)"
                @delete-folder="emit('deleteFolder', $event)"
                @rename-tab="emit('renameTab', $event)"
                @move-tab="emit('moveTab', $event)"
            />
            <li v-for="tab in props.node.tabs" :key="tab.id">
                <LibraryTabRow
                    :tab="tab"
                    :active="activeTabId === tab.id"
                    @rename="emit('renameTab', $event)"
                    @move="emit('moveTab', $event)"
                />
            </li>
        </ul>
    </li>
</template>

<style scoped lang="scss">
ul,
li {
    list-style: none;
    margin: 0;
    padding: 0;
}

.folder-row {
    display: flex;
    align-items: center;
    border-radius: 0.35rem;
    position: relative;

    &:hover,
    &:focus-within {
        background: rgba(128, 128, 128, 0.12);
    }
}

.folder-toggle {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
    flex: 1;
    border: 0;
    padding: 0.4rem 0.35rem;
    background: transparent;
    color: inherit;
    text-align: left;
}

.toggle-mark {
    width: 0.8rem;
    color: var(--bs-secondary-color);
    text-align: center;
}

.folder-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
}

.folder-actions {
    position: absolute;
    top: 50%;
    right: 0.2rem;
    display: flex;
    gap: 0.15rem;
    padding: 0.1rem 0.2rem;
    transform: translateY(-50%);
    background: var(--bs-tertiary-bg);
    border-radius: 0.25rem;
    opacity: 0;
    pointer-events: none;

    .folder-row:hover &,
    .folder-row:focus-within & {
        opacity: 1;
        pointer-events: auto;
    }

    button {
        border: 0;
        padding: 0.15rem;
        background: transparent;
        color: var(--bs-secondary-color);
        font-size: 0.65rem;

        &:hover,
        &:focus {
            color: var(--bs-emphasis-color);
        }
    }
}

.folder-children {
    margin-left: 0.8rem;
    padding-left: 0.45rem;
    border-left: 1px solid var(--bs-border-color);
}
</style>
