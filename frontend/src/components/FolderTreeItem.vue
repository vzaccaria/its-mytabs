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
    toggleTabSelection: [tab: LibraryTab];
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

function handleFolderAction(action: "create" | "rename" | "move" | "delete", event: MouseEvent): void {
    (event.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
    switch (action) {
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
    <li class="folder-node">
        <div
            class="folder-row"
            :class="{ 'drop-target': isDropTarget }"
            @dragenter="handleDragEnter"
            @dragover="handleDragOver"
            @dragleave="handleDragLeave"
            @drop="handleDrop"
        >
            <button
                type="button"
                class="folder-toggle"
                :aria-expanded="expanded"
                :aria-label="`${expanded ? 'Collapse' : 'Expand'} ${props.node.name}`"
                @click="expanded = !expanded"
            >
                <font-awesome-icon class="chevron" :icon="expanded ? 'chevron-down' : 'chevron-right'" />
                <font-awesome-icon class="folder-icon" :icon="expanded ? 'folder-open' : 'folder'" />
                <span class="folder-name">{{ props.node.name }}</span>
                <span v-if="dropKind" class="drop-label">{{ dropKind === "tabs" ? "Move here" : "Import here" }}</span>
                <span v-if="tabCount > 0 && !dropKind" class="item-count">{{ tabCount }}</span>
            </button>
            <details class="item-menu">
                <summary :aria-label="`Actions for ${props.node.name}`" title="Folder actions">
                    <font-awesome-icon icon="ellipsis-vertical" />
                </summary>
                <div class="menu-popover" role="menu">
                    <button type="button" role="menuitem" @click="handleFolderAction('create', $event)">
                        <font-awesome-icon icon="folder-plus" />
                        <span>New subfolder</span>
                    </button>
                    <button type="button" role="menuitem" @click="handleFolderAction('rename', $event)">
                        <font-awesome-icon icon="pen" />
                        <span>Rename</span>
                    </button>
                    <button type="button" role="menuitem" @click="handleFolderAction('move', $event)">
                        <font-awesome-icon icon="arrow-right" />
                        <span>Move folder</span>
                    </button>
                    <div class="menu-divider"></div>
                    <button type="button" role="menuitem" class="danger-action" @click="handleFolderAction('delete', $event)">
                        <font-awesome-icon icon="trash-can" />
                        <span>Delete empty folder</span>
                    </button>
                </div>
            </details>
        </div>

        <ul v-if="expanded" class="folder-children">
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
                @toggle-tab-selection="emit('toggleTabSelection', $event)"
                @select-only="emit('selectOnly', $event)"
                @delete-tab="emit('deleteTab', $event)"
                @drop-files="forwardDropFiles"
                @drop-tabs="forwardDropTabs"
            />
            <li v-for="tab in props.node.tabs" :key="tab.id">
                <LibraryTabRow
                    :tab="tab"
                    :active="props.activeTabId === tab.id"
                    :selected="props.selectedTabIds.has(tab.id)"
                    :selected-tab-ids="props.selectedTabIds"
                    @rename="emit('renameTab', $event)"
                    @toggle-selection="emit('toggleTabSelection', $event)"
                    @select-only="emit('selectOnly', $event)"
                    @delete="emit('deleteTab', $event)"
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
    position: relative;
    display: flex;
    align-items: center;
    min-height: 2.35rem;
    margin: 0.1rem 0;
    border-radius: 0.45rem;
    transition: background-color 120ms ease;

    &:hover,
    &:focus-within {
        background: var(--bs-tertiary-bg);
    }

    &.drop-target {
        background: rgba(var(--bs-primary-rgb), 0.18);
        box-shadow: inset 0 0 0 1px rgba(var(--bs-primary-rgb), 0.6);
    }
}

.folder-toggle {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-width: 0;
    flex: 1;
    border: 0;
    padding: 0.45rem 2.25rem 0.45rem 0.35rem;
    background: transparent;
    color: var(--bs-body-color);
    text-align: left;
}

.chevron {
    width: 0.65rem;
    flex: 0 0 0.65rem;
    color: var(--bs-secondary-color);
    font-size: 0.62rem;
}

.folder-icon {
    width: 0.95rem;
    flex: 0 0 0.95rem;
    color: var(--bs-primary);
    font-size: 0.86rem;
}

.folder-name {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.86rem;
    font-weight: 600;
}

.drop-label {
    margin-left: auto;
    color: var(--bs-primary-text-emphasis);
    font-size: 0.7rem;
    font-weight: 700;
    white-space: nowrap;
}

.item-count {
    margin-left: auto;
    padding: 0.08rem 0.4rem;
    border-radius: 999px;
    background: rgba(var(--bs-secondary-rgb), 0.12);
    color: var(--bs-secondary-color);
    font-size: 0.68rem;
    font-variant-numeric: tabular-nums;
}

.item-menu {
    position: absolute;
    right: 0.25rem;
    z-index: 20;

    summary {
        display: grid;
        width: 1.75rem;
        height: 1.75rem;
        place-items: center;
        border-radius: 50%;
        color: var(--bs-secondary-color);
        cursor: pointer;
        opacity: 0;
        transition: opacity 120ms ease, color 120ms ease, background-color 120ms ease;
        list-style: none;

        &::-webkit-details-marker {
            display: none;
        }

        &:hover,
        &:focus-visible {
            background: rgba(var(--bs-secondary-rgb), 0.16);
            color: var(--bs-emphasis-color);
            outline: none;
        }
    }

    &[open] {
        z-index: 30;

        summary {
            background: rgba(var(--bs-secondary-rgb), 0.16);
            color: var(--bs-emphasis-color);
            opacity: 1;
        }
    }

    .folder-row:hover & summary,
    .folder-row:focus-within & summary {
        opacity: 1;
    }
}

.menu-popover {
    position: absolute;
    top: calc(100% + 0.3rem);
    right: 0;
    display: grid;
    min-width: 12rem;
    padding: 0.35rem;
    border: 1px solid var(--bs-border-color);
    border-radius: 0.55rem;
    background: var(--bs-body-bg);
    box-shadow: 0 0.6rem 1.6rem rgba(0, 0, 0, 0.28);

    button {
        display: grid;
        grid-template-columns: 1.25rem 1fr;
        gap: 0.45rem;
        align-items: center;
        border: 0;
        padding: 0.48rem 0.55rem;
        border-radius: 0.35rem;
        background: transparent;
        color: var(--bs-body-color);
        text-align: left;
        font-size: 0.8rem;

        &:hover,
        &:focus-visible {
            background: var(--bs-tertiary-bg);
            outline: none;
        }

        &.danger-action {
            color: var(--bs-danger-text-emphasis);
        }
    }
}

.menu-divider {
    height: 1px;
    margin: 0.25rem 0.35rem;
    background: var(--bs-border-color);
}

.folder-children {
    margin-left: 0.65rem;
    padding-left: 0.65rem;
    border-left: 1px solid rgba(var(--bs-secondary-rgb), 0.2);
}
</style>
