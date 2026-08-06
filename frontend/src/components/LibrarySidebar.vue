<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { supportedFormatCommaString, supportedFormatList } from "../../../backend/common.ts";
import { baseURL, checkFetch, generalError, successMessage } from "../app.ts";
import { buildLibraryTree, libraryState, loadLibrary, TAB_DRAG_MIME } from "../library.ts";
import type { LibraryFolder, LibraryFolderNode, LibraryTab } from "../library.ts";
import FolderTreeItem from "./FolderTreeItem.vue";
import LibraryTabRow from "./LibraryTabRow.vue";

type EditorKind = "create-folder" | "rename-folder" | "move-folder" | "rename-tab";

interface Editor {
    kind: EditorKind;
    id: string;
    label: string;
    value: string;
    destinationId: string;
    parentId: string | null;
}

interface FolderOption {
    id: string;
    label: string;
}

type EditorControl = HTMLElement & {
    focus(options?: FocusOptions): void;
    select?: () => void;
};

interface PendingDelete {
    kind: "folder" | "tab";
    id: string;
    label: string;
    tab: LibraryTab | null;
}

const route = useRoute();
const router = useRouter();
const editor = ref<Editor | null>(null);
const isSaving = ref(false);
const editorControl = ref<EditorControl | null>(null);
const isUploading = ref(false);
const uploadProgress = ref("");
const isMovingTabs = ref(false);
const selectedTabIds = ref<Set<string>>(new Set());
const selectionAnchorId = ref<string | null>(null);
const pendingDelete = ref<PendingDelete | null>(null);
const isDeleting = ref(false);
const rootDropKind = ref<"files" | "tabs" | null>(null);
const isRootDropTarget = ref(false);
let rootDragDepth = 0;
const tree = computed(() => buildLibraryTree());
const activeTabId = computed(() => typeof route.params.id === "string" ? route.params.id : null);
const selectedTabCount = computed(() => selectedTabIds.value.size);

watch(editor, async (current) => {
    if (!current) return;
    await nextTick();
    editorControl.value?.focus();
    editorControl.value?.select?.();
});

function hasDraggedFiles(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function hasDraggedTabs(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes(TAB_DRAG_MIME);
}

function acceptedRootDropKind(event: DragEvent): "files" | "tabs" | null {
    if (hasDraggedTabs(event)) return "tabs";
    if (hasDraggedFiles(event)) return "files";
    return null;
}

function draggedTabIds(event: DragEvent): string[] {
    if (!event.dataTransfer) return [];
    try {
        const ids = JSON.parse(event.dataTransfer.getData(TAB_DRAG_MIME));
        return Array.isArray(ids) && ids.every((id) => typeof id === "string") ? [...new Set(ids)] : [];
    } catch {
        return [];
    }
}

function handleRootDragEnter(event: DragEvent): void {
    const kind = acceptedRootDropKind(event);
    if (!kind) return;
    event.preventDefault();
    rootDragDepth += 1;
    isRootDropTarget.value = true;
    rootDropKind.value = kind;
}

function handleRootDragOver(event: DragEvent): void {
    const kind = acceptedRootDropKind(event);
    if (!kind) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = kind === "tabs" ? "move" : "copy";
}

function handleRootDragLeave(event: DragEvent): void {
    if (!acceptedRootDropKind(event)) return;
    event.preventDefault();
    rootDragDepth = Math.max(0, rootDragDepth - 1);
    isRootDropTarget.value = rootDragDepth > 0;
    if (!isRootDropTarget.value) rootDropKind.value = null;
}

async function handleRootDrop(event: DragEvent): Promise<void> {
    const kind = acceptedRootDropKind(event);
    if (!kind || !event.dataTransfer) return;
    event.preventDefault();
    rootDragDepth = 0;
    isRootDropTarget.value = false;
    rootDropKind.value = null;
    if (kind === "tabs") {
        await moveTabsByDrop(draggedTabIds(event), null);
    } else {
        await uploadTabFiles(Array.from(event.dataTransfer.files), null);
    }
}

function fileExtension(file: File): string {
    return file.name.split(".").pop()?.toLocaleLowerCase() ?? "";
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function tabIdsInRenderOrder(nodes: LibraryFolderNode[], rootTabs: LibraryTab[]): string[] {
    const result: string[] = [];
    const visit = (node: LibraryFolderNode): void => {
        for (const folder of node.folders) visit(folder);
        for (const tab of node.tabs) result.push(tab.id);
    };
    for (const node of nodes) visit(node);
    for (const tab of rootTabs) result.push(tab.id);
    return result;
}

const orderedTabIds = computed(() => tabIdsInRenderOrder(tree.value.folders, tree.value.tabs));

function selectTab(tab: LibraryTab, event: MouseEvent): void {
    const additive = event.metaKey || event.ctrlKey;
    const anchorIndex = selectionAnchorId.value === null ? -1 : orderedTabIds.value.indexOf(selectionAnchorId.value);
    const tabIndex = orderedTabIds.value.indexOf(tab.id);

    if (event.shiftKey && anchorIndex >= 0 && tabIndex >= 0) {
        const start = Math.min(anchorIndex, tabIndex);
        const end = Math.max(anchorIndex, tabIndex);
        const range = orderedTabIds.value.slice(start, end + 1);
        selectedTabIds.value = additive ? new Set([...selectedTabIds.value, ...range]) : new Set(range);
        return;
    }

    if (additive) {
        const next = new Set(selectedTabIds.value);
        if (next.has(tab.id)) next.delete(tab.id);
        else next.add(tab.id);
        selectedTabIds.value = next;
    } else {
        selectedTabIds.value = new Set([tab.id]);
    }
    selectionAnchorId.value = tab.id;
}

function selectOnly(tab: LibraryTab): void {
    selectedTabIds.value = new Set([tab.id]);
    selectionAnchorId.value = tab.id;
}

function clearTabSelection(): void {
    selectedTabIds.value = new Set();
    selectionAnchorId.value = null;
}

async function moveTabsByDrop(tabIds: string[], folderId: string | null): Promise<void> {
    if (isMovingTabs.value || tabIds.length === 0) return;

    const tabsById = new Map(libraryState.tabs.map((tab) => [tab.id, tab]));
    const tabs = [...new Set(tabIds)].map((id) => tabsById.get(id)).filter((tab): tab is LibraryTab => tab !== undefined);
    const tabsToMove = tabs.filter((tab) => tab.folderId !== folderId);
    if (tabsToMove.length === 0) {
        clearTabSelection();
        return;
    }

    isMovingTabs.value = true;
    const movedIds: string[] = [];
    const failures: string[] = [];
    try {
        for (const tab of tabsToMove) {
            try {
                const response = await fetch(baseURL + `/api/tab/${encodeURIComponent(tab.id)}/folder`, {
                    method: "POST",
                    credentials: "include",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ folderId }),
                });
                await checkFetch(response);
                movedIds.push(tab.id);
            } catch (error) {
                failures.push(`${tab.title}: ${describeError(error)}`);
            }
        }

        if (movedIds.length > 0) {
            await loadLibrary(true);
            const remainingSelection = new Set(selectedTabIds.value);
            for (const id of movedIds) remainingSelection.delete(id);
            selectedTabIds.value = remainingSelection;
            successMessage(`${movedIds.length} tab${movedIds.length === 1 ? "" : "s"} moved`);
        }
        if (failures.length > 0) {
            generalError(new Error(failures.join("\n")));
        }
    } finally {
        isMovingTabs.value = false;
    }
}

async function uploadTabFiles(files: File[], folderId: string | null): Promise<void> {
    if (isUploading.value || files.length === 0) return;

    const supportedFiles = files.filter((file) => supportedFormatList.includes(fileExtension(file)));
    const unsupportedFiles = files.filter((file) => !supportedFormatList.includes(fileExtension(file)));
    if (unsupportedFiles.length > 0) {
        generalError(new Error(`Unsupported: ${unsupportedFiles.map((file) => file.name).join(", ")}. Supports ${supportedFormatCommaString}`));
    }
    if (supportedFiles.length === 0) return;

    isUploading.value = true;
    const failures: string[] = [];
    let uploaded = 0;
    try {
        const alphaTab = await import("@coderline/alphatab");
        for (const [index, file] of supportedFiles.entries()) {
            uploadProgress.value = `${index + 1} of ${supportedFiles.length}`;
            try {
                const bytes = new Uint8Array(await file.arrayBuffer());
                const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, new alphaTab.Settings());
                const form = new FormData();
                form.append("file", file);
                form.append("title", score.title?.trim() || file.name.replace(/\.[^.]+$/, ""));
                form.append("artist", score.artist?.trim() || "");
                if (folderId !== null) form.append("folderId", folderId);

                const response = await fetch(baseURL + "/api/new-tab", {
                    method: "POST",
                    credentials: "include",
                    body: form,
                });
                await checkFetch(response);
                uploaded += 1;
            } catch (error) {
                failures.push(`${file.name}: ${describeError(error)}`);
            }
        }

        if (uploaded > 0) {
            await loadLibrary(true);
            successMessage(`${uploaded} tab${uploaded === 1 ? "" : "s"} imported`);
        }
        if (failures.length > 0) {
            generalError(new Error(failures.join("\n")));
        }
    } finally {
        isUploading.value = false;
        uploadProgress.value = "";
    }
}

function flattenFolders(nodes: LibraryFolderNode[], depth = 0, result: FolderOption[] = []): FolderOption[] {
    for (const node of nodes) {
        result.push({ id: node.id, label: `${"· ".repeat(depth)}${node.name}` });
        flattenFolders(node.folders, depth + 1, result);
    }
    return result;
}

const folderOptions = computed(() => flattenFolders(tree.value.folders));
const destinationOptions = computed(() => {
    if (editor.value?.kind !== "move-folder") {
        return folderOptions.value;
    }

    const movingId = editor.value.id;
    const byId = new Map(libraryState.folders.map((folder) => [folder.id, folder]));
    return folderOptions.value.filter((option) => {
        let cursor = byId.get(option.id);
        while (cursor) {
            if (cursor.id === movingId) return false;
            cursor = cursor.parentId === null ? undefined : byId.get(cursor.parentId);
        }
        return true;
    });
});

const editorUsesName = computed(() => {
    const kind = editor.value?.kind;
    return kind === "create-folder" || kind === "rename-folder" || kind === "rename-tab";
});
const editorDescription = computed(() => {
    const kind = editor.value?.kind;
    if (kind === "move-folder") return "Choose a new parent. Moving to Library root removes the current parent.";
    if (kind === "create-folder") return "Folders keep related lessons together and can contain subfolders.";
    return "Use a short, recognizable name so it stays readable in the library.";
});
const editorIcon = computed(() => editorUsesName.value ? "pen" : "arrow-right");
const submitLabel = computed(() => editor.value?.kind === "create-folder" ? "Create folder" : "Save changes");

function beginCreateFolder(parentId: string | null): void {
    editor.value = {
        kind: "create-folder",
        id: "",
        label: parentId === null ? "Create root folder" : "Create subfolder",
        value: "",
        destinationId: "",
        parentId,
    };
}

function beginRenameFolder(folder: LibraryFolder): void {
    editor.value = {
        kind: "rename-folder",
        id: folder.id,
        label: `Rename ${folder.name}`,
        value: folder.name,
        destinationId: "",
        parentId: folder.parentId,
    };
}

function beginMoveFolder(folder: LibraryFolder): void {
    editor.value = {
        kind: "move-folder",
        id: folder.id,
        label: `Move ${folder.name}`,
        value: folder.name,
        destinationId: folder.parentId ?? "",
        parentId: folder.parentId,
    };
}

function beginRenameTab(tab: LibraryTab): void {
    editor.value = {
        kind: "rename-tab",
        id: tab.id,
        label: `Rename ${tab.title}`,
        value: tab.title,
        destinationId: "",
        parentId: null,
    };
}

async function mutateLibrary(path: string, method: string, body: unknown, message: string): Promise<boolean> {
    isSaving.value = true;
    try {
        const response = await fetch(baseURL + path, {
            method,
            credentials: "include",
            headers: body === undefined ? undefined : { "Content-Type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        await checkFetch(response);
        await loadLibrary(true);
        editor.value = null;
        successMessage(message);
        return true;
    } catch (error) {
        generalError(error);
        return false;
    } finally {
        isSaving.value = false;
    }
}

async function submitEditor(): Promise<void> {
    const current = editor.value;
    if (!current) return;

    if ((current.kind === "create-folder" || current.kind === "rename-folder" || current.kind === "rename-tab") && current.value.trim().length === 0) {
        generalError(new Error("Name cannot be empty"));
        return;
    }

    switch (current.kind) {
        case "create-folder":
            await mutateLibrary("/api/folders", "POST", { name: current.value, parentId: current.parentId }, "Folder created");
            break;
        case "rename-folder":
            await mutateLibrary(`/api/folder/${encodeURIComponent(current.id)}`, "POST", { name: current.value }, "Folder renamed");
            break;
        case "move-folder":
            await mutateLibrary(`/api/folder/${encodeURIComponent(current.id)}/move`, "POST", { parentId: current.destinationId || null }, "Folder moved");
            break;
        case "rename-tab":
            await mutateLibrary(`/api/tab/${encodeURIComponent(current.id)}/title`, "POST", { title: current.value }, "Tab renamed");
            break;
    }
}

function closeEditor(event?: Event): void {
    if (isSaving.value) {
        event?.preventDefault();
        return;
    }
    editor.value = null;
}

function requestRemoveFolder(folder: LibraryFolder): void {
    pendingDelete.value = {
        kind: "folder",
        id: folder.id,
        label: folder.name,
        tab: null,
    };
}

function requestRemoveTab(tab: LibraryTab): void {
    pendingDelete.value = {
        kind: "tab",
        id: tab.id,
        label: tab.artist ? `${tab.artist} — ${tab.title}` : tab.title,
        tab,
    };
}

function closeDeleteDialog(event?: Event): void {
    if (isDeleting.value) {
        event?.preventDefault();
        return;
    }
    pendingDelete.value = null;
}

async function confirmDelete(): Promise<void> {
    const pending = pendingDelete.value;
    if (!pending || isDeleting.value) return;

    isDeleting.value = true;
    try {
        const path = pending.kind === "folder" ? `/api/folder/${encodeURIComponent(pending.id)}` : `/api/tab/${encodeURIComponent(pending.id)}`;
        const deleted = await mutateLibrary(path, "DELETE", undefined, pending.kind === "folder" ? "Folder deleted" : "Tab deleted");
        if (!deleted) return;

        if (pending.kind === "tab") {
            const next = new Set(selectedTabIds.value);
            next.delete(pending.id);
            selectedTabIds.value = next;
            if (selectionAnchorId.value === pending.id) selectionAnchorId.value = null;
            if (activeTabId.value === pending.id) await router.push("/");
        }
        pendingDelete.value = null;
    } finally {
        isDeleting.value = false;
    }
}

onMounted(async () => {
    try {
        await loadLibrary();
    } catch (error) {
        generalError(error);
    }
});
</script>

<template>
    <aside class="library-sidebar" aria-label="Tab library">
        <header class="sidebar-header">
            <div>
                <span class="sidebar-eyebrow">Tabs</span>
                <div class="sidebar-title-row">
                    <h2>Library</h2>
                    <wa-badge appearance="outlined" pill>{{ libraryState.tabs.length }}</wa-badge>
                </div>
            </div>
            <wa-button appearance="outlined" variant="brand" size="s" @click="beginCreateFolder(null)">
                <wa-icon name="folder-plus"></wa-icon>
                New
            </wa-button>
        </header>

        <wa-callout v-if="selectedTabCount > 0" class="selection-status" variant="brand" appearance="outlined" size="s">
            <wa-icon slot="icon" name="object-group"></wa-icon>
            <div class="status-content">
                <strong>{{ selectedTabCount }} selected</strong>
                <span>{{ isMovingTabs ? "Moving…" : "Drag to a folder · Cmd/Ctrl-click or Shift-click to change selection" }}</span>
            </div>
            <wa-button
                appearance="plain"
                size="xs"
                aria-label="Clear tab selection"
                title="Clear selection"
                :disabled="isMovingTabs"
                @click="clearTabSelection"
            >
                <wa-icon name="xmark"></wa-icon>
            </wa-button>
        </wa-callout>

        <wa-callout v-if="isUploading" class="upload-status" variant="brand" appearance="plain" size="s">
            <wa-spinner slot="icon"></wa-spinner>
            Importing tabs {{ uploadProgress }}
        </wa-callout>

        <div v-if="!libraryState.ready" class="sidebar-status">
            <wa-spinner></wa-spinner>
            Loading library…
        </div>
        <nav v-else class="library-nav" aria-label="Folders and tabs">
            <div
                class="root-label"
                :class="{ 'drop-target': isRootDropTarget }"
                title="Drop selected tabs or tab files into Library root"
                @dragenter="handleRootDragEnter"
                @dragover="handleRootDragOver"
                @dragleave="handleRootDragLeave"
                @drop="handleRootDrop"
            >
                <span>
                    <wa-icon name="folder-open" aria-hidden="true"></wa-icon>
                    {{ rootDropKind === "tabs" ? "Move here" : rootDropKind === "files" ? "Import here" : "Library root" }}
                </span>
                <wa-badge v-if="tree.tabs.length > 0 && !rootDropKind" appearance="outlined" pill>{{ tree.tabs.length }}</wa-badge>
            </div>
            <wa-tree class="library-tree" selection="single">
                <FolderTreeItem
                    v-for="folder in tree.folders"
                    :key="folder.id"
                    :node="folder"
                    :active-tab-id="activeTabId"
                    :selected-tab-ids="selectedTabIds"
                    @create="beginCreateFolder"
                    @rename-folder="beginRenameFolder"
                    @move-folder="beginMoveFolder"
                    @delete-folder="requestRemoveFolder"
                    @rename-tab="beginRenameTab"
                    @select-tab="selectTab"
                    @select-only="selectOnly"
                    @delete-tab="requestRemoveTab"
                    @drop-files="uploadTabFiles"
                    @drop-tabs="moveTabsByDrop"
                />
                <wa-tree-item v-for="tab in tree.tabs" :key="tab.id" class="root-tab" :selected="activeTabId === tab.id">
                    <LibraryTabRow
                        :tab="tab"
                        :active="activeTabId === tab.id"
                        :selected="selectedTabIds.has(tab.id)"
                        :selected-tab-ids="selectedTabIds"
                        @rename="beginRenameTab"
                        @select="selectTab"
                        @select-only="selectOnly"
                        @delete="requestRemoveTab"
                    />
                </wa-tree-item>
            </wa-tree>
            <div v-if="tree.folders.length === 0 && tree.tabs.length === 0" class="sidebar-status empty-state">
                <wa-icon name="folder-plus"></wa-icon>
                <span>No tabs yet</span>
            </div>
        </nav>
    </aside>

    <wa-dialog v-if="editor" class="editor-dialog" :label="editor.label" open @wa-hide="closeEditor">
        <div class="dialog-intro">
            <wa-icon :name="editorIcon" aria-hidden="true"></wa-icon>
            <p>{{ editorDescription }}</p>
        </div>

        <wa-input
            v-if="editorUsesName"
            ref="editorControl"
            label="Name"
            :value="editor.value"
            maxlength="100"
            autocomplete="off"
            autofocus
            @input="editor.value = $event.target.value"
            @keydown.enter.prevent="submitEditor"
        ></wa-input>
        <wa-select
            v-else
            ref="editorControl"
            label="Destination"
            :value="editor.destinationId"
            autofocus
            @change="editor.destinationId = $event.target.value"
        >
            <wa-option value="">Library root</wa-option>
            <wa-option v-for="folder in destinationOptions" :key="folder.id" :value="folder.id">{{ folder.label }}</wa-option>
        </wa-select>

        <div slot="footer" class="dialog-actions">
            <wa-button appearance="plain" :disabled="isSaving" @click="closeEditor">Cancel</wa-button>
            <wa-button variant="brand" appearance="filled" :loading="isSaving" :disabled="isSaving" @click="submitEditor">
                <wa-icon v-if="!isSaving" name="check"></wa-icon>
                {{ isSaving ? "Saving…" : submitLabel }}
            </wa-button>
        </div>
    </wa-dialog>

    <wa-dialog
        v-if="pendingDelete"
        class="delete-dialog"
        :label="pendingDelete.kind === 'folder' ? 'Delete empty folder?' : 'Delete tab and media?'"
        open
        @wa-hide="closeDeleteDialog"
    >
        <p>
            {{ pendingDelete.kind === "folder" ? `Delete the empty folder “${pendingDelete.label}”?` : `Delete “${pendingDelete.label}” and its associated media?` }}
        </p>
        <div slot="footer" class="dialog-actions">
            <wa-button appearance="plain" :disabled="isDeleting" @click="closeDeleteDialog">Cancel</wa-button>
            <wa-button variant="danger" appearance="filled" :loading="isDeleting" :disabled="isDeleting" @click="confirmDelete">
                <wa-icon v-if="!isDeleting" name="trash-can"></wa-icon>
                {{ isDeleting ? "Deleting…" : "Delete" }}
            </wa-button>
        </div>
    </wa-dialog>
</template>

<style scoped>
.library-sidebar {
    position: relative;
    display: flex;
    overflow: hidden;
    min-width: 0;
    height: 100%;
    min-height: 0;
    flex-direction: column;
    padding: var(--wa-space-l) var(--wa-space-m);
    border-inline-end: var(--wa-border-width-s) solid var(--wa-color-neutral-border-quiet);
    background: linear-gradient(180deg, var(--wa-color-surface-default), var(--wa-color-surface-lowered) 140%);
}

.sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--wa-space-m);
    margin-block-end: var(--wa-space-m);
    padding-inline: var(--wa-space-2xs);
}

.sidebar-eyebrow {
    display: block;
    margin-block-end: var(--wa-space-3xs);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.sidebar-title-row {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
}

.sidebar-title-row h2 {
    margin: 0;
    color: var(--wa-color-text-normal);
    font-size: var(--wa-font-size-l);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: -0.02em;
}

.selection-status,
.upload-status {
    margin: 0 0 var(--wa-space-s);
}

.selection-status {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: var(--wa-space-xs);
}

.status-content {
    display: grid;
    min-width: 0;
    gap: var(--wa-space-3xs);
}

.status-content span {
    overflow: hidden;
    color: var(--wa-color-text-quiet);
    text-overflow: ellipsis;
    white-space: nowrap;
}

.library-nav {
    overflow: auto;
    min-width: 0;
    min-height: 0;
    flex: 1;
    padding-inline-end: var(--wa-space-3xs);
    scrollbar-width: thin;
}

.root-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: var(--wa-space-3xs) 0 var(--wa-space-xs);
    padding: var(--wa-space-xs);
    border-radius: var(--wa-border-radius-m);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.055em;
    text-transform: uppercase;
    transition: background-color 120ms ease, box-shadow 120ms ease;
}

.root-label.drop-target {
    background: var(--wa-color-brand-fill-normal);
    color: var(--wa-color-brand-on-normal);
    box-shadow: inset 0 0 0 1px var(--wa-color-brand-border-normal);
}

.root-label > span:first-child {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-xs);
}

.library-tree {
    width: 100%;
    font-size: 0.875rem;
    --indent-guide-color: var(--wa-color-neutral-border-quiet);
    --indent-guide-width: 1px;
}

.root-tab::part(item) {
    padding-block: 0;
}

.root-tab::part(label) {
    display: block;
    min-width: 0;
    padding: 0;
}

.sidebar-status {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-s) var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
}

.empty-state {
    display: grid;
    justify-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-2xl) var(--wa-space-m);
}

.editor-dialog,
.delete-dialog {
    --width: min(440px, calc(100vw - 2rem));
}

.dialog-intro {
    display: flex;
    align-items: flex-start;
    gap: var(--wa-space-s);
    margin-block-end: var(--wa-space-m);
    color: var(--wa-color-text-quiet);
}

.dialog-intro > wa-icon {
    flex: 0 0 auto;
    padding: var(--wa-space-xs);
    border-radius: var(--wa-border-radius-m);
    background: var(--wa-color-brand-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
}

.dialog-intro p,
.delete-dialog p {
    margin: 0;
    line-height: var(--wa-line-height-normal);
}

.dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
}

@media (max-width: 900px) {
    .library-sidebar {
        border-inline-end: 0;
        padding: var(--wa-space-m);
    }
}
</style>
