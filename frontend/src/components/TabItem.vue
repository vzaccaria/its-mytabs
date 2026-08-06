<script>
import { defineComponent } from "vue";
import { baseURL, checkFetch, generalError } from "../app.js";

export default defineComponent({
    props: {
        tab: {
            type: Object,
            required: true,
        },
        showArtist: {
            type: Boolean,
            default: true,
        },
    },

    emits: ["delete", "favToggled"],

    data() {
        return {
            isSavingFavorite: false,
        };
    },

    methods: {
        handleAction(event) {
            const action = event.detail.item.value;
            if (action === "edit") {
                this.$router.push(`/tab/${this.tab.id}/edit/info`);
            } else if (action === "delete") {
                this.$emit("delete", this.tab);
            }
        },

        async toggleFav() {
            if (this.isSavingFavorite) return;
            const newFavStatus = !this.tab.fav;
            this.isSavingFavorite = true;

            try {
                const res = await fetch(baseURL + `/api/tab/${this.tab.id}/fav`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        fav: newFavStatus,
                    }),
                });
                await checkFetch(res);
                this.tab.fav = newFavStatus;
                this.$emit("favToggled");
            } catch (error) {
                generalError(error);
            } finally {
                this.isSavingFavorite = false;
            }
        },
    },
});
</script>

<template>
    <wa-card class="tab-item">
        <wa-button
            class="favorite-button"
            appearance="plain"
            variant="warning"
            size="s"
            :loading="isSavingFavorite"
            :disabled="isSavingFavorite"
            :aria-label="tab.fav ? `Remove ${tab.title} from favorites` : `Add ${tab.title} to favorites`"
            :aria-pressed="tab.fav"
            @click="toggleFav"
        >
            <wa-icon name="star" :variant="tab.fav ? 'solid' : 'regular'"></wa-icon>
        </wa-button>

        <router-link class="info" :to="`/tab/${tab.id}`">
            <span class="title">{{ tab.title }}</span>
            <span v-if="showArtist" class="artist">{{ tab.artist || "Unknown Artist" }}</span>
        </router-link>

        <wa-dropdown placement="bottom-end" @wa-select="handleAction">
            <wa-button
                slot="trigger"
                appearance="plain"
                size="s"
                :aria-label="`Actions for ${tab.title}`"
                title="Tab actions"
            >
                <wa-icon name="ellipsis-vertical"></wa-icon>
            </wa-button>
            <wa-dropdown-item value="edit">
                <wa-icon slot="icon" name="pen"></wa-icon>
                Edit
            </wa-dropdown-item>
            <wa-divider></wa-divider>
            <wa-dropdown-item value="delete" variant="danger">
                <wa-icon slot="icon" name="trash-can"></wa-icon>
                Delete
            </wa-dropdown-item>
        </wa-dropdown>
    </wa-card>
</template>

<style scoped>
.tab-item {
    display: block;
}

.tab-item::part(body) {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-s);
}

.favorite-button {
    flex: 0 0 auto;
}

.info {
    display: grid;
    min-width: 0;
    flex: 1;
    gap: var(--wa-space-3xs);
    color: inherit;
    text-decoration: none;
}

.info:focus-visible {
    border-radius: var(--wa-border-radius-s);
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
}

.title,
.artist {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.title {
    color: var(--wa-color-text-normal);
    font-size: var(--wa-font-size-l);
    font-weight: var(--wa-font-weight-semibold);
}

.artist {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
}
</style>
