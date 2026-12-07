// Archivo: kubejs/server_scripts/cor_dungeon.js
// Comando: /cor_dungeon (Arenas DOOM masivas, formas variadas, plataformas multinivel y rampas con escaleras)

var ARENA_CHEST_POSITIONS = [];
var ARENA_SPAWN_CENTERS = [];
var KEY_CHEST_POS = null;
var BOSS_ARENA_CENTER = null;
var TREASURE_DOOR_CENTER = null;

var activeBuildJob = null;

var STATE_CACHE = {};
function getState(blockId) {
    if (!STATE_CACHE[blockId]) {
        STATE_CACHE[blockId] = Block.getBlock(blockId).defaultBlockState();
    }
    return STATE_CACHE[blockId];
}

function setBlk(lvl, x, y, z, blockId) {
    if (y < -60 || y > 315) return;
    lvl.getChunk(x >> 4, z >> 4);
    lvl.setBlock(BlockPos.containing(x, y, z), getState(blockId), 2);
}

function setStair(lvl, x, y, z, blockId, facingStr) {
    if (y < -60 || y > 315) return;
    lvl.getChunk(x >> 4, z >> 4);
    lvl.getBlock(x, y, z).set(blockId, { facing: facingStr, half: 'bottom' });
}

function getBlkId(lvl, x, y, z) {
    if (y < -60 || y > 315) return 'minecraft:bedrock';
    lvl.getChunk(x >> 4, z >> 4);
    return lvl.getBlock(x, y, z).id;
}

ServerEvents.commandRegistry(cmdEvent => {
    cmdEvent.register(
        cmdEvent.commands.literal('cor_dungeon')
            .requires(s => s.hasPermission(2))
            .executes(ctx => {
                try {
                    if (activeBuildJob !== null) {
                        ctx.source.sendFailure(Text.of('§c[Madriguera Cor] Ya hay una construcción en curso. Espera al 100%.'));
                        return 0;
                    }
                    var p = ctx.source.playerOrException;
                    startCorDungeonBuild(p.level, p.blockPosition(), p);
                    return 1;
                } catch (e) {
                    ctx.source.sendFailure(Text.of('§4[ERROR /cor_dungeon]: §c' + e));
                    console.error(e);
                    return 0;
                }
            })
    );
});

ServerEvents.tick(tickEvent => {
    if (activeBuildJob === null) return;
    if (tickEvent.server.tickCount % 2 !== 0) return;

    var job = activeBuildJob;
    if (job.currentStep >= job.steps.length) {
        activeBuildJob = null;
        return;
    }

    var step = job.steps[job.currentStep];
    try {
        step.run();
    } catch (err) {
        job.targetPlayer.tell(Text.of('§4§l[ERROR EN CONSTRUCCIÓN (' + step.name + ')]: §c' + err));
        console.error(err);
        activeBuildJob = null;
        return;
    }

    job.currentStep++;
    var pct = Math.round((job.currentStep / job.steps.length) * 100);

    var filled = Math.floor(pct / 5);
    var bar = '§5' + '█'.repeat(filled) + '§8' + '░'.repeat(20 - filled);
    job.targetPlayer.displayClientMessage(
        Text.of('§d[Madriguera Cor] ' + bar + ' §e§l' + pct + '% §7(' + step.name + ')'),
        true
    );

    if (job.currentStep === job.steps.length) {
        job.targetPlayer.tell(Text.of(
            '§a§l[Madriguera Cor - 100%] §f¡Megadungeon con Arenas DOOM Multinivel completada!\n' +
            '§7• Boca Cueva Crimson: §eX:' + job.mouthX + ' Y:' + (job.surfaceY + 1) + ' Z:' + job.mouthZ + '\n' +
            '§7• Salas & Arenas DOOM: §e' + ARENA_SPAWN_CENTERS.length + ' §7| Cofres marcados: §e' + ARENA_CHEST_POSITIONS.length + '\n' +
            '§7• Sala de la Llave (Nivel 2): §eX:' + KEY_CHEST_POS[0] + ' Y:' + KEY_CHEST_POS[1] + ' Z:' + KEY_CHEST_POS[2] + '\n' +
            '§7• Super Habitación Jefe (Nivel 3): §eX:' + BOSS_ARENA_CENTER[0] + ' Y:' + BOSS_ARENA_CENTER[1] + ' Z:' + BOSS_ARENA_CENTER[2]
        ));
        activeBuildJob = null;
    }
});

function startCorDungeonBuild(lvl, startOrigin, targetPlayer) {
    ARENA_CHEST_POSITIONS.length = 0;
    ARENA_SPAWN_CENTERS.length = 0;
    KEY_CHEST_POS = null;
    BOSS_ARENA_CENTER = null;
    TREASURE_DOOR_CENTER = null;

    var groundY = startOrigin.y;
    for (var y = startOrigin.y; y >= startOrigin.y - 40; y--) {
        var blkId = getBlkId(lvl, startOrigin.x, y, startOrigin.z);
        if (blkId !== 'minecraft:air' && blkId !== 'minecraft:water') {
            groundY = y;
            break;
        }
    }
    var surfaceY = Math.max(68, groundY);

    var mouthX = startOrigin.x + 22;
    var mouthZ = startOrigin.z;

    var lvl1Y = Math.max(26, surfaceY - 36);
    var lvl2Y = Math.max(8, lvl1Y - 20);
    var lvl3Y = Math.max(-18, lvl2Y - 20);

    // Salas masivas con formas (shape: 'oval', 'cross', 'octagon', 'rect') y layouts verticales distintos
    var rooms = [
        // NIVEL 1
        { id: 'hub1',    x: mouthX + 52,  y: lvl1Y,     z: mouthZ,       hx: 22, h: 16, hz: 22, shape: 'octagon', layout: 'terraces',   chest: false, dbl: false, type: 'hub' },
        { id: 'n1_a',    x: mouthX + 112, y: lvl1Y - 3, z: mouthZ - 66,  hx: 26, h: 17, hz: 21, shape: 'oval',    layout: 'centerHigh', chest: true,  dbl: false, type: 'arena' },
        { id: 'n1_b',    x: mouthX + 182, y: lvl1Y - 6, z: mouthZ - 42,  hx: 28, h: 18, hz: 28, shape: 'cross',   layout: 'splitTier',  chest: true,  dbl: true,  type: 'arena' },
        { id: 's1_a',    x: mouthX + 108, y: lvl1Y - 2, z: mouthZ + 68,  hx: 22, h: 17, hz: 27, shape: 'rect',    layout: 'pitBridge',  chest: true,  dbl: false, type: 'arena' },
        { id: 's1_b',    x: mouthX + 176, y: lvl1Y - 5, z: mouthZ + 92,  hx: 21, h: 16, hz: 21, shape: 'oval',    layout: 'terraces',   chest: true,  dbl: false, type: 'side' },

        // NIVEL 2
        { id: 'hub2',    x: mouthX + 145, y: lvl2Y,     z: mouthZ + 12,  hx: 24, h: 17, hz: 24, shape: 'cross',   layout: 'centerHigh', chest: false, dbl: false, type: 'hub' },
        { id: 'n2_a',    x: mouthX + 215, y: lvl2Y - 2, z: mouthZ - 76,  hx: 30, h: 19, hz: 24, shape: 'octagon', layout: 'splitTier',  chest: true,  dbl: true,  type: 'arena' },
        { id: 's2_a',    x: mouthX + 210, y: lvl2Y - 3, z: mouthZ + 76,  hx: 25, h: 18, hz: 29, shape: 'rect',    layout: 'terraces',   chest: true,  dbl: false, type: 'arena' },
        { id: 'mid2',    x: mouthX + 278, y: lvl2Y - 4, z: mouthZ - 12,  hx: 32, h: 20, hz: 28, shape: 'oval',    layout: 'pitBridge',  chest: true,  dbl: true,  type: 'arena' },
        { id: 'keyRm',   x: mouthX + 265, y: lvl2Y - 8, z: mouthZ + 135, hx: 22, h: 16, hz: 22, shape: 'octagon', layout: 'centerHigh', chest: false, dbl: false, type: 'key' },

        // NIVEL 3
        { id: 'preBoss', x: mouthX + 330, y: lvl3Y + 4, z: mouthZ - 66,  hx: 30, h: 20, hz: 30, shape: 'cross',   layout: 'terraces',   chest: true,  dbl: true,  type: 'arena' },
        { id: 'bossRm',  x: mouthX + 405, y: lvl3Y,     z: mouthZ + 10,  hx: 38, h: 26, hz: 38, shape: 'octagon', layout: 'bossMulti',  chest: false, dbl: false, type: 'boss' }
    ];

    var tunnels = [];

    // 0. Garganta descendente en espiral desde la boca superficial hasta hub1
    tunnels.push(buildSpiralTunnelPoints(mouthX, surfaceY - 10, mouthZ, rooms[0].x, rooms[0].y, rooms[0].z, 7, 7, 1.3));

    // Conexiones Nivel 1
    tunnels.push(buildCurvedTunnelPoints(rooms[0], rooms[1], 5, 7, 22));
    tunnels.push(buildCurvedTunnelPoints(rooms[1], rooms[2], 6, 8, -24));
    tunnels.push(buildCurvedTunnelPoints(rooms[0], rooms[3], 5, 7, -22));
    tunnels.push(buildCurvedTunnelPoints(rooms[3], rooms[4], 5, 7, 18));
    tunnels.push(buildCurvedTunnelPoints(rooms[1], rooms[3], 4, 6, 26));

    // Descensos verticales en espiral Nivel 1 -> Nivel 2
    tunnels.push(buildSpiralTunnelPoints(rooms[2].x, rooms[2].y, rooms[2].z, rooms[5].x, rooms[5].y, rooms[5].z, 6, 7, 1.1));
    tunnels.push(buildSpiralTunnelPoints(rooms[3].x, rooms[3].y, rooms[3].z, rooms[5].x, rooms[5].y, rooms[5].z, 5, 7, -1.0));

    // Circuito Nivel 2 + Rama hacia Sala de la Llave
    tunnels.push(buildCurvedTunnelPoints(rooms[5], rooms[6], 6, 8, 25));
    tunnels.push(buildCurvedTunnelPoints(rooms[5], rooms[7], 6, 8, -25));
    tunnels.push(buildCurvedTunnelPoints(rooms[6], rooms[8], 6, 8, -20));
    tunnels.push(buildCurvedTunnelPoints(rooms[7], rooms[8], 6, 8, 20));
    tunnels.push(buildCurvedTunnelPoints(rooms[7], rooms[9], 5, 7, 28));

    // Descenso Nivel 2 -> Nivel 3
    tunnels.push(buildSpiralTunnelPoints(rooms[8].x, rooms[8].y, rooms[8].z, rooms[10].x, rooms[10].y, rooms[10].z, 6, 8, 1.2));
    tunnels.push(buildCurvedTunnelPoints(rooms[10], rooms[11], 7, 9, 26));

    var steps = [
        {
            name: '1/8 Cráter y Fauces Crimson en superficie',
            run: function() { buildCrimsonCraterSurface(lvl, mouthX, surfaceY, mouthZ, lvl1Y); }
        },
        {
            name: '2/8 Cascarón de túneles en espiral',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    paintTunnelShell(lvl, tunnels[t]);
                }
            }
        },
        {
            name: '3/8 Cascarón de las 12 Arenas de formas variadas',
            run: function() {
                for (var r = 0; r < rooms.length; r++) {
                    paintShapedRoomShell(lvl, rooms[r]);
                }
            }
        },
        {
            name: '4/8 Vaciado maestro de aire en túneles',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    carveTunnelAir(lvl, tunnels[t]);
                }
                clearCraterMouthAir(lvl, mouthX, surfaceY, mouthZ, lvl1Y);
            }
        },
        {
            name: '5/8 Vaciado maestro de aire en salas',
            run: function() {
                for (var r = 0; r < rooms.length; r++) {
                    carveShapedRoomAir(lvl, rooms[r]);
                }
            }
        },
        {
            name: '6/8 Decoración orgánica de pasillos',
            run: function() {
                for (var t = 0; t < tunnels.length; t++) {
                    decorateTunnelDetails(lvl, tunnels[t]);
                }
            }
        },
        {
            name: '7/8 Plataformas multinivel, rampas y cofres DOOM',
            run: function() {
                for (var r = 0; r < rooms.length; r++) {
                    buildArenaVerticalityAndProps(lvl, rooms[r]);
                }
            }
        },
        {
            name: '8/8 Super Habitación Final + Portón + Cámara del Tesoro',
            run: function() {
                buildBossInteriorAndTreasure(lvl, rooms[11]);
            }
        }
    ];

    targetPlayer.tell(Text.of('§5§l[Madriguera Cor] §dConstruyendo Megadungeon con Arenas DOOM Multinivel en X:' + mouthX + ' Y:' + surfaceY + ' Z:' + mouthZ + '...'));

    activeBuildJob = {
        lvl: lvl,
        targetPlayer: targetPlayer,
        mouthX: mouthX,
        mouthZ: mouthZ,
        surfaceY: surfaceY,
        steps: steps,
        currentStep: 0
    };
}

// =========================================================================
// UTILIDAD DE FORMA GEOMÉTRICA POR SALA (OVAL, OCTAGON, CROSS, RECT)
// =========================================================================
function isInsideRoomShape(rm, dx, dz) {
    var nx = Math.abs(dx) / rm.hx;
    var nz = Math.abs(dz) / rm.hz;

    if (rm.shape === 'oval') {
        return (nx * nx + nz * nz) <= 1.0;
    } else if (rm.shape === 'octagon') {
        return nx <= 1.0 && nz <= 1.0 && (nx + nz) <= 1.48;
    } else if (rm.shape === 'cross') {
        // Cruz táctica de 4 alas anchas
        return (nx <= 1.0 && nz <= 0.56) || (nz <= 1.0 && nx <= 0.56);
    }
    // 'rect'
    return nx <= 1.0 && nz <= 1.0;
}

function isInsideRoomShell(rm, dx, dz) {
    var expanded = { hx: rm.hx + 2, hz: rm.hz + 2, shape: rm.shape };
    return isInsideRoomShape(expanded, dx, dz);
}

// =========================================================================
// TÚNELES ENROSCADOS Y ENTRADA SUPERFICIAL (INTACTOS)
// =========================================================================
function buildCurvedTunnelPoints(roomA, roomB, rx, ry, bendAmount) {
    var x1 = roomA.x, y1 = roomA.y, z1 = roomA.z;
    var x2 = roomB.x, y2 = roomB.y, z2 = roomB.z;

    var dx = x2 - x1;
    var dz = z2 - z1;
    var dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    var perpX = -dz / dist;
    var perpZ = dx / dist;

    var c1x = x1 + dx * 0.33 + perpX * bendAmount;
    var c1z = z1 + dz * 0.33 + perpZ * bendAmount;
    var c2x = x1 + dx * 0.66 - perpX * (bendAmount * 0.85);
    var c2z = z1 + dz * 0.66 - perpZ * (bendAmount * 0.85);

    var steps = Math.max(30, Math.floor(dist * 1.4));
    var pts = [];

    for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var u = 1 - t;
        var bx = u*u*u*x1 + 3*u*u*t*c1x + 3*u*t*t*c2x + t*t*t*x2;
        var bz = u*u*u*z1 + 3*u*u*t*c1z + 3*u*t*t*c2z + t*t*t*z2;
        var by = y1 + (y2 - y1) * t + Math.sin(t * Math.PI * 2.0) * 2.5;

        pts.push({
            x: Math.round(bx),
            y: Math.round(by),
            z: Math.round(bz),
            rx: rx,
            ry: ry
        });
    }
    return pts;
}

function buildSpiralTunnelPoints(x1, y1, z1, x2, y2, z2, rx, ry, turns) {
    var dx = x2 - x1;
    var dz = z2 - z1;
    var dist = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    var steps = Math.max(48, Math.floor(dist * 1.6));
    var pts = [];

    for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var angle = t * Math.PI * 2.0 * turns;
        var spiralRadius = Math.sin(t * Math.PI) * 15.0;

        var px = x1 + dx * t + Math.cos(angle) * spiralRadius;
        var pz = z1 + dz * t + Math.sin(angle) * spiralRadius;
        var py = y1 + (y2 - y1) * t;

        pts.push({
            x: Math.round(px),
            y: Math.round(py),
            z: Math.round(pz),
            rx: rx,
            ry: ry
        });
    }
    return pts;
}

function buildCrimsonCraterSurface(lvl, cx, surfaceY, cz, lvl1Y) {
    var outerRadius = 38;

    for (var dx = -outerRadius; dx <= outerRadius; dx++) {
        for (var dz = -outerRadius; dz <= outerRadius; dz++) {
            var dist = Math.sqrt(dx * dx + dz * dz);
            var noise = Math.sin(dx * 0.25) * 3.2 + Math.cos(dz * 0.25) * 3.2;
            if (dist > outerRadius + noise) continue;

            var wx = cx + dx;
            var wz = cz + dz;

            if (dist > 18.0 + noise * 0.4) {
                for (var y = surfaceY - 5; y <= surfaceY + 1; y++) {
                    var id = getBlkId(lvl, wx, y, wz);
                    if (id !== 'minecraft:air' && id !== 'minecraft:bedrock') {
                        setBlk(lvl, wx, y, wz, pickCrimsonOuterBlock());
                    }
                }
                if (Math.random() < 0.08) {
                    var spikeH = 4 + Math.floor(Math.random() * 9);
                    for (var h = 1; h <= spikeH; h++) {
                        setBlk(lvl, wx, surfaceY + h, wz, pickCrimsonOrganicBlock());
                    }
                }
            } else {
                var craterDepth = Math.floor((18.5 - dist) * 1.4);
                var floorY = Math.max(lvl1Y + 6, surfaceY - craterDepth - 6);

                for (var y2 = floorY - 5; y2 < floorY; y2++) {
                    setBlk(lvl, wx, y2, wz, pickCrimsonInnerBlock());
                }
                for (var y3 = floorY; y3 <= surfaceY + 20; y3++) {
                    setBlk(lvl, wx, y3, wz, 'minecraft:air');
                }
            }
        }
    }

    for (var dz2 = -12; dz2 <= 12; dz2++) {
        for (var dy = 0; dy <= 16; dy++) {
            var archDist = Math.sqrt((dz2 * dz2) / 144.0 + (dy * dy) / 256.0);
            var wx2 = cx - 17;
            if (archDist >= 0.72 && archDist <= 1.05) {
                for (var tx = -2; tx <= 2; tx++) {
                    setBlk(lvl, wx2 + tx, surfaceY + dy, cz + dz2, pickCrimsonInnerBlock());
                }
            }
        }
    }
}

function clearCraterMouthAir(lvl, cx, surfaceY, cz, lvl1Y) {
    for (var dx = -22; dx <= 16; dx++) {
        for (var dz = -16; dz <= 16; dz++) {
            var dist = Math.sqrt(dx * dx + dz * dz);
            if (dist <= 16.5) {
                var craterDepth = Math.floor((17.0 - dist) * 1.4);
                var floorY = Math.max(lvl1Y + 4, surfaceY - craterDepth - 6);
                for (var y = floorY; y <= surfaceY + 18; y++) {
                    setBlk(lvl, cx + dx, y, cz + dz, 'minecraft:air');
                }
            }
        }
    }
}

function paintTunnelShell(lvl, pts) {
    for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        var rx = p.rx + 2;
        var ry = p.ry + 2;
        var cy = p.y + p.ry - 1;

        for (var dx = -rx; dx <= rx; dx++) {
            for (var dy = -ry; dy <= ry; dy++) {
                for (var dz = -rx; dz <= rx; dz++) {
                    var normY = (dy < 0) ? dy / (p.ry - 0.5) : dy / p.ry;
                    var distSq = ((dx * dx) / (p.rx * p.rx)) + (normY * normY) + ((dz * dz) / (p.rx * p.rx));
                    if (distSq > 1.0 && distSq <= 1.65) {
                        var id = getBlkId(lvl, p.x + dx, cy + dy, p.z + dz);
                        if (id !== 'minecraft:bedrock') {
                            setBlk(lvl, p.x + dx, cy + dy, p.z + dz, dy <= -p.ry + 1 ? pickDungeonFloorBlock() : pickCrimsonInnerBlock());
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
                        setBlk(lvl, p.x + dx, cy + dy, p.z + dz, 'minecraft:air');
                    }
                }
            }
        }
    }
}

function decorateTunnelDetails(lvl, pts) {
    for (var i = 6; i < pts.length - 6; i++) {
        var p = pts[i];
        if (i % 8 === 0) {
            setBlk(lvl, p.x, p.y + p.ry * 2 - 1, p.z, 'minecraft:shroomlight');
            setBlk(lvl, p.x + p.rx, p.y + 1, p.z, 'minecraft:crying_obsidian');
            setBlk(lvl, p.x - p.rx, p.y + 1, p.z, 'minecraft:crying_obsidian');
        }
        if (Math.random() < 0.25) {
            var ox = p.x + (Math.random() < 0.5 ? -2 : 2);
            var oz = p.z + (Math.random() < 0.5 ? -2 : 2);
            var topY = p.y + p.ry * 2 - 2;
            if (getBlkId(lvl, ox, topY, oz) === 'minecraft:air') {
                setBlk(lvl, ox, topY, oz, 'minecraft:nether_wart_block');
                if (Math.random() < 0.5 && getBlkId(lvl, ox, topY - 1, oz) === 'minecraft:air') {
                    setBlk(lvl, ox, topY - 1, oz, 'minecraft:weeping_vines');
                }
            }
        }
        if (Math.random() < 0.20) {
            var gx = p.x + (Math.random() < 0.5 ? -(p.rx - 1) : (p.rx - 1));
            var gz = p.z + (Math.random() < 0.5 ? -1 : 1);
            if (getBlkId(lvl, gx, p.y, gz) === 'minecraft:air') {
                setBlk(lvl, gx, p.y - 1, gz, Math.random() < 0.5 ? 'minecraft:magma_block' : 'minecraft:amethyst_block');
                if (Math.random() < 0.4) {
                    setBlk(lvl, gx, p.y, gz, 'minecraft:amethyst_cluster');
                }
            }
        }
    }
}

// =========================================================================
// CASCARÓN Y VACIADO DE SALAS CON FORMAS VARIADAS
// =========================================================================
function paintShapedRoomShell(lvl, rm) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;

    for (var dx = -halfX - 2; dx <= halfX + 2; dx++) {
        for (var dz = -halfZ - 2; dz <= halfZ + 2; dz++) {
            if (!isInsideRoomShell(rm, dx, dz)) continue;

            var edgeDistX = Math.abs(dx) / halfX;
            var edgeDistZ = Math.abs(dz) / halfZ;
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 3.5;
            var localCeiling = Math.max(floorY + 9, Math.round(floorY + height - archDrop));

            // Base profunda hasta -6 para soportar fosos hundidos sin abrir agujeros al vacío
            for (var y = floorY - 6; y < floorY; y++) {
                setBlk(lvl, cx + dx, y, cz + dz, pickDungeonFloorBlock());
            }

            var isWall = !isInsideRoomShape(rm, dx, dz);
            for (var y2 = floorY; y2 <= localCeiling + 2; y2++) {
                if (isWall || y2 >= localCeiling) {
                    if (getBlkId(lvl, cx + dx, y2, cz + dz) !== 'minecraft:air') {
                        setBlk(lvl, cx + dx, y2, cz + dz, pickCrimsonInnerBlock());
                    }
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
            var archDrop = (edgeDistX * edgeDistX + edgeDistZ * edgeDistZ) * 3.5;
            var localCeiling = Math.max(floorY + 9, Math.round(floorY + height - archDrop));

            for (var y = floorY; y < localCeiling; y++) {
                setBlk(lvl, cx + dx, y, cz + dz, 'minecraft:air');
            }
        }
    }
}

// =========================================================================
// CONSTRUCTORES DE RAMPAS ESCALONADAS Y PLATAFORMAS MULTINIVEL (ESTILO DOOM)
// =========================================================================
// Construye una rampa sólida con escaleras mirando en `dir` ('north', 'south', 'east', 'west')
// desde (startX, baseFloorY, startZ) subiendo `riseHeight` bloques
function buildRampStairway(lvl, startX, baseFloorY, startZ, riseHeight, width, dir) {
    var halfW = Math.floor(width / 2);

    for (var step = 0; step < riseHeight; step++) {
        var curY = baseFloorY + step;
        for (var w = -halfW; w <= halfW; w++) {
            var bx = startX;
            var bz = startZ;

            if (dir === 'east') {
                bx = startX + step;
                bz = startZ + w;
            } else if (dir === 'west') {
                bx = startX - step;
                bz = startZ + w;
            } else if (dir === 'south') {
                bx = startX + w;
                bz = startZ + step;
            } else if (dir === 'north') {
                bx = startX + w;
                bz = startZ - step;
            }

            // Relleno sólido debajo de cada peldaño
            for (var fy = baseFloorY; fy < curY; fy++) {
                setBlk(lvl, bx, fy, bz, 'minecraft:polished_blackstone_bricks');
            }
            // Peldaño con escalera orientada hacia arriba
            setStair(lvl, bx, curY, bz, 'minecraft:polished_blackstone_stairs', dir);

            // Despejar aire 5 bloques arriba de la rampa para caminar sin golpear techo
            for (var ay = curY + 1; ay <= curY + 5; ay++) {
                setBlk(lvl, bx, ay, bz, 'minecraft:air');
            }
        }
    }
}

// Construye una plataforma elevada rellenando desde floorY hasta topY
function buildElevatedPlatform(lvl, rm, minX, maxX, minZ, maxZ, topY) {
    var cx = rm.x, floorY = rm.y, cz = rm.z;
    for (var dx = minX; dx <= maxX; dx++) {
        for (var dz = minZ; dz <= maxZ; dz++) {
            // Deja margen de 1 bloque respecto al borde de la forma para no romper paredes
            if (!isInsideRoomShape({ hx: rm.hx - 1, hz: rm.hz - 1, shape: rm.shape }, dx, dz)) continue;

            for (var y = floorY; y < topY; y++) {
                setBlk(lvl, cx + dx, y, cz + dz, (y === topY - 1) ? 'minecraft:deepslate_bricks' : 'minecraft:blackstone');
            }
            setBlk(lvl, cx + dx, topY, cz + dz, pickDungeonFloorBlock());
            for (var ay = topY + 1; ay <= topY + 6; ay++) {
                setBlk(lvl, cx + dx, ay, cz + dz, 'minecraft:air');
            }
        }
    }
}

// Construye un foso hundido de 3 bloques de profundidad con rampa de salida
function buildSunkenPit(lvl, cx, floorY, cz, rx, rz) {
    var pitFloor = floorY - 3;
    for (var dx = -rx; dx <= rx; dx++) {
        for (var dz = -rz; dz <= rz; dz++) {
            for (var y = pitFloor - 2; y < pitFloor; y++) {
                setBlk(lvl, cx + dx, y, cz + dz, 'minecraft:blackstone');
            }
            for (var ay = pitFloor; ay < floorY; ay++) {
                setBlk(lvl, cx + dx, ay, cz + dz, 'minecraft:air');
            }
        }
    }
    // Rampas de salida desde el foso hacia Norte y Sur
    buildRampStairway(lvl, cx, pitFloor, cz - rz - 2, 3, 5, 'north');
    buildRampStairway(lvl, cx, pitFloor, cz + rz + 2, 3, 5, 'south');
}

function buildArenaVerticalityAndProps(lvl, rm) {
    if (rm.type === 'boss') return;

    var cx = rm.x, floorY = rm.y, cz = rm.z;
    var halfX = rm.hx, height = rm.h, halfZ = rm.hz;
    var chestY = floorY;

    // -------------------------------------------------------------------------
    // APLICAR ARQUITECTURA MULTINIVEL SEGÚN EL LAYOUT DE CADA SALA
    // -------------------------------------------------------------------------
    if (rm.layout === 'terraces') {
        // Dos terrazas elevadas (+3 bloques) a los lados Norte y Sur + 4 rampas de subida
        var platZStart = Math.max(9, halfZ - 11);
        var platZEnd = halfZ - 2;
        var platXSpan = Math.max(10, halfX - 8);

        buildElevatedPlatform(lvl, rm, -platXSpan, platXSpan, -platZEnd, -platZStart, floorY + 2);
        buildElevatedPlatform(lvl, rm, -platXSpan, platXSpan, platZStart, platZEnd, floorY + 2);

        // Rampas subiendo hacia la terraza Norte y terraza Sur
        buildRampStairway(lvl, cx - 6, floorY, cz - platZStart + 3, 3, 4, 'north');
        buildRampStairway(lvl, cx + 6, floorY, cz - platZStart + 3, 3, 4, 'north');
        buildRampStairway(lvl, cx - 6, floorY, cz + platZStart - 3, 3, 4, 'south');
        buildRampStairway(lvl, cx + 6, floorY, cz + platZStart - 3, 3, 4, 'south');

    } else if (rm.layout === 'centerHigh') {
        // Gran ciudadela / plataforma central elevada (+3 bloques) con 4 rampas cardinales
        var cRx = Math.min(10, Math.floor(halfX * 0.45));
        var cRz = Math.min(10, Math.floor(halfZ * 0.45));
        buildElevatedPlatform(lvl, rm, -cRx, cRx, -cRz, cRz, floorY + 2);

        // 4 Rampas subiendo desde el anillo inferior hacia la plataforma central
        buildRampStairway(lvl, cx - cRx - 3, floorY, cz, 3, 5, 'east');
        buildRampStairway(lvl, cx + cRx + 3, floorY, cz, 3, 5, 'west');
        buildRampStairway(lvl, cx, floorY, cz - cRz - 3, 3, 5, 'south');
        buildRampStairway(lvl, cx, floorY, cz + cRz + 3, 3, 5, 'north');

        chestY = floorY + 3; // El cofre queda en la cima de la plataforma central

    } else if (rm.layout === 'splitTier') {
        // Mitad Este de la arena elevada a +4 bloques con dos rampas anchas + balcón superior a +7
        var splitStart = 3;
        var splitEnd = halfX - 3;
        var splitZ = Math.max(10, halfZ - 6);
        buildElevatedPlatform(lvl, rm, splitStart, splitEnd, -splitZ, splitZ, floorY + 3);

        // Dos rampas anchas subiendo de Oeste a Este
        buildRampStairway(lvl, cx + splitStart - 4, floorY, cz - 7, 4, 5, 'east');
        buildRampStairway(lvl, cx + splitStart - 4, floorY, cz + 7, 4, 5, 'east');

        // Segundo nivel superior (+6 bloques) al fondo Este con su propia rampa
        if (halfX >= 25) {
            buildElevatedPlatform(lvl, rm, splitStart + 10, splitEnd, -splitZ + 4, splitZ - 4, floorY + 6);
            buildRampStairway(lvl, cx + splitStart + 7, floorY + 4, cz, 3, 5, 'east');
            chestY = floorY + 7;
        } else {
            chestY = floorY + 4;
        }

    } else if (rm.layout === 'pitBridge') {
        // Foso de combate hundido (-3 bloques) con puente central elevado y rampas laterales
        var pitRx = Math.min(11, Math.floor(halfX * 0.45));
        var pitRz = Math.min(11, Math.floor(halfZ * 0.45));
        buildSunkenPit(lvl, cx, floorY, cz, pitRx, pitRz);

        // Puente central cruzando sobre el foso de Oeste a Este
        for (var bx = -pitRx - 1; bx <= pitRx + 1; bx++) {
            for (var bz = -2; bz <= 2; bz++) {
                setBlk(lvl, cx + bx, floorY - 1, cz + bz, 'minecraft:polished_blackstone_bricks');
                if (Math.abs(bz) === 2) {
                    setBlk(lvl, cx + bx, floorY, cz + bz, 'minecraft:polished_blackstone_wall');
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // PILARES TÁCTICOS, LUCES Y COFRES
    // -------------------------------------------------------------------------
    var pOffX = Math.max(8, Math.floor(halfX * 0.58));
    var pOffZ = Math.max(8, Math.floor(halfZ * 0.58));
    var pillarCoords = [
        [cx - pOffX, cz - pOffZ],
        [cx + pOffX, cz - pOffZ],
        [cx - pOffX, cz + pOffZ],
        [cx + pOffX, cz + pOffZ]
    ];

    for (var i = 0; i < pillarCoords.length; i++) {
        var px = pillarCoords[i][0];
        var pz = pillarCoords[i][1];
        if (isInsideRoomShape({ hx: halfX - 3, hz: halfZ - 3, shape: rm.shape }, px - cx, pz - cz)) {
            buildArenaPillar(lvl, px, floorY, pz, height - 4);
        }
    }

    // Iluminación en el techo
    setBlk(lvl, cx, floorY + height - 2, cz, 'minecraft:shroomlight');
    setBlk(lvl, cx - pOffX, floorY + height - 4, cz, 'minecraft:shroomlight');
    setBlk(lvl, cx + pOffX, floorY + height - 4, cz, 'minecraft:shroomlight');

    ARENA_SPAWN_CENTERS.push([cx, chestY + 1, cz]);

    if (rm.type === 'key') {
        for (var dx = -3; dx <= 3; dx++) {
            for (var dz = -3; dz <= 3; dz++) {
                setBlk(lvl, cx + dx, chestY - 1, cz + dz, 'minecraft:crying_obsidian');
            }
        }
        for (var dx2 = -1; dx2 <= 1; dx2++) {
            for (var dz2 = -1; dz2 <= 1; dz2++) {
                setBlk(lvl, cx + dx2, chestY, cz + dz2, 'minecraft:budding_amethyst');
            }
        }
        placeMarkedChest(lvl, cx, chestY + 1, cz);
        KEY_CHEST_POS = [cx, chestY + 1, cz];
    } else if (rm.chest) {
        var targetChestX = (rm.layout === 'splitTier') ? (cx + halfX - 6) : cx;
        placeMarkedChest(lvl, targetChestX, chestY, cz);
        if (rm.dbl) {
            placeMarkedChest(lvl, targetChestX, chestY, cz + 2);
        }
    }
}

function buildArenaPillar(lvl, px, floorY, pz, h) {
    for (var dx = -1; dx <= 1; dx++) {
        for (var dz = -1; dz <= 1; dz++) {
            var corner = Math.abs(dx) == 1 && Math.abs(dz) == 1;
            for (var y = 0; y < h; y++) {
                if (corner && y > 2 && y < h - 3) continue;
                setBlk(lvl, px + dx, floorY + y, pz + dz, y % 3 === 0 ? 'minecraft:gilded_blackstone' : 'minecraft:deepslate_bricks');
            }
        }
    }
    setBlk(lvl, px, floorY + 4, pz, 'minecraft:shroomlight');
}

// =========================================================================
// SUPER HABITACIÓN FINAL MULTINIVEL (76x76) + PORTÓN + CÁMARA DEL TESORO
// =========================================================================
function buildBossInteriorAndTreasure(lvl, bossRm) {
    var cx = bossRm.x, floorY = bossRm.y, cz = bossRm.z;
    var halfX = bossRm.hx, height = bossRm.h, halfZ = bossRm.hz;

    // 1. Gradas / Balcones laterales elevados (+4 bloques) en Norte y Sur con rampas
    buildElevatedPlatform(lvl, bossRm, -18, 18, -halfZ + 3, -halfZ + 12, floorY + 3);
    buildElevatedPlatform(lvl, bossRm, -18, 18, halfZ - 12, halfZ - 3, floorY + 3);
    buildRampStairway(lvl, cx - 10, floorY, cz - halfZ + 16, 4, 5, 'north');
    buildRampStairway(lvl, cx + 10, floorY, cz - halfZ + 16, 4, 5, 'north');
    buildRampStairway(lvl, cx - 10, floorY, cz + halfZ - 16, 4, 5, 'south');
    buildRampStairway(lvl, cx + 10, floorY, cz + halfZ - 16, 4, 5, 'south');

    // 2. Plataforma elevada frente al Portón del Tesoro (+3 bloques) con gran rampa central
    buildElevatedPlatform(lvl, bossRm, halfX - 13, halfX - 2, -12, 12, floorY + 2);
    buildRampStairway(lvl, cx + halfX - 16, floorY, cz, 3, 7, 'east');

    // 3. 6 Columnas colosales
    var pOffX = halfX - 12;
    var pOffZ = halfZ - 12;
    var cols = [
        [cx - pOffX, cz - pOffZ], [cx + pOffX, cz - pOffZ],
        [cx - pOffX, cz + pOffZ], [cx + pOffX, cz + pOffZ],
        [cx, cz - pOffZ + 4],     [cx, cz + pOffZ - 4]
    ];
    for (var c = 0; c < cols.length; c++) {
        buildArenaPillar(lvl, cols[c][0], floorY, cols[c][1], height - 5);
    }

    // 4. Colmena / Nido gigante de los Cor en el centro
    for (var dx = -8; dx <= 8; dx++) {
        for (var dz = -8; dz <= 8; dz++) {
            var d = Math.sqrt(dx * dx + dz * dz);
            if (d <= 8.2) {
                setBlk(lvl, cx + dx, floorY, cz + dz, 'minecraft:purple_glazed_terracotta');
                if (d >= 6.4) {
                    setBlk(lvl, cx + dx, floorY + 1, cz + dz, 'minecraft:crying_obsidian');
                }
            }
        }
    }
    setBlk(lvl, cx, floorY, cz, 'minecraft:beacon');
    BOSS_ARENA_CENTER = [cx, floorY + 1, cz];

    // 5. Cámara del Tesoro de 32x32 al Este de la Super Habitación (al nivel +3 de la plataforma del portón)
    var doorX = cx + halfX;
    var treasureFloorY = floorY + 3;
    var treasureRm = { x: doorX + 17, y: treasureFloorY, z: cz, hx: 16, h: 13, hz: 16, shape: 'octagon', chest: false, dbl: false, type: 'treasure' };
    paintShapedRoomShell(lvl, treasureRm);
    carveShapedRoomAir(lvl, treasureRm);

    // 6. Portón Monumental Sellado entre la plataforma de la Super Habitación y la Cámara del Tesoro
    TREASURE_DOOR_CENTER = [doorX, treasureFloorY, cz];
    for (var dx2 = -2; dx2 <= 2; dx2++) {
        for (var dz2 = -4; dz2 <= 4; dz2++) {
            for (var dy = 0; dy <= 7; dy++) {
                var isFrame = Math.abs(dz2) === 4 || dy === 7;
                if (dx2 === 0 || isFrame) {
                    setBlk(lvl, doorX + dx2, treasureFloorY + dy, cz + dz2, isFrame ? 'minecraft:reinforced_deepslate' : 'minecraft:iron_bars');
                } else {
                    setBlk(lvl, doorX + dx2, treasureFloorY + dy, cz + dz2, 'minecraft:air');
                }
            }
        }
    }

    // 7. Altar del mejor loot con 3 cofres marcados
    for (var dz3 = -4; dz3 <= 4; dz3++) {
        setBlk(lvl, treasureRm.x + 6, treasureFloorY, cz + dz3, 'minecraft:gilded_blackstone');
    }
    placeMarkedChest(lvl, treasureRm.x + 6, treasureFloorY + 1, cz - 2);
    placeMarkedChest(lvl, treasureRm.x + 6, treasureFloorY + 1, cz);
    placeMarkedChest(lvl, treasureRm.x + 6, treasureFloorY + 1, cz + 2);
}

function placeMarkedChest(lvl, x, y, z) {
    setBlk(lvl, x, y - 1, z, 'minecraft:lodestone');
    setBlk(lvl, x, y, z, 'minecraft:chest');
    ARENA_CHEST_POSITIONS.push([x, y, z]);
}

function pickCrimsonOuterBlock() {
    var r = Math.random();
    if (r < 0.45) return 'minecraft:crimson_nylium';
    if (r < 0.75) return 'minecraft:netherrack';
    if (r < 0.90) return 'minecraft:blackstone';
    return 'minecraft:gilded_blackstone';
}

function pickCrimsonInnerBlock() {
    var r = Math.random();
    if (r < 0.40) return 'minecraft:blackstone';
    if (r < 0.70) return 'minecraft:deepslate';
    if (r < 0.85) return 'minecraft:crimson_hyphae';
    if (r < 0.95) return 'minecraft:crying_obsidian';
    return 'minecraft:shroomlight';
}

function pickCrimsonOrganicBlock() {
    var r = Math.random();
    if (r < 0.50) return 'minecraft:nether_wart_block';
    if (r < 0.80) return 'minecraft:crimson_stem';
    return 'minecraft:shroomlight';
}

function pickDungeonFloorBlock() {
    var r = Math.random();
    if (r < 0.55) return 'minecraft:polished_blackstone_bricks';
    if (r < 0.85) return 'minecraft:deepslate_tiles';
    return 'minecraft:cracked_polished_blackstone_bricks';
}