<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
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
const tree = computed(() => buildLibraryTree());
const activeTabId = computed(() => typeof route.params.id === "string" ? route.params.id : null);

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
        <div class="sidebar-header">
            <h2>Library</h2>
            <button type="button" class="btn btn-sm btn-primary" @click="beginCreateFolder(null)">New folder</button>
        </div>

        <form v-if="editor" class="sidebar-editor" @submit.prevent="submitEditor">
            <label for="library-editor-control">{{ editor.label }}</label>
            <input
                v-if="editor.kind === 'create-folder' || editor.kind === 'rename-folder' || editor.kind === 'rename-tab'"
                id="library-editor-control"
                v-model="editor.value"
                class="form-control form-control-sm"
                maxlength="100"
                autofocus
            />
            <select v-else id="library-editor-control" v-model="editor.destinationId" class="form-select form-select-sm">
                <option value="">Root</option>
                <option v-for="folder in destinationOptions" :key="folder.id" :value="folder.id">{{ folder.label }}</option>
            </select>
            <div class="editor-actions">
                <button type="submit" class="btn btn-sm btn-primary">Save</button>
                <button type="button" class="btn btn-sm btn-secondary" @click="editor = null">Cancel</button>
            </div>
        </form>

        <div v-if="!libraryState.ready" class="sidebar-status">Loading library…</div>
        <nav v-else aria-label="Folders and tabs">
            <div class="root-label">Root</div>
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
            <div v-if="tree.folders.length === 0 && tree.tabs.length === 0" class="sidebar-status">No tabs yet.</div>
        </nav>
    </aside>
</template>

<style scoped lang="scss">
.library-sidebar {
    position: sticky;
    top: 1rem;
    flex: 0 0 300px;
    width: 300px;
    height: calc(100vh - 2rem);
    overflow: auto;
    padding: 0.85rem;
    border-right: 1px solid var(--bs-border-color);
    background: var(--bs-body-bg);
}

.sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.8rem;

    h2 {
        margin: 0;
        font-size: 1.05rem;
    }
}

.sidebar-editor {
    display: grid;
    gap: 0.45rem;
    margin-bottom: 0.8rem;
    padding: 0.7rem;
    border: 1px solid var(--bs-border-color);
    border-radius: 0.4rem;
    background: var(--bs-tertiary-bg);

    label {
        font-size: 0.8rem;
        font-weight: 600;
    }
}

.editor-actions {
    display: flex;
    gap: 0.4rem;
}

.root-label,
.sidebar-status {
    padding: 0.35rem;
    color: var(--bs-secondary-color);
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
}

.library-tree,
.library-tree > li {
    list-style: none;
    margin: 0;
    padding: 0;
}

@media (max-width: 1000px) {
    .library-sidebar {
        flex-basis: 240px;
        width: 240px;
    }
}
</style>
