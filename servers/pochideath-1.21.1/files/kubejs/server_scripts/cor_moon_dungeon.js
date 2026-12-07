// Archivo: kubejs/server_scripts/cor_moon_dungeon.js
// Comando: /cor_moon_dungeon (Sin Sala de Llave, Boss Arena 176x176x42 con cráter profundo, 24 mini islas y 8 altares de cristales)

var MOON_CHEST_POSITIONS = [];
var MOON_FLOOR_SPAWNS = [];
var MOON_HIGH_GROUND_SPAWNS = [];
var MOON_BOSS_CENTER = null;
var MOON_BOSS_JUMP_NODES = [];     // Coordenadas de plataformas a las que saltará el Jefe
var MOON_BOSS_CRYSTAL_ALTARS = []; // Coordenadas de los 8 altares donde aparecerán los cristales de inmunidad
var MOON_TREASURE_DOOR = null;

var activeMoonBuildJob = null;

var MOON_STATE_CACHE = {};
function getMoonState(blockId) {
    if (!MOON_STATE_CACHE[blockId]) {
        MOON_STATE_CACHE[blockId] = Block.getBlock(blockId).defaultBlockState();
    }
    return MOON_STATE_CACHE[blockId];
}

function setMoonBlk(lvl, x, y, z, blockId) {
    if (y <= -33 || y > 315) return;
    lvl.getChunk(x >> 4, z >> 4);
    lvl.setBlock(BlockPos.containing(x, y, z), getMoonState(blockId), 2);
}

function getMoonBlkId(lvl, x, y, z) {
    if (y <= -33 || y > 315) return 'minecraft:bedrock';
    lvl.getChunk(x >> 4, z >> 4);
    return lvl.getBlock(x, y, z).id;
}

ServerEvents.commandRegistry(cmdEvent => {
    cmdEvent.register(
        cmdEvent.commands.literal('cor_moon_dungeon')
            .requires(s => s.hasPermission(2))
            .executes(ctx => {
                try {
                    if (activeMoonBuildJob !== null) {
                        ctx.source.sendFailure(Text.of('§c[Colmena Lunar Cor] Ya hay una construcción en curso. Espera al 100%.'));
                        return 0;
                    }
                    var p = ctx.source.playerOrException;
                    startMoonDungeonBuild(p.level, p.blockPosition(), p);
                    return 1;
                } catch (e) {
                    ctx.source.sendFailure(Text.of('§4[ERROR /cor_moon_dungeon]: §c' + e));
                    console.error(e);
                    return 0;
                }
            })
    );
});

ServerEvents.tick(tickEvent => {
    if (activeMoonBuildJob === null) return;
    if (tickEvent.server.tickCount % 2 !== 0) return;

    var job = activeMoonBuildJob;
    if (job.currentStep >= job.steps.length) {
        activeMoonBuildJob = null;
        return;
    }

    var step = job.steps[job.currentStep];
    try {
        step.run();
    } catch (err) {
        job.targetPlayer.tell(Text.of('§4§l[ERROR EN CONSTRUCCIÓN LUNAR (' + step.name + ')]: §c' + err));
        console.error(err);
        activeMoonBuildJob = null;
        return;
    }

    job.currentStep++;
    var pct = Math.round((job.currentStep / job.steps.length) * 100);

    var filled = Math.floor(pct / 5);
    var bar = '§5' + '█'.repeat(filled) + '§8' + '░'.repeat(20 - filled);
    job.targetPlayer.displayClientMessage(
        Text.of('§d[Colmena Lunar Cor] ' + bar + ' §e§l' + pct + '% §7(' + step.name + ')'),
        true
    );

    if (job.currentStep === job.steps.length) {
        job.targetPlayer.tell(Text.of(
            '§a§l[Colmena Lunar Cor - 100%] §f¡Megadungeon Lunar completada!\n' +
            '§7• Entrada Caverna Lunar: §eX:' + job.mouthX + ' Y:' + (job.entrySurfaceY + 1) + ' Z:' + job.mouthZ + '\n' +
            '§7• Nodos y Arenas: §e' + MOON_FLOOR_SPAWNS.length + ' §7| Cofres marcados: §e' + MOON_CHEST_POSITIONS.length + '\n' +
            '§7• Super Arena Boss (176x176): §eX:' + MOON_BOSS_CENTER[0] + ' Y:' + MOON_BOSS_CENTER[1] + ' Z:' + MOON_BOSS_CENTER[2] + '\n' +
            '§7• Plataformas de salto Boss: §e' + MOON_BOSS_JUMP_NODES.length + ' §7| Altares de Cristales: §e' + MOON_BOSS_CRYSTAL_ALTARS.length
        ));
        activeMoonBuildJob = null;
    }
});

function findLowestSurfaceY(lvl, startX, startZ, fallbackY) {
    var minY = fallbackY;
    for (var sx = startX; sx <= startX + 620; sx += 16) {
        for (var sz = startZ - 180; sz <= startZ + 180; sz += 16) {
            lvl.getChunk(sx >> 4, sz >> 4);
            var h = lvl.getHeight('world_surface_wg', sx, sz);
            if (h > 10 && h < minY) {
                minY = h;
            }
        }
    }
    return minY;
}

function findExactGroundY(lvl, x, z, startY) {
    for (var y = startY + 25; y >= startY - 45; y--) {
        var id = getMoonBlkId(lvl, x, y, z);
        if (id !== 'minecraft:air' && id !== 'minecraft:water') {
            return y;
        }
    }
    return startY;
}

function startMoonDungeonBuild(lvl, startOrigin, targetPlayer) {
    MOON_CHEST_POSITIONS.length = 0;
    MOON_FLOOR_SPAWNS.length = 0;
    MOON_HIGH_GROUND_SPAWNS.length = 0;
    MOON_BOSS_CENTER = null;
    MOON_BOSS_JUMP_NODES.length = 0;
    MOON_BOSS_CRYSTAL_ALTARS.length = 0;
    MOON_TREASURE_DOOR = null;

    var mouthX = startOrigin.x + 24;
    var mouthZ = startOrigin.z;

    var entrySurfaceY = findExactGroundY(lvl, mouthX, mouthZ, startOrigin.y);
    var lowestTerrainY = findLowestSurfaceY(lvl, mouthX, mouthZ, entrySurfaceY);

    // La sala del jefe tiene suelo base en Y = -12 y un cráter hundido interno hasta Y = -30 (roca sólida en -32 y -31)
    var bossBaseY = -12;
    var topCeilingMax = lowestTerrainY - 8;
    var rawLvl1Y = Math.min(36, topCeilingMax - 17);
    var span = Math.max(30, rawLvl1Y - (-18));
    var stepY = Math.floor(span / 3);

    var lvl1Y = -18 + stepY * 3;
    var lvl2Y = -18 + stepY * 2;
    var lvl3Y = -18 + stepY;

    // 17 Salas/Nodos (eliminada la Sala de la Llave; la ruta desemboca directo en la Super Arena del Jefe de 176x176)
    var rooms = [
        // NIVEL 1
        { id: 'n1_entry', x: mouthX + 62,  y: lvl1Y,     z: mouthZ,       hx: 20, h: 16, hz: 20, shape: 'octagon', layout: 'jumpPillars',  chest: false, dbl: false, type: 'hub' },
        { id: 'n1_maze1', x: mouthX + 125, y: lvl1Y + 1, z: mouthZ - 64,  hx: 19, h: 16, hz: 19, shape: 'cross',   layout: 'sniperRing',   chest: true,  dbl: false, type: 'arena' },
        { id: 'n1_dead1', x: mouthX + 115, y: lvl1Y + 2, z: mouthZ - 128, hx: 16, h: 15, hz: 16, shape: 'oval',    layout: 'highPerch',    chest: true,  dbl: false, type: 'deadend' },
        { id: 'n1_maze2', x: mouthX + 130, y: lvl1Y - 2, z: mouthZ + 66,  hx: 22, h: 16, hz: 22, shape: 'oval',    layout: 'abyssGaps',    chest: true,  dbl: false, type: 'arena' },
        { id: 'n1_loop',  x: mouthX + 195, y: lvl1Y,     z: mouthZ + 6,   hx: 24, h: 17, hz: 24, shape: 'octagon', layout: 'sniperRing',   chest: true,  dbl: true,  type: 'arena' },

        // NIVEL 2
        { id: 'n2_hub',   x: mouthX + 185, y: lvl2Y,     z: mouthZ - 76,  hx: 21, h: 17, hz: 21, shape: 'cross',   layout: 'jumpPillars',  chest: false, dbl: false, type: 'hub' },
        { id: 'n2_west',  x: mouthX + 175, y: lvl2Y + 2, z: mouthZ + 82,  hx: 23, h: 17, hz: 23, shape: 'octagon', layout: 'highPerch',    chest: true,  dbl: false, type: 'arena' },
        { id: 'n2_dead2', x: mouthX + 155, y: lvl2Y - 2, z: mouthZ + 145, hx: 16, h: 15, hz: 16, shape: 'rect',    layout: 'abyssGaps',    chest: false, dbl: false, type: 'deadend' },
        { id: 'n2_mid',   x: mouthX + 255, y: lvl2Y - 1, z: mouthZ - 12,  hx: 28, h: 18, hz: 26, shape: 'oval',    layout: 'sniperRing',   chest: true,  dbl: true,  type: 'arena' },
        { id: 'n2_east',  x: mouthX + 265, y: lvl2Y + 2, z: mouthZ - 95,  hx: 22, h: 17, hz: 22, shape: 'cross',   layout: 'jumpPillars',  chest: true,  dbl: false, type: 'arena' },

        // NIVEL 3
        { id: 'n3_drop',  x: mouthX + 250, y: lvl3Y,     z: mouthZ + 75,  hx: 22, h: 17, hz: 22, shape: 'octagon', layout: 'abyssGaps',    chest: false, dbl: false, type: 'hub' },
        { id: 'n3_maze',  x: mouthX + 325, y: lvl3Y + 2, z: mouthZ + 32,  hx: 26, h: 18, hz: 26, shape: 'cross',   layout: 'highPerch',    chest: true,  dbl: true,  type: 'arena' },
        { id: 'n3_dead3', x: mouthX + 335, y: lvl3Y + 3, z: mouthZ - 64,  hx: 16, h: 16, hz: 16, shape: 'oval',    layout: 'jumpPillars',  chest: true,  dbl: false, type: 'deadend' },
        { id: 'n3_guard', x: mouthX + 310, y: lvl3Y - 1, z: mouthZ + 135, hx: 24, h: 18, hz: 24, shape: 'octagon', layout: 'sniperRing',   chest: true,  dbl: true,  type: 'arena' },

        // NIVEL 4 (Antesala Final + Desvío Falso + SUPER ARENA BOSS FIGHT DE 176x176x42)
        { id: 'n4_pre1',  x: mouthX + 385, y: bossBaseY + 2, z: mouthZ - 28,  hx: 26, h: 19, hz: 26, shape: 'cross',   layout: 'abyssGaps',    chest: true,  dbl: true,  type: 'arena' },
        { id: 'n4_dead4', x: mouthX + 395, y: bossBaseY + 5, z: mouthZ - 102, hx: 16, h: 17, hz: 16, shape: 'rect',    layout: 'highPerch',    chest: false, dbl: false, type: 'deadend' },
        { id: 'n4_boss',  x: mouthX + 520, y: bossBaseY,     z: mouthZ + 15,  hx: 88, h: 42, hz: 88, shape: 'octagon', layout: 'bossLunar',    chest: false, dbl: false, type: 'boss' }
    ];

    var tunnels = [];

    var entryPort = getRoomPortal(rooms[0], 'west');
    tunnels.push(buildEntrySlopePoints(mouthX + 10, entrySurfaceY - 4, mouthZ, entryPort.x, entryPort.y, entryPort.z, 4, 5));

    // Red laberíntica Nivel 1
    tunnels.push(buildEdgeToEdgeTunnel(rooms[0], rooms[1], 4, 5, 16));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[1], rooms[2], 4, 5, -12));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[0], rooms[3], 4, 5, -16));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[1], rooms[4], 4, 6, 15));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[3], rooms[4], 4, 6, -15));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[1], rooms[3], 4, 5, 18));

    // Conexiones verticales Nivel 1 <-> Nivel 2
    tunnels.push(buildEdgeSpiralTunnel(rooms[4], rooms[5], 4, 6, 0.85));
    tunnels.push(buildEdgeSpiralTunnel(rooms[3], rooms[6], 4, 6, -0.85));

    // Red laberíntica Nivel 2
    tunnels.push(buildEdgeToEdgeTunnel(rooms[5], rooms[8], 4, 6, 18));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[5], rooms[9], 4, 5, -15));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[9], rooms[8], 4, 5, 14));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[6], rooms[8], 4, 6, -18));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[6], rooms[7], 4, 5, 12));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[5], rooms[6], 4, 5, 22));

    // Conexiones verticales Nivel 2 -> Nivel 3
    tunnels.push(buildEdgeSpiralTunnel(rooms[8], rooms[10], 4, 6, 0.9));
    tunnels.push(buildEdgeSpiralTunnel(rooms[9], rooms[11], 4, 6, -0.9));

    // Red laberíntica Nivel 3
    tunnels.push(buildEdgeToEdgeTunnel(rooms[10], rooms[11], 4, 6, 16));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[11], rooms[12], 4, 5, -14));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[10], rooms[13], 4, 6, -15));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[11], rooms[13], 4, 5, 16));

    // Descenso abismal Nivel 3 -> Nivel 4 -> Entrada monumental a la Super Arena del Jefe
    tunnels.push(buildEdgeSpiralTunnel(rooms[11], rooms[14], 4, 6, 1.0));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[14], rooms[15], 4, 5, -12));
    tunnels.push(buildEdgeToEdgeTunnel(rooms[14], rooms[16], 6, 8, 18));

    var bossRm = rooms[16];

    var steps = [
        {
            name: '1/10 Entrada Caverna Lunar Robusta',
            run: function() { buildRobustLunarCaveEntrance(lvl, mouthX, entrySurfaceY, mouthZ); }
        },
        {
            name: '2/10 Cascarón blindado de túneles',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    paintTunnelShell(lvl, tunnels[t]);
                }
            }
        },
        {
            name: '3/10 Cascarón de las 16 Salas previas',
            run: function() {
                for (var r = 0; r < rooms.length - 1; r++) {
                    paintShapedRoomShell(lvl, rooms[r]);
                }
            }
        },
        {
            name: '4/10 Cascarón Super Arena Boss (Mitad Oeste)',
            run: function() { paintBossArenaShellSlice(lvl, bossRm, -bossRm.hx - 3, 0); }
        },
        {
            name: '5/10 Cascarón Super Arena Boss (Mitad Este)',
            run: function() { paintBossArenaShellSlice(lvl, bossRm, 1, bossRm.hx + 3); }
        },
        {
            name: '6/10 Vaciado maestro de aire en todas las salas',
            run: function() {
                for (var r = 0; r < rooms.length - 1; r++) {
                    carveShapedRoomAir(lvl, rooms[r]);
                }
                carveBossArenaAir(lvl, bossRm);
            }
        },
        {
            name: '7/10 Vaciado maestro de aire en túneles y portales',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    carveTunnelAir(lvl, tunnels[t]);
                }
                clearRobustEntranceAir(lvl, mouthX, entrySurfaceY, mouthZ);
            }
        },
        {
            name: '8/10 Detalles de pasillos y arenas previas',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    decorateMoonTunnelClean(lvl, tunnels[t]);
                }
                for (var r = 0; r < rooms.length - 1; r++) {
                    buildLunarArenaTactics(lvl, rooms[r]);
                }
            }
        },
        {
            name: '9/10 Cráter profundo + 24 Mini Islas + 8 Altares de Cristales',
            run: function() {
                buildBossArenaTerrainAndIslands(lvl, bossRm);
            }
        },
        {
            name: '10/10 Núcleo Boss + Portón + Cámara del Tesoro Final',
            run: function() {
                buildBossCoreAndTreasureRoom(lvl, bossRm);
            }
        }
    ];

    targetPlayer.tell(Text.of('§5§l[Colmena Lunar Cor] §dConstruyendo Megadungeon + Super Arena de Jefe (176x176) con cráter profundo...'));

    activeMoonBuildJob = {
        lvl: lvl,
        targetPlayer: targetPlayer,
        mouthX: mouthX,
        mouthZ: mouthZ,
        entrySurfaceY: entrySurfaceY,
        steps: steps,
        currentStep: 0
    };
}

// =========================================================================
// PORTALES Y TÚNELES BORDE-A-BORDE
// =========================================================================
function getRoomPortal(rm, dir) {
    if (dir === 'east')  return { x: rm.x + rm.hx, y: rm.y, z: rm.z, dx: 1,  dz: 0 };
    if (dir === 'west')  return { x: rm.x - rm.hx, y: rm.y, z: rm.z, dx: -1, dz: 0 };
    if (dir === 'south') return { x: rm.x, y: rm.y, z: rm.z + rm.hz, dx: 0,  dz: 1 };
    return                      { x: rm.x, y: rm.y, z: rm.z - rm.hz, dx: 0,  dz: -1 };
}

function chooseBestPortals(roomA, roomB) {
    var dx = roomB.x - roomA.x;
    var dz = roomB.z - roomA.z;
    if (Math.abs(dx) >= Math.abs(dz)) {
        return dx >= 0
            ? { pA: getRoomPortal(roomA, 'east'), pB: getRoomPortal(roomB, 'west') }
            : { pA: getRoomPortal(roomA, 'west'), pB: getRoomPortal(roomB, 'east') };
    } else {
        return dz >= 0
            ? { pA: getRoomPortal(roomA, 'south'), pB: getRoomPortal(roomB, 'north') }
            : { pA: getRoomPortal(roomA, 'north'), pB: getRoomPortal(roomB, 'south') };
    }
}

function buildEdgeToEdgeTunnel(roomA, roomB, rx, ry, bendAmount) {
    var portals = chooseBestPortals(roomA, roomB);
    var pA = portals.pA;
    var pB = portals.pB;

    var outAx = pA.x + pA.dx * 5;
    var outAz = pA.z + pA.dz * 5;
    var outBx = pB.x + pB.dx * 5;
    var outBz = pB.z + pB.dz * 5;

    var pts = [];

    for (var s1 = -3; s1 <= 5; s1++) {
        pts.push({ x: pA.x + pA.dx * s1, y: pA.y, z: pA.z + pA.dz * s1, rx: rx, ry: ry, isPortalApproach: true });
    }

    var dx = outBx - outAx;
    var dz = outBz - outAz;
    var dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    var perpX = -dz / dist;
    var perpZ = dx / dist;

    var c1x = outAx + dx * 0.30 + perpX * bendAmount;
    var c1z = outAz + dz * 0.30 + perpZ * bendAmount;
    var c2x = outAx + dx * 0.70 - perpX * bendAmount;
    var c2z = outAz + dz * 0.70 - perpZ * bendAmount;

    var steps = Math.max(24, Math.floor(dist * 1.4));
    for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var u = 1 - t;
        var bx = u*u*u*outAx + 3*u*u*t*c1x + 3*u*t*t*c2x + t*t*t*outBx;
        var bz = u*u*u*outAz + 3*u*u*t*c1z + 3*u*t*t*c2z + t*t*t*outBz;
        var by = pA.y + (pB.y - pA.y) * t + Math.sin(t * Math.PI * 2.0) * 1.8;

        pts.push({ x: Math.round(bx), y: Math.round(by), z: Math.round(bz), rx: rx, ry: ry, isPortalApproach: false });
    }

    for (var s2 = 5; s2 >= -3; s2--) {
        pts.push({ x: pB.x + pB.dx * s2, y: pB.y, z: pB.z + pB.dz * s2, rx: rx, ry: ry, isPortalApproach: true });
    }

    return pts;
}

function buildEdgeSpiralTunnel(roomA, roomB, rx, ry, turns) {
    var portals = chooseBestPortals(roomA, roomB);
    var pA = portals.pA;
    var pB = portals.pB;

    var outAx = pA.x + pA.dx * 6;
    var outAz = pA.z + pA.dz * 6;
    var outBx = pB.x + pB.dx * 6;
    var outBz = pB.z + pB.dz * 6;

    var pts = [];

    for (var s1 = -3; s1 <= 6; s1++) {
        pts.push({ x: pA.x + pA.dx * s1, y: pA.y, z: pA.z + pA.dz * s1, rx: rx, ry: ry, isPortalApproach: true });
    }

    var dx = outBx - outAx;
    var dz = outBz - outAz;
    var dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    var steps = Math.max(40, Math.floor(dist * 1.6));

    for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var angle = t * Math.PI * 2.0 * turns;
        var spiralRadius = Math.sin(t * Math.PI) * 10.0;

        var px = outAx + dx * t + Math.cos(angle) * spiralRadius;
        var pz = outAz + dz * t + Math.sin(angle) * spiralRadius;
        var py = pA.y + (pB.y - pA.y) * t;

        pts.push({ x: Math.round(px), y: Math.round(py), z: Math.round(pz), rx: rx, ry: ry, isPortalApproach: false });
    }

    for (var s2 = 6; s2 >= -3; s2--) {
        pts.push({ x: pB.x + pB.dx * s2, y: pB.y, z: pB.z + pB.dz * s2, rx: rx, ry: ry, isPortalApproach: true });
    }

    return pts;
}

function buildEntrySlopePoints(x1, y1, z1, x2, y2, z2, rx, ry) {
    var dx = x2 - x1;
    var dz = z2 - z1;
    var dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    var steps = Math.max(36, Math.floor(dist * 1.5));
    var pts = [];

    for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var waveZ = Math.sin(t * Math.PI) * 4.0 * (1 - t);
        pts.push({
            x: Math.round(x1 + dx * t),
            y: Math.round(y1 + (y2 - y1) * t),
            z: Math.round(z1 + dz * t + waveZ),
            rx: rx,
            ry: ry,
            isPortalApproach: (t > 0.85)
        });
    }
    pts.push({ x: x2 - 1, y: y2, z: z2, rx: rx, ry: ry, isPortalApproach: true });
    pts.push({ x: x2 + 1, y: y2, z: z2, rx: rx, ry: ry, isPortalApproach: true });
    return pts;
}

// =========================================================================
// GEOMETRÍA DE SALAS
// =========================================================================
function isInsideRoomShape(rm, dx, dz) {
    var nx = Math.abs(dx) / rm.hx;
    var nz = Math.abs(dz) / rm.hz;

    if (rm.shape === 'oval') {
        return (nx * nx + nz * nz) <= 1.0;
    } else if (rm.shape === 'octagon') {
        return nx <= 1.0 && nz <= 1.0 && (nx + nz) <= 1.48;
    } else if (rm.shape === 'cross') {
        return (nx <= 1.0 && nz <= 0.62) || (nz <= 1.0 && nx <= 0.62);
    }
    return nx <= 1.0 && nz <= 1.0;
}

function isInsideRoomShell(rm, dx, dz) {
    return isInsideRoomShape({ hx: rm.hx + 3, hz: rm.hz + 3, shape: rm.shape }, dx, dz);
}

// =========================================================================
// ENTRADA ROBUSTA EN SUPERFICIE LUNAR
// =========================================================================
function buildRobustLunarCaveEntrance(lvl, cx, surfaceY, cz) {
    for (var dx = -18; dx <= 22; dx++) {
        for (var dz = -16; dz <= 16; dz++) {
            var dist = Math.sqrt(dx * dx + dz * dz);
            if (dist > 18.5) continue;

            var wx = cx + dx;
            var wz = cz + dz;

            var dip = (dx > -6 && Math.abs(dz) < 9) ? Math.min(5, Math.floor((dx + 6) * 0.4)) : 0;
            var floorLevel = surfaceY - dip;

            for (var y = floorLevel - 5; y <= floorLevel; y++) {
                setMoonBlk(lvl, wx, y, wz, (y === floorLevel) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:end_stone_bricks');
            }
            for (var ay = floorLevel + 1; ay <= surfaceY + 16; ay++) {
                setMoonBlk(lvl, wx, ay, wz, 'minecraft:air');
            }
        }
    }

    for (var bx = -4; bx <= 14; bx++) {
        var progress = (bx + 4) / 18.0;
        var archFloorY = surfaceY - Math.floor(progress * 6);
        var archHalfZ = 8 - Math.floor(progress * 2);
        var archHeight = 10 - Math.floor(progress * 2);
        var isRib = (bx % 3 === 0);

        for (var dz2 = -archHalfZ - 3; dz2 <= archHalfZ + 3; dz2++) {
            for (var dy = -3; dy <= archHeight + 3; dy++) {
                var normZ = dz2 / archHalfZ;
                var normY = dy / archHeight;
                var ellipse = normZ * normZ + (dy > 0 ? normY * normY : 0);

                var wx2 = cx + bx;
                var wy2 = archFloorY + dy;
                var wz2 = cz + dz2;

                if (dy < 0) {
                    setMoonBlk(lvl, wx2, wy2, wz2, 'minecraft:polished_blackstone_bricks');
                } else if (ellipse <= 1.0) {
                    setMoonBlk(lvl, wx2, wy2, wz2, 'minecraft:air');
                } else if (ellipse <= (isRib ? 1.85 : 1.55)) {
                    if (isRib && dy === archHeight && dz2 === 0) {
                        setMoonBlk(lvl, wx2, wy2, wz2, 'minecraft:sea_lantern');
                    } else {
                        setMoonBlk(lvl, wx2, wy2, wz2, isRib ? 'minecraft:purpur_pillar' : 'minecraft:end_stone_bricks');
                    }
                }
            }
        }
    }
}

function clearRobustEntranceAir(lvl, cx, surfaceY, cz) {
    for (var bx = -5; bx <= 14; bx++) {
        var progress = (bx + 4) / 18.0;
        var archFloorY = surfaceY - Math.floor(progress * 6);
        var archHalfZ = 8 - Math.floor(progress * 2);
        var archHeight = 10 - Math.floor(progress * 2);

        for (var dz = -archHalfZ; dz <= archHalfZ; dz++) {
            for (var dy = 0; dy <= archHeight; dy++) {
                var normZ = dz / archHalfZ;
                var normY = dy / archHeight;
                if ((normZ * normZ + normY * normY) <= 0.95) {
                    setMoonBlk(lvl, cx + bx, archFloorY + dy, cz + dz, 'minecraft:air');
                }
            }
        }
    }
}

// =========================================================================
// TÚNELES Y SALAS PREVIAS
// =========================================================================
function paintTunnelShell(lvl, pts) {
    for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var rx = p.rx + 3;
        var ry = p.ry + 3;
        var cy = p.y + p.ry - 1;

        for (var dx = -rx; dx <= rx; dx++) {
            for (var dy = -ry; dy <= ry; dy++) {
                for (var dz = -rx; dz <= rx; dz++) {
                    var normY = (dy < 0) ? dy / (p.ry - 0.5) : dy / p.ry;
                    var distSq = ((dx * dx) / (p.rx * p.rx)) + (normY * normY) + ((dz * dz) / (p.rx * p.rx));
                    if (distSq > 1.0 && distSq <= 1.85) {
                        var id = getMoonBlkId(lvl, p.x + dx, cy + dy, p.z + dz);
                        if (id !== 'minecraft:bedrock') {
                            setMoonBlk(lvl, p.x + dx, cy + dy, p.z + dz, dy <= -p.ry + 1 ? pickMoonFloorBlock() : pickMoonWallBlock());
                        }
                    }
                }
            }
        }
    }
}

function carveTunnelAir(lvl, pts) {
    for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var cy = p.y + p.ry - 1;
        for (var dx = -p.rx; dx <= p.rx; dx++) {
            for (var dy = -p.ry; dy <= p.ry; dy++) {
                for (var dz = -p.rx; dz <= p.rx; dz++) {
                    var normY = (dy < 0) ? dy / (p.ry - 0.5) : dy / p.ry;
                    var distSq = ((dx * dx) / (p.rx * p.rx)) + (normY * normY) + ((dz * dz) / (p.rx * p.rx));
                    if (distSq <= 1.0) {
                        setMoonBlk(lvl, p.x + dx, cy + dy, p.z + dz, 'minecraft:air');
                    }
                }
            }
        }
    }
}

function decorateMoonTunnelClean(lvl, pts) {
    for (var i = 8; i < pts.length - 8; i++) {
        var p = pts[i];
        if (p.isPortalApproach) continue;

        if (i % 10 === 0) {
            var roofY = p.y + p.ry * 2 - 1;
            if (getMoonBlkId(lvl, p.x, roofY, p.z) !== 'minecraft:air') {
                setMoonBlk(lvl, p.x, roofY, p.z, 'minecraft:sea_lantern');
            }
            if (getMoonBlkId(lvl, p.x + p.rx + 1, p.y + 1, p.z) !== 'minecraft:air') {
                setMoonBlk(lvl, p.x + p.rx + 1, p.y + 1, p.z, 'minecraft:amethyst_block');
            }
            if (getMoonBlkId(lvl, p.x - p.rx - 1, p.y + 1, p.z) !== 'minecraft:air') {
                setMoonBlk(lvl, p.x - p.rx - 1, p.y + 1, p.z, 'minecraft:amethyst_block');
            }
        }

        if (i % 22 === 0 && p.rx >= 5) {
            for (var bx = -1; bx <= 1; bx++) {
                for (var by = 0; by <= 1; by++) {
                    setMoonBlk(lvl, p.x + bx, p.y + by, p.z, 'minecraft:purpur_pillar');
                }
            }
        }
    }
}

function paintShapedRoomShell(lvl, rm) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;

    for (var dx = -halfX - 3; dx <= halfX + 3; dx++) {
        for (var dz = -halfZ - 3; dz <= halfZ + 3; dz++) {
            if (!isInsideRoomShell(rm, dx, dz)) continue;

            var edgeDistX = Math.abs(dx) / halfX;
            var edgeDistZ = Math.abs(dz) / halfZ;
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 2.5;
            var localCeiling = Math.max(floorY + 12, Math.round(floorY + height - archDrop));

            var minSolidY = Math.max(-32, floorY - 8);
            for (var y = minSolidY; y < floorY; y++) {
                setMoonBlk(lvl, cx + dx, y, cz + dz, pickMoonFloorBlock());
            }

            var isWall = !isInsideRoomShape(rm, dx, dz);
            for (var y2 = floorY; y2 <= localCeiling + 3; y2++) {
                if (isWall || y2 >= localCeiling) {
                    setMoonBlk(lvl, cx + dx, y2, cz + dz, pickMoonWallBlock());
                }
            }
        }
    }
}

function carveShapedRoomAir(lvl, rm) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;

    for (var dx = -halfX; dx <= halfX; dx++) {
        for (var dz = -halfZ; dz <= halfZ; dz++) {
            if (!isInsideRoomShape(rm, dx, dz)) continue;

            var edgeDistX = Math.abs(dx) / halfX;
            var edgeDistZ = Math.abs(dz) / halfZ;
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 2.5;
            var localCeiling = Math.max(floorY + 12, Math.round(floorY + height - archDrop));

            for (var y = floorY; y < localCeiling; y++) {
                setMoonBlk(lvl, cx + dx, y, cz + dz, 'minecraft:air');
            }
        }
    }
}

function buildTacticalHighPlatform(lvl, rm, minX, maxX, minZ, maxZ, topY, addParapet) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    for (var dx = minX; dx <= maxX; dx++) {
        for (var dz = minZ; dz <= maxZ; dz++) {
            if (!isInsideRoomShape({ hx: rm.hx - 2, hz: rm.hz - 2, shape: rm.shape }, dx, dz)) continue;

            for (var y = floorY; y < topY; y++) {
                setMoonBlk(lvl, cx + dx, y, cz + dz, (y % 4 === 0) ? 'minecraft:purpur_block' : 'minecraft:end_stone_bricks');
            }
            setMoonBlk(lvl, cx + dx, topY, cz + dz, pickMoonFloorBlock());

            for (var ay = topY + 1; ay <= topY + 6; ay++) {
                setMoonBlk(lvl, cx + dx, ay, cz + dz, 'minecraft:air');
            }

            if (addParapet) {
                var isEdge = (dx === minX || dx === maxX || dz === minZ || dz === maxZ);
                if (isEdge && (Math.abs(dx + dz) % 2 === 0)) {
                    setMoonBlk(lvl, cx + dx, topY + 1, cz + dz, 'minecraft:polished_blackstone_wall');
                }
            }
        }
    }
}

function buildJumpStepPillar(lvl, px, baseFloorY, pz, radius, height) {
    for (var dx = -radius; dx <= radius; dx++) {
        for (var dz = -radius; dz <= radius; dz++) {
            for (var y = 0; y < height; y++) {
                setMoonBlk(lvl, px + dx, baseFloorY + y, pz + dz, (y === height - 1) ? 'minecraft:purpur_block' : 'minecraft:end_stone_bricks');
            }
            for (var ay = height; ay <= height + 6; ay++) {
                setMoonBlk(lvl, px + dx, baseFloorY + ay, pz + dz, 'minecraft:air');
            }
        }
    }
    setMoonBlk(lvl, px, baseFloorY + height - 1, pz, 'minecraft:sea_lantern');
}

// Mini isla flotante piramidal (10/10) con punto de salto registrado
function buildSuspendedJumpIsland(lvl, px, topY, pz, radius, registerForBoss) {
    for (var dy = 0; dy <= radius + 1; dy++) {
        var r = Math.max(0, radius - Math.floor(dy * 0.7));
        for (var dx = -r; dx <= r; dx++) {
            for (var dz = -r; dz <= r; dz++) {
                setMoonBlk(lvl, px + dx, topY - dy, pz + dz, (dy === 0) ? 'minecraft:purpur_block' : 'minecraft:end_stone_bricks');
            }
        }
    }
    setMoonBlk(lvl, px, topY, pz, 'minecraft:sea_lantern');
    if (registerForBoss) {
        MOON_BOSS_JUMP_NODES.push([px, topY + 1, pz]);
    }
}

function buildLunarArenaTactics(lvl, rm) {
    if (rm.type === 'boss') return;

    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;
    var chestY = floorY;

    if (rm.layout === 'sniperRing') {
        var rimStart = Math.max(10, halfX - 7);
        buildTacticalHighPlatform(lvl, rm, -halfX + 3, -rimStart, -halfZ + 3, -6, floorY + 5, true);
        buildTacticalHighPlatform(lvl, rm, -halfX + 3, -rimStart, 6, halfZ - 3, floorY + 5, true);
        buildTacticalHighPlatform(lvl, rm, rimStart, halfX - 3, -halfZ + 3, -6, floorY + 5, true);
        buildTacticalHighPlatform(lvl, rm, rimStart, halfX - 3, 6, halfZ - 3, floorY + 5, true);

        buildJumpStepPillar(lvl, cx - 7, floorY, cz - 7, 2, 3);
        buildJumpStepPillar(lvl, cx + 7, floorY, cz + 7, 2, 3);

        MOON_HIGH_GROUND_SPAWNS.push([cx - rimStart - 1, floorY + 6, cz - 8]);
        MOON_HIGH_GROUND_SPAWNS.push([cx + rimStart + 1, floorY + 6, cz + 8]);

    } else if (rm.layout === 'jumpPillars') {
        buildJumpStepPillar(lvl, cx - 8, floorY, cz - 8, 2, 4);
        buildJumpStepPillar(lvl, cx + 8, floorY, cz - 8, 2, 4);
        buildJumpStepPillar(lvl, cx - 8, floorY, cz + 8, 2, 4);
        buildJumpStepPillar(lvl, cx + 8, floorY, cz + 8, 2, 4);

        buildJumpStepPillar(lvl, cx, floorY, cz, 3, 7);
        chestY = floorY + 7;

        MOON_HIGH_GROUND_SPAWNS.push([cx - 8, floorY + 5, cz - 8]);
        MOON_HIGH_GROUND_SPAWNS.push([cx + 8, floorY + 5, cz + 8]);
        MOON_HIGH_GROUND_SPAWNS.push([cx, floorY + 8, cz]);

    } else if (rm.layout === 'abyssGaps') {
        var pitFloor = Math.max(-30, floorY - 4);
        var pitRx = halfX - 7;
        var pitRz = halfZ - 7;
        for (var dx = -pitRx; dx <= pitRx; dx++) {
            for (var dz = -pitRz; dz <= pitRz; dz++) {
                if (!isInsideRoomShape({ hx: pitRx, hz: pitRz, shape: rm.shape }, dx, dz)) continue;
                for (var sy = Math.max(-32, pitFloor - 3); sy < pitFloor; sy++) {
                    setMoonBlk(lvl, cx + dx, sy, cz + dz, pickMoonFloorBlock());
                }
                for (var py = pitFloor; py < floorY; py++) {
                    setMoonBlk(lvl, cx + dx, py, cz + dz, 'minecraft:air');
                }
            }
        }
        var pitDepth = floorY - pitFloor;
        buildJumpStepPillar(lvl, cx - 8, pitFloor, cz, 2, pitDepth);
        buildJumpStepPillar(lvl, cx + 8, pitFloor, cz, 2, pitDepth);
        buildJumpStepPillar(lvl, cx, pitFloor, cz - 8, 2, pitDepth);
        buildJumpStepPillar(lvl, cx, pitFloor, cz + 8, 2, pitDepth);
        buildJumpStepPillar(lvl, cx, pitFloor, cz, 3, pitDepth + 2);

        buildTacticalHighPlatform(lvl, rm, -halfX + 3, -halfX + 8, -halfZ + 3, -halfZ + 8, floorY + 5, true);
        buildTacticalHighPlatform(lvl, rm, halfX - 8, halfX - 3, halfZ - 8, halfZ - 3, floorY + 5, true);
        MOON_HIGH_GROUND_SPAWNS.push([cx - halfX + 5, floorY + 6, cz - halfZ + 5]);
        MOON_HIGH_GROUND_SPAWNS.push([cx + halfX - 5, floorY + 6, cz + halfZ - 5]);

    } else if (rm.layout === 'highPerch') {
        buildTacticalHighPlatform(lvl, rm, 5, halfX - 3, -halfZ + 3, -4, floorY + 6, true);
        buildJumpStepPillar(lvl, cx + 2, floorY, cz - 7, 2, 3);
        buildJumpStepPillar(lvl, cx + 8, floorY, cz - 1, 2, 3);

        chestY = floorY + 7;
        MOON_HIGH_GROUND_SPAWNS.push([cx + 10, floorY + 7, cz - 8]);
    }

    embedCeilingLight(lvl, cx, floorY, cz, halfX, height, halfZ);
    embedCeilingLight(lvl, cx - Math.floor(halfX * 0.45), floorY, cz, halfX, height, halfZ);
    embedCeilingLight(lvl, cx + Math.floor(halfX * 0.45), floorY, cz, halfX, height, halfZ);

    MOON_FLOOR_SPAWNS.push([cx, floorY + 1, cz]);

    if (rm.chest) {
        var cxTarget = (rm.layout === 'highPerch') ? (cx + halfX - 5) : cx;
        var czTarget = (rm.layout === 'highPerch') ? (cz - halfZ + 5) : cz;
        placeMarkedMoonChest(lvl, cxTarget, chestY, czTarget);
        if (rm.dbl) {
            placeMarkedMoonChest(lvl, cxTarget, chestY, czTarget + 2);
        }
    }
}

function embedCeilingLight(lvl, x, floorY, z, halfX, height, halfZ) {
    for (var y = floorY + 10; y <= floorY + height + 3; y++) {
        if (getMoonBlkId(lvl, x, y, z) !== 'minecraft:air') {
            setMoonBlk(lvl, x, y, z, 'minecraft:sea_lantern');
            return;
        }
    }
}

// =========================================================================
// SUPER ARENA DE BOSS FIGHT LUNAR (176x176x42)
// =========================================================================
function paintBossArenaShellSlice(lvl, rm, minDx, maxDx) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;

    for (var dx = minDx; dx <= maxDx; dx++) {
        for (var dz = -halfZ - 3; dz <= halfZ + 3; dz++) {
            if (!isInsideRoomShell(rm, dx, dz)) continue;

            var edgeDistX = Math.abs(dx) / halfX;
            var edgeDistZ = Math.abs(dz) / halfZ;
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 4.0;
            var localCeiling = Math.max(floorY + 26, Math.round(floorY + height - archDrop));

            // Suelo base desde -32 hasta floorY (-12)
            for (var y = -32; y < floorY; y++) {
                setMoonBlk(lvl, cx + dx, y, cz + dz, pickMoonFloorBlock());
            }

            var isWall = !isInsideRoomShape(rm, dx, dz);
            for (var y2 = floorY; y2 <= localCeiling + 3; y2++) {
                if (isWall || y2 >= localCeiling) {
                    setMoonBlk(lvl, cx + dx, y2, cz + dz, pickMoonWallBlock());
                }
            }
        }
    }
}

function carveBossArenaAir(lvl, rm) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;

    for (var dx = -halfX; dx <= halfX; dx++) {
        for (var dz = -halfZ; dz <= halfZ; dz++) {
            if (!isInsideRoomShape(rm, dx, dz)) continue;

            var edgeDistX = Math.abs(dx) / halfX;
            var edgeDistZ = Math.abs(dz) / halfZ;
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 4.0;
            var localCeiling = Math.max(floorY + 26, Math.round(floorY + height - archDrop));

            for (var y = floorY; y < localCeiling; y++) {
                setMoonBlk(lvl, cx + dx, y, cz + dz, 'minecraft:air');
            }
        }
    }
}

function buildBossArenaTerrainAndIslands(lvl, bossRm) {
    var cx = bossRm.x, floorY = bossRm.y, cz = bossRm.z; // floorY = -12
    var halfX = bossRm.hx, halfZ = bossRm.hz;

    // 1. GRAN CRÁTER HUNDIDO ESCALONADO (de radio 72, bajando en terrazas hasta Y = -30)
    for (var dx = -74; dx <= 74; dx++) {
        for (var dz = -74; dz <= 74; dz++) {
            if (!isInsideRoomShape({ hx: halfX - 4, hz: halfZ - 4, shape: bossRm.shape }, dx, dz)) continue;

            var dist = Math.sqrt(dx * dx + dz * dz);
            if (dist <= 72.0) {
                // Hundimiento progresivo: borde en -16, anillo medio en -23, fondo abismal en -30
                var targetFloor = floorY;
                if (dist <= 54.0) {
                    targetFloor = -30; // Fondo profundo (deja -32 y -31 sólidos debajo)
                } else if (dist <= 63.0) {
                    targetFloor = -23; // Terraza intermedia
                } else {
                    targetFloor = -17; // Terraza superior del cráter
                }

                for (var sy = -32; sy < targetFloor; sy++) {
                    setMoonBlk(lvl, cx + dx, sy, cz + dz, pickMoonFloorBlock());
                }
                for (var py = targetFloor; py < floorY; py++) {
                    setMoonBlk(lvl, cx + dx, py, cz + dz, 'minecraft:air');
                }
            }
        }
    }

    // 2. ISLA CENTRAL DEL JEFE (en Y = -18, 12 bloques por encima del fondo del cráter)
    buildJumpStepPillar(lvl, cx, -30, cz, 12, 12);
    for (var bdx = -10; bdx <= 10; bdx++) {
        for (var bdz = -10; bdz <= 10; bdz++) {
            var bd = Math.sqrt(bdx * bdx + bdz * bdz);
            if (bd <= 10.2) {
                setMoonBlk(lvl, cx + bdx, -18, cz + bdz, 'minecraft:purple_glazed_terracotta');
                if (bd >= 8.5 && (Math.abs(bdx + bdz) % 2 === 0)) {
                    setMoonBlk(lvl, cx + bdx, -17, cz + bdz, 'minecraft:crying_obsidian');
                }
            }
        }
    }
    setMoonBlk(lvl, cx, -18, cz, 'minecraft:beacon');
    MOON_BOSS_CENTER = [cx, -17, cz];
    MOON_BOSS_JUMP_NODES.push([cx, -17, cz]);

    // 3. ANILLO INTERIOR: 8 MINI ISLAS SUSPENDIDAS (radio 22 desde el centro, alturas alternadas Y = -21 y -16)
    var innerHeights = [-21, -16, -20, -15, -21, -16, -20, -15];
    for (var i = 0; i < 8; i++) {
        var ang1 = (i / 8.0) * Math.PI * 2.0;
        var ix1 = cx + Math.round(Math.cos(ang1) * 23);
        var iz1 = cz + Math.round(Math.sin(ang1) * 23);
        buildSuspendedJumpIsland(lvl, ix1, innerHeights[i], iz1, 3, true);
    }

    // 4. ANILLO MEDIO: 12 MINI ISLAS DE PLATAFORMEO (radio 38, alturas entre Y = -19 y -9)
    var midHeights = [-18, -13, -9, -14, -19, -12, -8, -13, -18, -12, -9, -14];
    for (var j = 0; j < 12; j++) {
        var ang2 = (j / 12.0) * Math.PI * 2.0 + 0.15;
        var ix2 = cx + Math.round(Math.cos(ang2) * 38);
        var iz2 = cz + Math.round(Math.sin(ang2) * 38);
        buildSuspendedJumpIsland(lvl, ix2, midHeights[j], iz2, 3, true);
    }

    // 5. ANILLO EXTERIOR + ESCALONES DE RESCATE DESDE EL FONDO (-30 -> -25 -> -20 -> -15)
    for (var k = 0; k < 8; k++) {
        var ang3 = (k / 8.0) * Math.PI * 2.0 + (Math.PI / 8.0);
        // Escalón bajo en el fondo del cráter (-25) para subir siempre sin quedar atrapado
        var sx = cx + Math.round(Math.cos(ang3) * 48);
        var sz = cz + Math.round(Math.sin(ang3) * 48);
        buildJumpStepPillar(lvl, sx, -30, sz, 3, 5);

        // Mini isla flotante exterior elevada (Y = -7)
        var ox = cx + Math.round(Math.cos(ang3) * 53);
        var oz = cz + Math.round(Math.sin(ang3) * 53);
        buildSuspendedJumpIsland(lvl, ox, -7, oz, 3, true);
    }

    // 6. 8 ALTARES DE CRISTALES DE INMUNIDAD DEL JEFE (distribuidos en 4 cardinales bajos/medios y 4 esquinas altas)
    var crystalCoords = [
        [cx - 30, -14, cz],       // Oeste medio
        [cx + 30, -14, cz],       // Este medio
        [cx,      -14, cz - 30],  // Norte medio
        [cx,      -14, cz + 30],  // Sur medio
        [cx - 46, -4,  cz - 46],  // NO alto
        [cx + 46, -4,  cz - 46],  // NE alto
        [cx - 46, -4,  cz + 46],  // SO alto
        [cx + 46, -4,  cz + 46]   // SE alto
    ];

    for (var c = 0; c < crystalCoords.length; c++) {
        var ax = crystalCoords[c][0];
        var ay = crystalCoords[c][1];
        var az = crystalCoords[c][2];
        buildSuspendedJumpIsland(lvl, ax, ay, az, 4, true);
        // Base distintiva de amatista y obsidiana llorosa donde el script del Jefe spawneará el cristal
        for (var adx = -1; adx <= 1; adx++) {
            for (var adz = -1; adz <= 1; adz++) {
                setMoonBlk(lvl, ax + adx, ay, az + adz, 'minecraft:crying_obsidian');
            }
        }
        setMoonBlk(lvl, ax, ay, az, 'minecraft:budding_amethyst');
        MOON_BOSS_CRYSTAL_ALTARS.push([ax, ay + 1, az]);
    }
}

function buildBossCoreAndTreasureRoom(lvl, bossRm) {
    var cx = bossRm.x, floorY = bossRm.y, cz = bossRm.z; // floorY = -12
    var halfX = bossRm.hx, height = bossRm.h, halfZ = bossRm.hz;

    // 1. Pasarela/Balcón de Entrada Oeste (donde desemboca el túnel de entrada a cota -12)
    for (var wx = -halfX + 1; wx <= -halfX + 14; wx++) {
        for (var wz = -8; wz <= 8; wz++) {
            for (var y = -32; y <= floorY; y++) {
                setMoonBlk(lvl, cx + wx, y, cz + wz, (y === floorY) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:end_stone_bricks');
            }
        }
    }

    // 2. Plataforma Elevada del Portón del Tesoro en el extremo Este (en Y = -6, requiere saltar desde las islas del anillo exterior)
    for (var ex = halfX - 14; ex <= halfX - 1; ex++) {
        for (var ez = -10; ez <= 10; ez++) {
            for (var ey = -32; ey <= -6; ey++) {
                setMoonBlk(lvl, cx + ex, ey, cz + ez, (ey === -6) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:end_stone_bricks');
            }
        }
    }

    // 3. Iluminación empotrada en toda la cúpula gigante de 176x176
    for (var lx = -60; lx <= 60; lx += 30) {
        for (var lz = -60; lz <= 60; lz += 30) {
            embedCeilingLight(lvl, cx + lx, floorY, cz + lz, halfX, height, halfZ);
        }
    }

    // 4. Cámara del Tesoro (40x40) detrás del Portón del Jefe (a cota Y = -5)
    var doorX = cx + halfX;
    var treasureFloorY = -5;
    var treasureRm = { x: doorX + 21, y: treasureFloorY, z: cz, hx: 20, h: 16, hz: 20, shape: 'octagon', chest: false, dbl: false, type: 'treasure' };
    paintShapedRoomShell(lvl, treasureRm);
    carveShapedRoomAir(lvl, treasureRm);
    embedCeilingLight(lvl, treasureRm.x, treasureFloorY, cz, 20, 16, 20);

    // Portón Monumental que se abrirá automáticamente al matar al Jefe
    MOON_TREASURE_DOOR = [doorX, treasureFloorY, cz];
    for (var dx2 = -2; dx2 <= 2; dx2++) {
        for (var dz2 = -5; dz2 <= 5; dz2++) {
            for (var dy = 0; dy <= 8; dy++) {
                var isFrame = Math.abs(dz2) === 5 || dy === 8;
                if (dx2 === 0 || isFrame) {
                    setMoonBlk(lvl, doorX + dx2, treasureFloorY + dy, cz + dz2, isFrame ? 'minecraft:reinforced_deepslate' : 'minecraft:iron_bars');
                } else {
                    setMoonBlk(lvl, doorX + dx2, treasureFloorY + dy, cz + dz2, 'minecraft:air');
                }
            }
        }
    }

    // Altar del Tesoro Final con 5 cofres marcados
    for (var dz3 = -6; dz3 <= 6; dz3++) {
        setMoonBlk(lvl, treasureRm.x + 8, treasureFloorY, cz + dz3, 'minecraft:gilded_blackstone');
    }
    placeMarkedMoonChest(lvl, treasureRm.x + 8, treasureFloorY + 1, cz - 4);
    placeMarkedMoonChest(lvl, treasureRm.x + 8, treasureFloorY + 1, cz - 2);
    placeMarkedMoonChest(lvl, treasureRm.x + 8, treasureFloorY + 1, cz);
    placeMarkedMoonChest(lvl, treasureRm.x + 8, treasureFloorY + 1, cz + 2);
    placeMarkedMoonChest(lvl, treasureRm.x + 8, treasureFloorY + 1, cz + 4);
}

function placeMarkedMoonChest(lvl, x, y, z) {
    setMoonBlk(lvl, x, y - 1, z, 'minecraft:lodestone');
    setMoonBlk(lvl, x, y, z, 'minecraft:chest');
    MOON_CHEST_POSITIONS.push([x, y, z]);
}

function pickMoonWallBlock() {
    var r = Math.random();
    if (r < 0.45) return 'minecraft:end_stone_bricks';
    if (r < 0.78) return 'minecraft:deepslate_tiles';
    if (r < 0.93) return 'minecraft:purpur_pillar';
    return 'minecraft:crying_obsidian';
}

function pickMoonFloorBlock() {
    var r = Math.random();
    if (r < 0.55) return 'minecraft:polished_blackstone_bricks';
    if (r < 0.85) return 'minecraft:tuff_bricks';
    return 'minecraft:end_stone_bricks';
}