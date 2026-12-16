// 本地单机模拟引擎（严格对齐联机 API 契约，数据持久化到 localStorage）
// 后期切真实联机时，前端无需重写，只需把请求从本地引擎切到后端 API
window.XIUXIAN_ENGINE = (function () {
  const STORAGE_KEY = 'xiuxian_local_db_v1';
  const CFG = window.XIUXIAN_CONFIG;
  const RNG = window.XIUXIAN_RNG;

  function nowSec() {
    return Math.floor(Date.now() / 1000);
  }

  function createEmptyDB() {
    const ts = nowSec();
    return {
      seq: { user: 1, world: 1, player: 1, location: 1, spot: 1, event: 1 },
      timeScale: 1,
      users: [],
      worlds: [
        {
          id: 1,
          status: 'active',
          created_at: ts,
          ended_at: null,
          emperor_player_id: null,
          countdown_end_at: null,
          total_extended_seconds: 0,
          rng_seed: RNG.generateSeed(),
        },
      ],
      players: [],
      locations: [],
      location_edges: [],
      spots: [],
      player_events: [],
    };
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.worlds) && parsed.worlds.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('读取本地存档失败，将初始化新世界', e);
    }
    const db = createEmptyDB();
    saveDB(db);
    return db;
  }

  function saveDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function nextId(db, key) {
    db.seq[key] = (db.seq[key] || 0) + 1;
    return db.seq[key];
  }

  function getActiveWorld(db) {
    return db.worlds.find((w) => w.status === 'active') || db.worlds[0];
  }

  function pickUniqueLocationName(db, worldId, rng) {
    const used = new Set(db.locations.filter((l) => l.world_id === worldId).map((l) => l.name));
    for (let i = 0; i < 60; i++) {
      const name = rng.pick(CFG.LOCATION_PREFIXES) + rng.pick(CFG.LOCATION_SUFFIXES);
      if (!used.has(name)) return name;
    }
    return `${rng.pick(CFG.LOCATION_PREFIXES)}${rng.pick(CFG.LOCATION_SUFFIXES)}·${used.size + 1}`;
  }

  function createNewLocation(db, worldId, pioneerPlayerId, options) {
    const seed = RNG.generateSeed();
    const rng = RNG.createRng(seed);
    const spawnCfg = CFG.SPAWN;
    const existingLocs = db.locations.filter((l) => l.world_id === worldId);

    const auraTierObj = rng.pick(CFG.AURA_TIERS);
    const minBeast = options.minBeastLevel ?? spawnCfg.MIN_BEAST_LEVEL;
    const maxBeast = options.maxBeastLevel ?? spawnCfg.MAX_BEAST_LEVEL;
    const beastLevel = rng.randInt(minBeast, maxBeast);
    const resourceObj = rng.pick(CFG.RESOURCE_TYPES);
    const name = pickUniqueLocationName(db, worldId, rng);

    const locId = nextId(db, 'location');
    const loc = {
      id: locId,
      world_id: worldId,
      name,
      aura_tier: auraTierObj.tier,
      aura: auraTierObj.aura,
      beast_level: beastLevel,
      resource_type: resourceObj.key,
      pioneer_player_id: pioneerPlayerId,
      rng_seed: seed,
      created_at: nowSec(),
    };
    db.locations.push(loc);

    // 连接 1~2 个相邻地点
    if (existingLocs.length > 0) {
      const targetCnt = Math.min(existingLocs.length, rng.randInt(spawnCfg.MIN_NEIGHBORS, spawnCfg.MAX_NEIGHBORS));
      const pool = existingLocs.map((l) => l.id);
      for (let i = 0; i < targetCnt; i++) {
        const pickIdx = rng.randInt(0, pool.length - 1);
        const nbId = pool.splice(pickIdx, 1)[0];
        db.location_edges.push({ world_id: worldId, location_id: locId, neighbor_id: nbId });
        db.location_edges.push({ world_id: worldId, location_id: nbId, neighbor_id: locId });
      }
    }

    // 生成 3~8 个点位
    const spotCnt = rng.randInt(spawnCfg.MIN_SPOTS_PER_LOCATION, spawnCfg.MAX_SPOTS_PER_LOCATION);
    const suffixPool = [...CFG.SPOT_SUFFIXES];
    const createdSpots = [];
    for (let i = 0; i < spotCnt; i++) {
      const sIdx = rng.randInt(0, suffixPool.length - 1);
      const suffix = suffixPool.splice(sIdx, 1)[0] || `灵台${i + 1}`;
      const factor = rng.randFloat(spawnCfg.SPOT_AURA_MIN_FACTOR, spawnCfg.SPOT_AURA_MAX_FACTOR);
      const spotAura = Math.max(0.1, Math.round(auraTierObj.aura * factor * 10) / 10);
      const spot = {
        id: nextId(db, 'spot'),
        world_id: worldId,
        location_id: locId,
        name: `${name}·${suffix}`,
        aura: spotAura,
        player_id: null,
      };
      db.spots.push(spot);
      createdSpots.push(spot);
    }

    return { location: loc, spots: createdSpots };
  }

  function spawnPlayer(db, worldId, player) {
    const spawnCfg = CFG.SPAWN;
    const rng = RNG.createRng(RNG.generateSeed());
    const worldLocs = db.locations.filter((l) => l.world_id === worldId);
    const totalPlayers = db.players.filter((p) => p.world_id === worldId).length;
    const isGuaranteedPioneer = worldLocs.length === 0 || totalPlayers <= spawnCfg.GUARANTEED_PIONEER_COUNT;

    let targetLocId = null;
    let targetSpot = null;
    let spawnedByPioneer = false;

    if (isGuaranteedPioneer) {
      const created = createNewLocation(db, worldId, player.id, {
        minBeastLevel: spawnCfg.NOVICE_PIONEER_MIN_BEAST_LEVEL,
        maxBeastLevel: spawnCfg.NOVICE_PIONEER_MAX_BEAST_LEVEL,
      });
      targetLocId = created.location.id;
      targetSpot = created.spots[0];
      spawnedByPioneer = true;
    } else {
      if (rng.chance(spawnCfg.EXISTING_LOCATION_PROBABILITY)) {
        const safeLocs = worldLocs.filter((l) => {
          if (l.beast_level > player.realm_index) return false;
          return db.spots.some((s) => s.world_id === worldId && s.location_id === l.id && s.player_id === null);
        });
        if (safeLocs.length > 0) {
          const chosen = rng.pick(safeLocs);
          const freeSpots = db.spots.filter((s) => s.world_id === worldId && s.location_id === chosen.id && s.player_id === null);
          targetLocId = chosen.id;
          targetSpot = rng.pick(freeSpots);
        }
      }
      if (!targetLocId) {
        const created = createNewLocation(db, worldId, player.id, {
          minBeastLevel: spawnCfg.NOVICE_PIONEER_MIN_BEAST_LEVEL,
          maxBeastLevel: player.realm_index <= 2 ? spawnCfg.NOVICE_PIONEER_MAX_BEAST_LEVEL : spawnCfg.MAX_BEAST_LEVEL,
        });
        targetLocId = created.location.id;
        targetSpot = created.spots[0];
        spawnedByPioneer = true;
      }
    }

    targetSpot.player_id = player.id;
    player.location_id = targetLocId;
    player.spot_id = targetSpot.id;
    return { spawnedByPioneer, locationId: targetLocId, spotId: targetSpot.id };
  }

  function settlePlayerInDB(db, player) {
    const currentSec = nowSec();
    const rawElapsed = Math.max(0, currentSec - player.last_settle_time);
    const scaledElapsed = rawElapsed * (db.timeScale || 1);
    const capped = scaledElapsed > CFG.OFFLINE_CAP_SECONDS;
    const effectiveSeconds = Math.min(scaledElapsed, CFG.OFFLINE_CAP_SECONDS);

    const spot = db.spots.find((s) => s.id === player.spot_id);
    const effectiveAura = spot ? spot.aura : 0.8;

    const baseCult = CFG.getBaseCultivationPerSec(player.realm_index);
    const baseStone = CFG.getBaseSpiritStonePerSec(player.realm_index);
    const cultivationPerSec = Number((baseCult * effectiveAura).toFixed(4));
    const spiritStonePerSec = Number((baseStone * effectiveAura).toFixed(4));

    let gainedCultivation = 0;
    let gainedSpiritStone = 0;

    if (player.status === 'cultivating' && effectiveSeconds > 0) {
      gainedCultivation = cultivationPerSec * effectiveSeconds;
      gainedSpiritStone = spiritStonePerSec * effectiveSeconds;
      player.cultivation += gainedCultivation;
      player.spirit_stone += gainedSpiritStone;
    }
    player.last_settle_time = currentSec;

    return {
      rates: { effectiveAura, cultivationPerSec, spiritStonePerSec },
      settlement: {
        rawSeconds: rawElapsed,
        effectiveSeconds: Number(effectiveSeconds.toFixed(2)),
        capped,
        gainedCultivation: Number(gainedCultivation.toFixed(2)),
        gainedSpiritStone: Number(gainedSpiritStone.toFixed(2)),
      },
    };
  }

  function buildRealmSnapshot(player) {
    const realm = CFG.getRealm(player.realm_index);
    const isEmperor = player.realm_index >= 15;
    const isAtBottleneck = !isEmperor && player.layer >= realm.layers;
    const requiredCultivation = CFG.getRequiredCultivation(player.realm_index, player.layer);
    const nextRealm = isEmperor ? null : CFG.getRealm(player.realm_index + 1);

    return {
      realmIndex: player.realm_index,
      realmName: realm.name,
      layer: player.layer,
      maxLayers: realm.layers,
      label: CFG.formatRealmLabel(player.realm_index, player.layer),
      requiredCultivation,
      canSmallBreakthrough: !isEmperor && !isAtBottleneck && player.cultivation >= requiredCultivation,
      isAtBottleneck,
      nextRealmName: nextRealm ? nextRealm.name : null,
      basePower: CFG.getRealmBasePower(player.realm_index, player.layer),
    };
  }

  function getUserByToken(db, token) {
    return db.users.find((u) => u.token === token) || null;
  }

  function getOrCreatePlayer(db, user) {
    const world = getActiveWorld(db);
    let player = db.players.find((p) => p.user_id === user.id && p.world_id === world.id);
    let spawnedByPioneer = false;
    if (!player) {
      const ts = nowSec();
      player = {
        id: nextId(db, 'player'),
        user_id: user.id,
        world_id: world.id,
        realm_index: 1,
        layer: 1,
        cultivation: 0,
        spirit_stone: 0,
        location_id: null,
        spot_id: null,
        last_settle_time: ts,
        last_event_settle_time: ts,
        title: '',
        status: 'cultivating',
        created_at: ts,
      };
      db.players.push(player);
      const sp = spawnPlayer(db, world.id, player);
      spawnedByPioneer = sp.spawnedByPioneer;
    }
    return { player, spawnedByPioneer };
  }

  // 统一本地 API 路由分发（与后端 REST 接口完全一致）
  function handleRequest(method, path, body, token) {
    const db = loadDB();

    if (method === 'GET' && path === '/api/world/state') {
      const world = getActiveWorld(db);
      return {
        worldId: world.id,
        status: world.status,
        locationCount: db.locations.filter((l) => l.world_id === world.id).length,
        playerCount: db.players.filter((p) => p.world_id === world.id).length,
        timeScale: db.timeScale || 1,
        accounts: db.users.map((u) => ({ username: u.username, token: u.token })),
      };
    }

    if (method === 'POST' && path === '/api/register') {
      const username = String((body && body.username) || '').trim();
      const password = String((body && body.password) || '');
      if (username.length < 2 || username.length > 20) throw new Error('道号长度需在 2~20 个字符之间');
      if (password.length < 4 || password.length > 64) throw new Error('密令长度需在 4~64 位之间');
      if (db.users.some((u) => u.username === username)) throw new Error('该道号已被占用，请更换道号');

      const user = {
        id: nextId(db, 'user'),
        username,
        password,
        token: `local_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        created_at: nowSec(),
      };
      db.users.push(user);
      const { player, spawnedByPioneer } = getOrCreatePlayer(db, user);
      const loc = db.locations.find((l) => l.id === player.location_id);
      saveDB(db);
      return {
        token: user.token,
        user: { id: user.id, username: user.username },
        spawn: {
          spawnedByPioneer,
          locationName: loc ? loc.name : '',
          beastLevel: loc ? loc.beast_level : 1,
        },
      };
    }

    if (method === 'POST' && path === '/api/login') {
      const username = String((body && body.username) || '').trim();
      const password = String((body && body.password) || '');
      const user = db.users.find((u) => u.username === username && u.password === password);
      if (!user) throw new Error('道号或密令错误');
      getOrCreatePlayer(db, user);
      saveDB(db);
      return { token: user.token, user: { id: user.id, username: user.username } };
    }

    // 以下接口需要登录态
    const user = getUserByToken(db, token);
    if (!user) {
      const err = new Error('未登录或会话失效');
      err.status = 401;
      throw err;
    }
    const { player } = getOrCreatePlayer(db, user);

    if (method === 'GET' && path === '/api/me') {
      const { rates, settlement } = settlePlayerInDB(db, player);
      saveDB(db);

      const loc = db.locations.find((l) => l.id === player.location_id);
      const spot = db.spots.find((s) => s.id === player.spot_id) || null;
      const resMap = {};
      CFG.RESOURCE_TYPES.forEach((r) => { resMap[r.key] = r.label; });

      const userByPlayerId = (pid) => {
        const p = db.players.find((x) => x.id === pid);
        if (!p) return null;
        const u = db.users.find((x) => x.id === p.user_id);
        return u ? u.username : null;
      };

      const locationSpots = loc
        ? db.spots
            .filter((s) => s.world_id === player.world_id && s.location_id === loc.id)
            .sort((a, b) => b.aura - a.aura)
            .map((s) => ({ ...s, occupant_name: s.player_id ? userByPlayerId(s.player_id) : null }))
        : [];

      const neighborIds = loc
        ? db.location_edges
            .filter((e) => e.world_id === player.world_id && e.location_id === loc.id)
            .map((e) => e.neighbor_id)
        : [];
      const neighbors = db.locations
        .filter((l) => neighborIds.includes(l.id))
        .map((l) => ({ id: l.id, name: l.name, aura: l.aura, beast_level: l.beast_level }));

      const logs = db.player_events
        .filter((e) => e.world_id === player.world_id && e.player_id === player.id)
        .slice(-10)
        .reverse();

      return {
        user: { id: user.id, username: user.username },
        player: {
          id: player.id,
          worldId: player.world_id,
          cultivation: Number(player.cultivation.toFixed(2)),
          spiritStone: Number(player.spirit_stone.toFixed(2)),
          status: player.status,
          title: player.title,
        },
        realm: buildRealmSnapshot(player),
        rates,
        settlement,
        location: loc
          ? {
              id: loc.id,
              name: loc.name,
              auraTier: loc.aura_tier,
              aura: loc.aura,
              beastLevel: loc.beast_level,
              resourceType: loc.resource_type,
              resourceLabel: resMap[loc.resource_type] || loc.resource_type,
              pioneerName: userByPlayerId(loc.pioneer_player_id) || '上古先贤',
              spots: locationSpots,
              neighbors,
            }
          : null,
        spot,
        logs,
        meta: {
          timeScale: db.timeScale || 1,
          offlineCapHours: CFG.OFFLINE_CAP_SECONDS / 3600,
        },
      };
    }

    if (method === 'POST' && path === '/api/breakthrough') {
      settlePlayerInDB(db, player);
      const realm = CFG.getRealm(player.realm_index);
      if (player.realm_index >= 15) throw new Error('你已证道仙帝，达此界至高之境');
      if (player.layer >= realm.layers) {
        const nextRealm = CFG.getRealm(player.realm_index + 1);
        throw new Error(`已达${realm.name}${realm.layers}层巅峰，突破至「${nextRealm.name}」必须进行大境渡劫`);
      }
      const need = CFG.getRequiredCultivation(player.realm_index, player.layer);
      if (player.cultivation < need) {
        throw new Error(`修为不足，还需 ${Math.ceil(need - player.cultivation)} 点修为`);
      }
      player.layer += 1;
      player.cultivation -= need;
      const newLabel = CFG.formatRealmLabel(player.realm_index, player.layer);
      db.player_events.push({
        id: nextId(db, 'event'),
        world_id: player.world_id,
        player_id: player.id,
        eventKey: 'small_breakthrough',
        result: { message: `灵气贯通周天，成功突破至「${newLabel}」！` },
        createdAt: nowSec(),
      });
      saveDB(db);
      return { message: `突破成功！当前境界：${newLabel}` };
    }

    throw new Error(`未知接口: ${method} ${path}`);
  }

  function setTimeScale(scale) {
    const db = loadDB();
    db.timeScale = Number(scale) || 1;
    saveDB(db);
    return db.timeScale;
  }

  function exportSaveText() {
    return localStorage.getItem(STORAGE_KEY) || '{}';
  }

  function resetAll() {
    localStorage.removeItem(STORAGE_KEY);
    loadDB();
  }

  return {
    handleRequest,
    setTimeScale,
    exportSaveText,
    resetAll,
  };
})();
