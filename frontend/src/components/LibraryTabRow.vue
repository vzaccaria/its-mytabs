<script setup lang="ts">
import { ref } from "vue";
import { TAB_DRAG_MIME } from "../library.ts";
import type { LibraryTab } from "../library.ts";

const props = defineProps<{
    tab: LibraryTab;
    active: boolean;
    selected: boolean;
    selectedTabIds: Set<string>;
}>();

const emit = defineEmits<{
    rename: [tab: LibraryTab];
    delete: [tab: LibraryTab];
    select: [tab: LibraryTab, event: MouseEvent];
    selectOnly: [tab: LibraryTab];
}>();

const isDragging = ref(false);

function handleAction(event: CustomEvent<{ item: HTMLElement & { value: string } }>): void {
    const action = event.detail.item.value;
    if (action === "rename" || action === "delete") emit(action, props.tab);
}

function handleSelection(event: MouseEvent): void {
    emit("select", props.tab, event);
    if (event.metaKey || event.ctrlKey || event.shiftKey) event.preventDefault();
}

function beginDrag(event: DragEvent): void {
    if (!event.dataTransfer) return;
    const tabIds = props.selected ? [...props.selectedTabIds] : [props.tab.id];
    if (!props.selected) emit("selectOnly", props.tab);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(TAB_DRAG_MIME, JSON.stringify(tabIds));
    event.dataTransfer.setData("text/plain", tabIds.join(","));
    isDragging.value = true;
}

function finishDrag(): void {
    isDragging.value = false;
}
</script>

<template>
    <div
        class="library-tab-row"
        :class="{ active: props.active, selected: props.selected, dragging: isDragging }"
        :aria-selected="props.selected"
        draggable="true"
        @dragstart="beginDrag"
        @dragend="finishDrag"
    >
        <router-link
            :to="`/tab/${props.tab.id}`"
            class="tab-link"
            :title="`${props.tab.title}. Cmd/Ctrl-click to add to selection; Shift-click to select a range.`"
            :aria-current="props.active ? 'page' : undefined"
            @click="handleSelection"
        >
            <wa-icon class="tab-icon" name="file-lines" aria-hidden="true"></wa-icon>
            <span class="tab-title">{{ props.tab.title }}</span>
        </router-link>
        <wa-dropdown class="item-menu" placement="bottom-end" @click.stop @wa-select="handleAction">
            <wa-button
                slot="trigger"
                appearance="plain"
                size="xs"
                :aria-label="`Actions for ${props.tab.title}`"
                title="Tab actions"
            >
                <wa-icon name="ellipsis-vertical"></wa-icon>
            </wa-button>
            <wa-dropdown-item value="rename">
                <wa-icon slot="icon" name="pen"></wa-icon>
                Rename
            </wa-dropdown-item>
            <wa-divider></wa-divider>
            <wa-dropdown-item value="delete" variant="danger">
                <wa-icon slot="icon" name="trash-can"></wa-icon>
                Delete tab
            </wa-dropdown-item>
        </wa-dropdown>
    </div>
</template>

<style scoped>
.library-tab-row {
    position: relative;
    display: flex;
    min-width: 0;
    min-height: 2.25rem;
    align-items: center;
    margin-block: 0.1rem;
    border-radius: var(--wa-border-radius-m);
    transition: background-color 120ms ease, box-shadow 120ms ease;
}

.library-tab-row:hover,
.library-tab-row:focus-within {
    background: var(--wa-color-surface-lowered);
}

.library-tab-row.active {
    background: var(--wa-color-brand-fill-quiet);
    box-shadow: inset 3px 0 var(--wa-color-brand-border-loud);
}

.library-tab-row.active .tab-link {
    color: var(--wa-color-text-normal);
    font-weight: var(--wa-font-weight-semibold);
}

.library-tab-row.active .tab-icon,
.library-tab-row.selected .tab-icon {
    color: var(--wa-color-brand-on-quiet);
}

.library-tab-row.selected {
    background: var(--wa-color-brand-fill-normal);
    box-shadow: inset 3px 0 var(--wa-color-brand-border-loud);
}

.library-tab-row.dragging {
    opacity: 0.45;
}

.tab-link {
    display: flex;
    min-width: 0;
    flex: 1;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-xs) 2.25rem var(--wa-space-xs) var(--wa-space-2xs);
    color: var(--wa-color-text-normal);
    text-decoration: none;
}

.tab-link:focus-visible {
    border-radius: var(--wa-border-radius-m);
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
}

.library-tab-row.active .tab-link:focus-visible,
.library-tab-row.selected .tab-link:focus-visible {
    outline: none;
}

.tab-icon {
    width: 0.9rem;
    flex: 0 0 0.9rem;
    color: var(--wa-color-text-quiet);
    text-align: center;
    font-size: 0.78rem;
}

.tab-title {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.84rem;
}

.item-menu {
    position: absolute;
    z-index: 20;
    right: var(--wa-space-3xs);
    opacity: 0;
    transition: opacity 120ms ease;
}

.library-tab-row:hover .item-menu,
.library-tab-row:focus-within .item-menu,
.library-tab-row.active .item-menu,
.library-tab-row.selected .item-menu,
.item-menu:state(open) {
    opacity: 1;
}
</style>
