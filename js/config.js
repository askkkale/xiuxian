// 全局配置（15境126小层、灵石公式、世界词库、测试倍率，全部集中配置）
window.XIUXIAN_CONFIG = (function () {
  const REALMS = [
    { index: 1,  name: '炼气', layers: 9, beastLevel: 1,  equipQuality: '凡品',      coeff: 1.0,  tribulationAuraMin: 0.8, basePower: 100 },
    { index: 2,  name: '筑基', layers: 9, beastLevel: 2,  equipQuality: '凡品/灵品', coeff: 1.4,  tribulationAuraMin: 0.9, basePower: 260 },
    { index: 3,  name: '金丹', layers: 9, beastLevel: 3,  equipQuality: '灵品',      coeff: 2.0,  tribulationAuraMin: 1.0, basePower: 600 },
    { index: 4,  name: '元婴', layers: 9, beastLevel: 4,  equipQuality: '灵品/宝品', coeff: 3.0,  tribulationAuraMin: 1.0, basePower: 1300 },
    { index: 5,  name: '化神', layers: 9, beastLevel: 5,  equipQuality: '宝品',      coeff: 4.5,  tribulationAuraMin: 1.1, basePower: 2600 },
    { index: 6,  name: '炼虚', layers: 9, beastLevel: 6,  equipQuality: '宝品/玄品', coeff: 6.8,  tribulationAuraMin: 1.1, basePower: 5000 },
    { index: 7,  name: '合体', layers: 9, beastLevel: 7,  equipQuality: '玄品',      coeff: 10.0, tribulationAuraMin: 1.2, basePower: 9200 },
    { index: 8,  name: '大乘', layers: 9, beastLevel: 8,  equipQuality: '玄品/仙品', coeff: 15.0, tribulationAuraMin: 1.2, basePower: 16500 },
    { index: 9,  name: '渡劫', layers: 9, beastLevel: 9,  equipQuality: '仙品',      coeff: 22.0, tribulationAuraMin: 1.3, basePower: 29000 },
    { index: 10, name: '飞仙', layers: 9, beastLevel: 10, equipQuality: '仙品',      coeff: 32.0, tribulationAuraMin: 1.3, basePower: 50000 },
    { index: 11, name: '玄仙', layers: 9, beastLevel: 11, equipQuality: '仙品/圣品', coeff: 46.0, tribulationAuraMin: 1.4, basePower: 85000 },
    { index: 12, name: '金仙', layers: 9, beastLevel: 12, equipQuality: '圣品',      coeff: 65.0, tribulationAuraMin: 1.4, basePower: 140000 },
    { index: 13, name: '大罗', layers: 9, beastLevel: 13, equipQuality: '圣品',      coeff: 92.0, tribulationAuraMin: 1.5, basePower: 230000 },
    { index: 14, name: '圣人', layers: 9, beastLevel: 14, equipQuality: '圣品/帝品', coeff: 130.0, tribulationAuraMin: 1.5, basePower: 380000 },
    { index: 15, name: '仙帝', layers: 1, beastLevel: 15, equipQuality: '帝品',      coeff: 200.0, tribulationAuraMin: 1.6, basePower: 800000 },
  ];

  const REALM_MAP = {};
  REALMS.forEach((r) => { REALM_MAP[r.index] = r; });

  function getRealm(idx) {
    return REALM_MAP[idx] || REALMS[0];
  }

  function getGlobalLayerIndex(realmIndex, layer) {
    if (realmIndex >= 15) return 126;
    return (realmIndex - 1) * 9 + (layer - 1);
  }

  function getRequiredCultivation(realmIndex, layer) {
    const realm = getRealm(realmIndex);
    if (realmIndex >= 15) return 0;
    const globalIdx = getGlobalLayerIndex(realmIndex, layer);
    return Math.floor(100 * Math.pow(globalIdx + 1, 1.5) * realm.coeff);
  }

  function getBaseCultivationPerSec(realmIndex) {
    return 1 + 0.5 * Math.pow(realmIndex, 1.8);
  }

  function getBaseSpiritStonePerSec(realmIndex) {
    return 0.5 * Math.pow(realmIndex, 1.5);
  }

  function getRealmBasePower(realmIndex, layer) {
    const realm = getRealm(realmIndex);
    if (realmIndex >= 15) return realm.basePower;
    return Math.floor(realm.basePower * (1 + (layer - 1) * 0.1));
  }

  function formatRealmLabel(realmIndex, layer) {
    const realm = getRealm(realmIndex);
    return realmIndex >= 15 ? realm.name : `${realm.name} ${layer} 层`;
  }

  return {
    // 后期切联机时：将 USE_LOCAL_ENGINE 改为 false 并填写 SERVER_BASE_URL 即可复用全部前端界面
    USE_LOCAL_ENGINE: true,
    SERVER_BASE_URL: '',

    OFFLINE_CAP_SECONDS: 12 * 3600,
    SPAWN: {
      GUARANTEED_PIONEER_COUNT: 10,
      NOVICE_PIONEER_MIN_BEAST_LEVEL: 1,
      NOVICE_PIONEER_MAX_BEAST_LEVEL: 2,
      EXISTING_LOCATION_PROBABILITY: 0.7,
      MIN_SPOTS_PER_LOCATION: 3,
      MAX_SPOTS_PER_LOCATION: 8,
      SPOT_AURA_MIN_FACTOR: 0.7,
      SPOT_AURA_MAX_FACTOR: 1.3,
      MIN_NEIGHBORS: 1,
      MAX_NEIGHBORS: 2,
      MIN_BEAST_LEVEL: 1,
      MAX_BEAST_LEVEL: 14,
    },
    LOCATION_PREFIXES: [
      '青云', '太白', '落霞', '灵虚', '玄天', '碧海', '苍梧', '紫霄',
      '寒霜', '赤焰', '幽篁', '扶摇', '昆仑', '蓬莱', '天柱', '九华',
      '孤月', '鸣沙', '栖凤', '卧龙', '藏剑', '流云', '听涛', '归墟',
    ],
    LOCATION_SUFFIXES: [
      '山', '谷', '岭', '峰', '原', '潭', '岛', '林',
      '崖', '川', '泽', '墟', '洞天', '秘境', '古原', '灵脉',
    ],
    SPOT_SUFFIXES: ['山顶', '崖边', '林间', '溪畔', '洞府', '石台', '古亭', '灵泉'],
    AURA_TIERS: [
      { tier: 1, label: '稀薄', aura: 0.8 },
      { tier: 2, label: '平庸', aura: 1.0 },
      { tier: 3, label: '充沛', aura: 1.2 },
      { tier: 4, label: '浓郁', aura: 1.4 },
      { tier: 5, label: '仙脉', aura: 1.6 },
    ],
    RESOURCE_TYPES: [
      { key: 'herbs', label: '灵药药材' },
      { key: 'ores', label: '灵矿矿石' },
      { key: 'spring', label: '灵泉髓液' },
      { key: 'ruins', label: '上古遗迹' },
    ],
    REALMS,
    getRealm,
    getGlobalLayerIndex,
    getRequiredCultivation,
    getBaseCultivationPerSec,
    getBaseSpiritStonePerSec,
    getRealmBasePower,
    formatRealmLabel,
  };
})();
