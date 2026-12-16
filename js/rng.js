// 可记录种子的随机数工具（Mulberry32）
window.XIUXIAN_RNG = (function () {
  function generateSeed() {
    return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
  }

  function createRng(seed) {
    let state = (Number(seed) >>> 0) || 1;
    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      seed: Number(seed) >>> 0,
      next,
      randInt(min, max) {
        if (max <= min) return min;
        return Math.floor(next() * (max - min + 1)) + min;
      },
      randFloat(min, max) {
        return next() * (max - min) + min;
      },
      pick(arr) {
        if (!arr || arr.length === 0) return null;
        return arr[Math.floor(next() * arr.length)];
      },
      chance(prob) {
        return next() < prob;
      },
    };
  }

  return { generateSeed, createRng };
})();
