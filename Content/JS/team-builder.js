"use strict";

/* =========================================================
   Configuration and data
   ========================================================= */

const pathMedal = "Content/Graphics/YokaiMedals/";
const pathEquipment = "Content/Graphics/ItemIcons/";
const DEFAULT_MEDAL = `${pathMedal}252.webp`;

const tribeList = [
    "None", "Brave", "Mysterious", "Tough", "Charming",
    "Heartful", "Shady", "Eerie", "Slippery", "Wicked"
];

const rankList = ["E", "D", "C", "B", "A", "S"];

const skillTextConfig = new Set([
    0x1880DCDC,
    0x81898D66,
    0x68EA2853,
    0xF68EBDF0
]);

const state = {
    slots: Array.from({ length: 6 }, () => createDefaultSlot()),
    equipment: Array.from({ length: 6 }, () => ({ slot1: null, slot2: null })),
    selected: {
        wheelSlot: null,
        yokaiId: null,
        equipmentId: null
    },
    editingSlots: false,
    slotMoveState: 0,
    rankCounter: { S: 0, A: 0 }
};

const alertWindow = $("alert-window");

function createDefaultSlot() {
    return {
        attitude: 0,
        ivs: { hp: 16, str: 8, spr: 8, def: 8, spd: 8 },
        gym: { str: 0, spr: 0, def: 0, spd: 0 },
        level: 60,
        yokaiId: null
    };
}

function getAttitudes() {
    return typeof attiduteDatabase !== "undefined" ? attiduteDatabase : [];
}

function getAbilityDatabase() {
    return typeof abilitiesDatabase !== "undefined" ? abilitiesDatabase : {};
}

function getMedalPath(yokai) {
    if (!yokai) return DEFAULT_MEDAL;
    const medalIndex = Number(yokai.MedalPosX) + Number(yokai.MedalPosY) * 23;
    return `${pathMedal}${String(medalIndex).padStart(3, "0")}.webp`;
}

function getEquipmentRecord(id) {
    if (!id) return null;
    return equipmentDatabase[id] || soulgemDatabase[id] || null;
}

function getEquipmentText(item) {
    if (!item) return "";
    return item.InventorySort == 40 ? `${item.NounText} Soul` : item.NounText;
}

function getEquipmentIconPath(item) {
    if (!item) return "";
    const iconIndex = Number(item.IconPosX) + Number(item.IconPosY) * 16 + 1;
    return `${pathEquipment}item_${String(iconIndex).padStart(3, "0")}.xi.00.png`;
}

function setBuffText(effect) {
    if (!effect) return "";
    const effectId = Number.parseInt(effect.EffectID, 16);
    return skillTextConfig.has(effectId) ? ` +${effect.C10}` : "";
}

/* =========================================================
   Yo-kai stats
   ========================================================= */

function calculateStats({
    yokaiData,
    lvl = 60,
    ivHp = 16,
    ivStr = 8,
    ivSpr = 8,
    ivDef = 8,
    ivSpd = 8,
    gymStr = 0,
    gymSpr = 0,
    gymDef = 0,
    gymSpd = 0,
    evHp = 0,
    evStr = 0,
    evSpr = 0,
    evDef = 0,
    evSpd = 0
}) {
    if (!yokaiData) throw new TypeError("calculateStats requires yokaiData.");

    let parsedLevel = Number.parseInt(lvl, 10);
    if (!Number.isFinite(parsedLevel) || parsedLevel < 1 || parsedLevel > 99) parsedLevel = 60;

    const levelFactor = (parsedLevel - 1) / 98;
    const evFactor = 1 + parsedLevel / 198;

    const baseHp = yokaiData.baseA_HP
        + (yokaiData.baseB_HP - yokaiData.baseA_HP + Number(ivHp)) * levelFactor
        + Number(evHp) * 1.3 * evFactor;

    const baseStr = yokaiData.baseA_Strength
        + (yokaiData.baseB_Strength - yokaiData.baseA_Strength + Number(ivStr)) * levelFactor
        + Number(evStr) * 1.3 * evFactor
        + Number(gymStr) * 5;

    const baseSpr = yokaiData.baseA_Spirit
        + (yokaiData.baseB_Spirit - yokaiData.baseA_Spirit + Number(ivSpr)) * levelFactor
        + Number(evSpr) * 1.3 * evFactor
        + Number(gymSpr) * 5;

    const baseDef = yokaiData.baseA_Defense
        + (yokaiData.baseB_Defense - yokaiData.baseA_Defense + Number(ivDef)) * levelFactor
        + Number(evDef) * 1.3 * evFactor
        + Number(gymDef) * 5
        - Number(gymStr) * 2
        - Number(gymSpd) * 2;

    const baseSpd = yokaiData.baseA_Speed
        + (yokaiData.baseB_Speed - yokaiData.baseA_Speed + Number(ivSpd)) * levelFactor
        + Number(evSpd) * 1.3 * evFactor
        + Number(gymSpd) * 5
        - Number(gymSpr) * 2
        - Number(gymDef) * 2;

    return { baseHp, baseStr, baseSpr, baseDef, baseSpd };
}

function getSlotStats(slotData, yokaiData) {
    const attitudes = getAttitudes();
    const attitudeBoosts = attitudes[slotData.attitude]?.boost || [0, 0, 0, 0, 0];

    return calculateStats({
        yokaiData,
        lvl: slotData.level,
        ivHp: slotData.ivs.hp,
        ivStr: slotData.ivs.str,
        ivSpr: slotData.ivs.spr,
        ivDef: slotData.ivs.def,
        ivSpd: slotData.ivs.spd,
        gymStr: slotData.gym.str,
        gymSpr: slotData.gym.spr,
        gymDef: slotData.gym.def,
        gymSpd: slotData.gym.spd,
        evHp: attitudeBoosts[0],
        evStr: attitudeBoosts[1],
        evSpr: attitudeBoosts[2],
        evDef: attitudeBoosts[3],
        evSpd: attitudeBoosts[4]
    });
}

/* =========================================================
   Team state and wheel rendering
   ========================================================= */

function setMoveState(moveState) {
    state.slotMoveState = moveState;
    const messages = {
        0: "",
        1: "Choose Yo-kai to move",
        2: "Choose Yo-kai to swap with"
    };
    $("state-display").textContent = messages[moveState] || "";
}

function editTeam() {
    state.editingSlots = true;
    state.selected.yokaiId = null;
    setMoveState(0);
}

function activateMoveState() {
    state.editingSlots = true;
    state.selected.yokaiId = null;
    state.selected.wheelSlot = null;
    setMoveState(1);
}

function selectYokai(yokaiId) {
    state.editingSlots = false;
    state.selected.yokaiId = yokaiId;
    setMoveState(0);
    $("choose-ring").style.visibility = "hidden";
}

function selectEquipment(equipmentId) {
    state.selected.equipmentId = equipmentId;
    setMoveState(0);
}

function setWheelMedal(slotIndex) {
    const image = $(`Slot${slotIndex + 1}`);
    const slotData = state.slots[slotIndex];
    const yokaiData = slotData?.yokaiId ? yokaiDatabase[slotData.yokaiId] : null;

    if (!image) return;
    image.src = getMedalPath(yokaiData);
    image.alt = yokaiData?.Name || `Empty team slot ${slotIndex + 1}`;
}

function renderWheel() {
    state.slots.forEach((_, index) => setWheelMedal(index));
}

function showRingForSlot(slot) {
    const ring = $("choose-ring");
    if (!ring || !slot) return;

    const left = slot.offsetLeft + (slot.offsetWidth - ring.offsetWidth) / 2;
    const top = slot.offsetTop + (slot.offsetHeight - ring.offsetHeight) / 2;

    ring.style.left = `${left}px`;
    ring.style.top = `${top}px`;
    ring.style.visibility = "visible";
}

function recalculateRankCounter() {
    state.rankCounter = { S: 0, A: 0 };

    for (const slot of state.slots) {
        const yokai = slot.yokaiId ? yokaiDatabase[slot.yokaiId] : null;
        if (yokai?.Rank === 5) state.rankCounter.S += 1;
        else if (yokai?.Rank === 4) state.rankCounter.A += 1;
    }

    updateRankDisplay();
}

function updateRankDisplay() {
    const sRemaining = 2 - state.rankCounter.S;
    const aRemaining = 2 - state.rankCounter.A;

    $("S_Rank1").src = sRemaining >= 1
        ? "Content/Graphics/S_RankUnincluded.png"
        : "Content/Graphics/S_RankIncluded.png";
    $("S_Rank2").src = sRemaining >= 2
        ? "Content/Graphics/S_RankUnincluded.png"
        : "Content/Graphics/S_RankIncluded.png";
    $("A_Rank1").src = aRemaining >= 1
        ? "Content/Graphics/A_RankUnincluded.png"
        : "Content/Graphics/A_RankIncluded.png";
    $("A_Rank2").src = aRemaining >= 2
        ? "Content/Graphics/A_RankUnincluded.png"
        : "Content/Graphics/A_RankIncluded.png";
}

function swapSlots(firstIndex, secondIndex) {
    if (firstIndex === secondIndex) return;

    [state.slots[firstIndex], state.slots[secondIndex]] = [state.slots[secondIndex], state.slots[firstIndex]];
    [state.equipment[firstIndex], state.equipment[secondIndex]] = [state.equipment[secondIndex], state.equipment[firstIndex]];

    setWheelMedal(firstIndex);
    setWheelMedal(secondIndex);
    recalculateRankCounter();
}

function selectWheelSlot(slotElement) {
    const slotIndex = Number(slotElement.dataset.index);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= state.slots.length) return;

    if (state.slotMoveState === 1) {
        state.selected.wheelSlot = slotIndex;
        showRingForSlot(slotElement);
        setMoveState(2);
        return;
    }

    if (state.slotMoveState === 2) {
        if (state.selected.wheelSlot === slotIndex) {
            setMoveState(0);
            return;
        }
        const firstIndex = state.selected.wheelSlot;
        swapSlots(firstIndex, slotIndex);
        state.selected.wheelSlot = slotIndex;
        showRingForSlot(slotElement);
        setMoveState(0);
        showSlotInfo();
        return;
    }

    if (state.editingSlots) {
        state.selected.wheelSlot = slotIndex;
        showRingForSlot(slotElement);
        showSlotInfo();
        return;
    }

    if (!state.selected.yokaiId) {
        console.warn("Select a Yo-kai before choosing a team slot.");
        return;
    }

    const newYokai = yokaiDatabase[state.selected.yokaiId];
    if (!newYokai) {
        console.warn("Selected Yo-kai was not found:", state.selected.yokaiId);
        return;
    }

    const slotData = state.slots[slotIndex];
    if (slotData.yokaiId === state.selected.yokaiId) return;

    slotData.yokaiId = state.selected.yokaiId;
    state.selected.wheelSlot = slotIndex;
    setWheelMedal(slotIndex);
    recalculateRankCounter();
    showRingForSlot(slotElement);
    showSlotInfo();
}

/* =========================================================
   Team import/export
   ========================================================= */

function encodeTeam(teamData) {
    return btoa(encodeURIComponent(JSON.stringify(teamData)));
}

function decodeTeam(encoded) {
    return JSON.parse(decodeURIComponent(atob(encoded.trim())));
}

async function saveTeam() {
    const teamData = {
        slots: state.slots,
        equipment: state.equipment,
        rankCounter: state.rankCounter
    };

    try {
        await navigator.clipboard.writeText(encodeTeam(teamData));
        alert("Successfully copied the team code to the clipboard!");
    } catch (error) {
        console.error("Failed to copy team code:", error);
        alert("Couldn't copy the team code. Check clipboard permissions and try again.");
    }
}

function normalizeSlotData(slot) {
    const defaults = createDefaultSlot();
    return {
        ...defaults,
        ...(slot || {}),
        ivs: { ...defaults.ivs, ...(slot?.ivs || {}) },
        gym: { ...defaults.gym, ...(slot?.gym || {}) },
        level: Number(slot?.level) || 60,
        yokaiId: slot?.yokaiId ?? null,
        attitude: Number.isInteger(Number(slot?.attitude)) ? Number(slot.attitude) : 0
    };
}

function loadTeam() {
    const encoded = prompt("Paste the encoded team here:");
    if (encoded === null || !encoded.trim()) return;

    try {
        const team = decodeTeam(encoded);
        if (!Array.isArray(team.slots) || !Array.isArray(team.equipment)) {
            throw new TypeError("The team code does not contain valid slots and equipment.");
        }

        state.slots = Array.from({ length: 6 }, (_, index) => normalizeSlotData(team.slots[index]));
        state.equipment = Array.from({ length: 6 }, (_, index) => ({
            slot1: team.equipment[index]?.slot1 ?? null,
            slot2: team.equipment[index]?.slot2 ?? null
        }));
        state.selected.yokaiId = null;
        state.editingSlots = true;
        setMoveState(0);

        renderWheel();
        recalculateRankCounter();

        if (state.selected.wheelSlot !== null) showSlotInfo();
        closePopup();
    } catch (error) {
        console.error("Failed to load team:", error);
        alert(`Couldn't load this team code: ${error.message}`);
    }
}

function getTeamMemberName(slot) {
    const yokai = slot.yokaiId ? yokaiDatabase[slot.yokaiId] : null;
    if (!yokai) return "Empty";

    let name = yokai.Name;
    if (yokai.LegalAlliances === 1) name += " (FS)";
    else if (yokai.LegalAlliances === 2) name += " (BS)";
    return name;
}

function createTeamText() {
    const teamNames = state.slots.map(getTeamMemberName);
    const memberLines = state.slots.map((slot, index) => {
        const equipment = state.equipment[index] || {};
        const item1 = getEquipmentText(getEquipmentRecord(equipment.slot1));
        const item2 = getEquipmentText(getEquipmentRecord(equipment.slot2));
        const attitude = getAttitudes()[slot.attitude]?.text || "Unknown";
        const items = [item1, item2].filter(Boolean).join(" + ");
        return `${getTeamMemberName(slot)} @ ${attitude}${items ? `; ${items}` : ""}`;
    });

    return `${teamNames.slice(0, 3).join(" - ")}
${teamNames.slice(3, 6).join(" - ")}

__*Equipment and Attitudes*__

${memberLines.join("\n")}`;
}

async function copyAsText() {
    try {
        await navigator.clipboard.writeText(createTeamText());
        alert("Successfully copied the team as text!");
    } catch (error) {
        console.error("Failed to copy team text:", error);
        alert("Couldn't copy the team text. Check clipboard permissions and try again.");
    }
}

/* =========================================================
   Copy wheel image
   ========================================================= */

async function waitForImage(image) {
    if (!image) throw new Error("An image element is missing.");
    if (image.complete && image.naturalWidth > 0) return;

    if (typeof image.decode === "function") {
        await image.decode();
    } else {
        await new Promise((resolve, reject) => {
            image.addEventListener("load", resolve, { once: true });
            image.addEventListener("error", () => reject(new Error(`Failed to load image: ${image.src}`)), { once: true });
        });
    }

    if (image.naturalWidth === 0) throw new Error(`Image has no intrinsic size: ${image.src}`);
}

function createTeamCanvas(wheelImage, medals = []) {
    if (!wheelImage?.naturalWidth || !wheelImage?.naturalHeight) {
        throw new Error("The wheel image has not loaded correctly.");
    }

    const wheelRect = wheelImage.getBoundingClientRect();
    if (wheelRect.width <= 0 || wheelRect.height <= 0) {
        throw new Error("The wheel is not visible. Open the team builder before copying the image.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = wheelImage.naturalWidth;
    canvas.height = wheelImage.naturalHeight;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create a canvas rendering context.");

    const scaleX = canvas.width / wheelRect.width;
    const scaleY = canvas.height / wheelRect.height;

    context.drawImage(wheelImage, 0, 0, canvas.width, canvas.height);

    for (const medal of medals) {
        if (!medal.naturalWidth) continue;

        const medalRect = medal.getBoundingClientRect();
        const x = (medalRect.left - wheelRect.left) * scaleX;
        const y = (medalRect.top - wheelRect.top) * scaleY;
        const width = medalRect.width * scaleX;
        const height = medalRect.height * scaleY;

        context.drawImage(medal, x, y, width, height);
    }

    return canvas;
}

function canvasToBlob(canvas, type = "image/png") {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error("The browser failed to encode the canvas image."));
        }, type);
    });
}

async function copyAsImage() {
    try {
        const wheelImage = document.querySelector(".wheel-img");
        const medals = [...document.querySelectorAll(".wheel-medal-img")];

        if (!wheelImage) throw new Error("Couldn't find the wheel image (.wheel-img).");
        if (medals.length === 0) throw new Error("Couldn't find any team medals (.wheel-medal-img).");

        await Promise.all([wheelImage, ...medals].map(waitForImage));

        const canvas = createTeamCanvas(wheelImage, medals);
        const blob = await canvasToBlob(canvas);

        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
            throw new Error("This browser does not support copying images to the clipboard.");
        }

        await navigator.clipboard.write([
            new ClipboardItem({ [blob.type]: blob })
        ]);

        alert("Successfully copied the team wheel image!");
    } catch (error) {
        console.error("Failed to copy team image:", error);
        alert(`Couldn't copy the team image: ${error.message}`);
    }
}

/* =========================================================
   Slot information and equipment
   ========================================================= */

function assignSlotValues(slotData) {
    $("yokai-level").value = slotData.level;
    const attitudeSelect = $("yokai-attitude");
    const attitudes = getAttitudes();

    attitudeSelect.replaceChildren();
    attitudes.forEach((attitude, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = attitude.text;
        option.selected = index === slotData.attitude;
        attitudeSelect.appendChild(option);
    });

    for (const [stat, value] of Object.entries(slotData.ivs)) {
        const input = $(`iv-${stat}`);
        if (input) input.value = value;
    }

    for (const [stat, value] of Object.entries(slotData.gym)) {
        const input = $(`gym-${stat}`);
        if (input) input.value = value;
    }
}

function updateEquipmentButtons(yokaiData, equipmentData) {
    for (let slotNumber = 1; slotNumber <= 2; slotNumber += 1) {
        const button = $(`equip-${slotNumber}`);
        const image = $(`equip-${slotNumber}__img`);
        const text = $(`equip-${slotNumber}__text`);
        const item = getEquipmentRecord(equipmentData[`slot${slotNumber}`]);
        const available = Number(yokaiData.EquipmentSlots) >= slotNumber;

        button.hidden = !available;
        image.removeAttribute("src");
        image.alt = "";
        text.textContent = "Empty";

        if (item) {
            image.src = getEquipmentIconPath(item);
            image.alt = getEquipmentText(item);
            text.textContent = getEquipmentText(item);
        }
    }
}

function showSlotInfo() {
    const slotIndex = state.selected.wheelSlot;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= state.slots.length) return;

    const slotData = state.slots[slotIndex];
    const yokaiData = slotData.yokaiId ? yokaiDatabase[slotData.yokaiId] : null;
    const equipmentData = state.equipment[slotIndex];

    const title = $("yokai-title");
    const medal = $("yokai-img");
    const rank = $("yokai-rank");
    const tribe = $("yokai-tribe");
    const alliance = $("yokai-alliance");

    if (!yokaiData) {
        title.textContent = "Empty Slot";
        medal.removeAttribute("src");
        medal.alt = "";
        rank.removeAttribute("src");
        tribe.removeAttribute("src");
        alliance.removeAttribute("src");
        [medal, rank, tribe, alliance].forEach(image => image.hidden = true);
        updateEquipmentButtons({ EquipmentSlots: 0 }, equipmentData);
        $("yokai-level").value = slotData.level;
        $("yokai-attitude").replaceChildren();
        for (const stat of ["hp", "str", "spr", "def", "spd"]) {
            const iv = $(`iv-${stat}`);
            if (iv) iv.value = slotData.ivs[stat];
            const gym = $(`gym-${stat}`);
            if (gym) gym.value = slotData.gym[stat] ?? 0;
        }
        ["yokai-max-hp", "yokai-strength", "yokai-spirit", "yokai-defense", "yokai-speed"].forEach(id => $(id).textContent = "0");
        return;
    }

    title.textContent = yokaiData.Name;
    medal.src = getMedalPath(yokaiData);
    medal.alt = `${yokaiData.Name} medal`;
    medal.hidden = false;

    rank.src = `Content/Graphics/ranks/${rankList[yokaiData.Rank] || "E"}.png`;
    rank.alt = `${rankList[yokaiData.Rank] || "E"} Rank`;
    rank.hidden = false;

    tribe.src = `Content/Graphics/tribes/${tribeList[yokaiData.Tribe] || "None"}.png`;
    tribe.alt = `${tribeList[yokaiData.Tribe] || "None"} Tribe`;
    tribe.hidden = false;

    if (yokaiData.LegalAlliances === 1 || yokaiData.LegalAlliances === 2) {
        alliance.src = `Content/Graphics/alliances/${yokaiData.LegalAlliances === 1 ? "bonyTag.webp" : "fleshyTag.webp"}`;
        alliance.alt = yokaiData.LegalAlliances === 1 ? "Bony Spirits" : "Fleshy Souls";
        alliance.hidden = false;
    } else {
        alliance.removeAttribute("src");
        alliance.alt = "";
        alliance.hidden = true;
    }

    assignSlotValues(slotData);
    updateEquipmentButtons(yokaiData, equipmentData);
    updateDisplay();
    validateAndStyleInputs(slotData);
}

function addEquipmentIntoSlot(slotButton) {
    const slotIndex = state.selected.wheelSlot;
    const equipmentId = state.selected.equipmentId;

    if (!Number.isInteger(slotIndex) || !equipmentId) {
        console.warn("Select a team slot and an item before equipping it.");
        return;
    }

    const slotNumber = Number(slotButton.dataset.index);
    if (![1, 2].includes(slotNumber)) return;

    const yokaiData = yokaiDatabase[state.slots[slotIndex].yokaiId];
    const item = getEquipmentRecord(equipmentId);
    if (!yokaiData || !item || Number(yokaiData.EquipmentSlots) < slotNumber) return;

    state.equipment[slotIndex][`slot${slotNumber}`] = equipmentId;
    updateEquipmentButtons(yokaiData, state.equipment[slotIndex]);
}

function clearEquipment() {
    const slotIndex = state.selected.wheelSlot;
    if (!Number.isInteger(slotIndex)) return;

    state.equipment[slotIndex] = { slot1: null, slot2: null };
    showSlotInfo();
}

/* =========================================================
   Stat input events and validation
   ========================================================= */

function validateAndStyleInputs(slotData = state.slots[state.selected.wheelSlot]) {
    if (!slotData) return;

    const ivs = slotData.ivs;
    const nonHpIVs = [ivs.str, ivs.spr, ivs.def, ivs.spd];
    const hpContribution = Math.floor(ivs.hp / 2);
    const ivTotal = nonHpIVs.reduce((sum, value) => sum + Number(value || 0), hpContribution);
    const ivValid = ivTotal === 40
        && nonHpIVs.every(value => value >= 3 && value <= 16)
        && hpContribution >= 3
        && hpContribution <= 16;

    document.querySelectorAll(".iv").forEach(input => {
        input.style.color = ivValid ? "var(--side-buttons-color)" : "red";
    });

    const gymValues = Object.values(slotData.gym);
    const gymTotal = gymValues.reduce((sum, value) => sum + Number(value || 0), 0);
    const gymValid = gymTotal <= 5 && gymValues.every(value => value >= 0 && value <= 5);

    document.querySelectorAll(".gym").forEach(input => {
        input.style.color = gymValid ? "var(--side-buttons-color)" : "red";
    });
}

function updateDisplay() {
    const slotIndex = state.selected.wheelSlot;
    if (!Number.isInteger(slotIndex)) return;

    const slotData = state.slots[slotIndex];
    const yokaiData = slotData?.yokaiId ? yokaiDatabase[slotData.yokaiId] : null;
    if (!yokaiData) return;

    const stats = getSlotStats(slotData, yokaiData);
    const outputMap = {
        "yokai-max-hp": stats.baseHp,
        "yokai-strength": stats.baseStr,
        "yokai-spirit": stats.baseSpr,
        "yokai-defense": stats.baseDef,
        "yokai-speed": stats.baseSpd
    };

    for (const [elementId, value] of Object.entries(outputMap)) {
        $(elementId).textContent = Math.max(Math.floor(value), 1);
    }
}

function setupSlotEventListeners() {
    $("yokai-level").addEventListener("input", event => {
        const slotData = state.slots[state.selected.wheelSlot];
        if (!slotData) return;
        slotData.level = Number.parseInt(event.currentTarget.value, 10) || 60;
        updateDisplay();
    });

    $("yokai-attitude").addEventListener("change", event => {
        const slotData = state.slots[state.selected.wheelSlot];
        if (!slotData) return;
        slotData.attitude = Number.parseInt(event.currentTarget.value, 10) || 0;
        updateDisplay();
    });

    document.querySelectorAll(".iv").forEach(input => {
        input.addEventListener("input", event => {
            const slotData = state.slots[state.selected.wheelSlot];
            if (!slotData) return;
            const stat = event.currentTarget.id.replace("iv-", "");
            if (!(stat in slotData.ivs)) return;
            slotData.ivs[stat] = Number.parseInt(event.currentTarget.value, 10) || 0;
            validateAndStyleInputs(slotData);
            updateDisplay();
        });
    });

    document.querySelectorAll(".gym").forEach(input => {
        input.addEventListener("input", event => {
            const slotData = state.slots[state.selected.wheelSlot];
            if (!slotData) return;
            const stat = event.currentTarget.id.replace("gym-", "");
            if (!(stat in slotData.gym)) return;
            slotData.gym[stat] = Number.parseInt(event.currentTarget.value, 10) || 0;
            validateAndStyleInputs(slotData);
            updateDisplay();
        });
    });

    $("equipment-button").addEventListener("click", showEquipmentPage);
    $("soulgem-button").addEventListener("click", showSoulgemPage);
    $("yokai-button").addEventListener("click", showPage);

    const searchInput = $("search-input");
    searchInput.addEventListener("input", () => filterItemList(searchInput.value));

    alertWindow.addEventListener("click", event => {
        if (event.target === alertWindow) closePopup();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !alertWindow.hidden) closePopup();
    });
}

function filterItemList(searchTerm = "") {
    const terms = searchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);

    document.querySelectorAll("#item-list > *").forEach(item => {
        const searchableText = [
            item.textContent,
            item.getAttribute("ItemName"),
            item.getAttribute("rank-value"),
            item.getAttribute("tribe-value"),
            item.getAttribute("alliance-value"),
            item.getAttribute("rarity-value"),
            item.getAttribute("classic-value")
        ].filter(Boolean).join(" ").toLowerCase();

        item.hidden = !terms.every(term => searchableText.includes(term));
    });
}

/* =========================================================
   Equipment and Soul Gem lists
   ========================================================= */

function createItemListRow({ key, item, description = "", extraElements = [] }) {
    const row = document.createElement("article");
    row.className = "item-list__item";
    row.dataset.itemId = key;
    row.setAttribute("ItemName", item.NounText || "");

    const image = document.createElement("img");
    image.src = item.ImageIcon
        ? `Content/Graphics/ItemIcons/${item.ImageIcon}`
        : getEquipmentIconPath(item);
    image.alt = item.NounText || "Item";
    image.addEventListener("click", () => selectEquipment(key));

    const name = document.createElement("span");
    name.className = "div-name";
    name.textContent = item.NounText || "Unknown item";

    const descriptionElement = document.createElement("span");
    descriptionElement.className = "div-desc";
    descriptionElement.textContent = String(description || "").replaceAll("\\n", "\n");

    row.append(image, name, descriptionElement, ...extraElements);
    return row;
}

function showEquipmentPage() {
    const list = $("item-list");
    const fragment = document.createDocumentFragment();

    for (const [key, item] of Object.entries(equipmentDatabase)) {
        const buffs = [
            ["STR", item.STRBuff],
            ["SPR", item.SPRBuff],
            ["DEF", item.DEFBuff],
            ["SPD", item.SPDBuff]
        ]
            .filter(([, value]) => Number(value) !== 0)
            .map(([label, value]) => {
                const element = document.createElement("span");
                element.textContent = `${label}: ${value}`;
                return element;
            });

        fragment.appendChild(createItemListRow({
            key,
            item,
            description: item.DescText,
            extraElements: buffs
        }));
    }

    list.replaceChildren(fragment);
    filterItemList($("search-input").value);
}

function showSoulgemPage() {
    const list = $("item-list");
    const fragment = document.createDocumentFragment();
    const abilityDatabase = getAbilityDatabase();

    for (const [key, item] of Object.entries(soulgemDatabase)) {
        const ability = abilityDatabase[item.SoulEffect?.SkillID];
        const effect = ability?.EffectData?.[0];
        const description = `${item.DescText || ""}${setBuffText(effect)}`;

        fragment.appendChild(createItemListRow({
            key,
            item,
            description: description
        }));
    }

    list.replaceChildren(fragment);
    filterItemList($("search-input").value);
}

/* =========================================================
   Yo-kai list (uses shared SiteUI helper)
   ========================================================= */

function showPage() {
    const list = $("item-list");
    const entries = Object.entries(yokaiDatabase)
        .filter(([, yokai]) => yokai.InMedallium === 1 && yokai.LegalAlliances !== 0)
        .sort(([, first], [, second]) => first.MedalliumOffset - second.MedalliumOffset);

    const fragment = SiteUI.createYokaiList(entries, {
        className: "item-list__item",
        include: {
            number: true,
            medal: true,
            name: true,
            rank: true,
            tribe: true,
            alliance: true,
            stats: true
        },
        getStats: yokai => calculateStats({ yokaiData: yokai }),
        onSelect: (_yokai, key) => selectYokai(key)
    });

    list.replaceChildren(fragment);
    filterItemList($("search-input").value);
}

/* =========================================================
   Popup
   ========================================================= */

function showPopup() {
    alertWindow.hidden = false;
    alertWindow.setAttribute("aria-hidden", "false");
    document.body.classList.add("has-open-dialog");
    $("alert-window__close-btn").focus();
}

function closePopup() {
    alertWindow.hidden = true;
    alertWindow.setAttribute("aria-hidden", "true");
    document.body.classList.remove("has-open-dialog");
}

/* =========================================================
   Initialization
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    setupSlotEventListeners();
    showPage();
    renderWheel();
    recalculateRankCounter();

    // Keep the interface in a neutral state until a team slot is selected.
    $("slot-info-section").setAttribute("aria-live", "polite");
});
