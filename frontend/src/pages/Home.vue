<script>
import { defineComponent } from "vue";
import { baseURL, checkFetch, generalError, getSetting, successMessage } from "../app.js";
import { isLoggedIn } from "../auth-client.js";
import TabItem from "../components/TabItem.vue";
import { libraryState, loadLibrary } from "../library.ts";

export default defineComponent({
    components: {
        TabItem,
    },

    data() {
        return {
            libraryState,
            ready: false,
            isLoggedIn: false,
            searchQuery: "",
            setting: {},
            pendingDelete: null,
            isDeleting: false,
        };
    },

    async mounted() {
        this.isLoggedIn = await isLoggedIn();
        this.setting = getSetting();

        if (!this.isLoggedIn) {
            await this.$router.push("/login");
            return;
        }

        try {
            await loadLibrary();
            this.ready = true;
            await this.$nextTick();
            this.$refs.searchInput?.focus();
        } catch (error) {
            generalError(error);
        }
    },

    computed: {
        filteredTabList() {
            if (!this.searchQuery.trim()) return this.libraryState.tabs;

            const query = this.searchQuery.trim().toLowerCase();
            return this.libraryState.tabs.filter((tab) => {
                const title = (tab.title || "").toLowerCase();
                const artist = (tab.artist || "").toLowerCase();
                return title.includes(query) || artist.includes(query);
            });
        },

        favoritedTabs() {
            return this.libraryState.tabs.filter((tab) => tab.fav);
        },

        groupedTabs() {
            const groups = {};

            for (const tab of this.filteredTabList) {
                const rawArtist = tab.artist || "Unknown Artist";
                const key = rawArtist.trim().toLowerCase();

                if (!groups[key]) {
                    groups[key] = {
                        displayName: rawArtist.trim() || "Unknown Artist",
                        tabs: [],
                    };
                }

                groups[key].tabs.push(tab);
            }

            const sortedArtists = Object.values(groups).sort((a, b) => a.displayName.localeCompare(b.displayName));
            sortedArtists.forEach((group) => {
                group.tabs.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
            });
            return sortedArtists;
        },
    },

    methods: {
        handleFavToggled() {
            this.libraryState.tabs = [...this.libraryState.tabs];
        },

        requestDelete(tab) {
            this.pendingDelete = tab;
        },

        closeDeleteDialog(event) {
            if (this.isDeleting) {
                event?.preventDefault();
                return;
            }
            this.pendingDelete = null;
        },

        async confirmDelete() {
            const tab = this.pendingDelete;
            if (!tab || this.isDeleting) return;
            this.isDeleting = true;

            try {
                const res = await fetch(baseURL + `/api/tab/${encodeURIComponent(tab.id)}`, {
                    method: "DELETE",
                    credentials: "include",
                });
                await checkFetch(res);
                await loadLibrary(true);
                this.pendingDelete = null;
                successMessage("Tab deleted successfully");
            } catch (error) {
                generalError(error);
            } finally {
                this.isDeleting = false;
            }
        },
    },
});
</script>

<template>
    <section class="home-page" aria-labelledby="home-title">
        <header v-if="ready" class="home-header">
            <div>
                <p class="eyebrow">Library</p>
                <h1 id="home-title">Your tabs</h1>
            </div>
            <wa-input
                ref="searchInput"
                class="search-input"
                type="search"
                label="Search tabs"
                placeholder="Search by title or artist…"
                clearable
                :value="searchQuery"
                @input="searchQuery = $event.target.value"
            >
                <wa-icon slot="start" name="magnifying-glass"></wa-icon>
            </wa-input>
            <p class="result-count" aria-live="polite">
                <strong>{{ filteredTabList.length }}</strong>
                {{ filteredTabList.length === 1 ? "tab" : "tabs" }}
                <span v-if="searchQuery">of {{ libraryState.tabs.length }}</span>
            </p>
        </header>

        <div v-if="!ready" class="loading-state" role="status">
            <wa-spinner></wa-spinner>
            Loading tabs…
        </div>

        <section v-if="ready && favoritedTabs.length > 0" class="tab-section" aria-labelledby="favorites-title">
            <h2 id="favorites-title">
                <wa-icon name="star" variant="solid"></wa-icon>
                Favorites
            </h2>
            <div class="tab-list">
                <TabItem
                    v-for="tab in favoritedTabs"
                    :key="`fav-${tab.id}`"
                    :tab="tab"
                    :show-artist="true"
                    @delete="requestDelete"
                    @favToggled="handleFavToggled"
                />
            </div>
        </section>

        <template v-if="ready && setting.groupByArtist">
            <section v-for="group in groupedTabs" :key="group.displayName" class="tab-section">
                <h2>{{ group.displayName }}</h2>
                <div class="tab-list">
                    <TabItem
                        v-for="tab in group.tabs"
                        :key="tab.id"
                        :tab="tab"
                        :show-artist="false"
                        @delete="requestDelete"
                        @favToggled="handleFavToggled"
                    />
                </div>
            </section>
        </template>

        <section v-else-if="ready && filteredTabList.length > 0" class="tab-section" aria-label="All tabs">
            <div class="tab-list">
                <TabItem
                    v-for="tab in filteredTabList"
                    :key="tab.id"
                    :tab="tab"
                    :show-artist="true"
                    @delete="requestDelete"
                    @favToggled="handleFavToggled"
                />
            </div>
        </section>

        <wa-card v-if="ready && filteredTabList.length === 0" class="empty-state">
            <wa-icon name="music" aria-hidden="true"></wa-icon>
            <h2>{{ searchQuery ? `No tabs found for “${searchQuery}”` : "No tabs yet" }}</h2>
            <p>{{ searchQuery ? "Try another title or artist." : "Import a score to start your library." }}</p>
            <wa-button v-if="searchQuery" appearance="outlined" @click="searchQuery = ''">Clear search</wa-button>
            <router-link v-else v-slot="{ navigate }" to="/new-tab" custom>
                <wa-button variant="brand" appearance="filled" @click="navigate">Import a tab</wa-button>
            </router-link>
        </wa-card>
    </section>

    <wa-dialog
        v-if="pendingDelete"
        label="Delete tab and media?"
        open
        @wa-hide="closeDeleteDialog"
    >
        <p>
            Delete “{{ pendingDelete.artist ? `${pendingDelete.artist} — ` : "" }}{{ pendingDelete.title }}” and its associated media?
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
.home-page {
    width: min(100%, 1080px);
    margin-inline: auto;
    padding: var(--wa-space-xl);
}

.home-header {
    display: grid;
    grid-template-columns: minmax(10rem, 1fr) minmax(16rem, 2fr) auto;
    align-items: end;
    gap: var(--wa-space-l);
    margin-block-end: var(--wa-space-xl);
}

.eyebrow,
.home-header h1,
.result-count {
    margin: 0;
}

.eyebrow {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.home-header h1 {
    margin-block-start: var(--wa-space-3xs);
    font-size: var(--wa-font-size-2xl);
}

.result-count {
    padding-block-end: var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
    white-space: nowrap;
}

.result-count span {
    margin-inline-start: var(--wa-space-3xs);
}

.tab-section {
    margin-block-end: var(--wa-space-xl);
}

.tab-section h2 {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    margin: 0 0 var(--wa-space-s);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-l);
}

.tab-list {
    display: grid;
    gap: var(--wa-space-xs);
}

.loading-state {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: var(--wa-space-s);
    min-height: 12rem;
    color: var(--wa-color-text-quiet);
}

.empty-state {
    display: block;
    text-align: center;
}

.empty-state::part(body) {
    display: grid;
    justify-items: center;
    gap: var(--wa-space-s);
    padding: var(--wa-space-2xl);
}

.empty-state > wa-icon {
    color: var(--wa-color-brand-on-quiet);
    font-size: var(--wa-font-size-2xl);
}

.empty-state h2,
.empty-state p {
    margin: 0;
}

.empty-state p {
    color: var(--wa-color-text-quiet);
}

.dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
}

@media (max-width: 760px) {
    .home-page {
        padding: var(--wa-space-m);
    }

    .home-header {
        grid-template-columns: 1fr;
        align-items: stretch;
        gap: var(--wa-space-m);
    }

    .result-count {
        padding: 0;
    }
}
</style>
