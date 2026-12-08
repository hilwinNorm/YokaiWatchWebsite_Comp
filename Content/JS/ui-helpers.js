(function (global) {
    "use strict";

    const DEFAULT_INCLUDE = Object.freeze({
        number: false,
        medal: true,
        name: true,
        rank: true,
        tribe: true,
        alliance: true,
        rarity: false,
        classic: false,
        stats: false,
        description: false
    });

    const RANK_NAMES = ["E", "D", "C", "B", "A", "S"];
    const TRIBE_NAMES = [
        "None", "Brave", "Mysterious", "Tough", "Charming",
        "Heartful", "Shady", "Eerie", "Slippery", "Wicked"
    ];

    const DEFAULT_PATHS = Object.freeze({
        medals: "Content/Graphics/YokaiMedals/",
        ranks: "Content/Graphics/ranks/",
        tribes: "Content/Graphics/tribes/",
        alliances: "Content/Graphics/alliances/",
        rarities: "Content/Graphics/rarities/"
    });

    function makeElement(tagName, className, text) {
        const element = document.createElement(tagName);
        if (className) element.className = className;
        if (text !== undefined && text !== null) element.textContent = String(text);
        return element;
    }

    function appendImage(parent, { src, alt, className, title }) {
        const image = makeElement("img", className);
        image.src = src;
        image.alt = alt || "";
        if (title) image.title = title;
        parent.appendChild(image);
        return image;
    }

    function getMedalPath(yokai, paths) {
        const medalIndex = Number(yokai.MedalPosX) + Number(yokai.MedalPosY) * 23;
        return `${paths.medals}${String(medalIndex).padStart(3, "0")}.webp`;
    }

    /**
     * Creates one reusable Yo-kai card.
     *
     * Rank and tribe are included by default. Disable any part with
     * include: { rank: false } or exclude: ["rank"].
     * Optional data such as stats can be supplied by the calling page.
     */
    function createYokaiListItem(yokai, options = {}) {
        if (!yokai || typeof yokai !== "object") {
            throw new TypeError("createYokaiListItem expects a Yo-kai data object.");
        }

        const paths = { ...DEFAULT_PATHS, ...(options.paths || {}) };
        const include = { ...DEFAULT_INCLUDE, ...(options.include || {}) };
        for (const key of options.exclude || []) include[key] = false;

        const key = options.key ?? yokai.ParamID ?? "";
        const card = makeElement(
            options.tagName || "article",
            [options.className || "item-list__item", "yokai-list-item"].join(" ")
        );

        card.setAttribute("ItemName", yokai.Name || "");
        card.dataset.yokaiKey = key;
        card.dataset.name = yokai.Name || "";

        const rankName = RANK_NAMES[yokai.Rank] || "Unknown";
        const tribeName = TRIBE_NAMES[yokai.Tribe] || "Unknown";
        card.setAttribute("rank-value", rankName);
        card.setAttribute("tribe-value", tribeName);
        card.setAttribute("id-value", key);

        if (yokai.LegalAlliances === 1) card.setAttribute("alliance-value", "bony");
        else if (yokai.LegalAlliances === 2) card.setAttribute("alliance-value", "fleshy");

        if (yokai.IsLegendary) card.setAttribute("rarity-value", "legendary");
        else if (yokai.IsRare) card.setAttribute("rarity-value", "rare");
        if (yokai.IsClassic) card.setAttribute("classic-value", "classic");

        if (include.number && yokai.MedalliumOffset !== undefined) {
            card.appendChild(makeElement(
                "span",
                "yokai-list-item__number",
                `NO. ${String(yokai.MedalliumOffset).padStart(3, "0")}`
            ));
        }

        if (include.medal) {
            const medal = appendImage(card, {
                src: getMedalPath(yokai, paths),
                alt: `${yokai.Name || "Yo-kai"} medal`,
                className: "yokai-list-item__medal"
            });
            if (options.onSelect) medal.classList.add("is-clickable");
        }

        if (include.name) {
            card.appendChild(makeElement("span", "info-name yokai-list-item__name", yokai.Name || "Unknown"));
        }

        if (include.alliance && [1, 2].includes(yokai.LegalAlliances)) {
            const isBony = yokai.LegalAlliances === 1;
            appendImage(card, {
                src: `${paths.alliances}${isBony ? "bonyTag.webp" : "fleshyTag.webp"}`,
                alt: isBony ? "Bony Spirits" : "Fleshy Souls",
                title: isBony ? "Bony Spirits" : "Fleshy Souls",
                className: "alliance-img yokai-list-item__alliance"
            });
        }

        if (include.rank || include.tribe) {
            const badges = makeElement("span", "yokai-list-item__badges");
            if (include.rank) {
                appendImage(badges, {
                    src: `${paths.ranks}${rankName}.png`,
                    alt: `${rankName} Rank`,
                    title: `${rankName} Rank`,
                    className: "yokai-list-item__badge yokai-list-item__rank"
                });
            }
            if (include.tribe) {
                appendImage(badges, {
                    src: `${paths.tribes}${tribeName}.png`,
                    alt: `${tribeName} Tribe`,
                    title: `${tribeName} Tribe`,
                    className: "yokai-list-item__badge yokai-list-item__tribe"
                });
            }
            card.appendChild(badges);
        }

        if (include.rarity) {
            if (yokai.IsLegendary) card.appendChild(makeElement("span", "yokai-list-item__tag", "Legendary"));
            else if (yokai.IsRare) card.appendChild(makeElement("span", "yokai-list-item__tag", "Rare"));
        }

        if (include.classic && yokai.IsClassic) {
            card.appendChild(makeElement("span", "yokai-list-item__tag", "Classic"));
        }

        if (include.stats && options.stats) {
            const statsContainer = makeElement("div", "yokai-list-item__stats");
            const statMap = [
                ["HP", options.stats.baseHp],
                ["STR", options.stats.baseStr],
                ["SPR", options.stats.baseSpr],
                ["DEF", options.stats.baseDef],
                ["SPD", options.stats.baseSpd]
            ];

            for (const [label, value] of statMap) {
                const stat = makeElement("span", `yokai-list-item__stat yokai-list-item__stat--${label.toLowerCase()}`);
                stat.appendChild(makeElement("span", "stat-div__label", label));
                stat.appendChild(makeElement("span", "stat-div__value", Math.floor(Number(value) || 0)));
                statsContainer.appendChild(stat);
            }
            card.appendChild(statsContainer);
        }

        if (include.description && yokai.Description) {
            card.appendChild(makeElement("span", "yokai-list-item__description", yokai.Description.replaceAll("\\n", "\n")));
        }

        if (typeof options.onSelect === "function") {
            card.classList.add("is-selectable");
            card.tabIndex = 0;
            card.setAttribute("role", "button");
            card.addEventListener("click", () => options.onSelect(yokai, key));
            card.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    options.onSelect(yokai, key);
                }
            });
        }

        return card;
    }

    /** Creates a DocumentFragment from [id, yokai] entries. */
    function createYokaiList(entries, options = {}) {
        const fragment = document.createDocumentFragment();
        for (const [key, yokai] of entries) {
            const stats = typeof options.getStats === "function"
                ? options.getStats(yokai, key)
                : options.stats;

            fragment.appendChild(createYokaiListItem(yokai, {
                ...options,
                key,
                stats,
                onSelect: typeof options.onSelect === "function"
                    ? () => options.onSelect(yokai, key)
                    : undefined
            }));
        }
        return fragment;
    }

    global.SiteUI = Object.freeze({
        createYokaiListItem,
        createYokaiList
    });
})(window);
