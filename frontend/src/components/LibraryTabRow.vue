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
    toggleSelection: [tab: LibraryTab];
    selectOnly: [tab: LibraryTab];
}>();

const isDragging = ref(false);

function handleAction(action: "rename" | "delete", event: MouseEvent): void {
    (event.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
    emit(action, props.tab);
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
        draggable="true"
        @dragstart="beginDrag"
        @dragend="finishDrag"
    >
        <label class="selection-control" :title="`Select ${props.tab.title}`">
            <input
                type="checkbox"
                :checked="props.selected"
                :aria-label="`Select ${props.tab.title}`"
                @click.stop
                @change="emit('toggleSelection', props.tab)"
            />
        </label>
        <router-link :to="`/tab/${props.tab.id}`" class="tab-link" :title="props.tab.title">
            <span class="tab-icon" aria-hidden="true"><font-awesome-icon icon="file" /></span>
            <span class="tab-title">{{ props.tab.title }}</span>
        </router-link>
        <details class="item-menu">
            <summary :aria-label="`Actions for ${props.tab.title}`" title="Tab actions">
                <font-awesome-icon icon="ellipsis-vertical" />
            </summary>
            <div class="menu-popover" role="menu">
                <button type="button" role="menuitem" @click="handleAction('rename', $event)">
                    <font-awesome-icon icon="pen" />
                    <span>Rename</span>
                </button>
                <div class="menu-divider"></div>
                <button type="button" role="menuitem" class="danger-action" @click="handleAction('delete', $event)">
                    <font-awesome-icon icon="trash-can" />
                    <span>Delete tab</span>
                </button>
            </div>
        </details>
    </div>
</template>

<style scoped lang="scss">
.library-tab-row {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
    min-height: 2.25rem;
    margin: 0.1rem 0;
    border-radius: 0.45rem;
    transition: background-color 120ms ease, box-shadow 120ms ease;

    &:hover,
    &:focus-within {
        background: var(--bs-tertiary-bg);
    }

    &.active {
        background: rgba(var(--bs-primary-rgb), 0.14);
        box-shadow: inset 3px 0 var(--bs-primary);

        .tab-link {
            color: var(--bs-emphasis-color);
            font-weight: 600;
        }

        .tab-icon {
            color: var(--bs-primary);
        }
    }

    &.selected {
        background: rgba(var(--bs-primary-rgb), 0.2);
        box-shadow: inset 3px 0 var(--bs-primary);
    }

    &.dragging {
        opacity: 0.45;
    }
}

.selection-control {
    display: grid;
    width: 1.6rem;
    flex: 0 0 1.6rem;
    place-items: center;
    align-self: stretch;
    cursor: pointer;

    input {
        width: 0.9rem;
        height: 0.9rem;
        margin: 0;
        accent-color: var(--bs-primary);
        cursor: pointer;
    }
}

.tab-link {
    display: flex;
    gap: 0.55rem;
    align-items: center;
    min-width: 0;
    flex: 1;
    padding: 0.45rem 2.25rem 0.45rem 0;
    color: var(--bs-body-color);
    text-decoration: none;
}

.tab-icon {
    width: 0.9rem;
    flex: 0 0 0.9rem;
    color: var(--bs-secondary-color);
    text-align: center;
    font-size: 0.78rem;
}

.tab-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.84rem;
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

    .library-tab-row:hover & summary,
    .library-tab-row:focus-within & summary,
    .library-tab-row.active & summary,
    .library-tab-row.selected & summary {
        opacity: 1;
    }
}

.menu-popover {
    position: absolute;
    top: calc(100% + 0.3rem);
    right: 0;
    display: grid;
    min-width: 10rem;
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
</style>
