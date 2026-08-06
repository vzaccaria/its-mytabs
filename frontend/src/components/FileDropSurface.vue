<script setup lang="ts">
import { computed, ref } from "vue";

const props = withDefaults(
    defineProps<{
        files: File[];
        accept: string[];
        title: string;
        description: string;
        multiple?: boolean;
        maxFiles?: number;
        maxSizeMb?: number;
        disabled?: boolean;
    }>(),
    {
        multiple: false,
        maxFiles: 1,
        maxSizeMb: 500,
        disabled: false,
    },
);

const emit = defineEmits<{
    "update:files": [files: File[]];
    error: [message: string];
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const dragDepth = ref(0);
const isDragTarget = ref(false);

const normalizedExtensions = computed(() => props.accept.map((extension) => extension.toLowerCase().replace(/^\./, "")));
const acceptAttribute = computed(() => normalizedExtensions.value.map((extension) => `.${extension}`).join(","));

function extensionOf(file: File): string {
    return file.name.split(".").pop()?.toLowerCase() ?? "";
}

function addFiles(fileList: FileList | File[]): void {
    if (props.disabled) return;
    const incoming = Array.from(fileList);
    const accepted: File[] = [];
    const errors: string[] = [];
    const maxBytes = props.maxSizeMb * 1024 * 1024;

    for (const file of incoming) {
        if (!normalizedExtensions.value.includes(extensionOf(file))) {
            errors.push(`${file.name}: unsupported format`);
        } else if (file.size > maxBytes) {
            errors.push(`${file.name}: larger than ${props.maxSizeMb} MB`);
        } else {
            accepted.push(file);
        }
    }

    const candidate = props.multiple ? [...props.files, ...accepted] : accepted.slice(0, 1);
    const unique = candidate.filter((file, index, files) => files.findIndex((other) => other.name === file.name && other.size === file.size && other.lastModified === file.lastModified) === index);
    if (unique.length > props.maxFiles) {
        errors.push(`Select at most ${props.maxFiles} file${props.maxFiles === 1 ? "" : "s"}`);
    }

    emit("update:files", unique.slice(0, props.maxFiles));
    for (const error of errors) emit("error", error);
}

function openPicker(): void {
    if (!props.disabled) fileInput.value?.click();
}

function handleInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) addFiles(input.files);
    input.value = "";
}

function handleDragEnter(event: DragEvent): void {
    if (props.disabled || !Array.from(event.dataTransfer?.types ?? []).includes("Files")) return;
    event.preventDefault();
    dragDepth.value += 1;
    isDragTarget.value = true;
}

function handleDragOver(event: DragEvent): void {
    if (props.disabled || !Array.from(event.dataTransfer?.types ?? []).includes("Files")) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
}

function handleDragLeave(event: DragEvent): void {
    if (!Array.from(event.dataTransfer?.types ?? []).includes("Files")) return;
    event.preventDefault();
    dragDepth.value = Math.max(0, dragDepth.value - 1);
    isDragTarget.value = dragDepth.value > 0;
}

function handleDrop(event: DragEvent): void {
    if (props.disabled || !event.dataTransfer) return;
    event.preventDefault();
    dragDepth.value = 0;
    isDragTarget.value = false;
    addFiles(event.dataTransfer.files);
}

function removeFile(index: number): void {
    emit("update:files", props.files.filter((_, fileIndex) => fileIndex !== index));
}

function clear(): void {
    emit("update:files", []);
}

defineExpose({ clear, openPicker });
</script>

<template>
    <div class="file-drop-field">
        <wa-card
            class="drop-surface"
            :class="{ 'drop-target': isDragTarget, disabled: props.disabled }"
            @dragenter="handleDragEnter"
            @dragover="handleDragOver"
            @dragleave="handleDragLeave"
            @drop="handleDrop"
        >
            <wa-icon name="cloud-arrow-up" aria-hidden="true"></wa-icon>
            <h3>{{ props.title }}</h3>
            <p>{{ props.description }}</p>
            <wa-button appearance="outlined" variant="brand" :disabled="props.disabled" @click="openPicker">
                <wa-icon name="folder-open"></wa-icon>
                {{ props.multiple ? "Choose files" : "Choose file" }}
            </wa-button>
            <input
                ref="fileInput"
                class="native-file-input"
                type="file"
                :accept="acceptAttribute"
                :multiple="props.multiple"
                :disabled="props.disabled"
                @change="handleInput"
            />
        </wa-card>

        <div v-if="props.files.length > 0" class="selected-files" aria-live="polite">
            <wa-card v-for="(file, index) in props.files" :key="`${file.name}-${file.size}-${file.lastModified}`" class="file-row">
                <wa-icon name="file-lines" aria-hidden="true"></wa-icon>
                <span class="file-name">{{ file.name }}</span>
                <wa-format-bytes :value="file.size"></wa-format-bytes>
                <wa-button
                    appearance="plain"
                    size="xs"
                    :aria-label="`Remove ${file.name}`"
                    :disabled="props.disabled"
                    @click="removeFile(index)"
                >
                    <wa-icon name="xmark"></wa-icon>
                </wa-button>
            </wa-card>
        </div>
    </div>
</template>

<style scoped>
.file-drop-field {
    display: grid;
    gap: var(--wa-space-s);
}

.drop-surface {
    display: block;
    border-radius: var(--wa-border-radius-l);
    transition: background-color 120ms ease, box-shadow 120ms ease, opacity 120ms ease;
}

.drop-surface::part(body) {
    display: grid;
    justify-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-2xl) var(--wa-space-l);
    text-align: center;
}

.drop-surface.drop-target {
    background: var(--wa-color-brand-fill-quiet);
    box-shadow: inset 0 0 0 2px var(--wa-color-brand-border-loud);
}

.drop-surface.disabled {
    opacity: 0.6;
}

.drop-surface > wa-icon {
    color: var(--wa-color-brand-on-quiet);
    font-size: var(--wa-font-size-2xl);
}

.drop-surface h3,
.drop-surface p {
    margin: 0;
}

.drop-surface p {
    color: var(--wa-color-text-quiet);
}

.native-file-input {
    display: none;
}

.selected-files {
    display: grid;
    gap: var(--wa-space-xs);
}

.file-row {
    display: block;
}

.file-row::part(body) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-xs) var(--wa-space-s);
}

.file-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

wa-format-bytes {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
}
</style>
