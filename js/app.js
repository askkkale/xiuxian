// 前端主交互（通过统一 apiCall 屏蔽本地引擎与未来联机后端差异）
(function () {
  const TOKEN_KEY = 'xiuxian_token';
  const CFG = window.XIUXIAN_CONFIG;
  let authMode = 'register';
  let pollTimer = null;

  const el = (id) => document.getElementById(id);

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  // 统一请求入口：当前走本地引擎，后期切联机只需改 CFG.USE_LOCAL_ENGINE = false
  async function apiCall(method, path, body) {
    const token = getToken();
    if (CFG.USE_LOCAL_ENGINE) {
      return window.XIUXIAN_ENGINE.handleRequest(method, path, body, token);
    }
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await fetch(`${CFG.SERVER_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.error || `请求失败 (${resp.status})`);
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  function setMessage(id, text, isError) {
    const node = el(id);
    node.textContent = text || '';
    node.className = isError ? 'msg error' : 'msg';
  }

  function formatStatus(status) {
    const map = { cultivating: '挂机修炼中', moving: '御风赶路中', tribulating: '渡劫中' };
    return map[status] || status;
  }

  async function loadWorldState() {
    try {
      const ws = await apiCall('GET', '/api/world/state');
      el('worldBar').textContent =
        `第 ${ws.worldId} 纪元 ｜ 已探索天地 ${ws.locationCount} 处 ｜ 在世修士 ${ws.playerCount} 人 ｜ 时间倍率 ${ws.timeScale}x（本地单机预览）`;
      el('timeScaleSelect').value = String(ws.timeScale || 1);

      // 渲染本机已有道友快捷切换
      const quickBox = el('quickAccountsBox');
      const quickList = el('quickAccountsList');
      if (ws.accounts && ws.accounts.length > 0) {
        quickBox.classList.remove('hidden');
        quickList.innerHTML = '';
        ws.accounts.forEach((acc) => {
          const span = document.createElement('span');
          span.className = 'tag clickable';
          span.textContent = acc.username;
          span.addEventListener('click', () => {
            setToken(acc.token);
            enterGame();
          });
          quickList.appendChild(span);
        });
      } else {
        quickBox.classList.add('hidden');
      }
    } catch (e) {
      el('worldBar').textContent = '世界状态加载异常';
    }
  }

  function renderMe(data, showSettleBanner) {
    el('welcomeText').textContent = `道友：${data.user.username}`;
    el('realmLabel').textContent = data.realm.label;
    el('statusLabel').textContent = formatStatus(data.player.status);
    el('stoneVal').textContent = data.player.spiritStone.toFixed(1);
    el('powerVal').textContent = data.realm.basePower;

    const need = data.realm.requiredCultivation;
    const cur = data.player.cultivation;
    const pct = need > 0 ? Math.min(100, (cur / need) * 100) : 100;
    el('cultText').textContent = need > 0 ? `${cur.toFixed(1)} / ${need}` : `${cur.toFixed(1)}（至高无上）`;
    el('cultBar').style.width = `${pct.toFixed(1)}%`;

    el('cultRate').textContent = data.rates.cultivationPerSec.toFixed(2);
    el('stoneRate').textContent = data.rates.spiritStonePerSec.toFixed(2);

    const btn = el('breakthroughBtn');
    if (data.realm.realmIndex >= 15) {
      btn.textContent = '已证道仙帝';
      btn.disabled = true;
    } else if (data.realm.isAtBottleneck) {
      btn.textContent = `大境瓶颈（需渡劫至${data.realm.nextRealmName}）`;
      btn.disabled = true;
    } else {
      btn.textContent = '小层突破';
      btn.disabled = !data.realm.canSmallBreakthrough;
    }

    if (showSettleBanner && data.settlement && data.settlement.effectiveSeconds > 0) {
      const s = data.settlement;
      const capText = s.capped ? `（已达 ${data.meta.offlineCapHours} 小时离线收益上限）` : '';
      el('settleBanner').textContent =
        `吐纳结算完成：等效修炼 ${s.effectiveSeconds} 秒${capText}，获得修为 +${s.gainedCultivation}，灵石 +${s.gainedSpiritStone}`;
      el('settleBanner').classList.remove('hidden');
    }

    if (data.location) {
      el('locName').textContent = data.location.name;
      el('locPioneer').textContent = data.location.pioneerName;
      el('locAura').textContent = `${data.location.aura}（${data.location.auraTier}档）`;
      el('locBeast').textContent = `${data.location.beastLevel} 级`;
      el('locResource').textContent = data.location.resourceLabel;
      el('mySpot').textContent = data.spot ? `${data.spot.name}（灵气 ${data.spot.aura}）` : '无点位';

      const spotList = el('spotList');
      spotList.innerHTML = '';
      data.location.spots.forEach((sp) => {
        const li = document.createElement('li');
        const occ = sp.occupant_name ? `占据者：${sp.occupant_name}` : '空位';
        li.innerHTML = `<span>${sp.name}（灵气 ${sp.aura}）</span><span class="muted">${occ}</span>`;
        spotList.appendChild(li);
      });

      const neighborList = el('neighborList');
      neighborList.innerHTML = '';
      if (data.location.neighbors.length === 0) {
        neighborList.innerHTML = '<span class="muted">此乃初开之地，尚无相邻天地（可点击右上角「切换道号」再注册一名道友开拓新地）</span>';
      } else {
        data.location.neighbors.forEach((nb) => {
          const span = document.createElement('span');
          span.className = 'tag';
          span.textContent = `${nb.name}（灵气 ${nb.aura} / 妖兽 ${nb.beast_level}级）`;
          neighborList.appendChild(span);
        });
      }
    }

    const logList = el('logList');
    logList.innerHTML = '';
    if (!data.logs || data.logs.length === 0) {
      logList.innerHTML = '<li class="muted">暂无纪要，静心挂机吐纳即可积累修为。</li>';
    } else {
      data.logs.forEach((item) => {
        const li = document.createElement('li');
        const t = new Date(item.createdAt * 1000).toLocaleTimeString();
        const text = (item.result && item.result.message) || item.eventKey;
        li.innerHTML = `<span>${text}</span><span class="muted">${t}</span>`;
        logList.appendChild(li);
      });
    }
  }

  async function refreshMe(showBanner) {
    try {
      const data = await apiCall('GET', '/api/me');
      renderMe(data, showBanner);
      loadWorldState();
    } catch (err) {
      if (err.status === 401) logout();
      else setMessage('actionMsg', err.message, true);
    }
  }

  function enterGame() {
    el('authSection').classList.add('hidden');
    el('gameSection').classList.remove('hidden');
    refreshMe(true);
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => refreshMe(false), 2000);
  }

  function logout() {
    setToken('');
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    el('gameSection').classList.add('hidden');
    el('authSection').classList.remove('hidden');
    el('settleBanner').classList.add('hidden');
    setMessage('actionMsg', '');
    loadWorldState();
  }

  el('tabRegister').addEventListener('click', () => {
    authMode = 'register';
    el('tabRegister').classList.add('active');
    el('tabLogin').classList.remove('active');
    el('authSubmitBtn').textContent = '注册并降生';
    setMessage('authMsg', '');
  });

  el('tabLogin').addEventListener('click', () => {
    authMode = 'login';
    el('tabLogin').classList.add('active');
    el('tabRegister').classList.remove('active');
    el('authSubmitBtn').textContent = '踏入仙途';
    setMessage('authMsg', '');
  });

  el('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('authMsg', '');
    const username = el('usernameInput').value.trim();
    const password = el('passwordInput').value;
    try {
      const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
      const data = await apiCall('POST', endpoint, { username, password });
      setToken(data.token);
      if (authMode === 'register' && data.spawn) {
        const tag = data.spawn.spawnedByPioneer ? '开拓新天地' : '降生已探索天地';
        setMessage('actionMsg', `降生成功（${tag}）：${data.spawn.locationName}（妖兽 ${data.spawn.beastLevel} 级）`);
      }
      enterGame();
    } catch (err) {
      setMessage('authMsg', err.message, true);
    }
  });

  el('timeScaleSelect').addEventListener('change', (e) => {
    window.XIUXIAN_ENGINE.setTimeScale(e.target.value);
    loadWorldState();
    if (getToken()) refreshMe(false);
  });

  el('logoutBtn').addEventListener('click', logout);
  el('refreshBtn').addEventListener('click', () => refreshMe(true));

  el('breakthroughBtn').addEventListener('click', async () => {
    setMessage('actionMsg', '');
    try {
      const res = await apiCall('POST', '/api/breakthrough');
      setMessage('actionMsg', res.message || '突破成功！');
      await refreshMe(false);
    } catch (err) {
      setMessage('actionMsg', err.message, true);
    }
  });

  el('exportSaveBtn').addEventListener('click', () => {
    const blob = new Blob([window.XIUXIAN_ENGINE.exportSaveText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `xiuxian-save-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  el('resetWorldBtn').addEventListener('click', () => {
    if (!confirm('确定要清空本机修仙世界存档并重开吗？')) return;
    window.XIUXIAN_ENGINE.resetAll();
    logout();
  });

  loadWorldState();
  if (getToken()) {
    enterGame();
  }
})();
