import OBR from "@owlbear-rodeo/sdk";
import "./style.css";

const METADATA_KEY = "com.fichasrpg.ext/sheets";

const SKILLS = [
  { key: "intelecto", label: "Intelecto" },
  { key: "mira", label: "Mira" },
  { key: "presenca", label: "Presença" },
  { key: "medicina", label: "Medicina" },
  { key: "forca", label: "Força" },
  { key: "atletismo", label: "Atletismo" },
  { key: "constituicao", label: "Constituição" },
  { key: "defesa", label: "Defesa" },
];

let role = "PLAYER";
let playerId = "";
let playerName = "";
let sheets = {}; // { [playerId]: sheetData }
let partyPlayers = []; // online players from OBR.party
let gmOpenPlayer = null; // which player card is expanded in GM view

const app = document.getElementById("app");

// ---------- Data helpers ----------

function defaultSheet(name) {
  return {
    name: name || "Personagem",
    hp: { current: 20, max: 20 },
    sanity: { current: 20, max: 20 },
    stunned: false,
    stunnedRounds: 0,
    pendingConCheck: false,
    skills: Object.fromEntries(SKILLS.map((s) => [s.key, 0])),
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function pct(current, max) {
  if (max <= 0) return 0;
  return current / max;
}

function hpStage(hp) {
  if (hp.current <= 0) return "dead";
  const p = pct(hp.current, hp.max);
  if (p > 0.75) return "full";
  if (p > 0.5) return "wounded";
  if (p > 0.25) return "hurt";
  return "critical";
}

function sanityStage(san) {
  if (san.current <= 0) return "insane";
  const p = pct(san.current, san.max);
  if (p > 0.75) return "full";
  if (p > 0.5) return "shaken";
  if (p > 0.25) return "unstable";
  return "broken";
}

const HP_ICON = { full: "❤️", wounded: "❤️", hurt: "❤️", critical: "💔", dead: "💀" };
const HP_LABEL = {
  full: "Saudável",
  wounded: "Ferido",
  hurt: "Machucado",
  critical: "Crítico",
  dead: "Inconsciente",
};

const SAN_ICON = { full: "🧠", shaken: "🧠", unstable: "🌀", broken: "💢", insane: "🌀" };
const SAN_LABEL = {
  full: "Lúcido",
  shaken: "Abalado",
  unstable: "Instável",
  broken: "Em colapso",
  insane: "Insano",
};

function rollD20() {
  return Math.floor(Math.random() * 20) + 1;
}

function tierFromRoll(die) {
  if (die === 1) return "fracasso";
  if (die <= 12) return "falha";
  if (die <= 19) return "sucesso";
  return "critico";
}

const TIER_LABEL = {
  fracasso: "Fracasso",
  falha: "Falha",
  sucesso: "Sucesso",
  critico: "Crítico!",
};

// ---------- Persistence ----------

async function loadSheets() {
  const metadata = await OBR.scene.getMetadata();
  sheets = metadata[METADATA_KEY] || {};
}

async function saveSheets() {
  await OBR.scene.setMetadata({ [METADATA_KEY]: sheets });
}

// ---------- Toast ----------

let toastTimeout;
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 3200);
}

// ---------- Game logic ----------

async function rollSanityCheck(id) {
  const sheet = sheets[id];
  if (!sheet || sheet.sanity.current <= 0) return;
  const roll = Math.floor(Math.random() * 100) + 1; // 1-100
  const success = roll <= 50;
  if (!success) {
    sheet.sanity.current = clamp(sheet.sanity.current - 1, 0, sheet.sanity.max);
  }
  await saveSheets();
  showToast(
    `${sheet.name} — Teste de Sanidade: ${roll} → ${
      success ? "Resistiu!" : "Falhou! -1 de Sanidade"
    }`
  );
  render();
}

async function applyDamage(id, amount) {
  const sheet = sheets[id];
  if (!sheet || !amount || amount <= 0) return;
  sheet.hp.current = clamp(sheet.hp.current - amount, 0, sheet.hp.max);
  if (amount > 0.2 * sheet.hp.max) {
    sheet.pendingConCheck = true;
  }
  await saveSheets();
  showToast(`${sheet.name} sofreu ${amount} de dano.`);
  render();
}

// Used for: (a) the forced CON check after big damage, (b) "próxima rodada" while stunned,
// (c) normal skill checks (with progression).
async function rollSkill(id, skillKey, mode = "normal") {
  const sheet = sheets[id];
  if (!sheet) return;

  const die = rollD20();
  const tier = tierFromRoll(die);
  const label = SKILLS.find((s) => s.key === skillKey)?.label || skillKey;

  let extra = "";

  if (mode === "normal") {
    if (tier !== "fracasso") {
      sheet.skills[skillKey] = clamp((sheet.skills[skillKey] || 0) + 1, 0, 20);
      extra = ` — +1 em ${label} (agora ${sheet.skills[skillKey]})`;
    }
  } else if (mode === "con-trigger") {
    // First CON check after taking heavy damage
    if (tier === "sucesso" || tier === "critico") {
      sheet.pendingConCheck = false;
      extra = " — Resistiu ao impacto!";
    } else {
      sheet.pendingConCheck = false;
      sheet.stunned = true;
      sheet.stunnedRounds = (sheet.stunnedRounds || 0) + 1;
      extra = " — Atordoado pelo dano!";
    }
  } else if (mode === "con-recovery") {
    // "Próxima rodada" while stunned
    if (tier === "sucesso" || tier === "critico") {
      sheet.stunned = false;
      sheet.stunnedRounds = 0;
      extra = " — Recuperou-se do atordoamento!";
    } else {
      sheet.stunnedRounds = (sheet.stunnedRounds || 0) + 1;
      extra = ` — Continua atordoado (rodada ${sheet.stunnedRounds}).`;
    }
  }

  await saveSheets();
  showToast(
    `${sheet.name} — Teste de ${label}: d20 = ${die} (${TIER_LABEL[tier]})${extra}`
  );
  render();
}

// ---------- Rendering ----------

function render() {
  if (role === "GM") {
    renderGM();
  } else {
    renderPlayer();
  }
}

function vitalsHtml(sheet, opts = {}) {
  const { showNumbers = false, clickable = true } = opts;
  const hStage = hpStage(sheet.hp);
  const sStage = sanityStage(sheet.sanity);

  return `
    <div class="vitals-row">
      <div class="vital ${clickable ? "" : "no-click"}">
        <div class="icon-circle hp-${hStage}">${HP_ICON[hStage]}</div>
        <div class="vital-label">Vida</div>
        <div class="vital-detail">${
          showNumbers ? `${sheet.hp.current} / ${sheet.hp.max}` : HP_LABEL[hStage]
        }</div>
      </div>
      <div class="vital" data-action="${clickable ? "sanity-check" : ""}">
        <div class="icon-circle san-${sStage}">${SAN_ICON[sStage]}</div>
        <div class="vital-label">Sanidade</div>
        <div class="vital-detail">${
          showNumbers ? `${sheet.sanity.current} / ${sheet.sanity.max}` : SAN_LABEL[sStage]
        }</div>
      </div>
    </div>
  `;
}

function skillsHtml(sheet, disabled = false) {
  return `
    <div class="skills-grid">
      ${SKILLS.map(
        (s) => `
        <button class="skill-btn" data-action="roll-skill" data-skill="${s.key}" ${
          disabled ? "disabled" : ""
        }>
          <span>${s.label}</span>
          <span class="skill-value">${sheet.skills[s.key] ?? 0}</span>
        </button>
      `
      ).join("")}
    </div>
  `;
}

function renderPlayer() {
  const sheet = sheets[playerId];

  if (!sheet) {
    app.innerHTML = `
      <div class="card">
        <h2>Criar Ficha</h2>
        <div class="setup-form">
          <label>Nome do personagem
            <input id="setup-name" type="text" value="${playerName}" />
          </label>
          <label>Vida máxima
            <input id="setup-hp" type="number" min="1" value="20" />
          </label>
          <label>Sanidade máxima
            <input id="setup-san" type="number" min="1" value="20" />
          </label>
          <button data-action="create-sheet">Criar Ficha</button>
        </div>
      </div>
    `;
    document.querySelector('[data-action="create-sheet"]').addEventListener("click", async () => {
      const name = document.getElementById("setup-name").value || playerName;
      const hp = parseInt(document.getElementById("setup-hp").value) || 20;
      const san = parseInt(document.getElementById("setup-san").value) || 20;
      sheets[playerId] = defaultSheet(name);
      sheets[playerId].hp = { current: hp, max: hp };
      sheets[playerId].sanity = { current: san, max: san };
      await saveSheets();
      render();
    });
    return;
  }

  let banners = "";

  if (sheet.pendingConCheck) {
    banners += `
      <div class="banner">
        <strong>⚠ Teste de Constituição necessário!</strong>
        <span>Você recebeu dano grave (mais de 20% da vida máxima).</span>
        <button data-action="con-trigger">Rolar Teste de Constituição</button>
      </div>
    `;
  }

  if (sheet.stunned) {
    banners += `
      <div class="banner stunned">
        <strong>😵 Atordoado!</strong>
        <span>Você está atordoado e perde sua ação nesta rodada.</span>
        <button data-action="con-recovery">Próxima Rodada (Teste de Constituição)</button>
      </div>
    `;
  }

  app.innerHTML = `
    <div class="card">
      <p class="char-name">${sheet.name}</p>
      <p class="char-role">Jogador • ${playerName}</p>
      ${vitalsHtml(sheet, { showNumbers: false, clickable: true })}
    </div>

    ${banners}

    <div class="card">
      <h2>Dano Recebido</h2>
      <div class="damage-row">
        <input id="damage-input" type="number" min="0" placeholder="Quantidade de dano" />
        <button data-action="apply-damage">Aplicar</button>
      </div>
    </div>

    <div class="card">
      <h2>Perícias</h2>
      ${skillsHtml(sheet, sheet.stunned)}
    </div>
  `;

  app.querySelector('[data-action="sanity-check"]')?.addEventListener("click", () => {
    rollSanityCheck(playerId);
  });

  app.querySelector('[data-action="apply-damage"]')?.addEventListener("click", () => {
    const val = parseInt(document.getElementById("damage-input").value);
    if (!isNaN(val) && val > 0) {
      applyDamage(playerId, val);
    }
  });

  app.querySelector('[data-action="con-trigger"]')?.addEventListener("click", () => {
    rollSkill(playerId, "constituicao", "con-trigger");
  });

  app.querySelector('[data-action="con-recovery"]')?.addEventListener("click", () => {
    rollSkill(playerId, "constituicao", "con-recovery");
  });

  app.querySelectorAll('[data-action="roll-skill"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      rollSkill(playerId, btn.dataset.skill, "normal");
    });
  });
}

function renderGM() {
  // Build the full list: everyone in the party (online) + anyone with a saved sheet (may be offline)
  const ids = new Set([...partyPlayers.map((p) => p.id), ...Object.keys(sheets)]);

  const rows = [...ids].map((id) => {
    const partyInfo = partyPlayers.find((p) => p.id === id);
    const online = !!partyInfo;
    const sheet = sheets[id];
    const displayName = sheet?.name || partyInfo?.name || "Jogador";
    const isOpen = gmOpenPlayer === id;

    if (!sheet) {
      return `
        <div class="gm-player">
          <div class="gm-player-header" data-action="toggle-player" data-id="${id}">
            <span><span class="online-dot ${online ? "" : "offline-dot"}"></span>${displayName}</span>
            <span class="vital-detail">Sem ficha criada</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="gm-player">
        <div class="gm-player-header" data-action="toggle-player" data-id="${id}">
          <span><span class="online-dot ${online ? "" : "offline-dot"}"></span>${displayName}</span>
          <span class="vital-detail">${HP_ICON[hpStage(sheet.hp)]} ${sheet.hp.current}/${sheet.hp.max} · ${SAN_ICON[sanityStage(sheet.sanity)]} ${sheet.sanity.current}/${sheet.sanity.max}</span>
        </div>
        <div class="gm-player-body ${isOpen ? "open" : ""}">
          ${vitalsHtml(sheet, { showNumbers: true, clickable: false })}

          <div class="gm-row">
            <label>Vida atual</label>
            <input type="number" data-action="set-hp-current" data-id="${id}" value="${sheet.hp.current}" />
            <label>máx.</label>
            <input type="number" data-action="set-hp-max" data-id="${id}" value="${sheet.hp.max}" />
          </div>
          <div class="gm-row">
            <label>Sanidade atual</label>
            <input type="number" data-action="set-san-current" data-id="${id}" value="${sheet.sanity.current}" />
            <label>máx.</label>
            <input type="number" data-action="set-san-max" data-id="${id}" value="${sheet.sanity.max}" />
          </div>

          <div class="gm-row">
            <label>Atordoado</label>
            <input type="checkbox" data-action="set-stunned" data-id="${id}" ${sheet.stunned ? "checked" : ""} />
          </div>
          <div class="gm-row">
            <label>Pendente teste CON (dano)</label>
            <input type="checkbox" data-action="set-pending-con" data-id="${id}" ${sheet.pendingConCheck ? "checked" : ""} />
          </div>

          <div class="gm-row"><strong>Perícias</strong></div>
          <div class="gm-skills-grid">
            ${SKILLS.map(
              (s) => `
              <div class="gm-row">
                <label>${s.label}</label>
                <input type="number" min="0" max="20" data-action="set-skill" data-id="${id}" data-skill="${s.key}" value="${sheet.skills[s.key] ?? 0}" />
              </div>
            `
            ).join("")}
          </div>

          <div class="gm-row">
            <label>Nome do personagem</label>
            <input type="text" data-action="set-name" data-id="${id}" value="${sheet.name}" style="width:150px;" />
          </div>
        </div>
      </div>
    `;
  });

  app.innerHTML = `
    <div class="card">
      <h2>Painel do Mestre</h2>
      <p class="vital-detail" style="text-align:center;margin:0;">${partyPlayers.length} jogador(es) online</p>
    </div>
    <div class="card">
      ${rows.length ? rows.join("") : `<div class="empty-msg">Nenhum jogador encontrado.</div>`}
    </div>
  `;

  app.querySelectorAll('[data-action="toggle-player"]').forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.id;
      gmOpenPlayer = gmOpenPlayer === id ? null : id;
      render();
    });
  });

  app.querySelectorAll('[data-action="set-hp-current"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      sheets[id].hp.current = clamp(parseInt(el.value) || 0, 0, sheets[id].hp.max);
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-hp-max"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      const val = Math.max(1, parseInt(el.value) || 1);
      sheets[id].hp.max = val;
      sheets[id].hp.current = clamp(sheets[id].hp.current, 0, val);
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-san-current"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      sheets[id].sanity.current = clamp(parseInt(el.value) || 0, 0, sheets[id].sanity.max);
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-san-max"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      const val = Math.max(1, parseInt(el.value) || 1);
      sheets[id].sanity.max = val;
      sheets[id].sanity.current = clamp(sheets[id].sanity.current, 0, val);
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-stunned"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      sheets[id].stunned = el.checked;
      if (!el.checked) sheets[id].stunnedRounds = 0;
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-pending-con"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      sheets[id].pendingConCheck = el.checked;
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-skill"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      const skill = el.dataset.skill;
      sheets[id].skills[skill] = clamp(parseInt(el.value) || 0, 0, 20);
      await saveSheets();
      render();
    })
  );
  app.querySelectorAll('[data-action="set-name"]').forEach((el) =>
    el.addEventListener("change", async () => {
      const id = el.dataset.id;
      sheets[id].name = el.value || "Personagem";
      await saveSheets();
      render();
    })
  );
}

// ---------- Boot ----------

async function boot() {
  let readyFired = false;
  const timeout = setTimeout(() => {
    if (!readyFired) {
      app.innerHTML = `
        <div class="card">
          <h2>Aguardando o Owlbear Rodeo...</h2>
          <p class="vital-detail">
            O SDK carregou, mas o Owlbear Rodeo não respondeu. Isso costuma
            acontecer se esta página for aberta diretamente no navegador
            (fora de uma sala do Owlbear). Abra-a através do ícone da
            extensão dentro de uma sala.
          </p>
        </div>
      `;
    }
  }, 6000);

  OBR.onReady(async () => {
    readyFired = true;
    clearTimeout(timeout);
    try {
      role = await OBR.player.getRole();
      playerId = await OBR.player.getId();
      playerName = await OBR.player.getName();

      partyPlayers = await OBR.party.getPlayers();
      OBR.party.onChange((players) => {
        partyPlayers = players;
        if (role === "GM") render();
      });

      const ready = await OBR.scene.isReady();
      if (ready) {
        await loadSheets();
        render();
      } else {
        app.innerHTML = `<div class="loading">Abra uma cena para usar as fichas.</div>`;
      }

      OBR.scene.onReadyChange(async (isReady) => {
        if (isReady) {
          await loadSheets();
          render();
        } else {
          app.innerHTML = `<div class="loading">Abra uma cena para usar as fichas.</div>`;
        }
      });

      OBR.scene.onMetadataChange((metadata) => {
        sheets = metadata[METADATA_KEY] || {};
        render();
      });
    } catch (err) {
      app.innerHTML = `
        <div class="card">
          <h2>Erro ao iniciar</h2>
          <p class="vital-detail" style="word-break:break-all;">${(err && err.message) || err}</p>
        </div>
      `;
    }
  });
}

boot();
