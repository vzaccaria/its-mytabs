<script setup lang="ts">
import { computed, ref } from "vue";
import { TAB_DRAG_MIME } from "../library.ts";
import LibraryTabRow from "./LibraryTabRow.vue";
import type { LibraryFolder, LibraryFolderNode, LibraryTab } from "../library.ts";

const props = defineProps<{
    node: LibraryFolderNode;
    activeTabId: string | null;
    selectedTabIds: Set<string>;
}>();

const emit = defineEmits<{
    create: [parentId: string];
    renameFolder: [folder: LibraryFolder];
    moveFolder: [folder: LibraryFolder];
    deleteFolder: [folder: LibraryFolder];
    renameTab: [tab: LibraryTab];
    deleteTab: [tab: LibraryTab];
    selectTab: [tab: LibraryTab, event: MouseEvent];
    selectOnly: [tab: LibraryTab];
    dropFiles: [files: File[], folderId: string];
    dropTabs: [tabIds: string[], folderId: string];
}>();

const expanded = ref(true);
const isDropTarget = ref(false);
const dropKind = ref<"files" | "tabs" | null>(null);
let dragDepth = 0;

function hasDraggedFiles(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function hasDraggedTabs(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes(TAB_DRAG_MIME);
}

function acceptedDropKind(event: DragEvent): "files" | "tabs" | null {
    if (hasDraggedTabs(event)) return "tabs";
    if (hasDraggedFiles(event)) return "files";
    return null;
}

function handleDragEnter(event: DragEvent): void {
    const kind = acceptedDropKind(event);
    if (!kind) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth += 1;
    isDropTarget.value = true;
    dropKind.value = kind;
}

function handleDragOver(event: DragEvent): void {
    const kind = acceptedDropKind(event);
    if (!kind) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = kind === "tabs" ? "move" : "copy";
}

function handleDragLeave(event: DragEvent): void {
    if (!acceptedDropKind(event)) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth = Math.max(0, dragDepth - 1);
    isDropTarget.value = dragDepth > 0;
    if (!isDropTarget.value) dropKind.value = null;
}

function handleDrop(event: DragEvent): void {
    const kind = acceptedDropKind(event);
    if (!kind || !event.dataTransfer) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth = 0;
    isDropTarget.value = false;
    dropKind.value = null;
    expanded.value = true;

    if (kind === "tabs") {
        try {
            const tabIds = JSON.parse(event.dataTransfer.getData(TAB_DRAG_MIME));
            if (Array.isArray(tabIds) && tabIds.every((id) => typeof id === "string")) {
                emit("dropTabs", [...new Set(tabIds)], props.node.id);
            }
        } catch {
            // Ignore malformed drags from outside the library.
        }
        return;
    }

    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) emit("dropFiles", files, props.node.id);
}

function forwardDropFiles(files: File[], folderId: string): void {
    emit("dropFiles", files, folderId);
}

function forwardDropTabs(tabIds: string[], folderId: string): void {
    emit("dropTabs", tabIds, folderId);
}

function countTabs(node: LibraryFolderNode): number {
    return node.tabs.length + node.folders.reduce((total, folder) => total + countTabs(folder), 0);
}

const tabCount = computed(() => countTabs(props.node));

function handleFolderAction(event: CustomEvent<{ item: HTMLElement & { value: string } }>): void {
    switch (event.detail.item.value) {
        case "create":
            emit("create", props.node.id);
            break;
        case "rename":
            emit("renameFolder", props.node);
            break;
        case "move":
            emit("moveFolder", props.node);
            break;
        case "delete":
            emit("deleteFolder", props.node);
            break;
    }
}
</script>

<template>
    <wa-tree-item
        class="folder-node"
        :expanded="expanded"
        @wa-expand="expanded = true"
        @wa-collapse="expanded = false"
    >
        <div
            class="folder-row"
            :class="{ 'drop-target': isDropTarget }"
            @dragenter="handleDragEnter"
            @dragover="handleDragOver"
            @dragleave="handleDragLeave"
            @drop="handleDrop"
        >
            <wa-icon class="folder-icon" :name="expanded ? 'folder-open' : 'folder'" aria-hidden="true"></wa-icon>
            <span class="folder-name">{{ props.node.name }}</span>
            <span v-if="dropKind" class="drop-label">{{ dropKind === "tabs" ? "Move here" : "Import here" }}</span>
            <wa-badge v-else-if="tabCount > 0" appearance="outlined" pill>{{ tabCount }}</wa-badge>
            <wa-dropdown class="item-menu" placement="bottom-end" @click.stop @wa-select="handleFolderAction">
                <wa-button
                    slot="trigger"
                    appearance="plain"
                    size="xs"
                    :aria-label="`Actions for ${props.node.name}`"
                    title="Folder actions"
                >
                    <wa-icon name="ellipsis-vertical"></wa-icon>
                </wa-button>
                <wa-dropdown-item value="create">
                    <wa-icon slot="icon" name="folder-plus"></wa-icon>
                    New subfolder
                </wa-dropdown-item>
                <wa-dropdown-item value="rename">
                    <wa-icon slot="icon" name="pen"></wa-icon>
                    Rename
                </wa-dropdown-item>
                <wa-dropdown-item value="move">
                    <wa-icon slot="icon" name="arrow-right"></wa-icon>
                    Move folder
                </wa-dropdown-item>
                <wa-divider></wa-divider>
                <wa-dropdown-item value="delete" variant="danger">
                    <wa-icon slot="icon" name="trash-can"></wa-icon>
                    Delete empty folder
                </wa-dropdown-item>
            </wa-dropdown>
        </div>

        <FolderTreeItem
            v-for="folder in props.node.folders"
            :key="folder.id"
            :node="folder"
            :active-tab-id="props.activeTabId"
            :selected-tab-ids="props.selectedTabIds"
            @create="emit('create', $event)"
            @rename-folder="emit('renameFolder', $event)"
            @move-folder="emit('moveFolder', $event)"
            @delete-folder="emit('deleteFolder', $event)"
            @rename-tab="emit('renameTab', $event)"
            @select-tab="(tab, event) => emit('selectTab', tab, event)"
            @select-only="emit('selectOnly', $event)"
            @delete-tab="emit('deleteTab', $event)"
            @drop-files="forwardDropFiles"
            @drop-tabs="forwardDropTabs"
        />
        <wa-tree-item v-for="tab in props.node.tabs" :key="tab.id" class="tab-node" :selected="props.activeTabId === tab.id">
            <LibraryTabRow
                :tab="tab"
                :active="props.activeTabId === tab.id"
                :selected="props.selectedTabIds.has(tab.id)"
                :selected-tab-ids="props.selectedTabIds"
                @rename="emit('renameTab', $event)"
                @select="(selectedTab, event) => emit('selectTab', selectedTab, event)"
                @select-only="emit('selectOnly', $event)"
                @delete="emit('deleteTab', $event)"
            />
        </wa-tree-item>
    </wa-tree-item>
</template>

<style scoped>
.folder-node::part(item) {
    border-radius: var(--wa-border-radius-m);
}

.folder-node::part(label) {
    min-width: 0;
    padding-block: var(--wa-space-3xs);
}

.folder-node::part(children) {
    border-inline-start-color: var(--wa-color-neutral-border-quiet);
}

.folder-row {
    position: relative;
    display: flex;
    min-width: 0;
    min-height: 2.25rem;
    flex: 1;
    align-items: center;
    gap: var(--wa-space-xs);
    padding-inline-end: var(--wa-space-3xs);
    border-radius: var(--wa-border-radius-m);
    transition: background-color 120ms ease, box-shadow 120ms ease;
}

.folder-row.drop-target {
    background: var(--wa-color-brand-fill-normal);
    box-shadow: inset 0 0 0 1px var(--wa-color-brand-border-normal);
}

.folder-icon {
    width: 0.95rem;
    flex: 0 0 0.95rem;
    color: var(--wa-color-brand-on-quiet);
    font-size: 0.86rem;
}

.folder-name {
    overflow: hidden;
    min-width: 0;
    flex: 1;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.86rem;
    font-weight: var(--wa-font-weight-semibold);
}

.drop-label {
    margin-inline-start: auto;
    color: var(--wa-color-brand-on-quiet);
    font-size: 0.7rem;
    font-weight: var(--wa-font-weight-bold);
    white-space: nowrap;
}

.item-menu {
    z-index: 20;
    opacity: 0;
    transition: opacity 120ms ease;
}

.folder-row:hover .item-menu,
.folder-row:focus-within .item-menu {
    opacity: 1;
}

.tab-node::part(item) {
    padding-block: 0;
    border-inline-start-color: transparent;
    background-color: transparent;
}

.tab-node::part(label) {
    display: block;
    min-width: 0;
    padding: 0;
}
</style>
