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

const SIDEBAR_WIDTH_KEY = "library-sidebar-width";
const MIN_SIDEBAR_WIDTH = 260;
const MAX_SIDEBAR_WIDTH = 560;
const MAIN_MIN_WIDTH = 420;

const route = useRoute();
const router = useRouter();
const editor = ref<Editor | null>(null);
const isSaving = ref(false);
const editorControl = ref<HTMLInputElement | HTMLSelectElement | null>(null);
const sidebarWidth = ref(300);
const isResizing = ref(false);
const isUploading = ref(false);
const uploadProgress = ref("");
const isMovingTabs = ref(false);
const selectedTabIds = ref<Set<string>>(new Set());
const rootDropKind = ref<"files" | "tabs" | null>(null);
const isRootDropTarget = ref(false);
let resizeStartX = 0;
let resizeStartWidth = 0;
let rootDragDepth = 0;
const tree = computed(() => buildLibraryTree());
const activeTabId = computed(() => typeof route.params.id === "string" ? route.params.id : null);
const selectedTabCount = computed(() => selectedTabIds.value.size);
const maxSidebarWidth = computed(() => {
    if (typeof window === "undefined") return MAX_SIDEBAR_WIDTH;
    return Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, window.innerWidth - MAIN_MIN_WIDTH));
});
const sidebarStyle = computed(() => ({
    flexBasis: `${sidebarWidth.value}px`,
    width: `${sidebarWidth.value}px`,
}));

watch(editor, async (current) => {
    if (!current) return;
    await nextTick();
    editorControl.value?.focus();
    if (editorControl.value instanceof HTMLInputElement) {
        editorControl.value.select();
    }
});

function clampSidebarWidth(width: number): number {
    return Math.min(maxSidebarWidth.value, Math.max(MIN_SIDEBAR_WIDTH, width));
}

function persistSidebarWidth(): void {
    try {
        window.localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.value.toString());
    } catch {
        // Storage can be unavailable in private browser contexts.
    }
}

function beginResize(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeStartX = event.clientX;
    resizeStartWidth = sidebarWidth.value;
    isResizing.value = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function resizeSidebar(event: PointerEvent): void {
    if (!isResizing.value) return;
    sidebarWidth.value = clampSidebarWidth(resizeStartWidth + event.clientX - resizeStartX);
}

function finishResize(event: PointerEvent): void {
    if (!isResizing.value) return;
    isResizing.value = false;
    const handle = event.currentTarget as HTMLElement;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    persistSidebarWidth();
}

function resizeWithKeyboard(event: KeyboardEvent): void {
    let width = sidebarWidth.value;
    if (event.key === "ArrowLeft") width -= 16;
    else if (event.key === "ArrowRight") width += 16;
    else if (event.key === "Home") width = MIN_SIDEBAR_WIDTH;
    else if (event.key === "End") width = maxSidebarWidth.value;
    else return;

    event.preventDefault();
    sidebarWidth.value = clampSidebarWidth(width);
    persistSidebarWidth();
}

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

function toggleTabSelection(tab: LibraryTab): void {
    const next = new Set(selectedTabIds.value);
    if (next.has(tab.id)) next.delete(tab.id);
    else next.add(tab.id);
    selectedTabIds.value = next;
}

function selectOnly(tab: LibraryTab): void {
    selectedTabIds.value = new Set([tab.id]);
}

function clearTabSelection(): void {
    selectedTabIds.value = new Set();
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

function closeEditor(): void {
    if (!isSaving.value) {
        editor.value = null;
    }
}

async function removeFolder(folder: LibraryFolder): Promise<void> {
    if (!window.confirm(`Delete the empty folder "${folder.name}"?`)) return;
    await mutateLibrary(`/api/folder/${encodeURIComponent(folder.id)}`, "DELETE", undefined, "Folder deleted");
}

async function removeTab(tab: LibraryTab): Promise<void> {
    const label = tab.artist ? `${tab.artist} — ${tab.title}` : tab.title;
    if (!window.confirm(`Delete "${label}" and its associated media?`)) return;
    const deleted = await mutateLibrary(`/api/tab/${encodeURIComponent(tab.id)}`, "DELETE", undefined, "Tab deleted");
    if (deleted) {
        const next = new Set(selectedTabIds.value);
        next.delete(tab.id);
        selectedTabIds.value = next;
    }
    if (deleted && activeTabId.value === tab.id) {
        await router.push("/");
    }
}

onMounted(async () => {
    try {
        const storedWidth = Number.parseInt(window.localStorage.getItem(SIDEBAR_WIDTH_KEY) ?? "", 10);
        if (Number.isFinite(storedWidth)) sidebarWidth.value = clampSidebarWidth(storedWidth);
    } catch {
        sidebarWidth.value = clampSidebarWidth(sidebarWidth.value);
    }
    try {
        await loadLibrary();
    } catch (error) {
        generalError(error);
    }
});
</script>

<template>
    <aside class="library-sidebar" :class="{ resizing: isResizing }" :style="sidebarStyle" aria-label="Tab library">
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
        <div v-if="selectedTabCount > 0" class="selection-status" role="status">
            <span><strong>{{ selectedTabCount }}</strong> selected</span>
            <span>{{ isMovingTabs ? "Moving…" : "Drag to a folder" }}</span>
            <button type="button" aria-label="Clear tab selection" title="Clear selection" :disabled="isMovingTabs" @click="clearTabSelection">
                <font-awesome-icon icon="xmark" />
            </button>
        </div>
        <div v-if="isUploading" class="upload-status" role="status">
            <span class="upload-spinner" aria-hidden="true"></span>
            Importing tabs {{ uploadProgress }}
        </div>

        <div v-if="!libraryState.ready" class="sidebar-status">Loading library…</div>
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
                    <font-awesome-icon icon="folder-open" />
                    {{ rootDropKind === "tabs" ? "Move here" : rootDropKind === "files" ? "Import here" : "Library root" }}
                </span>
                <span v-if="tree.tabs.length > 0 && !rootDropKind" class="root-count">{{ tree.tabs.length }}</span>
            </div>
            <ul class="library-tree">
                <FolderTreeItem
                    v-for="folder in tree.folders"
                    :key="folder.id"
                    :node="folder"
                    :active-tab-id="activeTabId"
                    :selected-tab-ids="selectedTabIds"
                    @create="beginCreateFolder"
                    @rename-folder="beginRenameFolder"
                    @move-folder="beginMoveFolder"
                    @delete-folder="removeFolder"
                    @rename-tab="beginRenameTab"
                    @toggle-tab-selection="toggleTabSelection"
                    @select-only="selectOnly"
                    @delete-tab="removeTab"
                    @drop-files="uploadTabFiles"
                    @drop-tabs="moveTabsByDrop"
                />
                <li v-for="tab in tree.tabs" :key="tab.id">
                    <LibraryTabRow
                        :tab="tab"
                        :active="activeTabId === tab.id"
                        :selected="selectedTabIds.has(tab.id)"
                        :selected-tab-ids="selectedTabIds"
                        @rename="beginRenameTab"
                        @toggle-selection="toggleTabSelection"
                        @select-only="selectOnly"
                        @delete="removeTab"
                    />
                </li>
            </ul>
            <div v-if="tree.folders.length === 0 && tree.tabs.length === 0" class="sidebar-status empty-state">
                <font-awesome-icon icon="folder-plus" />
                <span>No tabs yet</span>
            </div>
        </nav>
        <div
            class="resize-handle"
            role="separator"
            aria-label="Resize tab library"
            aria-orientation="vertical"
            :aria-valuemin="MIN_SIDEBAR_WIDTH"
            :aria-valuemax="maxSidebarWidth"
            :aria-valuenow="sidebarWidth"
            tabindex="0"
            title="Drag to resize the library"
            @pointerdown="beginResize"
            @pointermove="resizeSidebar"
            @pointerup="finishResize"
            @pointercancel="finishResize"
            @keydown="resizeWithKeyboard"
        ></div>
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
    display: flex;
    overflow: hidden;
    flex-direction: column;
    height: calc(100vh - 2rem);
    padding: 1rem 0.85rem 1.25rem;
    border-right: 1px solid rgba(var(--bs-secondary-rgb), 0.16);
    background: linear-gradient(180deg, var(--bs-body-bg) 0%, var(--bs-tertiary-bg) 140%);
    box-shadow: 0.4rem 0 1.5rem rgba(0, 0, 0, 0.08);

    &.resizing {
        user-select: none;
    }
}

.sidebar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1rem;
    padding: 0 0.25rem;
}

.selection-status {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.45rem;
    align-items: center;
    margin: -0.35rem 0 0.7rem;
    padding: 0.45rem 0.55rem;
    border: 1px solid rgba(var(--bs-primary-rgb), 0.32);
    border-radius: 0.45rem;
    background: rgba(var(--bs-primary-rgb), 0.12);
    color: var(--bs-primary-text-emphasis);
    font-size: 0.72rem;

    span:nth-child(2) {
        overflow: hidden;
        color: var(--bs-secondary-color);
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    button {
        display: grid;
        width: 1.4rem;
        height: 1.4rem;
        place-items: center;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: inherit;

        &:hover,
        &:focus-visible {
            background: rgba(var(--bs-primary-rgb), 0.2);
            outline: none;
        }
    }
}

.upload-status {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    margin: -0.35rem 0 0.7rem;
    padding: 0.45rem 0.55rem;
    border-radius: 0.45rem;
    background: rgba(var(--bs-primary-rgb), 0.12);
    color: var(--bs-primary-text-emphasis);
    font-size: 0.75rem;
}

.upload-spinner {
    width: 0.8rem;
    height: 0.8rem;
    border: 2px solid rgba(var(--bs-primary-rgb), 0.28);
    border-top-color: var(--bs-primary);
    border-radius: 50%;
    animation: upload-spin 700ms linear infinite;
}

@keyframes upload-spin {
    to {
        transform: rotate(360deg);
    }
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
    overflow: auto;
    min-width: 0;
    flex: 1;
    padding-right: 0.15rem;
    scrollbar-width: thin;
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
    border-radius: 0.4rem;
    transition: background-color 120ms ease, box-shadow 120ms ease;

    &.drop-target {
        background: rgba(var(--bs-primary-rgb), 0.18);
        color: var(--bs-primary-text-emphasis);
        box-shadow: inset 0 0 0 1px rgba(var(--bs-primary-rgb), 0.6);
    }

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

.resize-handle {
    position: absolute;
    z-index: 40;
    top: 0;
    right: 0;
    width: 0.55rem;
    height: 100%;
    cursor: col-resize;
    touch-action: none;

    &::after {
        position: absolute;
        top: 50%;
        right: 2px;
        width: 2px;
        height: 3rem;
        border-radius: 999px;
        background: rgba(var(--bs-secondary-rgb), 0.28);
        content: "";
        transform: translateY(-50%);
        transition: background-color 120ms ease, height 120ms ease;
    }

    &:hover::after,
    &:focus-visible::after,
    .resizing &::after {
        height: 4.5rem;
        background: var(--bs-primary);
    }

    &:focus-visible {
        outline: 2px solid var(--bs-primary);
        outline-offset: -2px;
    }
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
</style>
