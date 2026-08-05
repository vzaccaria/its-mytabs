<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { baseURL, checkFetch, generalError, successMessage } from "../app.ts";
import { buildLibraryTree, libraryState, loadLibrary } from "../library.ts";
import type { LibraryFolder, LibraryFolderNode, LibraryTab } from "../library.ts";
import FolderTreeItem from "./FolderTreeItem.vue";
import LibraryTabRow from "./LibraryTabRow.vue";

type EditorKind = "create-folder" | "rename-folder" | "move-folder" | "rename-tab" | "move-tab";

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

const route = useRoute();
const editor = ref<Editor | null>(null);
const isSaving = ref(false);
const editorControl = ref<HTMLInputElement | HTMLSelectElement | null>(null);
const tree = computed(() => buildLibraryTree());
const activeTabId = computed(() => typeof route.params.id === "string" ? route.params.id : null);

watch(editor, async (current) => {
    if (!current) return;
    await nextTick();
    editorControl.value?.focus();
    if (editorControl.value instanceof HTMLInputElement) {
        editorControl.value.select();
    }
});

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
    if (kind === "move-tab") return "Choose the folder where this tab should appear.";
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

function beginMoveTab(tab: LibraryTab): void {
    editor.value = {
        kind: "move-tab",
        id: tab.id,
        label: `Move ${tab.title}`,
        value: tab.title,
        destinationId: tab.folderId ?? "",
        parentId: null,
    };
}

async function mutateLibrary(path: string, method: string, body: unknown, message: string): Promise<void> {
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
    } catch (error) {
        generalError(error);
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
        case "move-tab":
            await mutateLibrary(`/api/tab/${encodeURIComponent(current.id)}/folder`, "POST", { folderId: current.destinationId || null }, "Tab moved");
            break;
    }
}

function closeEditor(): void {
    if (!isSaving.value) {
        editor.value = null;
    }
}

async function removeFolder(folder: LibraryFolder): Promise<void> {
    if (!window.confirm(`Delete the empty folder "${folder.name}"?`)) return;
    await mutateLibrary(`/api/folder/${encodeURIComponent(folder.id)}`, "DELETE", undefined, "Folder deleted");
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
                    <span class="library-count">{{ libraryState.tabs.length }}</span>
                </div>
            </div>
            <button type="button" class="new-folder-button" @click="beginCreateFolder(null)">
                <font-awesome-icon icon="folder-plus" />
                <span>New</span>
            </button>
        </header>

        <div v-if="!libraryState.ready" class="sidebar-status">Loading library…</div>
        <nav v-else class="library-nav" aria-label="Folders and tabs">
            <div class="root-label">
                <span><font-awesome-icon icon="folder-open" /> Library root</span>
                <span v-if="tree.tabs.length > 0" class="root-count">{{ tree.tabs.length }}</span>
            </div>
            <ul class="library-tree">
                <FolderTreeItem
                    v-for="folder in tree.folders"
                    :key="folder.id"
                    :node="folder"
                    :active-tab-id="activeTabId"
                    @create="beginCreateFolder"
                    @rename-folder="beginRenameFolder"
                    @move-folder="beginMoveFolder"
                    @delete-folder="removeFolder"
                    @rename-tab="beginRenameTab"
                    @move-tab="beginMoveTab"
                />
                <li v-for="tab in tree.tabs" :key="tab.id">
                    <LibraryTabRow
                        :tab="tab"
                        :active="activeTabId === tab.id"
                        @rename="beginRenameTab"
                        @move="beginMoveTab"
                    />
                </li>
            </ul>
            <div v-if="tree.folders.length === 0 && tree.tabs.length === 0" class="sidebar-status empty-state">
                <font-awesome-icon icon="folder-plus" />
                <span>No tabs yet</span>
            </div>
        </nav>
    </aside>

    <Teleport to="body">
        <div v-if="editor" class="dialog-backdrop" @mousedown.self="closeEditor">
            <form
                class="editor-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="library-editor-title"
                @submit.prevent="submitEditor"
                @keydown.esc.prevent="closeEditor"
            >
                <header class="dialog-header">
                    <div class="dialog-icon" aria-hidden="true">
                        <font-awesome-icon :icon="editorIcon" />
                    </div>
                    <div>
                        <h3 id="library-editor-title">{{ editor.label }}</h3>
                        <p>{{ editorDescription }}</p>
                    </div>
                    <button type="button" class="dialog-close" aria-label="Close dialog" :disabled="isSaving" @click="closeEditor">
                        <font-awesome-icon icon="xmark" />
                    </button>
                </header>

                <div class="dialog-body">
                    <label for="library-editor-control">{{ editorUsesName ? "Name" : "Destination" }}</label>
                    <input
                        v-if="editorUsesName"
                        id="library-editor-control"
                        v-model="editor.value"
                        ref="editorControl"
                        class="form-control"
                        maxlength="100"
                        autocomplete="off"
                        autofocus
                    />
                    <select v-else id="library-editor-control" ref="editorControl" v-model="editor.destinationId" class="form-select" autofocus>
                        <option value="">Library root</option>
                        <option v-for="folder in destinationOptions" :key="folder.id" :value="folder.id">{{ folder.label }}</option>
                    </select>
                </div>

                <footer class="dialog-actions">
                    <button type="button" class="btn btn-secondary" :disabled="isSaving" @click="closeEditor">Cancel</button>
                    <button type="submit" class="btn btn-primary" :disabled="isSaving">
                        <font-awesome-icon v-if="!isSaving" icon="check" />
                        <span>{{ isSaving ? "Saving…" : submitLabel }}</span>
                    </button>
                </footer>
            </form>
        </div>
    </Teleport>
</template>

<style scoped lang="scss">
.library-sidebar {
    position: sticky;
    top: 1rem;
    flex: 0 0 clamp(270px, 21vw, 320px);
    width: clamp(270px, 21vw, 320px);
    height: calc(100vh - 2rem);
    overflow: auto;
    padding: 1rem 0.85rem 1.25rem;
    border-right: 1px solid rgba(var(--bs-secondary-rgb), 0.16);
    background: linear-gradient(180deg, var(--bs-body-bg) 0%, var(--bs-tertiary-bg) 140%);
    box-shadow: 0.4rem 0 1.5rem rgba(0, 0, 0, 0.08);
    scrollbar-width: thin;
}

.sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1rem;
    padding: 0 0.25rem;
}

.sidebar-eyebrow {
    display: block;
    margin-bottom: 0.08rem;
    color: var(--bs-secondary-color);
    font-size: 0.66rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.sidebar-title-row {
    display: flex;
    gap: 0.5rem;
    align-items: center;

    h2 {
        margin: 0;
        color: var(--bs-emphasis-color);
        font-size: 1.15rem;
        font-weight: 700;
        letter-spacing: -0.02em;
    }
}

.library-count,
.root-count {
    display: inline-grid;
    min-width: 1.4rem;
    height: 1.4rem;
    place-items: center;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: rgba(var(--bs-secondary-rgb), 0.12);
    color: var(--bs-secondary-color);
    font-size: 0.68rem;
    font-variant-numeric: tabular-nums;
}

.new-folder-button {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid rgba(var(--bs-primary-rgb), 0.38);
    padding: 0.4rem 0.65rem;
    border-radius: 0.5rem;
    background: rgba(var(--bs-primary-rgb), 0.12);
    color: var(--bs-primary-text-emphasis);
    font-size: 0.78rem;
    font-weight: 600;
    transition: background-color 120ms ease, border-color 120ms ease, transform 120ms ease;

    &:hover,
    &:focus-visible {
        border-color: rgba(var(--bs-primary-rgb), 0.65);
        background: rgba(var(--bs-primary-rgb), 0.2);
        outline: none;
        transform: translateY(-1px);
    }
}

.library-nav {
    min-width: 0;
}

.root-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0.1rem 0 0.35rem;
    padding: 0.35rem;
    color: var(--bs-secondary-color);
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.055em;
    text-transform: uppercase;

    > span:first-child {
        display: inline-flex;
        gap: 0.4rem;
        align-items: center;
    }
}

.root-count {
    min-width: 1.25rem;
    height: 1.25rem;
    letter-spacing: normal;
}

.sidebar-status {
    padding: 0.6rem 0.35rem;
    color: var(--bs-secondary-color);
    font-size: 0.76rem;
}

.empty-state {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    padding: 2rem 1rem;
    text-transform: none;
}

.library-tree,
.library-tree > li {
    list-style: none;
    margin: 0;
    padding: 0;
}

.dialog-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2100;
    display: grid;
    place-items: center;
    padding: 1rem;
    background: rgba(7, 10, 14, 0.6);
    backdrop-filter: blur(4px);
}

.editor-dialog {
    width: min(440px, 100%);
    overflow: hidden;
    border: 1px solid var(--bs-border-color);
    border-radius: 0.85rem;
    background: var(--bs-body-bg);
    color: var(--bs-body-color);
    box-shadow: 0 1.5rem 4rem rgba(0, 0, 0, 0.42);
}

.dialog-header {
    position: relative;
    display: grid;
    grid-template-columns: 2.5rem 1fr auto;
    gap: 0.8rem;
    align-items: start;
    padding: 1.15rem 1.15rem 0.9rem;

    h3 {
        margin: 0 0 0.25rem;
        color: var(--bs-emphasis-color);
        font-size: 1rem;
        font-weight: 700;
    }

    p {
        margin: 0;
        color: var(--bs-secondary-color);
        font-size: 0.78rem;
        line-height: 1.45;
    }
}

.dialog-icon {
    display: grid;
    width: 2.5rem;
    height: 2.5rem;
    place-items: center;
    border-radius: 0.65rem;
    background: rgba(var(--bs-primary-rgb), 0.14);
    color: var(--bs-primary);
}

.dialog-close {
    display: grid;
    width: 1.9rem;
    height: 1.9rem;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--bs-secondary-color);

    &:hover,
    &:focus-visible {
        background: var(--bs-tertiary-bg);
        color: var(--bs-emphasis-color);
        outline: none;
    }
}

.dialog-body {
    display: grid;
    gap: 0.4rem;
    padding: 0.7rem 1.15rem 1.25rem;

    label {
        color: var(--bs-secondary-color);
        font-size: 0.74rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }
}

.dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    padding: 0.9rem 1.15rem;
    border-top: 1px solid var(--bs-border-color);
    background: var(--bs-tertiary-bg);

    .btn {
        display: inline-flex;
        gap: 0.45rem;
        align-items: center;
        min-width: 6.5rem;
        justify-content: center;
    }
}

@media (max-width: 1000px) {
    .library-sidebar {
        flex-basis: 250px;
        width: 250px;
    }
}
</style>
