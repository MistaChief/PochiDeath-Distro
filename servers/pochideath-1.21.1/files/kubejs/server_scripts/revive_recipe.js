// kubejs/server_scripts/revive_recipe.js
const ServerLifecycleHooks = Java.loadClass('net.neoforged.neoforge.server.ServerLifecycleHooks');
const MapVariables = Java.loadClass('net.mcreator.pochideath.network.PochideathModVariables$MapVariables');

const DIFFICULTY_RECIPES = [
    // Tier 0: NivelDificultad <= 5
    {
        pattern: [' D ', 'DTD', ' D '],
        key: { D: 'minecraft:diamond', T: 'minecraft:totem_of_undying' }
    },
    // Tier 1: NivelDificultad <= 10 (6 a 10)
    {
        pattern: ['GCG', 'ETE', 'GCG'],
        key: { G: 'minecraft:gold_block', C: 'minecraft:golden_carrot', E: 'minecraft:emerald_block', T: 'minecraft:totem_of_undying' }
    },
    // Tier 2: NivelDificultad <= 15 (11 en adelante)
    {
        pattern: ['NBN', 'BTB', 'NBN'],
        key: { N: 'minecraft:netherite_scrap', B: 'minecraft:blaze_rod', T: 'minecraft:totem_of_undying' }
    }
];

function getDifficultyTier(nivel) {
    if (nivel <= 5) return 0;
    if (nivel <= 10) return 1;
    return 2;
}

function getNivelDificultad(server) {
    if (!server) return 1.0;
    try {
        let vars = MapVariables.get(server.overworld());
        return vars ? vars.NivelDificultad : 1.0;
    } catch (e) {
        return 1.0;
    }
}

ServerEvents.recipes(event => {
    let server = ServerLifecycleHooks.getCurrentServer();
    let tier = (server && server.persistentData.contains('activeTotemTier'))
        ? server.persistentData.getInt('activeTotemTier')
        : 0;
    let current = DIFFICULTY_RECIPES[tier] || DIFFICULTY_RECIPES[0];

    event.shaped('pochideath:soul_stone', current.pattern, current.key)
         .id('pochideath:daily_revive_totem');
});

LevelEvents.tick(event => {
    if (event.level.dimension != 'minecraft:overworld') return;
    if (event.server.tickCount % 100 != 0) return; // Revisar cada 5 segundos

    let nivel = getNivelDificultad(event.server);
    let newTier = getDifficultyTier(nivel);
    let savedTier = event.server.persistentData.contains('activeTotemTier')
        ? event.server.persistentData.getInt('activeTotemTier')
        : -1;

    if (newTier !== savedTier) {
        event.server.persistentData.putInt('activeTotemTier', newTier);
        event.server.runCommandSilent('reload');
        event.server.tell(`§6§l[HOGUERA] §eLa dificultad ha cambiado (Nivel ${nivel}). La receta del Tótem de Resurrección se ha actualizado.`);
    }
});

ServerEvents.loaded(event => {
    event.server.runCommandSilent('gamerule keepInventory true');
});