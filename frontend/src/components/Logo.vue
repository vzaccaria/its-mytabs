<script>
export default {
    props: {
        inline: {
            type: Boolean,
            default: false,
        },
    },
};
</script>

<template>
    <router-link
        :class='{
            "brand-link": true,
            "inline": inline,
        }'
        to="/"
    >
        <img src="/icon.png" alt="It's MyTabs" />
    </router-link>
</template>

<style scoped lang="scss">
.brand-link {
    width: 4rem;
    height: 4rem;
    flex: 0 0 4rem;
    transition: opacity 0.2s ease-in-out;

    img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    &:hover {
        opacity: 0.9;
    }
}

@media (max-width: 900px) {
    .brand-link {
        width: 3rem;
        height: 3rem;
        flex-basis: 3rem;
    }
}
</style>
